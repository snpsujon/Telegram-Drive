const tauriPlatform = import.meta.env.TAURI_ENV_PLATFORM;

/** Running inside any Tauri shell (desktop or Android). */
export function isTauri(): boolean {
  return Boolean(tauriPlatform);
}

/** Tauri Android build (`tauri android dev`). */
export function isAndroid(): boolean {
  return tauriPlatform === "android";
}

/** Tauri on Windows, macOS, or Linux (not mobile). */
export function isDesktop(): boolean {
  return Boolean(tauriPlatform) && tauriPlatform !== "android" && tauriPlatform !== "ios";
}

/** Use bottom navigation and single-column layouts (Android for now). */
export function isMobileUi(): boolean {
  return isAndroid();
}

/** Native desktop window — tray, folder sync, updater. */
export function isDesktopNative(): boolean {
  return isDesktop();
}

/** `client` query param for Google OAuth on native Tauri shells. */
export function googleOAuthClient(): "desktop" | "android" | undefined {
  if (isAndroid()) return "android";
  if (isTauri()) return "desktop";
  return undefined;
}
