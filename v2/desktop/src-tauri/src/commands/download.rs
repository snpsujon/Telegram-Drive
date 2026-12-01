use std::path::{Path, PathBuf};

use futures_util::StreamExt;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use tokio::io::AsyncWriteExt;

#[derive(Clone, Serialize)]
struct DownloadProgressPayload {
    transfer_id: String,
    percent: u8,
    bytes_written: u64,
    total_bytes: Option<u64>,
}

fn sanitize_filename(name: &str) -> String {
    let base = Path::new(name)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("download");
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c == '/' || c == '\\' || c == ':' || c == '\0' {
                '_'
            } else {
                c
            }
        })
        .collect();
    if cleaned.is_empty() {
        "download".to_string()
    } else {
        cleaned
    }
}

async fn unique_path(dir: &Path, filename: &str) -> Result<PathBuf, String> {
    tokio::fs::create_dir_all(dir)
        .await
        .map_err(|e| format!("Could not create download folder: {e}"))?;

    let safe = sanitize_filename(filename);
    let mut dest = dir.join(&safe);
    if !dest.exists() {
        return Ok(dest);
    }

    let stem = Path::new(&safe)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("download");
    let ext = Path::new(&safe)
        .extension()
        .and_then(|s| s.to_str())
        .map(|e| format!(".{e}"))
        .unwrap_or_default();

    for i in 1..1000 {
        dest = dir.join(format!("{stem} ({i}){ext}"));
        if !dest.exists() {
            return Ok(dest);
        }
    }
    Err("Too many files with the same name".to_string())
}

fn download_base_dir(app: &AppHandle) -> Result<PathBuf, String> {
  if let Ok(dir) = app.path().download_dir() {
    return Ok(dir.join("TelegramDrive"));
  }
  let fallback = app
    .path()
    .app_data_dir()
    .map_err(|e| e.to_string())?
    .join("downloads");
  Ok(fallback)
}

/// Default save location on Android (app download dir / TelegramDrive subfolder).
#[cfg(target_os = "android")]
#[tauri::command]
pub async fn cmd_resolve_download_path(app: AppHandle, filename: String) -> Result<String, String> {
    let dir = download_base_dir(&app)?;
    let dest = unique_path(&dir, &filename).await?;
    Ok(dest.to_string_lossy().to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
pub async fn cmd_resolve_download_path(_app: AppHandle, _filename: String) -> Result<String, String> {
    Err("cmd_resolve_download_path is only available on Android".to_string())
}

#[tauri::command]
pub async fn cmd_pick_save_path(app: AppHandle, filename: String) -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        let dir = download_base_dir(&app)?;
        let dest = unique_path(&dir, &filename).await?;
        return Ok(Some(dest.to_string_lossy().to_string()));
    }

    #[cfg(not(target_os = "android"))]
    {
        let app2 = app.clone();
        let path = tauri::async_runtime::spawn_blocking(move || {
            app2.dialog()
                .file()
                .set_file_name(filename)
                .blocking_save_file()
        })
        .await
        .map_err(|e| e.to_string())?
        .map(|p| p.to_string());
        Ok(path)
    }
}

#[tauri::command]
pub async fn download_to_path(
    app: AppHandle,
    url: String,
    dest_path: String,
    auth_header: String,
    client_header: String,
    transfer_id: String,
) -> Result<(), String> {
    let client = reqwest::Client::new();
    let mut req = client.get(&url);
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
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
            if let Some(msg) = v.get("error").and_then(|e| e.as_str()) {
                return Err(msg.to_string());
            }
        }
        return Err(format!("Download failed (HTTP {})", status.as_u16()));
    }

    if let Some(parent) = Path::new(&dest_path).parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Could not create folder: {e}"))?;
    }

    let total_bytes = resp.content_length();
    let mut file = tokio::fs::File::create(&dest_path)
        .await
        .map_err(|e| format!("Could not create file: {e}"))?;

    let mut stream = resp.bytes_stream();
    let mut written: u64 = 0;

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| e.to_string())?;
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        written += chunk.len() as u64;

        let percent = match total_bytes {
            Some(total) if total > 0 => ((written.saturating_mul(100)) / total).min(100) as u8,
            _ => 0,
        };

        let _ = app.emit(
            "download-progress",
            DownloadProgressPayload {
                transfer_id: transfer_id.clone(),
                percent,
                bytes_written: written,
                total_bytes,
            },
        );
    }

    file.flush().await.map_err(|e| e.to_string())?;

    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            transfer_id,
            percent: 100,
            bytes_written: written,
            total_bytes,
        },
    );

    Ok(())
}
