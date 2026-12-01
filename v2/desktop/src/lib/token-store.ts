import { load, type Store } from "@tauri-apps/plugin-store";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
  type AuthTokens,
} from "@tgdrive/client/auth";
import { isTauri as isTauriBuild } from "./platform";

const STORE_FILE = "auth.json";
const STORE_ACCESS = "access_token";
const STORE_REFRESH = "refresh_token";
const STORE_EXPIRES = "expires_at";
const STORE_TYPE = "token_type";

/** Mirror of store fields for WebView localStorage recovery (Android). */
const LS_EXPIRES = "td_expires_at";
const LS_TYPE = "td_token_type";

let storePromise: Promise<Store> | null = null;
let hydratePromise: Promise<boolean> | null = null;

function isTauriRuntime(): boolean {
  return (
    isTauriBuild() ||
    (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window)
  );
}

async function getStore(): Promise<Store | null> {
  if (!isTauriRuntime()) return null;
  try {
    if (!storePromise) {
      storePromise = load(STORE_FILE);
    }
    return await storePromise;
  } catch (err) {
    storePromise = null;
    console.warn("[token-store] Failed to open store:", err);
    return null;
  }
}

function readLocalExtras(): Pick<AuthTokens, "expires_at" | "token_type"> {
  if (typeof window === "undefined") {
    return {
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      token_type: "Bearer",
    };
  }
  return {
    expires_at:
      localStorage.getItem(LS_EXPIRES) ??
      new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    token_type: localStorage.getItem(LS_TYPE) ?? "Bearer",
  };
}

function writeLocalExtras(tokens: AuthTokens): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(LS_EXPIRES, tokens.expires_at);
  localStorage.setItem(LS_TYPE, tokens.token_type);
}

function clearLocalExtras(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(LS_EXPIRES);
  localStorage.removeItem(LS_TYPE);
}

async function readStoredTokens(): Promise<AuthTokens | null> {
  const store = await getStore();
  if (!store) return null;

  try {
    const access_token = await store.get<string>(STORE_ACCESS);
    const refresh_token = await store.get<string>(STORE_REFRESH);
    const expires_at = await store.get<string>(STORE_EXPIRES);
    const token_type = await store.get<string>(STORE_TYPE);

    if (!access_token || !refresh_token) {
      return null;
    }

    return {
      access_token,
      refresh_token,
      expires_at:
        expires_at ?? new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      token_type: token_type ?? "Bearer",
    };
  } catch (err) {
    console.warn("[token-store] Failed to read tokens:", err);
    return null;
  }
}

async function writeStoredTokens(tokens: AuthTokens): Promise<void> {
  const store = await getStore();
  if (!store) return;

  try {
    await store.set(STORE_ACCESS, tokens.access_token);
    await store.set(STORE_REFRESH, tokens.refresh_token);
    await store.set(STORE_EXPIRES, tokens.expires_at);
    await store.set(STORE_TYPE, tokens.token_type);
    await store.save();
  } catch (err) {
    console.warn("[token-store] Failed to write tokens:", err);
  }
}

/**
 * Load tokens from Tauri plugin-store into localStorage (@tgdrive/client).
 * Store is the source of truth on native builds (desktop + Android).
 */
export async function hydrateTokens(): Promise<boolean> {
  if (!isTauriRuntime()) return false;

  const stored = await readStoredTokens();
  if (stored) {
    setTokens(stored);
    writeLocalExtras(stored);
    return true;
  }

  const access = getAccessToken();
  const refresh = getRefreshToken();
  if (!access || !refresh) {
    return false;
  }

  const extras = readLocalExtras();
  const tokens: AuthTokens = {
    access_token: access,
    refresh_token: refresh,
    ...extras,
  };
  await writeStoredTokens(tokens);
  return true;
}

/** Idempotent session hydrate — call once before rendering routes. */
export async function ensureSessionHydrated(): Promise<boolean> {
  if (!hydratePromise) {
    hydratePromise = hydrateTokens();
  }
  return hydratePromise;
}

/** Persist tokens to plugin-store and localStorage. */
export async function persistTokens(tokens: AuthTokens): Promise<void> {
  setTokens(tokens);
  writeLocalExtras(tokens);
  await writeStoredTokens(tokens);
}

/** Clear tokens from plugin-store and localStorage. */
export async function clearPersistedTokens(): Promise<void> {
  clearTokens();
  clearLocalExtras();

  const store = await getStore();
  if (!store) return;

  try {
    await store.delete(STORE_ACCESS);
    await store.delete(STORE_REFRESH);
    await store.delete(STORE_EXPIRES);
    await store.delete(STORE_TYPE);
    await store.save();
  } catch (err) {
    console.warn("[token-store] Failed to clear tokens:", err);
  }
}

/** True when a session exists; hydrates localStorage from plugin-store if needed. */
export async function hasPersistedSession(): Promise<boolean> {
  if (getAccessToken()) return true;
  return hydrateTokens();
}
