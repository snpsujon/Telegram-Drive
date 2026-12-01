# Telegram Drive v2 — Desktop



Tauri 2 thin client for the [v2 Go API](../api/). No local Telegram/MTProto — all drive operations go through the SaaS backend.



See also:



- [Desktop roadmap](../docs/DESKTOP_ROADMAP.md)

- [Implementation plan](../docs/DESKTOP_IMPLEMENTATION_PLAN.md)

- [Android](../docs/ANDROID_ROADMAP.md) — [ANDROID.md](./ANDROID.md), [ANDROID_SIGNING.md](./ANDROID_SIGNING.md) (Play Store AAB)



## Prerequisites



- Node.js 18+

- [Rust](https://rustup.rs/) and [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

- v2 API running at the URL configured in `.env` (default `http://localhost:8080`)



## Setup



```powershell

cd v2/desktop

Copy-Item .env.example .env

npm install

```



**Important:** `VITE_API_URL` in `.env` must point at your running v2 API. If the API is on another host/port, update `.env` and restart `tauri dev`. You can also override the URL at runtime in **Settings** (stored in Tauri `settings.json`).

### Offline upload queue

Pending uploads are stored in **IndexedDB** (file paths on disk for Tauri; blobs in browser dev). If the API is unreachable or you queue files while offline, transfers show as **waiting** and resume when `/health` succeeds again. Restarting the app restores the queue per Telegram account.

### PC folder sync

In **Settings → PC folder sync**, choose a local folder, a linked Telegram account, and a destination folder (e.g. Saved Messages or a `[TD]` folder). When enabled, new and changed files in that folder upload automatically (one-way: PC → cloud). Use **Upload existing files now** for an initial one-time scan.



## Development



```powershell

npm run tauri dev

```



Opens the **Tauri window** (WebView) with the Vite dev server on port **1420**.



| Command | What runs | API / auth |

|---------|-----------|------------|

| `npm run tauri dev` | Native window + WebView CSP | Use this to test login — matches production shell |

| `npm run dev` | Browser only at `:1420` | UI preview; no Tauri store / stricter WebView rules |



Auth tokens are persisted in Tauri **plugin-store** (`auth.json`) and mirrored to `localStorage` for `@tgdrive/client`. API URL overrides are stored in `settings.json`.



## Routes (dev)



| Path | Purpose |

|------|---------|

| `/login` | Email/password sign-in (+ 2FA when required), Google OAuth (desktop) |

| `/dashboard` | Protected home (shows signed-in email) |

| `/settings` | Override API base URL |



## Production build (beta)



Copy [`.env.production.example`](.env.production.example) to `.env.production` (or export vars in CI):



```powershell

cd v2/desktop

Copy-Item .env.production.example .env.production

# Edit:

#   VITE_API_URL=https://api.yourdomain.com

#   VITE_WEB_URL=https://app.yourdomain.com

npm run tauri build

```



**Version:** `2.0.0-beta.1` (see `package.json`, `src-tauri/tauri.conf.json`).



Installers under `src-tauri/target/release/bundle/`. Users can still change the API URL in **Settings** after install.



Installers and bundles are written under `src-tauri/target/release/bundle/`.



## Configuration



| Variable | Default | Purpose |

|----------|---------|---------|

| `VITE_API_URL` | `http://localhost:8080` | v2 API base URL at **build time** (no trailing slash) |
| `VITE_WEB_URL` | `http://localhost:3000` | v2 web app URL for **Privacy policy** (opened in system browser) |



Runtime override: **Settings** → saves to `settings.json` and `window.__TGDRIVE_API_URL`.



## API connectivity (CSP + CORS)



The desktop app calls the v2 API with `fetch()` from the Tauri WebView.



### Content Security Policy (`src-tauri/tauri.conf.json`)



`connect-src` allows:



- Local API: `http://localhost:8080`, `http://127.0.0.1:8080`

- Vite dev + HMR: `:1420`, `:1421` (WebSocket)

- Any HTTPS API: `https:` (production SaaS)



There is **no** v1 local streaming port (`14201`) — media streams from the v2 API over HTTPS.



### CORS (API server)



The desktop app uses **Bearer tokens only** (`credentials: omit`) — no auth cookies. The API must still allow the WebView **Origin** on preflight.



Built-in allowed origins (see `api/internal/config/config.go`): `http://localhost:1420`, `https://tauri.localhost`. Production self-host usually needs **no extra CORS** for desktop; add your **web** URL via `CORS_ORIGINS` in API `.env` if needed. See [DEPLOY.md](../DEPLOY.md#desktop-client-optional).



If login works in the browser (`npm run dev`) but **not** in the Tauri window:



1. Confirm `VITE_API_URL` / Settings URL is correct.

2. Restart the API after pulling latest (desktop origins are in default CORS).

3. For self-hosted prod, add to API `.env`:

   ```env

   CORS_ORIGINS=https://tauri.localhost,https://your-web-domain.com

   ```



### Quick check



```powershell

# API health

curl http://localhost:8080/health



# Desktop (Tauri window) — sign in at /login

npm run tauri dev

```



After sign-in, the header should show your email on `/dashboard`.

### Google sign-in (desktop)

1. Admin enables Google OAuth in the v2 admin panel (same as web).
2. User clicks **Continue with Google** on `/login` — opens the system browser to `{API}/auth/google?client=desktop`.
3. After Google auth, the API redirects to `tgdrive://auth/oauth-complete#…` with tokens.
4. The desktop app handles the deep link, saves tokens, and navigates to `/dashboard`.

**Deep link scheme:** `tgdrive` (registered in `tauri.conf.json` → `plugins.deep-link`).

**Dev note:** Deep links on Windows/Linux require a built/installed app (`npm run tauri dev` registers schemes via `register_all`). Testing: after OAuth in browser, the OS should open the running Tauri window.

**2FA accounts:** Google sign-in is rejected if TOTP is enabled — use email/password instead.

## CI builds & releases (GitHub Actions)

Workflow: [`.github/workflows/desktop-v2.yml`](../../.github/workflows/desktop-v2.yml)

| Trigger | When | Output |
|---------|------|--------|
| **Manual** | Actions → *Desktop v2 build* → Run workflow | Workflow artifacts (per OS) |
| **Tag** | Push `v2-desktop-v2.0.0-1` (any `v2-desktop-v*`) | GitHub Release + updater manifest |

**Tag releases** build Windows (NSIS `.exe`), macOS Intel + Apple Silicon (`.dmg`), and Linux (`.deb`, `.rpm`, `.AppImage`). Linux AppImages are **patched** in CI for cross-distro GPU compatibility (same as v1).

Install instructions: **[INSTALL.md](INSTALL.md)**

### Repo variables (tag builds)

| Variable | Example | Purpose |
|----------|---------|---------|
| `DESKTOP_VITE_API_URL` | `https://api.yourdomain.com` | Baked into installers |
| `DESKTOP_VITE_WEB_URL` | `https://app.yourdomain.com` | Privacy link / OAuth fallback |

Manual runs can override via workflow inputs `vite_api_url` and `vite_web_url`.

### Auto-update (Tauri updater)

The desktop app checks for updates ~5 seconds after startup and shows a banner when a newer version is available. Manual check: **Settings → Check for updates**.

| Config | Location |
|--------|----------|
| Updater manifest URL | `src-tauri/tauri.conf.json` → `plugins.updater.endpoints` |
| Public key (minisign) | `plugins.updater.pubkey` |
| Updater bundles | `bundle.createUpdaterArtifacts: true` (requires signing key for `tauri build`) |

**Manifest URL (v2 channel):**

`https://github.com/caamer20/Telegram-Drive/releases/download/v2-desktop-latest/latest-v2-desktop.json`

Maintain a GitHub Release tagged **`v2-desktop-latest`** (or update that release’s assets) with `latest-v2-desktop.json` plus platform update zips. See [`updater/latest-v2-desktop.json.example`](updater/latest-v2-desktop.json.example).

> v1 desktop uses a **different** minisign key and `latest.json` on the same repo. Do not reuse v1’s private key for v2.

#### Signing keys

Generate a **new** key pair for v2 desktop (do not share with v1):

```powershell
cd v2/desktop
npx tauri signer generate -w tauri-signing.key
```

The **public key** from `tauri-signing.key.pub` is stored in `src-tauri/tauri.conf.json` → `plugins.updater.pubkey`. Never commit `tauri-signing.key` (gitignored).

For CI / release builds, add GitHub repository secrets ([Settings → Secrets → Actions](https://github.com/settings/secrets/actions)):

| Secret | Value |
|--------|--------|
| `TAURI_SIGNING_PRIVATE_KEY` | Entire contents of `v2/desktop/tauri-signing.key` (copy/paste from the file) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Leave unset if you used an empty password at key generation |

The [desktop-v2 workflow](../../.github/workflows/desktop-v2.yml) passes these to `tauri build` on tag `v2-desktop-v*`.

Local signed build (MSI + updater `.sig` artifacts):

```powershell
cd v2/desktop
npm run tauri:build:signed
```

Or manually:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content -Raw tauri-signing.key
npm run tauri build
```

**Important:** Apps already installed were built with the *old* public key. After rotating keys, users on the previous build cannot verify updates until they install a build signed with this new key pair.

Update artifacts appear next to installers under `src-tauri/target/release/bundle/` (`.zip` + `.sig` per platform).

#### Publishing an update

1. Bump `version` in `package.json`, `src-tauri/Cargo.toml`, `src/lib/app-version.ts`, and `packages/client` `DESKTOP_VERSION` if needed.
2. Commit and push tag: `git tag v2-desktop-v2.0.0-2 && git push origin v2-desktop-v2.0.0-2`
3. CI creates a draft release, builds all platforms, uploads `latest.json`, copies it to **`v2-desktop-latest`** as **`latest-v2-desktop.json`**, then publishes the release.
4. Requires secrets `TAURI_SIGNING_PRIVATE_KEY` (+ optional password) for signed updater bundles.

See [INSTALL.md](INSTALL.md) for user-facing download instructions.

