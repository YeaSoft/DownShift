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
use tauri::{Manager, RunEvent, WindowEvent};

fn save_queue_geometry(app_handle: &tauri::AppHandle) {
    if let (Some(win), Some(paths)) = (
        app_handle.get_webview_window("queue"),
        app_handle.try_state::<AppPaths>(),
    ) {
        if let (Ok(pos), Ok(size), Ok(scale)) = (
            win.outer_position(),
            win.inner_size(),
            win.scale_factor(),
        ) {
            if size.width > 0 && size.height > 0 {
                if let Ok(mut cfg) = settings::load_settings(&paths.settings_file) {
                    cfg.queue_window_geometry = Some(settings::WindowGeometry {
                        x: (pos.x as f64 / scale).round() as i32,
                        y: (pos.y as f64 / scale).round() as i32,
                        width: (size.width as f64 / scale).round() as u32,
                        height: (size.height as f64 / scale).round() as u32,
                    });
                    let _ = settings::save_settings(&paths.settings_file, &cfg);
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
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

            if let Ok(cfg) = settings::load_settings(&paths.settings_file) {
                if cfg.notify_on_queue_complete {
                    use tauri_plugin_notification::NotificationExt;
                    let _ = app.notification().request_permission();
                }
            }

            app.manage(paths);
            app.manage(queue_manager);
            app.manage(analyzer::AnalyzeState::default());

            #[cfg(target_os = "macos")]
            {
                use tauri::menu::{AboutMetadata, MenuBuilder, PredefinedMenuItem, SubmenuBuilder};
                let about = AboutMetadata {
                    name: Some("DownShift".to_string()),
                    version: Some(app.package_info().version.to_string()),
                    copyright: Some("Copyright © 2026 YeaSoft Int'l - Leo Moll".to_string()),
                    ..Default::default()
                };
                let app_menu = SubmenuBuilder::new(app, "DownShift")
                    .item(&PredefinedMenuItem::about(app, Some("About DownShift"), Some(about))?)
                    .separator()
                    .services()
                    .separator()
                    .hide()
                    .hide_others()
                    .show_all()
                    .separator()
                    .quit()
                    .build()?;
                let edit_menu = SubmenuBuilder::new(app, "Edit")
                    .undo()
                    .redo()
                    .separator()
                    .cut()
                    .copy()
                    .paste()
                    .select_all()
                    .build()?;
                let window_menu = SubmenuBuilder::new(app, "Window")
                    .minimize()
                    .close_window()
                    .build()?;
                let menu = MenuBuilder::new(app)
                    .item(&app_menu)
                    .item(&edit_menu)
                    .item(&window_menu)
                    .build()?;
                app.set_menu(menu)?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::set_last_preset_id,
            commands::get_binary_statuses,
            commands::auto_detect_binaries,
            commands::verify_external_binary,
            commands::check_yt_dlp_latest,
            commands::update_managed_yt_dlp,
            commands::install_managed_ffmpeg,
            commands::analyze_url,
            commands::cancel_analyze,
            commands::preview_command,
            commands::read_clipboard_text,
            commands::get_queue_snapshot,
            commands::validate_output_dir,
            commands::create_output_dir,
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
            commands::open_file_with_default_app,
            commands::reveal_in_file_manager,
            commands::list_presets,
            commands::save_user_preset,
            commands::delete_user_preset,
            commands::export_user_presets,
            commands::import_user_presets,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| match event {
        RunEvent::WindowEvent {
            label,
            event: WindowEvent::CloseRequested { .. },
            ..
        } if label == "queue" => {
            save_queue_geometry(app_handle);
        }
        RunEvent::WindowEvent {
            label,
            event: WindowEvent::CloseRequested { .. },
            ..
        } if label == "main" => {
            save_queue_geometry(app_handle);
            if let Some(queue) = app_handle.try_state::<QueueManager>() {
                queue.shutdown();
            }
            app_handle.exit(0);
        }
        RunEvent::Exit => {
            save_queue_geometry(app_handle);
            if let Some(queue) = app_handle.try_state::<QueueManager>() {
                queue.shutdown();
            }
        }
        _ => {}
    });
}
