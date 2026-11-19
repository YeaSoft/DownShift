use crate::app_paths::AppPaths;
use crate::binary_manager::{
    self, BinaryStatus, CombinedBinaryStatuses, LatestReleaseInfo,
};
use crate::settings::{self, AppSettings};
use std::path::PathBuf;
use tauri::State;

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
pub async fn get_binary_statuses(
    paths: State<'_, AppPaths>,
) -> Result<CombinedBinaryStatuses, String> {
    let current_settings = settings::load_settings(&paths.settings_file)?;
    Ok(binary_manager::get_combined_statuses(&paths, &current_settings).await)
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
