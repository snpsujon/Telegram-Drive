# Android release signing (Play Store)

Android uses a **Java keystore** (`.jks`), not the desktop Tauri updater minisign key. Play Store uploads require a **signed AAB**.

## Files (local only — gitignored)

| File | Purpose |
|------|---------|
| `upload-keystore.jks` | Upload key (keep offline backup) |
| `src-tauri/gen/android/keystore.properties` | Points Gradle at the keystore |

Template: [`src-tauri/gen/android/keystore.properties.example`](src-tauri/gen/android/keystore.properties.example)

## 1. Create upload keystore (once)

**Windows (PowerShell):**

```powershell
keytool -genkey -v -keystore $env:USERPROFILE\upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

**macOS / Linux:**

```bash
keytool -genkey -v -keystore ~/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Use the same password for the keystore and key when prompted (simplest for CI).

## 2. Local `keystore.properties`

```powershell
cd v2/desktop/src-tauri/gen/android
Copy-Item keystore.properties.example keystore.properties
# Edit storeFile, password, keyAlias
```

Example `keystore.properties`:

```properties
password=YOUR_PASSWORD
keyAlias=upload
storeFile=C:/Users/You/upload-keystore.jks
```

Gradle reads this from `gen/android/keystore.properties` (see `app/build.gradle.kts` release `signingConfig`).

## 3. Signed release build (local)

```powershell
cd v2/desktop
Copy-Item .env.production.android.example .env
# Edit VITE_API_URL / VITE_WEB_URL
npm run build
npm run tauri:android:build:release
```

Outputs under `src-tauri/gen/android/app/build/outputs/`:

- **`bundle/release/*.aab`** — upload to Play Console
- **`apk/release/*.apk`** — sideload / internal testers without Play

## 4. GitHub Actions secrets

Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Secret | Value |
|--------|--------|
| `ANDROID_KEYSTORE_BASE64` | Base64 of your `.jks` file (see below) |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | e.g. `upload` |
| `ANDROID_KEY_PASSWORD` | Key password (often same as keystore) |

**Variables** (optional, for tag builds):

| Variable | Purpose |
|----------|---------|
| `ANDROID_VITE_API_URL` | Production API URL |
| `ANDROID_VITE_WEB_URL` | Production web URL (`/privacy`, billing) |

**Encode keystore for CI:**

```bash
# macOS
base64 -i ~/upload-keystore.jks | pbcopy

# Linux
base64 -w0 ~/upload-keystore.jks

# PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\upload-keystore.jks"))
```

Paste the output into `ANDROID_KEYSTORE_BASE64`.

**Tag release** (`v2-android-v*`) **requires** all four signing secrets. **workflow_dispatch** can run unsigned for smoke tests.

```bash
git tag v2-android-v2.0.0-beta.1
git push origin v2-android-v2.0.0-beta.1
```

CI builds signed **AAB + APK**, uploads a draft GitHub Release, and attaches artifacts.

## 5. Play App Signing

Google Play recommends **Play App Signing**: you upload with the **upload key** (this keystore); Google holds the app signing key. Enable it when creating the app in Play Console.

## 6. After `tauri android init`

If you regenerate `src-tauri/gen/android`, re-apply:

1. Release `signingConfigs` / `signingConfig` in `app/build.gradle.kts` (see git history or this doc)
2. Share intent filters / `network_security_config` (see [ANDROID.md](./ANDROID.md))

## Updates

**No Tauri updater on Android.** Ship new versions via **Google Play** (internal / closed / open testing → production). Bump `versionCode` in `tauri.android.conf.json` for every Play upload.
