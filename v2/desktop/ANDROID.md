# Telegram Drive v2 — Android (Tauri)

Android builds use the **same** `v2/desktop` project as Windows/macOS/Linux.

| Doc | Purpose |
|-----|---------|
| [Android roadmap](../docs/ANDROID_ROADMAP.md) | Strategy and phases |
| [Android implementation plan](../docs/ANDROID_IMPLEMENTATION_PLAN.md) | Step-by-step Cursor prompts |
| [Desktop implementation plan](../docs/DESKTOP_IMPLEMENTATION_PLAN.md) | Feature parity reference |
| [v2 README](../README.md) | Platform overview |

## Status

**A0–A5.3 complete.** **A5.1** offline upload queue; **A5.2** Hub / Command Center tab; **A5.3** optional FCM transfer-complete notifications.

| Item | Value |
|------|--------|
| Package ID | `com.telegramdrive.app` (`tauri.android.conf.json`) |
| Deep link | `tgdrive://` (OAuth, same as desktop) |
| Desktop package | `com.telegramdrive.desktop` (unchanged) |

## Prerequisites

- [Tauri Android prerequisites](https://v2.tauri.app/start/prerequisites/#android)
- Android Studio + SDK (API 34+; project uses `compileSdk` 36)
- `ANDROID_HOME` optional if SDK is in the default Android Studio path
- v2 API running and reachable from emulator or device

## Production release build (A4.1)

Copy the **production** env template before a release build (HTTPS only; cleartext is disabled in release APKs):

```powershell
cd v2/desktop
Copy-Item .env.production.android.example .env
# Set VITE_API_URL=https://api.yourdomain.com
# Set VITE_WEB_URL=https://app.yourdomain.com  (must match your deployed web app)
npm run build
npm run tauri:android:build:release
```

Signed builds need `keystore.properties` — see [ANDROID_SIGNING.md](./ANDROID_SIGNING.md).

| Build field | Value |
|-------------|--------|
| `versionName` | `2.0.0-beta.1` (`tauri.android.conf.json` → Play Store “version name”) |
| `versionCode` | `1` (increment for each Play upload) |
| Package | `com.telegramdrive.app` |

**Play Console — privacy policy URL:** enter your public web privacy page, e.g. `https://app.yourdomain.com/privacy`. This is the same route as the web app (`/privacy`); the in-app **Settings → Privacy policy** button opens the same URL via `VITE_WEB_URL`. Do not point Play at a placeholder — deploy the web app first.

**API CORS:** Android uses Bearer tokens only (no cookies). You do **not** need extra `CORS_ORIGINS` for the Android package. See [v2/DEPLOY.md](../DEPLOY.md#android-client-optional).

For CI/tag builds, set repo variables `ANDROID_VITE_API_URL` / `ANDROID_VITE_WEB_URL` or pass inputs on **workflow_dispatch**.

## API URL (dev)

Copy the Android **dev** env template:

```powershell
cd v2/desktop
Copy-Item .env.android.example .env
# Edit .env if using a physical device (LAN IP)
```

| Environment | `VITE_API_URL` in `.env` |
|-------------|----------------------------|
| Android emulator | `http://10.0.2.2:8080` (maps to host `localhost:8080`) |
| Physical device (dev) | `http://<your-PC-LAN-IP>:8080` (same Wi‑Fi) |
| Production | `https://api.yourdomain.com` (use `.env.production.android.example` → `.env`) |

- **Debug** builds: cleartext HTTP allowed (`usesCleartextTraffic=true` + `network_security_config.xml`).
- **Release** builds: HTTPS only (`usesCleartextTraffic=false`).
- **Runtime override:** Settings → API connection (enabled in Android dev builds and when `VITE_ALLOW_API_URL_OVERRIDE=true`). Saved in `settings.json` via plugin-store.

Ensure the v2 API listens on `0.0.0.0:8080` (not only `127.0.0.1`) when testing from a physical device.

## Commands

```powershell
cd v2/desktop
npm install
npm run tauri:android:dev
npm run tauri:android:build
```

Aliases: `npm run tauri android dev` / `npm run tauri android build`.

### First-time init (already run)

```powershell
npx tauri android init --ci
```

Re-run if `src-tauri/gen/android` is missing **or** after changing `identifier` in `tauri.android.conf.json`:

```powershell
Remove-Item -Recurse -Force src-tauri\gen\android
npx tauri android init --ci
```

Re-apply `network_security_config.xml` and `AndroidManifest.xml` `networkSecurityConfig` if you regenerate `gen/android` (or copy from git).

### Windows: symlink / Developer Mode

Tauri links `lib*.so` into `jniLibs` via symlinks. On Windows you need **Developer Mode** enabled (Settings → Privacy & security → For developers) or the build fails after Rust compiles with “Creation symbolic link is not allowed”.

Alternative: build from WSL/Linux or use CI (see below).

## CI / GitHub Actions

Workflow: [`.github/workflows/android-v2.yml`](../../.github/workflows/android-v2.yml)  
Signing: [ANDROID_SIGNING.md](./ANDROID_SIGNING.md)

| Trigger | Result |
|---------|--------|
| **workflow_dispatch** | Signed build if secrets set; else unsigned. Artifact: `telegram-drive-android-v2-manual` |
| **Tag `v2-android-v*`** | **Requires** signing secrets → signed **AAB + APK** + draft GitHub Release |

### Manual CI run

1. GitHub → **Actions** → **Android v2 build** → **Run workflow**
2. Set `vite_api_url` / `vite_web_url` (production domains)
3. Download artifact from the completed run

### Tag release (Play Store)

Configure all four signing secrets first ([ANDROID_SIGNING.md](./ANDROID_SIGNING.md)), then:

```bash
git tag v2-android-v2.0.0-beta.1
git push origin v2-android-v2.0.0-beta.1
```

Open the draft **GitHub Release**, upload the `.aab` to Play Console (or download from Actions artifact).

### Repo configuration

| Variable / secret | Required | Purpose |
|-------------------|----------|---------|
| `ANDROID_VITE_API_URL` | Tag (recommended) | Production API URL |
| `ANDROID_VITE_WEB_URL` | Tag (recommended) | Web URL (`/privacy`, billing) |
| `ANDROID_KEYSTORE_BASE64` | **Tag** | Base64 `.jks` upload keystore |
| `ANDROID_KEYSTORE_PASSWORD` | **Tag** | Keystore password |
| `ANDROID_KEY_ALIAS` | **Tag** | e.g. `upload` |
| `ANDROID_KEY_PASSWORD` | **Tag** | Key password |

CI uses **Ubuntu**, **JDK 17**, **Android SDK/NDK 27**, and Rust targets `aarch64-linux-android`, `armv7-linux-androideabi`, `i686-linux-android`, `x86_64-linux-android`. Builds with `npm run tauri:android:build:release` (`--aab --apk`).

## Google Play Console (A4.2)

**Updates:** There is **no Tauri in-app updater** on Android. Users get new versions from **Google Play** only. Bump `versionCode` in `tauri.android.conf.json` before each upload.

### 1. Create the app

1. [Google Play Console](https://play.google.com/console) → **Create app**
2. App name: **Telegram Drive** (or your product name)
3. Package name: **`com.telegramdrive.app`** (must match `identifier` in `tauri.android.conf.json`)
4. Enable **Google Play App Signing** (recommended) — upload key = your `upload-keystore.jks`

### 2. Internal testing track

1. **Release** → **Testing** → **Internal testing** → **Create new release**
2. Upload the **`.aab`** from CI / `bundle/release/`
3. Release name / notes (e.g. `2.0.0-beta.1`)
4. **Testers** → create an email list or Google Group → add testers
5. Testers open the **opt-in link** on a physical device and install from Play Store

**Verify:** Install internal build → sign in → browse drive → upload/download.

### 3. Store listing (minimum for internal)

- **Privacy policy URL:** `https://<your-web-domain>/privacy` (same as `VITE_WEB_URL` + `/privacy`)
- Short description, screenshots (phone), app icon (512×512) — required before promoting beyond internal in some cases

### 4. Data safety form

Declare honestly (typical for this app):

| Question | Typical answer |
|----------|----------------|
| Collects data? | **Yes** — account / usage via your v2 API |
| Data types | Email, user IDs, files metadata; files transit through your backend to Telegram |
| Encrypted in transit | **Yes** (HTTPS) |
| Users can request deletion | Per your web privacy / account policy |
| Files on device | Downloads saved locally; cache for share/upload — **files on device** |
| Shared with third parties | Telegram (user-linked accounts); payment processor if billing enabled |

Adjust to match your actual deployment and legal review.

### 5. Content rating

1. Play Console → **Policy** → **App content** → **Content rating**
2. Start **IARC questionnaire**
3. Category: utility / productivity; no gambling, no user-generated public social feed
4. Apply resulting rating to all countries

### 6. Production path (later)

Internal → **Closed testing** (optional) → **Open testing** → **Production**. Each step needs policy checks green (data safety, rating, privacy URL).

### Sideload APK (without Play)

For QA only: install `apk/release/*.apk` via `adb install` or file manager (**unknown sources**). Prefer Play internal track for realistic OAuth / update behavior.

### Emulator tips

- Start an AVD in Android Studio before `tauri:android:dev`.
- Test API from host: `curl http://localhost:8080/health`
- Test OAuth deep link (error path):  
  `adb shell am start -a android.intent.action.VIEW -d "tgdrive://auth/oauth-complete?oauth_error=test" com.telegramdrive.app`

### Settings (A3.3)

- **Settings** tab: usage (plan, bandwidth bar, refresh), API URL override in dev (`tauri android dev`), read-only API in release builds.
- **Manage plan & billing** and **Privacy policy** open in the system browser (`tauri-plugin-shell`).
- PC folder sync and desktop updater sections are hidden on Android.
- **Sign out** at the bottom of Settings.

### Google sign-in (A3.2)

- Login → **Continue with Google** (when API has Google OAuth enabled).
- Opens browser / Chrome Custom Tab to `{API}/auth/google?client=android`.
- After Google, API redirects to `tgdrive://auth/oauth-complete#access_token=…`.
- `OAuthDeepLinkListener` persists tokens and navigates to **Dashboard**.
- Requires Google OAuth configured on the API (`GOOGLE_CLIENT_ID` / secret) and redirect URI registered with Google.
- Prefer a **physical device** for Custom Tab testing; emulators work but browser behavior may differ.

## Offline upload queue (A5.1)

Uploads use the same queue as desktop (`useFileUpload` + `upload-queue-db.ts` IndexedDB):

| Source | Persisted as | Upload when online |
|--------|----------------|-------------------|
| **+** picker (WebView) | `File` blob in IndexedDB | `uploadDriveFile()` |
| **Share** intent | Cache file path on disk | Rust `upload_file_to_api` (path in app cache) |

**Network detection:** `useNetworkStatus` polls `GET /health` on your API (every 30s online, 8s while offline on Android). Returning to the app re-probes immediately (`visibilitychange`).

**While offline:** You can still tap **+** or **Share** — files are **queued** (`deferred` status). **Transfers** shows “Offline” and “N queued for network”. When the API is reachable again, deferred items become `pending` and upload automatically.

**Cold start:** Pending/deferred jobs restore from IndexedDB before uploads run. Toast: “Restored N queued upload(s)”.

**Verify (physical device or emulator):**

1. Sign in, open Drive, pick an account/folder.
2. Enable airplane mode (or stop the API on your PC).
3. Tap **+** and select a small file → toast “Queued … when connected”; **Transfers** shows queued.
4. Disable airplane mode (and ensure API is running / reachable).
5. Upload should start within ~8–30s without re-picking the file.

Foreground notification while flushing the queue is **not** implemented (optional future work).

## Hub / Command Center (A5.2)

- The Android bottom navigation includes **Hub**, backed by `/me/hub/dashboard`, `/me/hub/search`, and `/me/hub/transfers`.
- Hub shows usage/account summary, cross-account file search, recent files, and transfer history.
- Tapping a search or recent-file result opens **Drive** with that Telegram account selected.
- Teams and share-link administration remain web-first; **Hub** opens those web pages in the browser.

## Push notifications (A5.3)

Transfer-complete notifications are opt-in under **Settings → Notifications** and use Firebase Cloud Messaging (FCM).

Setup:

1. Create an Android Firebase app for package `com.telegramdrive.app` and download `google-services.json`.
2. For local Android builds, place it at `v2/desktop/src-tauri/gen/android/app/google-services.json` (ignored by git).
3. For GitHub Actions builds, add secret `ANDROID_GOOGLE_SERVICES_JSON_BASE64` containing the base64-encoded JSON file.
4. On the API host, set `FIREBASE_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS` to a securely stored Firebase service-account JSON path.

The API stores opted-in FCM tokens at `/me/push/devices` and sends a notification after completed upload/download records. If Firebase is not configured, Android Settings reports notifications as unavailable and drive behavior continues normally.

## Session / tokens

- Tokens are saved to **`auth.json`** via `@tauri-apps/plugin-store` and mirrored in `localStorage` for `@tgdrive/client`.
- On cold start, `ensureSessionHydrated()` loads from the store **before** routes render.
- **Verify:** Sign in → force-stop the app → reopen → you should land on the dashboard (not login).
- Sign out clears both the store and `localStorage`.

## Troubleshooting

### Login fails / “Network error” / connection test red

1. Confirm API is running: on PC run `curl http://localhost:8080/health`.
2. **Emulator:** `.env` must use `VITE_API_URL=http://10.0.2.2:8080` (not `localhost`).
3. **Physical device:** Use PC LAN IP (`ipconfig` → IPv4). API must bind `0.0.0.0:8080`. Phone and PC on same Wi‑Fi; allow Windows Firewall for port 8080.
4. Open **Settings → API connection** → **Test connection**. Should show green “Connected”.
5. Rebuild after changing `.env`: stop dev, `npm run tauri:android:dev` again.

### Cleartext HTTP blocked (release build)

Release APKs require **HTTPS**. Use `.env.production.android.example` → `.env` with `VITE_API_URL=https://…` before `npm run tauri:android:build`.

### CORS / fetch blocked in WebView

Android CSP is in `tauri.android.conf.json` (`connect-src` includes `http://10.0.2.2:8080` and `https:`). If you use a custom LAN IP, CSP allows `http:` in dev.

### API URL override not visible

Set `VITE_ALLOW_API_URL_OVERRIDE=true` in `.env`, or use `tauri android dev` (override is auto-enabled in DEV on Android).

### Uploads stuck “waiting”

Upload queue uses `/health` polling (`useNetworkStatus`). Fix API connectivity first; uploads resume when the probe succeeds.

### Upload on Android

- Tap the **+** floating button on Drive (not the desktop header upload buttons).
- Picks files via the system picker through the WebView (`<input type="file" multiple>`) → `uploadDriveFile()` with SSE progress.
- Files over **500 MB** are skipped with a warning.
- Folder upload is not supported on Android.
- Progress appears in the **Transfers** strip on Drive and on the **Transfers** tab.

### Share into Telegram Drive (A3.1)

- Gallery or Files → **Share** → **Telegram Drive** (appears after install).
- Intent filters: `ACTION_SEND` / `SEND_MULTIPLE` for `image/*`, `video/*`, `audio/*`, `application/*`.
- Kotlin copies `content://` URIs to app cache (`src-tauri/android/SharedFiles.kt` + `SharePlugin.kt`); frontend enqueues via the same upload queue as **+**.
- Destination folder = last browsed folder (`publishActiveFolderId`) or Saved Messages default.
- Toast: **Added N file(s) from share**.
- **Verify:** Log in, open Drive once (sets account + folder), share 1–2 photos from Gallery → app opens → uploads start.
- **adb test (single file):**  
  `adb shell am start -a android.intent.action.SEND -t image/jpeg --eu android.intent.extra.STREAM "content://media/external/images/media/1" com.telegramdrive.app/.MainActivity`  
  (URI must exist on the device/emulator.)

If you regenerate `gen/android`, `build.rs` recopies `src-tauri/android/*.kt` and re-injects share intent filters when `TARGET_OS=android`.

## Parity target

Match [desktop beta](README.md) drive features. **Not on Android:** PC folder sync, system tray, **Tauri updater** (use **Google Play** for updates).

## Desktop-only vs Android

| Feature | Desktop | Android |
|---------|---------|---------|
| `tauri-plugin-updater` | Yes | No |
| System tray | Yes | No |
| PC folder sync (`notify` watcher) | Yes | No |
| Google OAuth `tgdrive://` | Yes | Yes (intent filter via deep-link plugin) |
| Share target (receive files) | No (drag-drop) | Yes (`SharePlugin`) |
| Settings / billing in browser | N/A | Yes (`ExternalLinksSettings`) |

### Experimental (not implemented)

- **Biometric app lock** — would need a local Tauri plugin; not in scope for beta.

Rust uses `#[cfg(desktop)]` for sync/updater/single-instance; mobile uses `mobile_entry_point` in `lib.rs`.
