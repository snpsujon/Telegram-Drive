/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set by Tauri CLI: android | ios | windows | macos | linux */
  readonly TAURI_ENV_PLATFORM?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_WEB_URL?: string;
  /** Set to "true" only for local/self-hosted dev — shows API URL in Settings */
  readonly VITE_ALLOW_API_URL_OVERRIDE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
