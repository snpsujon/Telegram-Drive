import { load, type Store } from "@tauri-apps/plugin-store";
import { allowApiUrlOverride } from "./app-config";

const STORE_FILE = "settings.json";
const KEY_API_URL = "api_url";
const KEY_UPLOAD_PAUSED = "upload_paused";
const KEY_PUSH_ENABLED = "push_enabled";
const KEY_PUSH_TOKEN = "push_token";

let storePromise: Promise<Store> | null = null;

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function getStore(): Promise<Store | null> {
  if (!isTauri()) return null;
  if (!storePromise) {
    storePromise = load(STORE_FILE);
  }
  return storePromise;
}

/** Apply saved API URL override to runtime config (call before API requests). */
export async function applyApiUrlOverride(): Promise<string | null> {
  if (!allowApiUrlOverride()) return null;
  const store = await getStore();
  if (!store) return null;

  const url = await store.get<string>(KEY_API_URL);
  if (url?.trim()) {
    window.__TGDRIVE_API_URL = url.trim().replace(/\/$/, "");
    return window.__TGDRIVE_API_URL;
  }
  return null;
}

export async function loadApiUrlOverride(): Promise<string> {
  const store = await getStore();
  if (!store) {
    return window.__TGDRIVE_API_URL ?? "";
  }
  const url = await store.get<string>(KEY_API_URL);
  return url?.trim() ?? "";
}

export async function saveApiUrlOverride(url: string): Promise<void> {
  const trimmed = url.trim().replace(/\/$/, "");
  if (trimmed) {
    window.__TGDRIVE_API_URL = trimmed;
  } else {
    delete window.__TGDRIVE_API_URL;
  }

  const store = await getStore();
  if (!store) return;

  if (trimmed) {
    await store.set(KEY_API_URL, trimmed);
  } else {
    await store.delete(KEY_API_URL);
  }
  await store.save();
}

export async function loadUploadPausedFromStore(): Promise<boolean> {
  const store = await getStore();
  if (!store) return false;
  const value = await store.get<boolean>(KEY_UPLOAD_PAUSED);
  return value === true;
}

export async function saveUploadPausedToStore(paused: boolean): Promise<void> {
  const store = await getStore();
  if (!store) return;
  if (paused) {
    await store.set(KEY_UPLOAD_PAUSED, true);
  } else {
    await store.delete(KEY_UPLOAD_PAUSED);
  }
  await store.save();
}

export async function loadPushPreference(): Promise<{ enabled: boolean; token: string | null }> {
  const store = await getStore();
  if (!store) return { enabled: false, token: null };
  const enabled = (await store.get<boolean>(KEY_PUSH_ENABLED)) === true;
  const token = await store.get<string>(KEY_PUSH_TOKEN);
  return { enabled, token: token?.trim() || null };
}

export async function savePushPreference(enabled: boolean, token?: string | null): Promise<void> {
  const store = await getStore();
  if (!store) return;
  if (enabled) {
    await store.set(KEY_PUSH_ENABLED, true);
    if (token?.trim()) {
      await store.set(KEY_PUSH_TOKEN, token.trim());
    }
  } else {
    await store.delete(KEY_PUSH_ENABLED);
    await store.delete(KEY_PUSH_TOKEN);
  }
  await store.save();
}
