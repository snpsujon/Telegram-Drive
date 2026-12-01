mod commands;

#[cfg(desktop)]
use commands::sync::SyncWatcherState;

#[cfg(target_os = "android")]
fn init_push_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("push")
        .setup(|_app, api| {
            api.register_android_plugin("com.telegramdrive.app", "PushPlugin")?;
            Ok(())
        })
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|_app, _argv, _cwd| {
            // Deep-link URLs are forwarded to the running instance by single-instance + deep-link.
        }));
    }

    builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build());

    #[cfg(target_os = "android")]
    {
        builder = builder.plugin(init_push_plugin());
    }

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .manage(SyncWatcherState::default());
    }

    builder
        .setup(|app| {
            #[cfg(any(windows, target_os = "linux"))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = app.deep_link().register_all();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::download::cmd_pick_save_path,
            commands::download::cmd_resolve_download_path,
            commands::download::download_to_path,
            commands::upload::cmd_pick_open_paths,
            commands::upload::resolve_drop_paths,
            commands::upload::upload_file_to_api,
            #[cfg(desktop)]
            commands::sync::cmd_pick_sync_folder,
            #[cfg(desktop)]
            commands::sync::sync_watcher_start,
            #[cfg(desktop)]
            commands::sync::sync_watcher_stop,
            #[cfg(desktop)]
            commands::sync::sync_scan_folder,
            #[cfg(desktop)]
            commands::sync::sync_folder_exists,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            #[cfg(target_os = "android")]
            if let tauri::RunEvent::Opened { urls } = event {
                use tauri::Emitter;
                const OAUTH_PREFIX: &str = "tgdrive://auth/oauth-complete";
                let share_urls: Vec<String> = urls
                    .iter()
                    .map(|u| u.to_string())
                    .filter(|u| !u.starts_with(OAUTH_PREFIX))
                    .collect();
                if !share_urls.is_empty() {
                    let _ = app.emit("share-opened", share_urls);
                }
            }
        });
}
