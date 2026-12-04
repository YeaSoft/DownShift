use crate::app_paths::AppPaths;
use crate::settings::{self, AppSettings, BinaryMode};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use tokio::process::Command;

const YT_DLP_RELEASES_API: &str = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BinaryStatus {
    pub available: bool,
    pub path: String,
    pub version: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CombinedBinaryStatuses {
    pub yt_dlp: BinaryStatus,
    pub ffmpeg: BinaryStatus,
}

#[derive(Debug, Clone, Serialize)]
pub struct BinaryCheckProgressEvent {
    pub step: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LatestReleaseInfo {
    pub tag_name: String,
    pub download_url: String,
    pub asset_name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AutoDetectResult {
    pub settings: AppSettings,
    pub statuses: CombinedBinaryStatuses,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    assets: Vec<GitHubAsset>,
}

#[derive(Debug, Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
}

/// Returns the managed filename for `yt-dlp` on the given OS (`std::env::consts::OS`).
pub fn managed_yt_dlp_filename(os: &str) -> &'static str {
    match os {
        "windows" => "yt-dlp.exe",
        "macos" => "yt-dlp_macos",
        _ => "yt-dlp",
    }
}

/// Returns the managed filename for `ffmpeg` on the given OS (`std::env::consts::OS`).
pub fn managed_ffmpeg_filename(os: &str) -> &'static str {
    match os {
        "windows" => "ffmpeg.exe",
        _ => "ffmpeg",
    }
}

/// Returns the expected GitHub release asset name for `yt-dlp` on `(os, arch)`.
pub fn yt_dlp_release_asset_name(os: &str, arch: &str) -> Option<&'static str> {
    match (os, arch) {
        ("macos", _) => Some("yt-dlp_macos"),
        ("windows", "x86_64") => Some("yt-dlp.exe"),
        ("windows", "x86") => Some("yt-dlp_x86.exe"),
        ("linux", "x86_64") => Some("yt-dlp_linux"),
        ("linux", "aarch64") => Some("yt-dlp_linux_aarch64"),
        ("linux", "arm") => Some("yt-dlp_linux_armv7l"),
        _ => None,
    }
}

/// Returns `(archive_url, expected_binary_name)` for downloading a static `ffmpeg` build.
pub fn ffmpeg_download_target(os: &str, arch: &str) -> Option<(&'static str, &'static str)> {
    match (os, arch) {
        ("windows", "x86_64") => Some((
            "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
            "ffmpeg.exe",
        )),
        ("linux", "x86_64") => Some((
            "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz",
            "ffmpeg",
        )),
        ("linux", "aarch64") => Some((
            "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linuxarm64-gpl.tar.xz",
            "ffmpeg",
        )),
        ("macos", "aarch64") => Some((
            "https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/release/ffmpeg.zip",
            "ffmpeg",
        )),
        ("macos", "x86_64") => Some((
            "https://ffmpeg.martin-riedl.de/redirect/latest/macos/amd64/release/ffmpeg.zip",
            "ffmpeg",
        )),
        _ => None,
    }
}

/// Resolves the managed path for `yt-dlp` inside `AppPaths`.
pub fn managed_yt_dlp_path(paths: &AppPaths) -> PathBuf {
    paths.bin_dir.join(managed_yt_dlp_filename(std::env::consts::OS))
}

/// Resolves the managed path for `ffmpeg` inside `AppPaths`.
pub fn managed_ffmpeg_path(paths: &AppPaths) -> PathBuf {
    paths.bin_dir.join(managed_ffmpeg_filename(std::env::consts::OS))
}

/// Resolves which binary path to execute given mode, external path, and managed fallback.
pub fn resolve_binary_path(
    mode: BinaryMode,
    external_path: &str,
    managed_path: &Path,
    default_command_name: &str,
) -> PathBuf {
    match mode {
        BinaryMode::Managed => managed_path.to_path_buf(),
        BinaryMode::External => {
            let trimmed = external_path.trim();
            if trimmed.is_empty() {
                PathBuf::from(default_command_name)
            } else {
                PathBuf::from(trimmed)
            }
        }
    }
}

/// Extracts a concise version string from `yt-dlp --version` or `ffmpeg -version` output.
pub fn parse_version_output(stdout: &str, is_ffmpeg: bool) -> Option<String> {
    let first_line = stdout.lines().next()?.trim();
    if first_line.is_empty() {
        return None;
    }
    if is_ffmpeg {
        // Typical: "ffmpeg version 7.1 Copyright (c) ..."
        let version = first_line
            .strip_prefix("ffmpeg version ")
            .and_then(|rest| rest.split_whitespace().next())
            .unwrap_or(first_line);
        Some(version.to_string())
    } else {
        Some(first_line.to_string())
    }
}

/// Strips AppImage-mounted `$APPDIR` entries from `LD_LIBRARY_PATH`.
/// Returns `None` if no non-AppImage paths remain.
pub fn strip_appdir_from_ld_library_path(ld_library_path: &str, appdir: &str) -> Option<String> {
    let normalized_appdir = appdir.trim_end_matches('/');
    let remaining: Vec<&str> = ld_library_path
        .split(':')
        .map(str::trim)
        .filter(|entry| {
            !entry.is_empty()
                && (normalized_appdir.is_empty() || !entry.starts_with(normalized_appdir))
        })
        .collect();
    if remaining.is_empty() {
        None
    } else {
        Some(remaining.join(":"))
    }
}

/// Applies cross-platform child process hygiene:
/// - UTF-8 Python stdio + null stdin + `CREATE_NO_WINDOW` on Windows
/// - Strips AppImage-injected `LD_LIBRARY_PATH` / `PYTHONHOME` / `PYTHONPATH` / `LD_PRELOAD`
///   so host binaries like `/usr/bin/yt-dlp` (Python) run cleanly on Linux.
pub fn configure_child_command(cmd: &mut Command) {
    cmd.env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .stdin(std::process::Stdio::null());

    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    if std::env::var_os("APPIMAGE").is_some() || std::env::var_os("APPDIR").is_some() {
        cmd.env_remove("PYTHONHOME")
            .env_remove("PYTHONPATH")
            .env_remove("LD_PRELOAD");
        if let (Ok(ld_path), Ok(appdir)) = (
            std::env::var("LD_LIBRARY_PATH"),
            std::env::var("APPDIR"),
        ) {
            match strip_appdir_from_ld_library_path(&ld_path, &appdir) {
                Some(cleaned) => {
                    cmd.env("LD_LIBRARY_PATH", cleaned);
                }
                None => {
                    cmd.env_remove("LD_LIBRARY_PATH");
                }
            }
        } else {
            cmd.env_remove("LD_LIBRARY_PATH");
        }
    }
}

/// Same AppImage env cleanup for `std::process::Command` (e.g., `xdg-open`).
pub fn configure_std_child_command(cmd: &mut std::process::Command) {
    if std::env::var_os("APPIMAGE").is_some() || std::env::var_os("APPDIR").is_some() {
        cmd.env_remove("PYTHONHOME")
            .env_remove("PYTHONPATH")
            .env_remove("LD_PRELOAD");
        if let (Ok(ld_path), Ok(appdir)) = (
            std::env::var("LD_LIBRARY_PATH"),
            std::env::var("APPDIR"),
        ) {
            match strip_appdir_from_ld_library_path(&ld_path, &appdir) {
                Some(cleaned) => {
                    cmd.env("LD_LIBRARY_PATH", cleaned);
                }
                None => {
                    cmd.env_remove("LD_LIBRARY_PATH");
                }
            }
        } else {
            cmd.env_remove("LD_LIBRARY_PATH");
        }
    }
}

/// Runs `<binary> --version` (or `-version` for ffmpeg) asynchronously and returns `BinaryStatus`.
pub async fn check_binary_status(binary_path: &Path, is_ffmpeg: bool) -> BinaryStatus {
    let path_str = binary_path.to_string_lossy().into_owned();
    let flag = if is_ffmpeg { "-version" } else { "--version" };

    let mut cmd = Command::new(binary_path);
    cmd.arg(flag);
    configure_child_command(&mut cmd);

    let output = cmd.output().await;
    match output {
        Ok(out) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let version = parse_version_output(&stdout, is_ffmpeg);
            BinaryStatus {
                available: version.is_some(),
                path: path_str,
                version,
                error: None,
            }
        }
        Ok(out) => {
            let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
            BinaryStatus {
                available: false,
                path: path_str,
                version: None,
                error: Some(if stderr.is_empty() {
                    format!("Exited with status {}", out.status)
                } else {
                    stderr
                }),
            }
        }
        Err(err) => BinaryStatus {
            available: false,
            path: path_str,
            version: None,
            error: Some(err.to_string()),
        },
    }
}

/// Checks both `yt-dlp` and `ffmpeg` according to `AppSettings`.
pub async fn get_combined_statuses(
    paths: &AppPaths,
    settings: &AppSettings,
) -> CombinedBinaryStatuses {
    let yt_dlp_path = resolve_binary_path(
        settings.yt_dlp_mode,
        &settings.yt_dlp_external_path,
        &managed_yt_dlp_path(paths),
        "yt-dlp",
    );
    let ffmpeg_path = resolve_binary_path(
        settings.ffmpeg_mode,
        &settings.ffmpeg_external_path,
        &managed_ffmpeg_path(paths),
        "ffmpeg",
    );

    let (yt_dlp, ffmpeg) = tokio::join!(
        check_binary_status(&yt_dlp_path, false),
        check_binary_status(&ffmpeg_path, true)
    );

    CombinedBinaryStatuses { yt_dlp, ffmpeg }
}

/// Returns OS-specific well-known directories where package managers install CLI tools.
pub fn well_known_search_dirs(
    os: &str,
    home_dir: Option<&Path>,
    local_app_data: Option<&Path>,
    user_profile: Option<&Path>,
) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    match os {
        "macos" => {
            dirs.push(PathBuf::from("/opt/homebrew/bin"));
            dirs.push(PathBuf::from("/usr/local/bin"));
            dirs.push(PathBuf::from("/opt/local/bin"));
            if let Some(home) = home_dir {
                dirs.push(home.join(".local/bin"));
            }
            dirs.push(PathBuf::from("/usr/bin"));
        }
        "linux" => {
            dirs.push(PathBuf::from("/usr/local/bin"));
            dirs.push(PathBuf::from("/usr/bin"));
            if let Some(home) = home_dir {
                dirs.push(home.join(".local/bin"));
            }
            dirs.push(PathBuf::from("/snap/bin"));
            dirs.push(PathBuf::from("/home/linuxbrew/.linuxbrew/bin"));
        }
        "windows" => {
            if let Some(lad) = local_app_data {
                dirs.push(lad.join("Microsoft\\WinGet\\Links"));
            }
            if let Some(up) = user_profile {
                dirs.push(up.join("scoop\\shims"));
            }
            dirs.push(PathBuf::from("C:\\ProgramData\\chocolatey\\bin"));
            dirs.push(PathBuf::from("C:\\ffmpeg\\bin"));
            dirs.push(PathBuf::from("C:\\Program Files\\ffmpeg\\bin"));
        }
        _ => {}
    }
    dirs
}

/// Collects candidate binary paths from `PATH` followed by `extra_dirs`, preserving order.
pub fn collect_candidate_paths(
    binary_filename: &str,
    path_env: Option<&std::ffi::OsStr>,
    extra_dirs: &[PathBuf],
) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    let mut seen_dirs = Vec::new();

    if let Some(raw_path) = path_env {
        for dir in std::env::split_paths(raw_path) {
            if !dir.as_os_str().is_empty() && !seen_dirs.contains(&dir) {
                seen_dirs.push(dir);
            }
        }
    }

    for dir in extra_dirs {
        if !seen_dirs.contains(dir) {
            seen_dirs.push(dir.clone());
        }
    }

    for dir in seen_dirs {
        let candidate = dir.join(binary_filename);
        if candidate.is_file() {
            candidates.push(candidate);
        }
    }

    candidates
}

async fn discover_working_binary(binary_filename: &str, is_ffmpeg: bool) -> Option<PathBuf> {
    let home = dirs::home_dir();
    let local_app_data = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    let user_profile = std::env::var_os("USERPROFILE").map(PathBuf::from);
    let extra_dirs = well_known_search_dirs(
        std::env::consts::OS,
        home.as_deref(),
        local_app_data.as_deref(),
        user_profile.as_deref(),
    );
    let path_env = std::env::var_os("PATH");
    let candidates = collect_candidate_paths(binary_filename, path_env.as_deref(), &extra_dirs);

    for candidate in candidates {
        let status = check_binary_status(&candidate, is_ffmpeg).await;
        if status.available {
            return Some(candidate);
        }
    }
    None
}

fn emit_check_progress(app: Option<&tauri::AppHandle>, step: &str, message: &str) {
    if let Some(app_handle) = app {
        use tauri::Emitter;
        let _ = app_handle.emit(
            "binaries:check-progress",
            BinaryCheckProgressEvent {
                step: step.to_string(),
                message: message.to_string(),
            },
        );
    }
}

/// Auto-discovers `yt-dlp` and `ffmpeg` in `PATH` and well-known OS locations when missing
/// (or when `force` is true), saving any discovered external paths to `settings.json`.
pub async fn auto_detect_binaries(
    paths: &AppPaths,
    force: bool,
) -> Result<AutoDetectResult, String> {
    auto_detect_binaries_with_progress(None, paths, force).await
}

pub async fn auto_detect_binaries_with_progress(
    app: Option<&tauri::AppHandle>,
    paths: &AppPaths,
    force: bool,
) -> Result<AutoDetectResult, String> {
    let mut current = settings::load_settings(&paths.settings_file)?;
    emit_check_progress(app, "checking", "Checking configured yt-dlp and ffmpeg...");
    let initial_statuses = get_combined_statuses(paths, &current).await;
    let mut changed = false;

    let need_yt_dlp = force || !initial_statuses.yt_dlp.available;
    let need_ffmpeg = force || !initial_statuses.ffmpeg.available;

    if need_yt_dlp || need_ffmpeg {
        emit_check_progress(
            app,
            "discovering",
            "Searching PATH and standard locations for binaries...",
        );
        let yt_dlp_bin = if std::env::consts::OS == "windows" {
            "yt-dlp.exe"
        } else {
            "yt-dlp"
        };
        let ffmpeg_bin = managed_ffmpeg_filename(std::env::consts::OS);

        let (found_yt, found_ff) = tokio::join!(
            async {
                if need_yt_dlp {
                    discover_working_binary(yt_dlp_bin, false).await
                } else {
                    None
                }
            },
            async {
                if need_ffmpeg {
                    discover_working_binary(ffmpeg_bin, true).await
                } else {
                    None
                }
            }
        );

        if let Some(found) = found_yt {
            current.yt_dlp_mode = BinaryMode::External;
            current.yt_dlp_external_path = found.to_string_lossy().into_owned();
            changed = true;
        }
        if let Some(found) = found_ff {
            current.ffmpeg_mode = BinaryMode::External;
            current.ffmpeg_external_path = found.to_string_lossy().into_owned();
            changed = true;
        }
    }

    if changed {
        settings::save_settings(&paths.settings_file, &current)?;
        emit_check_progress(app, "verifying", "Verifying discovered binaries...");
    }

    let final_statuses = if changed {
        get_combined_statuses(paths, &current).await
    } else {
        initial_statuses
    };

    Ok(AutoDetectResult {
        settings: current,
        statuses: final_statuses,
    })
}

fn build_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("DownShift/0.4.1")
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

/// Queries the GitHub Releases API for the latest `yt-dlp` release matching this OS/arch.
pub async fn fetch_latest_yt_dlp_release() -> Result<LatestReleaseInfo, String> {
    let asset_name = yt_dlp_release_asset_name(std::env::consts::OS, std::env::consts::ARCH)
        .ok_or_else(|| {
            format!(
                "Unsupported platform for managed yt-dlp: {}/{}",
                std::env::consts::OS,
                std::env::consts::ARCH
            )
        })?;

    let client = build_http_client()?;
    let release: GitHubRelease = client
        .get(YT_DLP_RELEASES_API)
        .send()
        .await
        .map_err(|e| format!("Failed to query yt-dlp releases: {e}"))?
        .error_for_status()
        .map_err(|e| format!("GitHub API error: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Failed to parse release JSON: {e}"))?;

    let asset = release
        .assets
        .into_iter()
        .find(|a| a.name == asset_name)
        .ok_or_else(|| format!("Release {} missing asset '{}'", release.tag_name, asset_name))?;

    Ok(LatestReleaseInfo {
        tag_name: release.tag_name,
        download_url: asset.browser_download_url,
        asset_name: asset.name,
    })
}

/// Downloads the latest managed `yt-dlp` binary into `paths.bin_dir` atomically.
pub async fn download_managed_yt_dlp(paths: &AppPaths) -> Result<BinaryStatus, String> {
    paths
        .ensure_dirs()
        .map_err(|e| format!("Failed to prepare bin directory: {e}"))?;

    let release = fetch_latest_yt_dlp_release().await?;
    let target_path = managed_yt_dlp_path(paths);
    let tmp_path = target_path.with_extension("download.tmp");

    let client = build_http_client()?;
    let response = client
        .get(&release.download_url)
        .send()
        .await
        .map_err(|e| format!("Failed to download yt-dlp: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Download failed: {e}"))?;

    let mut file = tokio::fs::File::create(&tmp_path)
        .await
        .map_err(|e| format!("Failed to create temp file: {e}"))?;
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Error reading download stream: {e}"))?;
        tokio::io::AsyncWriteExt::write_all(&mut file, &bytes)
            .await
            .map_err(|e| format!("Error writing binary: {e}"))?;
    }
    tokio::io::AsyncWriteExt::flush(&mut file)
        .await
        .map_err(|e| format!("Failed to flush binary: {e}"))?;
    drop(file);

    set_executable_permissions(&tmp_path)?;

    if target_path.exists() {
        let _ = fs::remove_file(&target_path);
    }
    fs::rename(&tmp_path, &target_path)
        .map_err(|e| format!("Failed to install yt-dlp binary: {e}"))?;

    Ok(check_binary_status(&target_path, false).await)
}

/// Downloads and extracts a managed `ffmpeg` binary into `paths.bin_dir`.
pub async fn install_managed_ffmpeg(paths: &AppPaths) -> Result<BinaryStatus, String> {
    paths
        .ensure_dirs()
        .map_err(|e| format!("Failed to prepare bin directory: {e}"))?;

    let (url, bin_name) = ffmpeg_download_target(std::env::consts::OS, std::env::consts::ARCH)
        .ok_or_else(|| {
            format!(
                "Unsupported platform for managed ffmpeg: {}/{}",
                std::env::consts::OS,
                std::env::consts::ARCH
            )
        })?;

    let client = build_http_client()?;
    let bytes = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Failed to download ffmpeg: {e}"))?
        .error_for_status()
        .map_err(|e| format!("ffmpeg download failed: {e}"))?
        .bytes()
        .await
        .map_err(|e| format!("Failed to read ffmpeg archive: {e}"))?;

    let target_path = managed_ffmpeg_path(paths);
    let tmp_path = target_path.with_extension("download.tmp");
    let url_owned = url.to_string();
    let bin_name_owned = bin_name.to_string();
    let tmp_clone = tmp_path.clone();

    tokio::task::spawn_blocking(move || {
        extract_ffmpeg_archive(&bytes, &url_owned, &bin_name_owned, &tmp_clone)
    })
    .await
    .map_err(|e| format!("Extraction task failed: {e}"))??;

    set_executable_permissions(&tmp_path)?;

    if target_path.exists() {
        let _ = fs::remove_file(&target_path);
    }
    fs::rename(&tmp_path, &target_path)
        .map_err(|e| format!("Failed to install ffmpeg binary: {e}"))?;

    Ok(check_binary_status(&target_path, true).await)
}

fn extract_ffmpeg_archive(
    archive_bytes: &[u8],
    url: &str,
    binary_filename: &str,
    dest: &Path,
) -> Result<(), String> {
    if url.ends_with(".tar.xz") {
        let decoder = xz2::read::XzDecoder::new(Cursor::new(archive_bytes));
        let mut archive = tar::Archive::new(decoder);
        let entries = archive
            .entries()
            .map_err(|e| format!("Failed to read tar.xz archive: {e}"))?;
        for entry_res in entries {
            let mut entry = entry_res.map_err(|e| format!("Corrupt tar entry: {e}"))?;
            let path = entry
                .path()
                .map_err(|e| format!("Invalid tar path: {e}"))?
                .into_owned();
            if path.file_name().and_then(|n| n.to_str()) == Some(binary_filename) {
                let mut out = fs::File::create(dest)
                    .map_err(|e| format!("Failed to create ffmpeg output: {e}"))?;
                std::io::copy(&mut entry, &mut out)
                    .map_err(|e| format!("Failed to extract ffmpeg: {e}"))?;
                return Ok(());
            }
        }
        Err(format!("'{binary_filename}' not found in tar.xz archive"))
    } else {
        let mut archive = zip::ZipArchive::new(Cursor::new(archive_bytes))
            .map_err(|e| format!("Failed to open zip archive: {e}"))?;
        for i in 0..archive.len() {
            let mut file = archive
                .by_index(i)
                .map_err(|e| format!("Failed to read zip entry: {e}"))?;
            let name = file.name().to_string();
            let matches_name = Path::new(&name)
                .file_name()
                .and_then(|n| n.to_str())
                == Some(binary_filename);
            if matches_name && !file.is_dir() {
                let mut buf = Vec::new();
                file.read_to_end(&mut buf)
                    .map_err(|e| format!("Failed to read zip entry bytes: {e}"))?;
                fs::write(dest, &buf)
                    .map_err(|e| format!("Failed to write extracted ffmpeg: {e}"))?;
                return Ok(());
            }
        }
        Err(format!("'{binary_filename}' not found in zip archive"))
    }
}

#[cfg(unix)]
fn set_executable_permissions(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let mut perms = fs::metadata(path)
        .map_err(|e| format!("Failed to stat binary: {e}"))?
        .permissions();
    perms.set_mode(0o755);
    fs::set_permissions(path, perms).map_err(|e| format!("Failed to chmod +x binary: {e}"))
}

#[cfg(not(unix))]
fn set_executable_permissions(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_platform_filenames() {
        assert_eq!(managed_yt_dlp_filename("macos"), "yt-dlp_macos");
        assert_eq!(managed_yt_dlp_filename("windows"), "yt-dlp.exe");
        assert_eq!(managed_yt_dlp_filename("linux"), "yt-dlp");

        assert_eq!(managed_ffmpeg_filename("windows"), "ffmpeg.exe");
        assert_eq!(managed_ffmpeg_filename("macos"), "ffmpeg");
        assert_eq!(managed_ffmpeg_filename("linux"), "ffmpeg");
    }

    #[test]
    fn selects_yt_dlp_release_assets() {
        assert_eq!(
            yt_dlp_release_asset_name("macos", "aarch64"),
            Some("yt-dlp_macos")
        );
        assert_eq!(
            yt_dlp_release_asset_name("windows", "x86_64"),
            Some("yt-dlp.exe")
        );
        assert_eq!(
            yt_dlp_release_asset_name("linux", "x86_64"),
            Some("yt-dlp_linux")
        );
        assert_eq!(
            yt_dlp_release_asset_name("linux", "aarch64"),
            Some("yt-dlp_linux_aarch64")
        );
        assert!(ffmpeg_download_target("macos", "aarch64").is_some());
        assert!(ffmpeg_download_target("macos", "x86_64").is_some());
    }

    #[test]
    fn resolves_managed_vs_external_paths() {
        let managed = PathBuf::from("/app/bin/yt-dlp_macos");
        assert_eq!(
            resolve_binary_path(BinaryMode::Managed, "/usr/bin/yt-dlp", &managed, "yt-dlp"),
            managed
        );
        assert_eq!(
            resolve_binary_path(
                BinaryMode::External,
                " /opt/homebrew/bin/yt-dlp ",
                &managed,
                "yt-dlp"
            ),
            PathBuf::from("/opt/homebrew/bin/yt-dlp")
        );
        assert_eq!(
            resolve_binary_path(BinaryMode::External, "   ", &managed, "yt-dlp"),
            PathBuf::from("yt-dlp")
        );
    }

    #[test]
    fn parses_version_outputs() {
        assert_eq!(
            parse_version_output("2025.01.15\n", false),
            Some("2025.01.15".to_string())
        );
        assert_eq!(
            parse_version_output(
                "ffmpeg version 7.1 Copyright (c) 2000-2024 the FFmpeg developers\nbuilt with...",
                true
            ),
            Some("7.1".to_string())
        );
        assert_eq!(parse_version_output("   \n", false), None);
    }

    #[test]
    fn well_known_dirs_include_expected_platform_paths() {
        let home = PathBuf::from("/Users/test");
        let mac = well_known_search_dirs("macos", Some(&home), None, None);
        assert!(mac.contains(&PathBuf::from("/opt/homebrew/bin")));
        assert!(mac.contains(&PathBuf::from("/usr/local/bin")));
        assert!(mac.contains(&PathBuf::from("/Users/test/.local/bin")));

        let linux = well_known_search_dirs("linux", Some(&home), None, None);
        assert!(linux.contains(&PathBuf::from("/usr/local/bin")));
        assert!(linux.contains(&PathBuf::from("/snap/bin")));

        let lad = PathBuf::from("C:\\Users\\test\\AppData\\Local");
        let up = PathBuf::from("C:\\Users\\test");
        let win = well_known_search_dirs("windows", None, Some(&lad), Some(&up));
        assert!(win.contains(&PathBuf::from("C:\\ProgramData\\chocolatey\\bin")));
    }

    #[test]
    fn collect_candidate_paths_finds_existing_files_in_priority_order() {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("downshift-discover-{nonce}"));
        let path_dir = root.join("in_path");
        let brew_dir = root.join("in_brew");
        fs::create_dir_all(&path_dir).unwrap();
        fs::create_dir_all(&brew_dir).unwrap();

        let f1 = path_dir.join("yt-dlp");
        let f2 = brew_dir.join("yt-dlp");
        fs::write(&f1, "stub").unwrap();
        fs::write(&f2, "stub").unwrap();

        let found = collect_candidate_paths("yt-dlp", Some(path_dir.as_os_str()), &[brew_dir]);
        assert_eq!(found, vec![f1, f2]);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn strips_appimage_appdir_from_ld_library_path() {
        let cleaned = strip_appdir_from_ld_library_path(
            "/tmp/.mount_DownSh123/usr/lib:/tmp/.mount_DownSh123/lib:/usr/local/lib",
            "/tmp/.mount_DownSh123",
        );
        assert_eq!(cleaned.as_deref(), Some("/usr/local/lib"));

        let empty = strip_appdir_from_ld_library_path(
            "/tmp/.mount_DownSh123/usr/lib:/tmp/.mount_DownSh123/lib",
            "/tmp/.mount_DownSh123/",
        );
        assert_eq!(empty, None);
    }
}
