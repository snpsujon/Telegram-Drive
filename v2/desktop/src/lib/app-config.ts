/**
 * SaaS builds: API URL is baked in at build time (`VITE_API_URL`).
 * Dev / self-host: set `VITE_ALLOW_API_URL_OVERRIDE=true` in `.env`.
 * Android `tauri android dev` also enables override in DEV so emulator/LAN URLs work.
 */
export function allowApiUrlOverride(): boolean {
  if (import.meta.env.VITE_ALLOW_API_URL_OVERRIDE === "true") {
    return true;
  }
  return (
    import.meta.env.DEV === true &&
    import.meta.env.TAURI_ENV_PLATFORM === "android"
  );
}
