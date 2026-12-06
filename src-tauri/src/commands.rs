use crate::analyzer::{self, AnalyzeOptions, AnalyzeState, MediaInfo};
use crate::app_paths::AppPaths;
use crate::binary_manager::{
    self, AutoDetectResult, BinaryStatus, CombinedBinaryStatuses, LatestReleaseInfo,
};
use crate::command_builder::{self, JobConfig};
use crate::preset_store::{self, Preset, PresetConfig, StreamRules};
use crate::queue_manager::{
    self, OutputDirValidation, QueueJob, QueueManager, QueueSnapshot,
};
use crate::settings::{self, AppSettings};
use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

#[derive(Debug, Clone, Serialize)]
pub struct CommandPreview {
    pub args: Vec<String>,
    pub formatted: String,
}

#[tauri::command]
pub fn get_settings(paths: State<'_, AppPaths>) -> Result<AppSettings, String> {
    settings::load_settings(&paths.settings_file)
}

#[tauri::command]
pub fn save_settings(
    paths: State<'_, AppPaths>,
    new_settings: AppSettings,
) -> Result<AppSettings, String> {
    settings::save_settings(&paths.settings_file, &new_settings)?;
    Ok(new_settings)
}

#[tauri::command]
pub fn set_last_preset_id(
    paths: State<'_, AppPaths>,
    preset_id: Option<String>,
) -> Result<(), String> {
    let mut current = settings::load_settings(&paths.settings_file)?;
    current.last_preset_id = preset_id;
    settings::save_settings(&paths.settings_file, &current)
}

#[tauri::command]
pub async fn get_binary_statuses(
    paths: State<'_, AppPaths>,
) -> Result<CombinedBinaryStatuses, String> {
    let current_settings = settings::load_settings(&paths.settings_file)?;
    Ok(binary_manager::get_combined_statuses(&paths, &current_settings).await)
}

#[tauri::command]
pub async fn auto_detect_binaries(
    app: AppHandle,
    paths: State<'_, AppPaths>,
    force: bool,
) -> Result<AutoDetectResult, String> {
    binary_manager::auto_detect_binaries_with_progress(Some(&app), &paths, force).await
}

#[tauri::command]
pub async fn verify_external_binary(path: String, is_ffmpeg: bool) -> Result<BinaryStatus, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Please enter a binary path to verify.".to_string());
    }
    Ok(binary_manager::check_binary_status(&PathBuf::from(trimmed), is_ffmpeg).await)
}

#[tauri::command]
pub async fn check_yt_dlp_latest() -> Result<LatestReleaseInfo, String> {
    binary_manager::fetch_latest_yt_dlp_release().await
}

#[tauri::command]
pub async fn update_managed_yt_dlp(paths: State<'_, AppPaths>) -> Result<BinaryStatus, String> {
    binary_manager::download_managed_yt_dlp(&paths).await
}

#[tauri::command]
pub async fn install_managed_ffmpeg(paths: State<'_, AppPaths>) -> Result<BinaryStatus, String> {
    binary_manager::install_managed_ffmpeg(&paths).await
}

#[tauri::command]
pub async fn analyze_url(
    paths: State<'_, AppPaths>,
    analyze_state: State<'_, AnalyzeState>,
    url: String,
    options: Option<AnalyzeOptions>,
) -> Result<MediaInfo, String> {
    analyzer::analyze_url_cancelable(&paths, &url, options, Some(&analyze_state)).await
}

#[tauri::command]
pub fn cancel_analyze(analyze_state: State<'_, AnalyzeState>) {
    analyze_state.cancel();
}

#[tauri::command]
pub fn preview_command(config: JobConfig) -> Result<CommandPreview, String> {
    let args = command_builder::build_yt_dlp_args_checked(&config)?;
    let formatted = command_builder::format_shell_command(&args);
    Ok(CommandPreview { args, formatted })
}

#[tauri::command]
pub fn read_clipboard_text(app: tauri::AppHandle) -> Result<String, String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    app.clipboard()
        .read_text()
        .map_err(|e| format!("Failed to read clipboard: {e}"))
}

#[tauri::command]
pub fn get_queue_snapshot(queue: State<'_, QueueManager>) -> QueueSnapshot {
    queue.snapshot()
}

#[tauri::command]
pub fn validate_output_dir(path: String) -> OutputDirValidation {
    queue_manager::validate_output_dir_path(&path)
}

#[tauri::command]
pub fn create_output_dir(path: String) -> Result<OutputDirValidation, String> {
    queue_manager::create_output_dir_path(&path)
}

#[tauri::command]
pub fn enqueue_job(
    app: AppHandle,
    queue: State<'_, QueueManager>,
    title: String,
    thumbnail_url: Option<String>,
    config: JobConfig,
    start_immediately: bool,
) -> Result<QueueJob, String> {
    queue.enqueue_job(&app, title, thumbnail_url, config, start_immediately)
}

#[tauri::command]
pub fn start_queue(app: AppHandle, queue: State<'_, QueueManager>) {
    queue.start_queue(&app);
}

#[tauri::command]
pub fn pause_queue(app: AppHandle, queue: State<'_, QueueManager>) {
    queue.pause_queue(&app);
}

#[tauri::command]
pub fn stop_current_job(queue: State<'_, QueueManager>) {
    queue.stop_current_job();
}

#[tauri::command]
pub fn move_queue_job(app: AppHandle, queue: State<'_, QueueManager>, id: String, direction: i32) {
    queue.move_job(&app, &id, direction);
}

#[tauri::command]
pub fn reorder_queue_job(
    app: AppHandle,
    queue: State<'_, QueueManager>,
    source_id: String,
    target_id: String,
) {
    queue.reorder_job(&app, &source_id, &target_id);
}

#[tauri::command]
pub fn remove_queue_job(app: AppHandle, queue: State<'_, QueueManager>, id: String) {
    queue.remove_job(&app, &id);
}

#[tauri::command]
pub fn retry_queue_job(app: AppHandle, queue: State<'_, QueueManager>, id: String) {
    queue.retry_job(&app, &id);
}

#[tauri::command]
pub fn clear_completed_jobs(app: AppHandle, queue: State<'_, QueueManager>) {
    queue.clear_completed(&app);
}

#[tauri::command]
pub fn clear_all_jobs(app: AppHandle, queue: State<'_, QueueManager>) {
    queue.clear_all(&app);
}

#[tauri::command]
pub fn edit_queue_job(
    app: AppHandle,
    queue: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.edit_job(&app, &id)
}

#[tauri::command]
pub async fn open_queue_window(
    app: AppHandle,
    paths: State<'_, AppPaths>,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("queue") {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    // Use async command + clean path (no #hash) so Windows WebView2 does not deadlock
    // on the main STA thread during window creation.
    let saved_geom = settings::load_settings(&paths.settings_file)
        .ok()
        .and_then(|cfg| cfg.queue_window_geometry)
        .filter(|g| g.width >= 480 && g.height >= 360);

    let mut builder = WebviewWindowBuilder::new(&app, "queue", WebviewUrl::App("index.html".into()))
        .title("DownShift — Queue")
        .min_inner_size(720.0, 480.0)
        .resizable(true);

    if let Some(icon) = app.default_window_icon() {
        builder = builder
            .icon(icon.clone())
            .map_err(|e| format!("Failed to set queue window icon: {e}"))?;
    }

    if let Some(geom) = saved_geom {
        builder = builder
            .inner_size(geom.width as f64, geom.height as f64)
            .position(geom.x as f64, geom.y as f64);
    } else {
        builder = builder.inner_size(940.0, 620.0);
    }

    let win = builder
        .build()
        .map_err(|e| format!("Failed to open queue window: {e}"))?;

    if let Some(geom) = saved_geom {
        let _ = win.set_size(tauri::LogicalSize::new(geom.width as f64, geom.height as f64));
        let _ = win.set_position(tauri::LogicalPosition::new(geom.x as f64, geom.y as f64));
    }

    Ok(())
}

#[tauri::command]
pub fn open_file_with_default_app(path: String) -> Result<(), String> {
    let target = PathBuf::from(path.trim());
    if !target.exists() {
        return Err(format!("File not found: {}", target.display()));
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("cmd")
            .args(["/C", "start", ""])
            .arg(&target)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let mut cmd = std::process::Command::new("xdg-open");
        cmd.arg(&target);
        binary_manager::configure_std_child_command(&mut cmd);
        cmd.spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }

    Ok(())
}

#[tauri::command]
pub fn reveal_in_file_manager(path: String) -> Result<(), String> {
    let target = PathBuf::from(path.trim());
    let fallback_dir = target
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| target.clone());

    #[cfg(target_os = "macos")]
    {
        let mut cmd = std::process::Command::new("open");
        if target.exists() {
            cmd.arg("-R").arg(&target);
        } else {
            cmd.arg(&fallback_dir);
        }
        cmd.spawn()
            .map_err(|e| format!("Failed to open Finder: {e}"))?;
    }

    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("explorer");
        if target.exists() {
            cmd.arg(format!("/select,{}", target.display()));
        } else {
            cmd.arg(&fallback_dir);
        }
        cmd.spawn()
            .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let mut cmd = std::process::Command::new("xdg-open");
        cmd.arg(&fallback_dir);
        binary_manager::configure_std_child_command(&mut cmd);
        cmd.spawn()
            .map_err(|e| format!("Failed to open file manager: {e}"))?;
    }

    Ok(())
}

#[tauri::command]
pub fn list_presets(paths: State<'_, AppPaths>) -> Result<Vec<Preset>, String> {
    preset_store::list_presets(&paths)
}

#[tauri::command]
pub fn save_user_preset(
    paths: State<'_, AppPaths>,
    name: String,
    category: Option<String>,
    config: PresetConfig,
    stream_rules: Option<StreamRules>,
    existing_id: Option<String>,
) -> Result<Preset, String> {
    preset_store::save_user_preset(&paths, name, category, config, stream_rules, existing_id)
}

#[tauri::command]
pub fn delete_user_preset(paths: State<'_, AppPaths>, id: String) -> Result<(), String> {
    preset_store::delete_user_preset(&paths, &id)
}

#[tauri::command]
pub fn export_user_presets(paths: State<'_, AppPaths>, export_path: String) -> Result<usize, String> {
    preset_store::export_user_presets(&paths, &PathBuf::from(export_path.trim()))
}

#[tauri::command]
pub fn import_user_presets(
    paths: State<'_, AppPaths>,
    import_path: String,
) -> Result<Vec<Preset>, String> {
    preset_store::import_user_presets(&paths, &PathBuf::from(import_path.trim()))
}
