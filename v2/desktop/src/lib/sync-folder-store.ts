import { invoke } from "@tauri-apps/api/core";
import { load, type Store } from "@tauri-apps/plugin-store";
import { isTauri } from "./tauri-env";

const STORE_FILE = "settings.json";
const KEY_SYNC_ENABLED = "sync_folder_enabled";
const KEY_SYNC_PATH = "sync_folder_path";
const KEY_SYNC_ACCOUNT = "sync_folder_account_id";
const KEY_SYNC_TG_FOLDER = "sync_folder_tg_folder_id";

export type SyncFolderConfig = {
  enabled: boolean;
  localPath: string;
  accountId: string;
  folderId: number | null;
};

let storePromise: Promise<Store> | null = null;

async function getStore(): Promise<Store | null> {
  if (!isTauri()) return null;
  if (!storePromise) storePromise = load(STORE_FILE);
  return storePromise;
}

export async function loadSyncFolderConfig(): Promise<SyncFolderConfig> {
  const store = await getStore();
  if (!store) {
    return { enabled: false, localPath: "", accountId: "", folderId: null };
  }
  const enabled = (await store.get<boolean>(KEY_SYNC_ENABLED)) === true;
  const localPath = (await store.get<string>(KEY_SYNC_PATH))?.trim() ?? "";
  const accountId = (await store.get<string>(KEY_SYNC_ACCOUNT))?.trim() ?? "";
  const folderId = await store.get<number | null>(KEY_SYNC_TG_FOLDER);
  return {
    enabled,
    localPath,
    accountId,
    folderId: folderId ?? null,
  };
}

export async function saveSyncFolderConfig(config: SyncFolderConfig): Promise<void> {
  const store = await getStore();
  if (!store) return;

  if (config.enabled) {
    await store.set(KEY_SYNC_ENABLED, true);
  } else {
    await store.delete(KEY_SYNC_ENABLED);
  }

  if (config.localPath.trim()) {
    await store.set(KEY_SYNC_PATH, config.localPath.trim());
  } else {
    await store.delete(KEY_SYNC_PATH);
  }

  if (config.accountId.trim()) {
    await store.set(KEY_SYNC_ACCOUNT, config.accountId.trim());
  } else {
    await store.delete(KEY_SYNC_ACCOUNT);
  }

  if (config.folderId != null) {
    await store.set(KEY_SYNC_TG_FOLDER, config.folderId);
  } else {
    await store.set(KEY_SYNC_TG_FOLDER, null);
  }

  await store.save();
}

export async function pickSyncFolderPath(): Promise<string | null> {
  if (!isTauri()) return null;
  const path = await invoke<string | null>("cmd_pick_sync_folder");
  return path?.trim() || null;
}

export async function startSyncWatcher(localPath: string): Promise<void> {
  if (!isTauri() || !localPath) return;
  await invoke("sync_watcher_start", { folderPath: localPath });
}

export async function stopSyncWatcher(): Promise<void> {
  if (!isTauri()) return;
  await invoke("sync_watcher_stop");
}

export async function scanSyncFolder(localPath: string): Promise<
  Array<{
    path: string;
    name: string;
    stored_name: string;
    size: number;
  }>
> {
  if (!isTauri() || !localPath) return [];
  return invoke("sync_scan_folder", { folderPath: localPath });
}

export async function syncFolderExists(localPath: string): Promise<boolean> {
  if (!isTauri() || !localPath) return false;
  return invoke<boolean>("sync_folder_exists", { folderPath: localPath });
}

export async function applySyncFolderRuntime(config: SyncFolderConfig): Promise<void> {
  await stopSyncWatcher();
  if (!config.enabled || !config.localPath) return;
  const exists = await syncFolderExists(config.localPath);
  if (!exists) return;
  await startSyncWatcher(config.localPath);
}
