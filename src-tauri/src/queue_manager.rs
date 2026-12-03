use crate::analyzer::sanitize_filename;
use crate::app_paths::AppPaths;
use crate::binary_manager::{
    configure_child_command, managed_ffmpeg_path, managed_yt_dlp_path, resolve_binary_path,
};
use crate::command_builder::{
    build_yt_dlp_args_checked, format_shell_command, JobConfig,
};
use crate::settings;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Notify;
use uuid::Uuid;

const MAX_LOG_LINES_PER_JOB: usize = 2000;
const ETA_UPDATE_INTERVAL: Duration = Duration::from_millis(1000);
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(250);
const PROGRESS_TEMPLATE: &str =
    "download:[downshift] %(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.status)s";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct OutputDirValidation {
    pub valid: bool,
    pub exists: bool,
    pub is_dir: bool,
    pub reason: Option<String>,
}

/// Validates that a destination folder path is non-empty, exists, and is a directory.
pub fn validate_output_dir_path(raw: &str) -> OutputDirValidation {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return OutputDirValidation {
            valid: false,
            exists: false,
            is_dir: false,
            reason: Some("Destination folder is required.".to_string()),
        };
    }

    match fs::metadata(Path::new(trimmed)) {
        Ok(meta) => {
            if meta.is_dir() {
                OutputDirValidation {
                    valid: true,
                    exists: true,
                    is_dir: true,
                    reason: None,
                }
            } else {
                OutputDirValidation {
                    valid: false,
                    exists: true,
                    is_dir: false,
                    reason: Some("Path is not a directory.".to_string()),
                }
            }
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => OutputDirValidation {
            valid: false,
            exists: false,
            is_dir: false,
            reason: Some("Folder does not exist.".to_string()),
        },
        Err(err) => OutputDirValidation {
            valid: false,
            exists: false,
            is_dir: false,
            reason: Some(format!("Cannot access folder: {err}")),
        },
    }
}

/// Creates a missing destination folder (including parent directories) and re-validates it.
pub fn create_output_dir_path(raw: &str) -> Result<OutputDirValidation, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Destination folder is required.".to_string());
    }

    let check = validate_output_dir_path(trimmed);
    if check.exists && !check.is_dir {
        return Err("Path exists and is not a directory.".to_string());
    }

    fs::create_dir_all(trimmed).map_err(|e| format!("Failed to create folder: {e}"))?;
    Ok(validate_output_dir_path(trimmed))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct QueueJob {
    pub id: String,
    pub created_at: String,
    pub url: String,
    pub title: String,
    pub thumbnail_url: Option<String>,
    pub output_path: String,
    pub final_file_path: Option<String>,
    pub config: JobConfig,
    pub resolved_args: Vec<String>,
    pub resolved_command: String,
    pub status: JobStatus,
    pub progress_percent: f64,
    pub speed: Option<String>,
    pub eta: Option<String>,
    pub phase: Option<String>,
    pub error_message: Option<String>,
    pub logs: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct QueueSnapshot {
    pub jobs: Vec<QueueJob>,
    pub paused: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ProgressUpdate {
    pub percent: f64,
    pub speed: Option<String>,
    pub eta: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct JobProgressEvent {
    pub id: String,
    pub progress_percent: f64,
    pub speed: Option<String>,
    pub eta: Option<String>,
    pub phase: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct JobLogEvent {
    pub id: String,
    pub line: String,
}

/// Parses a `[downshift] <pct>|<speed>|<eta>|<status>` progress line.
pub fn parse_progress_line(line: &str) -> Option<ProgressUpdate> {
    let payload = line.trim().strip_prefix("[downshift]")?.trim();
    let mut parts = payload.splitn(4, '|');
    let pct_raw = parts.next()?.trim().trim_end_matches('%').trim();
    let speed_raw = parts.next()?.trim();
    let eta_raw = parts.next()?.trim();
    let status_raw = parts.next()?.trim();

    let percent = pct_raw.parse::<f64>().ok()?.clamp(0.0, 100.0);
    let clean_opt = |s: &str| -> Option<String> {
        if s.is_empty() || s == "NA" || s == "N/A" || s == "Unknown" {
            None
        } else {
            Some(s.to_string())
        }
    };

    Some(ProgressUpdate {
        percent,
        speed: clean_opt(speed_raw),
        eta: clean_opt(eta_raw),
        status: clean_opt(status_raw),
    })
}

/// Detects the current execution phase from a raw `yt-dlp` output line.
pub fn detect_phase(line: &str) -> Option<&'static str> {
    let trimmed = line.trim();
    if trimmed.starts_with("[download]") {
        Some("Downloading")
    } else if trimmed.starts_with("[Merger]") {
        Some("Merging")
    } else if trimmed.starts_with("[ExtractAudio]") {
        Some("Extracting audio")
    } else if trimmed.starts_with("[EmbedSubtitle]") {
        Some("Embedding subtitles")
    } else if trimmed.starts_with("[Metadata]") {
        Some("Embedding metadata")
    } else if trimmed.starts_with("[EmbedThumbnail]") {
        Some("Embedding thumbnail")
    } else if trimmed.starts_with("[SponsorBlock]") || trimmed.starts_with("[ModifyChapters]") {
        Some("SponsorBlock")
    } else if trimmed.starts_with("[VideoRemuxer]") || trimmed.starts_with("[VideoConvertor]") {
        Some("Post-processing")
    } else {
        None
    }
}

/// Extracts a destination/final file path from `yt-dlp` output lines.
pub fn detect_final_filepath(line: &str) -> Option<String> {
    let trimmed = line.trim();
    if let Some(rest) = trimmed.strip_prefix("[Merger] Merging formats into \"") {
        return rest.strip_suffix('"').map(ToString::to_string);
    }
    if let Some(rest) = trimmed.strip_prefix("[VideoRemuxer] Remuxing video from ") {
        if let Some((_, dest)) = rest.rsplit_once(" to \"") {
            return dest.strip_suffix('"').map(ToString::to_string);
        }
    }
    if let Some(rest) = trimmed.strip_prefix("[ExtractAudio] Destination: ") {
        return Some(rest.trim().to_string());
    }
    if let Some(rest) = trimmed.strip_prefix("[download] Destination: ") {
        return Some(rest.trim().to_string());
    }
    if let Some(rest) = trimmed.strip_prefix("[download] ") {
        if let Some(path) = rest.strip_suffix(" has already been downloaded") {
            return Some(path.trim().to_string());
        }
    }
    None
}

/// Loads persisted queue state from `path`, resetting any interrupted `Running` jobs to `Pending`.
pub fn load_queue_from_disk(path: &Path) -> QueueSnapshot {
    if !path.exists() {
        return QueueSnapshot::default();
    }
    let Ok(content) = fs::read_to_string(path) else {
        return QueueSnapshot::default();
    };
    let Ok(mut snapshot) = serde_json::from_str::<QueueSnapshot>(&content) else {
        return QueueSnapshot::default();
    };

    for job in &mut snapshot.jobs {
        if job.status == JobStatus::Running {
            job.status = JobStatus::Pending;
            job.phase = None;
            job.speed = None;
            job.eta = None;
        }
    }
    snapshot
}

/// Atomically persists queue state to `path`.
pub fn save_queue_to_disk(path: &Path, snapshot: &QueueSnapshot) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create queue dir: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(snapshot)
        .map_err(|e| format!("Failed to serialize queue: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, serialized).map_err(|e| format!("Failed to write temp queue: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed to finalize queue file: {e}"))?;
    Ok(())
}

struct QueueInner {
    snapshot: QueueSnapshot,
    active_job_id: Option<String>,
    active_pid: Option<u32>,
    cancel_requested: bool,
    jobs_completed_in_batch: usize,
    last_eta_update: Option<Instant>,
    last_progress_emit: Option<Instant>,
}

#[derive(Clone)]
pub struct QueueManager {
    paths: AppPaths,
    inner: Arc<Mutex<QueueInner>>,
    notify: Arc<Notify>,
}

impl QueueManager {
    pub fn new(paths: AppPaths) -> Self {
        let mut snapshot = load_queue_from_disk(&paths.queue_file);
        // HandBrake behavior: queue is always NOT RUNNING on startup until user starts it.
        snapshot.paused = true;
        let _ = save_queue_to_disk(&paths.queue_file, &snapshot);

        Self {
            paths,
            inner: Arc::new(Mutex::new(QueueInner {
                snapshot,
                active_job_id: None,
                active_pid: None,
                cancel_requested: false,
                jobs_completed_in_batch: 0,
                last_eta_update: None,
                last_progress_emit: None,
            })),
            notify: Arc::new(Notify::new()),
        }
    }

    pub fn spawn_worker(&self, app: AppHandle) {
        let manager = self.clone();
        tauri::async_runtime::spawn(async move {
            manager.worker_loop(app).await;
        });
    }

    pub fn snapshot(&self) -> QueueSnapshot {
        self.inner.lock().unwrap().snapshot.clone()
    }

    fn persist_and_emit(&self, app: &AppHandle) {
        let snap = self.snapshot();
        let _ = save_queue_to_disk(&self.paths.queue_file, &snap);
        let _ = app.emit("queue:updated", &snap);
    }

    pub fn enqueue_job(
        &self,
        app: &AppHandle,
        title: String,
        thumbnail_url: Option<String>,
        config: JobConfig,
        start_immediately: bool,
    ) -> Result<QueueJob, String> {
        let job = self.enqueue_job_inner(title, thumbnail_url, config, start_immediately)?;
        let _ = app.emit("queue:updated", &self.snapshot());
        self.notify.notify_one();
        Ok(job)
    }

    pub(crate) fn enqueue_job_inner(
        &self,
        title: String,
        thumbnail_url: Option<String>,
        config: JobConfig,
        start_immediately: bool,
    ) -> Result<QueueJob, String> {
        let dir_check = validate_output_dir_path(&config.output_dir);
        if !dir_check.valid {
            return Err(dir_check
                .reason
                .unwrap_or_else(|| "Invalid destination folder.".to_string()));
        }

        let resolved_args = build_yt_dlp_args_checked(&config)?;
        let resolved_command = format_shell_command(&resolved_args);

        let safe_name = sanitize_filename(&config.filename);
        let output_path = PathBuf::from(config.output_dir.trim())
            .join(safe_name)
            .to_string_lossy()
            .into_owned();

        let job = QueueJob {
            id: Uuid::new_v4().to_string(),
            created_at: Utc::now().to_rfc3339(),
            url: config.url.clone(),
            title,
            thumbnail_url,
            output_path,
            final_file_path: None,
            config,
            resolved_args,
            resolved_command,
            status: JobStatus::Pending,
            progress_percent: 0.0,
            speed: None,
            eta: None,
            phase: None,
            error_message: None,
            logs: Vec::new(),
        };

        let snap = {
            let mut guard = self.inner.lock().unwrap();
            guard.snapshot.jobs.push(job.clone());
            if start_immediately {
                guard.snapshot.paused = false;
            }
            guard.snapshot.clone()
        };
        let _ = save_queue_to_disk(&self.paths.queue_file, &snap);
        Ok(job)
    }

    pub fn start_queue(&self, app: &AppHandle) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard.snapshot.paused = false;
        }
        self.persist_and_emit(app);
        self.notify.notify_one();
    }

    pub fn pause_queue(&self, app: &AppHandle) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard.snapshot.paused = true;
        }
        self.persist_and_emit(app);
    }

    pub fn stop_current_job(&self) {
        let pid_to_kill = {
            let mut guard = self.inner.lock().unwrap();
            guard.snapshot.paused = true;
            if guard.active_job_id.is_some() {
                guard.cancel_requested = true;
                guard.active_pid
            } else {
                None
            }
        };

        if let Some(pid) = pid_to_kill {
            terminate_process_tree(pid);
        }
    }

    pub fn shutdown(&self) {
        self.stop_current_job();
    }

    pub fn move_job(&self, app: &AppHandle, id: &str, direction: i32) {
        {
            let mut guard = self.inner.lock().unwrap();
            let jobs = &mut guard.snapshot.jobs;
            if let Some(idx) = jobs.iter().position(|j| j.id == id) {
                if jobs[idx].status != JobStatus::Pending {
                    return;
                }
                let target = if direction < 0 {
                    idx.checked_sub(1)
                } else if idx + 1 < jobs.len() {
                    Some(idx + 1)
                } else {
                    None
                };
                if let Some(t_idx) = target {
                    if jobs[t_idx].status == JobStatus::Pending {
                        jobs.swap(idx, t_idx);
                    }
                }
            }
        }
        self.persist_and_emit(app);
    }

    pub fn reorder_job(&self, app: &AppHandle, source_id: &str, target_id: &str) {
        if source_id == target_id {
            return;
        }
        let changed = {
            let mut guard = self.inner.lock().unwrap();
            reorder_pending_in_vec(&mut guard.snapshot.jobs, source_id, target_id)
        };
        if changed {
            self.persist_and_emit(app);
        }
    }

    pub fn remove_job(&self, app: &AppHandle, id: &str) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard
                .snapshot
                .jobs
                .retain(|j| !(j.id == id && j.status != JobStatus::Running));
        }
        self.persist_and_emit(app);
    }

    pub fn retry_job(&self, app: &AppHandle, id: &str) {
        {
            let mut guard = self.inner.lock().unwrap();
            if let Some(job) = guard.snapshot.jobs.iter_mut().find(|j| j.id == id) {
                if matches!(job.status, JobStatus::Failed | JobStatus::Cancelled) {
                    job.status = JobStatus::Pending;
                    job.progress_percent = 0.0;
                    job.speed = None;
                    job.eta = None;
                    job.phase = None;
                    job.error_message = None;
                    job.logs.clear();
                }
            }
        }
        self.persist_and_emit(app);
        self.notify.notify_one();
    }

    pub fn clear_completed(&self, app: &AppHandle) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard.snapshot.jobs.retain(|j| {
                !matches!(
                    j.status,
                    JobStatus::Completed | JobStatus::Failed | JobStatus::Cancelled
                )
            });
        }
        self.persist_and_emit(app);
    }

    pub fn clear_all(&self, app: &AppHandle) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard
                .snapshot
                .jobs
                .retain(|j| j.status == JobStatus::Running);
        }
        self.persist_and_emit(app);
    }

    pub fn edit_job(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let removed_job = {
            let mut guard = self.inner.lock().unwrap();
            let Some(idx) = guard.snapshot.jobs.iter().position(|j| j.id == id) else {
                return Err("Queue job not found.".to_string());
            };
            if guard.snapshot.jobs[idx].status == JobStatus::Running {
                return Err("Cannot edit a running job.".to_string());
            }
            guard.snapshot.jobs.remove(idx)
        };

        self.persist_and_emit(app);
        let _ = app.emit("queue:edit-job", &removed_job);

        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.show();
            let _ = main_win.set_focus();
        }
        Ok(())
    }

    async fn worker_loop(&self, app: AppHandle) {
        loop {
            let (next_job, returned_to_idle, batch_count) = {
                let mut guard = self.inner.lock().unwrap();
                if guard.snapshot.paused {
                    (None, false, 0)
                } else if let Some(job) = guard
                    .snapshot
                    .jobs
                    .iter_mut()
                    .find(|j| j.status == JobStatus::Pending)
                {
                    job.status = JobStatus::Running;
                    job.phase = Some("Starting".to_string());
                    job.error_message = None;
                    let cloned = job.clone();
                    guard.active_job_id = Some(cloned.id.clone());
                    guard.active_pid = None;
                    guard.cancel_requested = false;
                    guard.last_eta_update = None;
                    guard.last_progress_emit = None;
                    (Some(cloned), false, 0)
                } else {
                    // All pending jobs finished: return queue to NOT RUNNING state
                    guard.snapshot.paused = true;
                    let count = guard.jobs_completed_in_batch;
                    guard.jobs_completed_in_batch = 0;
                    (None, true, count)
                }
            };

            if returned_to_idle {
                self.persist_and_emit(&app);
                if batch_count > 0 {
                    if let Ok(cfg) = settings::load_settings(&self.paths.settings_file) {
                        if cfg.notify_on_queue_complete {
                            use tauri_plugin_notification::NotificationExt;
                            let body = if batch_count == 1 {
                                "1 queued download has finished.".to_string()
                            } else {
                                format!("{batch_count} queued downloads have finished.")
                            };
                            let _ = app
                                .notification()
                                .builder()
                                .title("DownShift — Queue Complete")
                                .body(&body)
                                .show();

                            // Unbundled `tauri dev` on macOS lacks Info.plist, so use osascript in debug builds.
                            #[cfg(all(target_os = "macos", debug_assertions))]
                            {
                                let escaped = body.replace('"', "\\\"");
                                let script = format!(
                                    "display notification \"{escaped}\" with title \"DownShift — Queue Complete\""
                                );
                                let _ = std::process::Command::new("osascript")
                                    .args(["-e", &script])
                                    .spawn();
                            }
                        }
                    }
                }
            }

            let Some(job) = next_job else {
                self.notify.notified().await;
                continue;
            };

            self.persist_and_emit(&app);
            self.run_single_job(&app, job).await;
        }
    }

    async fn run_single_job(&self, app: &AppHandle, job: QueueJob) {
        let current_settings = match settings::load_settings(&self.paths.settings_file) {
            Ok(s) => s,
            Err(e) => {
                self.finish_job(app, &job.id, JobStatus::Failed, Some(e));
                return;
            }
        };

        let yt_dlp_path = resolve_binary_path(
            current_settings.yt_dlp_mode,
            &current_settings.yt_dlp_external_path,
            &managed_yt_dlp_path(&self.paths),
            "yt-dlp",
        );
        let ffmpeg_path = resolve_binary_path(
            current_settings.ffmpeg_mode,
            &current_settings.ffmpeg_external_path,
            &managed_ffmpeg_path(&self.paths),
            "ffmpeg",
        );

        let mut cmd_args = vec![
            "--newline".to_string(),
            "--progress-template".to_string(),
            PROGRESS_TEMPLATE.to_string(),
        ];
        if ffmpeg_path.exists() {
            cmd_args.push("--ffmpeg-location".to_string());
            cmd_args.push(ffmpeg_path.to_string_lossy().into_owned());
        }
        cmd_args.extend(job.resolved_args.iter().cloned());

        let mut command = Command::new(&yt_dlp_path);
        command
            .args(&cmd_args)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped());
        configure_child_command(&mut command);

        #[cfg(unix)]
        {
            command.process_group(0);
        }

        let mut child = match command.spawn() {
            Ok(c) => c,
            Err(e) => {
                self.finish_job(
                    app,
                    &job.id,
                    JobStatus::Failed,
                    Some(format!("Failed to spawn yt-dlp: {e}")),
                );
                return;
            }
        };

        {
            let mut guard = self.inner.lock().unwrap();
            guard.active_pid = child.id();
            if guard.cancel_requested {
                if let Some(pid) = guard.active_pid {
                    terminate_process_tree(pid);
                }
            }
        }

        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let mgr_out = self.clone();
        let app_out = app.clone();
        let id_out = job.id.clone();
        let out_task = tokio::spawn(async move {
            if let Some(out) = stdout {
                let mut lines = BufReader::new(out).lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    mgr_out.handle_output_line(&app_out, &id_out, &line);
                }
            }
        });

        let mgr_err = self.clone();
        let app_err = app.clone();
        let id_err = job.id.clone();
        let err_task = tokio::spawn(async move {
            if let Some(err) = stderr {
                let mut lines = BufReader::new(err).lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    mgr_err.handle_output_line(&app_err, &id_err, &line);
                }
            }
        });

        let status_res = child.wait().await;
        let _ = out_task.await;
        let _ = err_task.await;

        let cancelled = self.inner.lock().unwrap().cancel_requested;
        if cancelled {
            self.finish_job(
                app,
                &job.id,
                JobStatus::Cancelled,
                Some("Cancelled by user.".to_string()),
            );
            return;
        }

        match status_res {
            Ok(exit) if exit.success() => {
                self.finish_job(app, &job.id, JobStatus::Completed, None);
            }
            Ok(exit) => {
                self.finish_job(
                    app,
                    &job.id,
                    JobStatus::Failed,
                    Some(format!("yt-dlp exited with status {exit}")),
                );
            }
            Err(e) => {
                self.finish_job(
                    app,
                    &job.id,
                    JobStatus::Failed,
                    Some(format!("Process wait failed: {e}")),
                );
            }
        }
    }

    fn handle_output_line(&self, app: &AppHandle, job_id: &str, line: &str) {
        if let Some(progress) = parse_progress_line(line) {
            let now = Instant::now();
            let progress_event = {
                let mut guard = self.inner.lock().unwrap();
                let should_update_eta = guard
                    .last_eta_update
                    .map(|t| now.duration_since(t) >= ETA_UPDATE_INTERVAL)
                    .unwrap_or(true);
                let should_emit = should_update_eta
                    || progress.percent >= 100.0
                    || guard
                        .last_progress_emit
                        .map(|t| now.duration_since(t) >= PROGRESS_EMIT_INTERVAL)
                        .unwrap_or(true);

                if should_update_eta {
                    guard.last_eta_update = Some(now);
                }
                if should_emit {
                    guard.last_progress_emit = Some(now);
                }

                if let Some(job) = guard.snapshot.jobs.iter_mut().find(|j| j.id == job_id) {
                    job.progress_percent = progress.percent;
                    if should_update_eta {
                        job.speed = progress.speed.clone();
                        job.eta = progress.eta.clone();
                    }
                    job.phase = Some("Downloading".to_string());
                    if should_emit {
                        Some(JobProgressEvent {
                            id: job.id.clone(),
                            progress_percent: job.progress_percent,
                            speed: job.speed.clone(),
                            eta: job.eta.clone(),
                            phase: job.phase.clone(),
                        })
                    } else {
                        None
                    }
                } else {
                    None
                }
            };
            if let Some(ev) = progress_event {
                let _ = app.emit("queue:job-progress", &ev);
            }
            return;
        }

        let phase_update = detect_phase(line);
        let final_path = detect_final_filepath(line);

        let progress_event = {
            let mut guard = self.inner.lock().unwrap();
            if let Some(job) = guard.snapshot.jobs.iter_mut().find(|j| j.id == job_id) {
                if job.logs.len() >= MAX_LOG_LINES_PER_JOB {
                    job.logs.remove(0);
                }
                job.logs.push(line.to_string());

                if let Some(p) = phase_update {
                    job.phase = Some(p.to_string());
                }
                if let Some(fp) = final_path {
                    job.final_file_path = Some(fp);
                }

                phase_update.map(|_| JobProgressEvent {
                    id: job.id.clone(),
                    progress_percent: job.progress_percent,
                    speed: job.speed.clone(),
                    eta: job.eta.clone(),
                    phase: job.phase.clone(),
                })
            } else {
                None
            }
        };

        let _ = app.emit(
            "queue:job-log",
            &JobLogEvent {
                id: job_id.to_string(),
                line: line.to_string(),
            },
        );
        if let Some(ev) = progress_event {
            let _ = app.emit("queue:job-progress", &ev);
        }
    }

    fn finish_job(
        &self,
        app: &AppHandle,
        job_id: &str,
        status: JobStatus,
        error_message: Option<String>,
    ) {
        {
            let mut guard = self.inner.lock().unwrap();
            guard.active_job_id = None;
            guard.active_pid = None;
            guard.cancel_requested = false;
            if let Some(job) = guard.snapshot.jobs.iter_mut().find(|j| j.id == job_id) {
                job.status = status;
                job.speed = None;
                job.eta = None;
                if status == JobStatus::Completed {
                    job.progress_percent = 100.0;
                    job.phase = Some("Completed".to_string());
                } else {
                    job.phase = None;
                }
                job.error_message = error_message;
            }
            if status == JobStatus::Completed {
                guard.jobs_completed_in_batch += 1;
            }
        }
        self.persist_and_emit(app);
    }
}

fn reorder_pending_in_vec(jobs: &mut Vec<QueueJob>, source_id: &str, target_id: &str) -> bool {
    let Some(from_idx) = jobs.iter().position(|j| j.id == source_id) else {
        return false;
    };
    let Some(to_idx) = jobs.iter().position(|j| j.id == target_id) else {
        return false;
    };
    if jobs[from_idx].status != JobStatus::Pending || jobs[to_idx].status != JobStatus::Pending {
        return false;
    }
    let item = jobs.remove(from_idx);
    jobs.insert(to_idx, item);
    true
}

#[cfg(unix)]
fn terminate_process_tree(pid: u32) {
    let pgid_arg = format!("-{pid}");
    let _ = std::process::Command::new("kill")
        .args(["-9", &pgid_arg])
        .status();
}

#[cfg(windows)]
fn terminate_process_tree(pid: u32) {
    let _ = std::process::Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/T", "/F"])
        .status();
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn parses_progress_template_lines() {
        let line = "[downshift]  45.2%| 2.34MiB/s|00:12|downloading";
        let parsed = parse_progress_line(line).expect("should parse progress line");
        assert!((parsed.percent - 45.2).abs() < 0.01);
        assert_eq!(parsed.speed.as_deref(), Some("2.34MiB/s"));
        assert_eq!(parsed.eta.as_deref(), Some("00:12"));
        assert_eq!(parsed.status.as_deref(), Some("downloading"));

        let na_line = "[downshift] 100.0%|NA|NA|finished";
        let parsed_na = parse_progress_line(na_line).expect("should parse NA fields");
        assert!((parsed_na.percent - 100.0).abs() < 0.01);
        assert_eq!(parsed_na.speed, None);
        assert_eq!(parsed_na.eta, None);
    }

    #[test]
    fn detects_phases_and_final_filepaths() {
        assert_eq!(detect_phase("[Merger] Merging formats into \"x.mkv\""), Some("Merging"));
        assert_eq!(detect_phase("[EmbedSubtitle] Embedding subtitles in \"x.mkv\""), Some("Embedding subtitles"));
        assert_eq!(
            detect_final_filepath("[Merger] Merging formats into \"/tmp/out/KI Doku.mkv\""),
            Some("/tmp/out/KI Doku.mkv".to_string())
        );
        assert_eq!(
            detect_final_filepath("[ExtractAudio] Destination: /tmp/out/Song.mp3"),
            Some("/tmp/out/Song.mp3".to_string())
        );
    }

    #[test]
    fn resets_running_jobs_to_pending_on_load() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("project-y-queue-test-{nonce}"));
        let file = dir.join("queue.json");

        let job = QueueJob {
            id: "job-1".to_string(),
            created_at: "2026-11-19T12:00:00Z".to_string(),
            url: "https://youtu.be/HciQuGyjL9I".to_string(),
            title: "Test".to_string(),
            thumbnail_url: None,
            output_path: "/tmp/Test".to_string(),
            final_file_path: None,
            config: JobConfig::default(),
            resolved_args: vec![],
            resolved_command: "yt-dlp".to_string(),
            status: JobStatus::Running,
            progress_percent: 42.0,
            speed: Some("1MiB/s".to_string()),
            eta: Some("00:10".to_string()),
            phase: Some("Downloading".to_string()),
            error_message: None,
            logs: vec![],
        };

        save_queue_to_disk(
            &file,
            &QueueSnapshot {
                jobs: vec![job],
                paused: false,
            },
        )
        .unwrap();

        let loaded = load_queue_from_disk(&file);
        assert_eq!(loaded.jobs.len(), 1);
        assert_eq!(loaded.jobs[0].status, JobStatus::Pending);
        assert_eq!(loaded.jobs[0].phase, None);
        assert_eq!(loaded.jobs[0].speed, None);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn queue_starts_paused_by_default() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("project-y-queue-paused-{nonce}"));
        let paths = AppPaths::from_base(dir.clone());
        let mgr = QueueManager::new(paths);
        assert!(mgr.snapshot().paused);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reorders_pending_jobs_by_id() {
        let make_job = |id: &str, status: JobStatus| QueueJob {
            id: id.to_string(),
            created_at: String::new(),
            url: String::new(),
            title: id.to_string(),
            thumbnail_url: None,
            output_path: String::new(),
            final_file_path: None,
            config: JobConfig::default(),
            resolved_args: vec![],
            resolved_command: String::new(),
            status,
            progress_percent: 0.0,
            speed: None,
            eta: None,
            phase: None,
            error_message: None,
            logs: vec![],
        };

        let mut jobs = vec![
            make_job("a", JobStatus::Running),
            make_job("b", JobStatus::Pending),
            make_job("c", JobStatus::Pending),
            make_job("d", JobStatus::Pending),
        ];

        assert!(reorder_pending_in_vec(&mut jobs, "d", "b"));
        let ids: Vec<&str> = jobs.iter().map(|j| j.id.as_str()).collect();
        assert_eq!(ids, vec!["a", "d", "b", "c"]);

        // Cannot drag onto running job
        assert!(!reorder_pending_in_vec(&mut jobs, "c", "a"));
    }

    #[test]
    fn validates_output_dir_paths() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("downshift-dir-val-{nonce}"));
        fs::create_dir_all(&dir).unwrap();
        let file_path = dir.join("not-a-dir.txt");
        fs::write(&file_path, "hello").unwrap();
        let missing_dir = dir.join("does-not-exist");

        let empty_res = validate_output_dir_path("   ");
        assert!(!empty_res.valid);
        assert!(!empty_res.exists);
        assert!(!empty_res.is_dir);
        assert!(empty_res.reason.is_some());

        let missing_res = validate_output_dir_path(missing_dir.to_str().unwrap());
        assert!(!missing_res.valid);
        assert!(!missing_res.exists);
        assert!(!missing_res.is_dir);

        let file_res = validate_output_dir_path(file_path.to_str().unwrap());
        assert!(!file_res.valid);
        assert!(file_res.exists);
        assert!(!file_res.is_dir);

        let valid_res = validate_output_dir_path(dir.to_str().unwrap());
        assert!(valid_res.valid);
        assert!(valid_res.exists);
        assert!(valid_res.is_dir);
        assert!(valid_res.reason.is_none());

        let created = create_output_dir_path(missing_dir.to_str().unwrap()).unwrap();
        assert!(created.valid);
        assert!(created.is_dir);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn enqueue_job_rejects_invalid_output_dir_and_accepts_valid() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let base = std::env::temp_dir().join(format!("downshift-enqueue-dir-{nonce}"));
        let out_dir = base.join("downloads");
        fs::create_dir_all(&out_dir).unwrap();
        let file_path = base.join("file.txt");
        fs::write(&file_path, "x").unwrap();

        let paths = AppPaths::from_base(base.clone());
        let mgr = QueueManager::new(paths);

        let mut cfg = JobConfig::default();
        cfg.url = "https://youtu.be/HciQuGyjL9I".to_string();
        cfg.filename = "Test Video".to_string();

        // Missing directory
        cfg.output_dir = base.join("missing").to_string_lossy().into_owned();
        assert!(mgr
            .enqueue_job_inner("Test".to_string(), None, cfg.clone(), false)
            .is_err());

        // Path pointing to a file
        cfg.output_dir = file_path.to_string_lossy().into_owned();
        assert!(mgr
            .enqueue_job_inner("Test".to_string(), None, cfg.clone(), false)
            .is_err());

        // Valid directory
        cfg.output_dir = out_dir.to_string_lossy().into_owned();
        let job = mgr
            .enqueue_job_inner("Test".to_string(), None, cfg, false)
            .expect("valid output_dir should enqueue");
        assert_eq!(mgr.snapshot().jobs.len(), 1);
        assert_eq!(job.status, JobStatus::Pending);

        let _ = fs::remove_dir_all(&base);
    }
}
