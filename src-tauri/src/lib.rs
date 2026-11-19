pub mod analyzer;
pub mod app_paths;
pub mod binary_manager;
pub mod command_builder;
pub mod commands;
pub mod settings;

use app_paths::AppPaths;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let paths = AppPaths::from_base(data_dir);
            paths
                .ensure_dirs()
                .expect("failed to initialize app data directories");
            app.manage(paths);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::get_binary_statuses,
            commands::verify_external_binary,
            commands::check_yt_dlp_latest,
            commands::update_managed_yt_dlp,
            commands::install_managed_ffmpeg,
            commands::analyze_url,
            commands::preview_command,
            commands::read_clipboard_text,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
