use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};
use tauri_plugin_dialog::DialogExt;

use super::upload::{entries_from_paths, PickedFileEntry};

pub struct SyncWatcherState {
    watcher: Mutex<Option<RecommendedWatcher>>,
    root: Mutex<Option<PathBuf>>,
}

impl Default for SyncWatcherState {
    fn default() -> Self {
        Self {
            watcher: Mutex::new(None),
            root: Mutex::new(None),
        }
    }
}

fn stored_name_from_rel(rel: &str) -> String {
    if rel.contains('/') {
        rel.replace('/', "__")
    } else {
        rel.to_string()
    }
}

fn should_skip_name(name: &str) -> bool {
    if name.starts_with('.') {
        return true;
    }
    let lower = name.to_lowercase();
    const SKIP: &[&str] = &[
        "thumbs.db",
        "desktop.ini",
        ".ds_store",
        "~",
    ];
    if SKIP.contains(&lower.as_str()) {
        return true;
    }
    if lower.ends_with(".tmp")
        || lower.ends_with(".temp")
        || lower.ends_with(".crdownload")
        || lower.ends_with(".part")
        || lower.ends_with(".swp")
        || lower.ends_with("~")
    {
        return true;
    }
    false
}

fn entry_for_file(root: &Path, path: &Path) -> Option<PickedFileEntry> {
    if !path.is_file() {
        return None;
    }
    let name = path.file_name()?.to_str()?;
    if should_skip_name(name) {
        return None;
    }
    let meta = std::fs::metadata(path).ok()?;
    let rel = path
        .strip_prefix(root)
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| name.to_string());
    if rel.split('/').any(|seg| should_skip_name(seg)) {
        return None;
    }
    Some(PickedFileEntry {
        path: path.to_string_lossy().to_string(),
        stored_name: stored_name_from_rel(&rel),
        name: rel,
        size: meta.len(),
    })
}

fn emit_file(app: &AppHandle, root: &Path, path: &Path) {
    if let Some(entry) = entry_for_file(root, path) {
        let _ = app.emit("sync-folder-file", entry);
    }
}

fn handle_event(app: &AppHandle, root: &Path, event: Event) {
    match event.kind {
        EventKind::Create(_) | EventKind::Modify(_) => {
            for path in event.paths {
                if path.is_file() {
                    emit_file(app, root, &path);
                }
            }
        }
        _ => {}
    }
}

#[tauri::command]
pub async fn cmd_pick_sync_folder(app: AppHandle) -> Result<Option<String>, String> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let folder = app2.dialog().file().blocking_pick_folder();
        Ok(folder.map(|p| p.to_string()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn sync_watcher_stop(state: tauri::State<'_, SyncWatcherState>) -> Result<(), String> {
    *state.watcher.lock().map_err(|e| e.to_string())? = None;
    *state.root.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

#[tauri::command]
pub async fn sync_watcher_start(
    app: AppHandle,
    folder_path: String,
    state: tauri::State<'_, SyncWatcherState>,
) -> Result<(), String> {
    sync_watcher_stop(state.clone())?;

    let root = PathBuf::from(&folder_path);
    if !root.is_dir() {
        return Err("Sync folder does not exist or is not a directory".to_string());
    }

    let app_watch = app.clone();
    let root_watch = root.clone();
    let mut watcher = RecommendedWatcher::new(
        move |res: Result<Event, notify::Error>| {
            if let Ok(event) = res {
                handle_event(&app_watch, &root_watch, event);
            }
        },
        notify::Config::default().with_poll_interval(Duration::from_secs(2)),
    )
    .map_err(|e| e.to_string())?;

    watcher
        .watch(&root, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    *state.root.lock().map_err(|e| e.to_string())? = Some(root.clone());
    *state.watcher.lock().map_err(|e| e.to_string())? = Some(watcher);

    Ok(())
}

#[tauri::command]
pub fn sync_scan_folder(folder_path: String) -> Result<Vec<PickedFileEntry>, String> {
    let root = PathBuf::from(&folder_path);
    if !root.is_dir() {
        return Err("Sync folder does not exist".to_string());
    }
    entries_from_paths(vec![root])
}

#[tauri::command]
pub fn sync_folder_exists(folder_path: String) -> Result<bool, String> {
    Ok(PathBuf::from(folder_path).is_dir())
}
