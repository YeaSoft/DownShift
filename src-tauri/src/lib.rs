pub mod analyzer;
pub mod app_paths;
pub mod binary_manager;
pub mod command_builder;
pub mod commands;
pub mod preset_store;
pub mod queue_manager;
pub mod settings;

use app_paths::AppPaths;
use queue_manager::QueueManager;
use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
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
            let _ = preset_store::ensure_system_presets(&paths);

            let queue_manager = QueueManager::new(paths.clone());
            queue_manager.spawn_worker(app.handle().clone());

            app.manage(paths);
            app.manage(queue_manager);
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
            commands::get_queue_snapshot,
            commands::enqueue_job,
            commands::start_queue,
            commands::pause_queue,
            commands::stop_current_job,
            commands::move_queue_job,
            commands::reorder_queue_job,
            commands::remove_queue_job,
            commands::retry_queue_job,
            commands::clear_completed_jobs,
            commands::clear_all_jobs,
            commands::edit_queue_job,
            commands::open_queue_window,
            commands::reveal_in_file_manager,
            commands::list_presets,
            commands::save_user_preset,
            commands::delete_user_preset,
            commands::export_user_presets,
            commands::import_user_presets,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(queue) = app_handle.try_state::<QueueManager>() {
                queue.shutdown();
            }
        }
    });
}
