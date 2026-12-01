use std::path::{Path, PathBuf};



use reqwest::multipart;

use tauri::AppHandle;

use tauri_plugin_dialog::{DialogExt, FilePath};

use tokio::fs::File;



#[derive(Clone, serde::Serialize)]

pub struct PickedFileEntry {

    pub path: String,

    pub name: String,

    pub stored_name: String,

    pub size: u64,

}



fn stored_name_from_rel(rel: &str) -> String {

    if rel.contains('/') {

        rel.replace('/', "__")

    } else {

        rel.to_string()

    }

}



pub fn dialog_path_to_path_buf(path: FilePath) -> Result<PathBuf, String> {

    path.into_path()

        .map_err(|_| "Invalid file path from dialog".to_string())

}



pub fn dialog_paths_to_path_bufs(paths: Vec<FilePath>) -> Result<Vec<PathBuf>, String> {

    paths.into_iter().map(dialog_path_to_path_buf).collect()

}



fn walk_dir_files(root: &Path) -> Result<Vec<PickedFileEntry>, String> {

    let mut out = Vec::new();

    let mut stack = vec![root.to_path_buf()];



    while let Some(dir) = stack.pop() {

        for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {

            let entry = entry.map_err(|e| e.to_string())?;

            let path = entry.path();

            if path.is_dir() {

                if path

                    .file_name()

                    .and_then(|n| n.to_str())

                    .map(|n| n.starts_with('.'))

                    .unwrap_or(false)

                {

                    continue;

                }

                stack.push(path);

            } else if path.is_file() {

                let name = path

                    .file_name()

                    .and_then(|n| n.to_str())

                    .unwrap_or("file")

                    .to_string();

                if name.starts_with('.') {

                    continue;

                }

                let meta = entry.metadata().map_err(|e| e.to_string())?;

                let rel = path

                    .strip_prefix(root)

                    .map(|p| p.to_string_lossy().replace('\\', "/"))

                    .unwrap_or_else(|_| name.clone());

                out.push(PickedFileEntry {

                    path: path.to_string_lossy().to_string(),

                    stored_name: stored_name_from_rel(&rel),

                    name: rel,

                    size: meta.len(),

                });

            }

        }

    }



    Ok(out)

}



pub fn entries_from_paths(paths: Vec<PathBuf>) -> Result<Vec<PickedFileEntry>, String> {

    let mut out = Vec::new();

    for path in paths {

        if path.is_dir() {

            out.extend(walk_dir_files(&path)?);

            continue;

        }

        if !path.is_file() {

            continue;

        }

        let name = path

            .file_name()

            .and_then(|n| n.to_str())

            .unwrap_or("file")

            .to_string();

        if name.starts_with('.') {

            continue;

        }

        let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;

        out.push(PickedFileEntry {

            path: path.to_string_lossy().to_string(),

            stored_name: name.clone(),

            name,

            size: meta.len(),

        });

    }

    Ok(out)

}



#[tauri::command]

pub fn resolve_drop_paths(paths: Vec<String>) -> Result<Vec<PickedFileEntry>, String> {

    let path_bufs: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();

    entries_from_paths(path_bufs)

}



#[tauri::command]

pub async fn cmd_pick_open_paths(

    app: AppHandle,

    directory: bool,

) -> Result<Vec<PickedFileEntry>, String> {

    let app2 = app.clone();

    let paths = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<PathBuf>, String> {

        if directory {
            #[cfg(desktop)]
            {
                let folder = app2.dialog().file().blocking_pick_folder();
                match folder {
                    Some(p) => return Ok(vec![dialog_path_to_path_buf(p)?]),
                    None => return Ok(vec![]),
                }
            }
            #[cfg(not(desktop))]
            {
                return Err("Folder picker is not available on mobile".into());
            }
        } else {

            let files = app2.dialog().file().blocking_pick_files();

            match files {

                Some(list) => dialog_paths_to_path_bufs(list),

                None => Ok(vec![]),

            }

        }

    })

    .await

    .map_err(|e| e.to_string())??;



    entries_from_paths(paths)

}



#[tauri::command]

pub async fn upload_file_to_api(

    _app: AppHandle,

    url: String,

    file_path: String,

    filename: String,

    auth_header: String,

    client_header: String,

    transfer_id: String,

    folder_id: Option<i64>,

) -> Result<(), String> {
    if file_path.starts_with("content://") {
        return Err(
            "content:// paths cannot be streamed from Rust. Use the in-app + upload picker."
                .to_string(),
        );
    }

    let meta = tokio::fs::metadata(&file_path)
        .await
        .map_err(|e| format!("Could not read file: {e}"))?;

    let len = meta.len();



    let file = File::open(&file_path)

        .await

        .map_err(|e| format!("Could not open file: {e}"))?;



    let part = multipart::Part::stream_with_length(file, len)

        .file_name(filename.clone())

        .mime_str("application/octet-stream")

        .map_err(|e| e.to_string())?;



    let mut form = multipart::Form::new()

        .text("filename", filename)

        .text("transfer_id", transfer_id);



    if let Some(fid) = folder_id {

        form = form.text("folder_id", fid.to_string());

    }



    form = form.part("file", part);



    let client = reqwest::Client::new();

    let mut req = client.post(&url).multipart(form);

    if !auth_header.is_empty() {

        req = req.header("Authorization", auth_header);

    }

    if !client_header.is_empty() {

        req = req.header("X-Client", client_header);

    }



    let resp = req.send().await.map_err(|e| e.to_string())?;

    let status = resp.status();



    if !status.is_success() {

        let body = resp.text().await.unwrap_or_default();

        if status.as_u16() == 402 {

            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {

                if let Some(msg) = v.get("error").and_then(|e| e.as_str()) {

                    return Err(msg.to_string());

                }

            }

            return Err("Monthly bandwidth limit reached.".to_string());

        }

        if status.as_u16() == 413 {

            return Err("File exceeds 500 MiB limit.".to_string());

        }

        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {

            if let Some(msg) = v.get("error").and_then(|e| e.as_str()) {

                return Err(msg.to_string());

            }

        }

        return Err(format!("Upload failed (HTTP {})", status.as_u16()));

    }



    Ok(())

}


