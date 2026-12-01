import { setClientPlatform } from "@tgdrive/client/platform";

/**
 * Set X-Client platform before any API call.
 * Tauri sets TAURI_ENV_PLATFORM (android | windows | macos | linux | ios).
 */
export function initClientPlatform(): void {
  const tauriPlatform = import.meta.env.TAURI_ENV_PLATFORM;
  if (tauriPlatform === "android") {
    setClientPlatform("android");
    return;
  }
  if (tauriPlatform) {
    setClientPlatform("desktop");
    return;
  }
  // Vite-only dev (npm run dev) in the desktop repo — same API behavior as Tauri desktop.
  setClientPlatform("desktop");
}
