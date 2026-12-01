# @tgdrive/client

Shared HTTP client for Telegram Drive v2 **web**, **desktop**, and **Android**.

## Modules

| Export | Purpose |
|--------|---------|
| `@tgdrive/client` | Barrel re-exports |
| `@tgdrive/client/api` | REST helpers + `apiFetch` |
| `@tgdrive/client/auth` | JWT token storage |
| `@tgdrive/client/api-url` | `getApiUrl()` / `getServerApiUrl()` |
| `@tgdrive/client/transfer` | SSE upload/download progress |
| `@tgdrive/client/platform` | `setClientPlatform`, `X-Client` header |
| `@tgdrive/client/types` | Drive types |

## Platform / `X-Client` header

Call `setClientPlatform(...)` once at startup **before** any API calls.

| Platform | `setClientPlatform` | `X-Client` example |
|----------|---------------------|-------------------|
| Web (Next.js) | *(default `"web"`)* | `web/0.1.0` |
| Desktop (Tauri Win/macOS/Linux) | `"desktop"` | `desktop/2.0.0-1` |
| Android (Tauri) | `"android"` | `android/2.0.0-beta.1` |

`isNativeAppClient()` is true for desktop and Android (Bearer-only auth, `credentials: "omit"`).

## Desktop / Android (`v2/desktop`)

```ts
import { initClientPlatform } from "./lib/init-client-platform";

initClientPlatform(); // android vs desktop from TAURI_ENV_PLATFORM
```

Or manually:

```ts
import { setClientPlatform } from "@tgdrive/client/platform";

if (import.meta.env.TAURI_ENV_PLATFORM === "android") {
  setClientPlatform("android");
} else {
  setClientPlatform("desktop");
}
```

## Web

Default platform is `"web"`. Next.js should list this package in `transpilePackages`.
