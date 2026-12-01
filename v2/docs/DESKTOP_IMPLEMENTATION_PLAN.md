# v2 Desktop Client — Decision, Plan & Step-by-Step Prompts

**Last updated:** 2026-05-24  
**Version:** `2.0.0-beta.1`  
**Companion:** [DESKTOP_ROADMAP.md](./DESKTOP_ROADMAP.md)

**Progress:** D0–D4 complete; **5.1–5.2** done. Next: 5.3 (optional) or beta testing.

---

## Final decision (our best option)

| Layer | Choice |
|-------|--------|
| **Shell** | **Tauri 2** (Windows, macOS, Linux) |
| **UI** | **Vite + React 19 + TypeScript + Tailwind 4** in `v2/desktop/` |
| **Backend** | **v2 Go API only** — JWT auth, drive REST, transfer SSE |
| **Telegram** | **Never in desktop** — sessions stay on server (encrypted) |
| **Shared code** | Extract `v2/packages/client` from `v2/web/src/lib/{api,auth,transfer,api-url,types}.ts` |
| **Not doing** | Electron, Next.js inside Tauri, Grammers in Rust, “browser frame” to production URL |

**Why this fits Telegram Drive:** v1 already ships Tauri + updater + CI; v2 already has the API and drive UI in Next.js. Desktop = native shell + shared HTTP client + ported drive screens.

---

## Prerequisites (before Step 1)

- [ ] v2 API runs locally (`http://localhost:8080`) or you have a stable prod URL
- [ ] Web login + dashboard work in browser against that API
- [ ] Rust toolchain + [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) installed
- [ ] Node 18+

**Default API URL for desktop dev:** `http://localhost:8080`  
**Prod example:** value from `v2/.env.prod` → your public API host

---

## Repo target (end state)

```
v2/
  packages/client/     # shared api, auth, transfer, types
  desktop/             # Tauri + Vite UI
    src/
      pages/           # Login, Dashboard, Settings
      components/      # ported from web + v1
    src-tauri/
      src/
        lib.rs
        commands/      # fs, download, settings only
  web/                 # imports @tgdrive/client (later step)
```

---

## How to use these prompts

1. Complete steps **in order** — each step assumes the previous one merged.
2. Copy the **Prompt** block into a new Cursor chat (or continue one thread if context allows).
3. Run **Verify** commands before moving on.
4. One step ≈ one PR-sized chunk.

---

## Phase D0 — Foundation

### Step 0.1 — Scaffold `v2/desktop`

**Goal:** Tauri 2 app builds and opens a window.

**Prompt:**

```
Create v2/desktop/ as a Tauri 2 + Vite + React 19 + TypeScript project.

Requirements:
- Match toolchain style of app/ (v1): dragDropEnabled: false on main window, min size ~1000x700
- productName: "Telegram Drive", identifier: com.telegramdrive.desktop (or keep com.cameronamer.telegramdrive if we ship as v2 successor)
- devUrl port 1420, frontendDist ../dist
- Add Tailwind 4 like v2/web
- Minimal App.tsx: title "Telegram Drive v2 Desktop" and API URL placeholder
- Add v2/desktop/.env.example with VITE_API_URL=http://localhost:8080
- Add v2/desktop/README.md with: npm install, npm run tauri dev, npm run tauri build
- Do NOT add Grammers or any Telegram Rust code
- Copy icon assets from app/src-tauri/icons if easy

Do not modify v2/api or v2/web except adding a link in v2/README.md to desktop docs.
```

**Verify:**

```powershell
cd v2/desktop
npm install
npm run tauri dev
```

Window opens with placeholder UI.

---

### Step 0.2 — Shared API client package

**Goal:** One HTTP layer for web + desktop.

**Prompt:**

```
Create v2/packages/client as a small TypeScript package:

1. Copy and adapt from v2/web/src/lib/:
   - auth.ts (tokens in localStorage; no Next cookies required for desktop)
   - api-url.ts (use import.meta.env.VITE_API_URL for Vite, keep getServerApiUrl for Next)
   - api.ts (full file)
   - transfer.ts
   - types.ts (or types used by api)

2. package.json name: @tgdrive/client, exports for each module

3. Wire v2/desktop to import from @tgdrive/client via workspace path or file: dependency

4. Optionally wire v2/web to use @tgdrive/client — only if change is mechanical re-exports; otherwise leave web as-is and note as follow-up

5. Add getClientPlatform(): "web" | "desktop" and set header X-Client: desktop/0.1.0 on apiFetch when desktop

Acceptance: desktop can call getApiUrl() and apiFetch without copying api.ts into desktop/src
```

**Verify:**

```powershell
cd v2/desktop
npm run build
# no TypeScript errors on imports from @tgdrive/client
```

---

### Step 0.3 — Secure token storage (Tauri)

**Goal:** Tokens persist across restarts; not only localStorage.

**Prompt:**

```
In v2/desktop:

1. Add @tauri-apps/plugin-store
2. Create src/lib/token-store.ts that:
   - On save: writes access + refresh to plugin-store AND localStorage (for @tgdrive/client compatibility)
   - On load at app start: hydrates localStorage from plugin-store if localStorage empty
   - On logout: clears both

3. Call hydrate in main.tsx before rendering routes

4. Add Rust-free — no custom commands needed unless you prefer a thin invoke wrapper

Match AuthTokens type from @tgdrive/client
```

**Verify:** Login (next step) → quit app → reopen → still logged in.

---

### Step 0.4 — Login screen + routing

**Goal:** Email/password login against v2 API.

**Prompt:**

```
In v2/desktop, add client-side routing (react-router-dom):

Routes:
- /login — email, password, optional TOTP field (same UX as v2/web/src/app/login/page.tsx but no Next.js)
- /dashboard — protected; redirect to /login if !isLoggedIn()
- /settings — API base URL override (save to plugin-store + window.__TGDRIVE_API_URL)

Use @tgdrive/client: login(), fetchMe(), logout()

Login success → navigate to /dashboard and show fetchMe() email in header

Handle totp_required from login API like web

Skip Google OAuth and reCAPTCHA in this step (email only)

Style with Tailwind similar to v2/web dark dashboard aesthetic
```

**Verify:**

```powershell
# API running
cd v2/api && go run ./cmd/server
# desktop
cd v2/desktop && npm run tauri dev
```

Sign in with a real user → dashboard shows email.

---

### Step 0.5 — CSP + API connect from Tauri

**Goal:** fetch() to localhost:8080 and prod API works inside WebView.

**Prompt:**

```
Update v2/desktop/src-tauri/tauri.conf.json security.csp connect-src to allow:
- http://localhost:8080
- https://* (or our specific prod API host from env at build time)

Remove v1 localhost:14201 streaming port from CSP unless we still use local streaming (we don't for v2 desktop MVP)

Document in v2/desktop/README.md that VITE_API_URL must match running API
```

**Verify:** Login works in `tauri dev` (not only Vite browser at :1420).

---

### Step 0.6 — CI build job (draft)

**Goal:** GitHub Actions can build desktop artifacts.

**Prompt:**

```
Add .github/workflows/desktop-v2.yml (or extend release.yml):

- Trigger: workflow_dispatch and tags v2-desktop/*
- matrix: windows-latest, macos-latest, ubuntu-latest
- working-directory: v2/desktop
- steps: npm ci, npm run tauri build
- upload artifacts (no release publish until we have signing secrets documented)

Reference app/.github/workflows/release.yml for Tauri action patterns but paths under v2/desktop
```

**Verify:** Workflow file valid YAML; optional local `npm run tauri build`.

---

## Phase D1 — Drive read path

### Step 1.1 — Dashboard shell + account sidebar

**Prompt:**

```
Port v2/web dashboard shell to v2/desktop/src/pages/Dashboard.tsx:

- fetchMe(), listTelegramAccounts()
- AccountSidebar pattern from v2/web/src/components/dashboard/AccountSidebar.tsx
- Persist selected account id in localStorage (copy account-selection.ts logic)
- Empty state: "Link a Telegram account" button → navigate to /link
- No DriveBrowser yet — show selected account label + folder list placeholder

Use react-router, @tgdrive/client only
```

**Verify:** Dashboard lists linked TG accounts from API.

---

### Step 1.2 — Link Telegram wizard

**Prompt:**

```
Add route /link and component LinkTelegramWizard ported from v2/web Telegram link flow:

- createTelegramAccount (label, api_id, api_hash) if needed
- linkRequestCode, linkSignIn, linkPassword (2FA)
- Use TelegramApiCredentialsNote copy from web
- On success → /dashboard

Reference v2/web/src/components/TelegramAccountsSection.tsx and API functions in @tgdrive/client
```

**Verify:** Link one account end-to-end in desktop.

---

### Step 1.3 — Folders + file grid (read-only)

**Prompt:**

```
Integrate drive browsing on Dashboard:

1. Port/adapt DriveBrowser or minimal version:
   - listFolders(accountId)
   - listFiles(accountId, folderId, cursor)
   - Virtualized grid (@tanstack/react-virtual) like v2/web

2. Port FileCard, FileTypeIcon from v2/web/src/components/drive/

3. Read-only: no upload/delete/move yet; click file shows toast "Download in next step"

Reference v2/web/src/components/drive/DriveBrowser.tsx

Keep dragDropEnabled: false in tauri.conf (v1 lesson)
```

**Verify:** Browse Saved Messages and [TD] folders; scroll large folders smoothly.

---

### Step 1.4 — Thumbnails and preview (HTTP)

**Prompt:**

```
Wire thumbnails and preview modal for images/PDF/video using v2 API media URLs (same as web):

- Use patterns from v2/web FileCard thumbnail logic and PreviewModal/MediaPlayer
- CSP: allow media-src and img-src for API host
- No local Actix server on port 14201

If preview needs auth token, use same approach as v2/web media helpers in @tgdrive/client or desktop media.ts port
```

**Verify:** Image thumbnail and basic preview open in desktop.

---

## Phase D2 — Transfers

### Step 2.1 — Download to disk (native save)

**Prompt:**

```
Implement download in v2/desktop:

Frontend:
- use @tgdrive/client downloadDriveFile() + subscribeTransferEvents() from transfer.ts
- On download click: invoke Tauri command or use plugin-dialog save path

Rust (src-tauri/src/commands/download.rs):
- cmd_pick_save_path(filename) -> Option<String> via tauri-plugin-dialog
- cmd_write_file_chunk OR stream HTTP response from API URL to file using reqwest in Rust with Authorization header passed from frontend

Prefer: Rust command download_to_path(url, dest_path, auth_header) streaming body to disk with progress events emitted to frontend

Show progress in a TransferPanel component (bottom bar)

Handle ApiRequestError 402 bandwidth limit with user message
```

**Verify:** Download a file to chosen path; progress visible.

---

### Step 2.2 — Upload from native file picker

**Prompt:**

```
Implement upload:

1. Multi-select via @tauri-apps/plugin-dialog open()
2. Queue in React state (port pattern from app/src/hooks/useFileUpload.ts but API-based)
3. For each file: @tgdrive/client uploadDriveFile() with transfer id + subscribeTransferEvents
4. If file > 500MB show warning matching API cap

Optional Rust: read file path and stream multipart from Rust if browser FormData struggles with large files — only if needed

Integrate upload button + drag-drop onto grid (HTML onDrop reading file paths via Tauri fs or dialog)
```

**Verify:** Upload 2+ files with progress; files appear in grid after refresh.

---

### Step 2.3 — Delete, move, search

**Prompt:**

```
Add drive mutations to desktop DriveBrowser:

- deleteDriveFile, moveDriveFiles, searchDriveFiles from @tgdrive/client
- Confirm dialog (sweetalert2 or native confirm) before delete
- Port DriveSearchMove UI from v2/web/src/components/drive/DriveSearchMove.tsx

Match web keyboard shortcuts only if trivial
```

**Verify:** Delete, move, search work on desktop against API.

---

### Step 2.4 — Transfer history panel

**Prompt:**

```
Add TransferPanel / CommandCenter lite:

- Show active uploads/downloads with percent from SSE
- Optional: fetch hub transfers from GET /me/hub/transfers if exposed in @tgdrive/client

Port visual style from v2/web CommandCenter.tsx simplified
```

**Verify:** Multiple concurrent transfers show independent progress.

---

## Phase D3 — Native polish

### Step 3.1 — OS drag-and-drop upload

**Prompt:**

```
Improve drag-drop upload on dashboard grid:

- Follow app/src/components/dashboard/ExternalDropBlocker.tsx and SidebarItem.tsx comments (dragDropEnabled: false, use DOM events)
- On drop: resolve file paths, enqueue upload queue
- Visual overlay when dragging files over window

Reference v1 app/ implementation, implement against v2 API upload
```

**Verify:** Drag files from Windows Explorer into app → upload starts.

---

### Step 3.2 — Auto-updater

**Prompt:**

```
Wire Tauri updater for v2/desktop:

- tauri-plugin-updater in Rust + JS check on startup (optional prompt)
- New endpoint or latest.json path for v2-desktop releases on GitHub
- Document TAURI_SIGNING_PRIVATE_KEY in v2/desktop/README.md
- Copy pubkey pattern from app/src-tauri/tauri.conf.json but use new key pair for v2 desktop if separate product

version in tauri.conf.json: 2.0.0
```

**Verify:** `npm run tauri build` produces updatable bundle config (signing may be CI-only).

---

### Step 3.3 — System tray + settings

**Prompt:**

```
Add:

1. System tray icon with menu: Open, Pause uploads (flag), Quit
2. Settings page: API URL, logout, app version, link to /privacy (open in browser via plugin-shell)
3. fetchUsage() in settings — show bandwidth/plan from API

Use tauri-plugin-shell for external URLs only
```

**Verify:** Tray works; settings persist API URL.

---

### Step 3.4 — Google OAuth (optional)

**Prompt:**

```
Add Google sign-in for desktop:

1. Register tauri deep link scheme tgdrive://auth/oauth-complete
2. Flow: open system browser to API Google auth URL with redirect to web callback that redirects to tgdrive://...
3. Desktop listens for deep link, extracts tokens, setTokens()

Reference v2/web/src/app/auth/oauth-complete/page.tsx

If too heavy, ship email-only and document OAuth as follow-up
```

**Verify:** Google login completes and lands on dashboard.

---

## Phase D4 — Release

### Step 4.1 — Production config + docs

**Prompt:**

```
Finalize v2/desktop for beta:

1. .env.production.example with VITE_API_URL=https://api.yourdomain.com
2. Update v2/DEPLOY.md section: desktop builds optional, API CORS must allow desktop (or no CORS for Tauri native fetch)
3. Update v2/README.md and DESKTOP_ROADMAP.md status
4. Version 2.0.0-beta.1

Check API CORS in v2/api — ensure desktop Origin or disable credential CORS issues for Bearer-only auth
```

---

### Step 4.2 — Release artifacts

**Prompt:**

```
Complete .github/workflows/desktop-v2.yml:

- On tag v2-desktop-v*: build all platforms, attach to GitHub Release
- Generate latest.json for Tauri updater
- Reuse AppImage patch steps from .github/workflows/release.yml if Linux AppImage fails on CI

Document install instructions for Windows (msi/exe), macOS (dmg), Linux (AppImage)
```

**Done:** [`.github/workflows/desktop-v2.yml`](../../.github/workflows/desktop-v2.yml) — tag `v2-desktop-v*` → draft release → matrix build (Win/Linux/macOS x64+arm64) → AppImage patch → `latest-v2-desktop.json` on `v2-desktop-latest` → publish release. Manual `workflow_dispatch` uploads artifacts. [v2/desktop/INSTALL.md](../desktop/INSTALL.md).

**Verify:**

1. Workflow YAML is valid (Actions tab or `actionlint` if available).
2. Repo secrets: `TAURI_SIGNING_PRIVATE_KEY` (+ optional password).
3. Optional repo variables: `DESKTOP_VITE_API_URL`, `DESKTOP_VITE_WEB_URL`.
4. Push tag: `git tag v2-desktop-v2.0.0-beta.1 && git push origin v2-desktop-v2.0.0-beta.1` — confirm release assets and `v2-desktop-latest` manifest.

---

## Phase D5 — Later (optional prompts)

### Step 5.1 — Offline upload queue

```
Add IndexedDB queue in v2/desktop: when offline or API fail, persist upload jobs; flush when online. Do not add Telegram logic locally.
```

**Done:** `upload-queue-db.ts`, `upload-retry.ts`, `useNetworkStatus` (`/health` probe), `useFileUpload` deferred status + restore on launch.

**Verify:**

1. Queue files while API is down → items show as **waiting** in Transfers.
2. Restart app → toast “Restored N queued upload(s)”.
3. Bring API back → uploads start automatically.

### Step 5.2 — Extract shared UI package

```
Create @tgdrive/ui with DriveBrowser, FileCard, AccountSidebar shared between v2/web and v2/desktop. Use peer deps react, tailwind.
```

**Done:** [`v2/packages/ui`](../packages/ui) — `FileCard`, `FileExplorer`, `DriveBrowserLayout`, `AccountSidebarView`, shared `format` / `file-types`. Web and desktop re-export or compose via slots.

**Verify:** `npm run build` in `v2/web` and `v2/desktop`.

### Step 5.3 — v1 cloud migration

```
In legacy app/: add "Sign in with Telegram Drive Cloud" mode that points to v2 API — OR document that users install v2/desktop instead. No new Grammers features.
```

---

## Quick reference: files to port

| v2 web source | Desktop use |
|---------------|-------------|
| `src/lib/api.ts` | → `@tgdrive/client` |
| `src/lib/transfer.ts` | → `@tgdrive/client` |
| `src/app/login/page.tsx` | → `pages/Login.tsx` |
| `src/app/dashboard/page.tsx` | → `pages/Dashboard.tsx` |
| `src/components/drive/DriveBrowser.tsx` | → `components/drive/` |
| `src/components/dashboard/AccountSidebar.tsx` | → `components/dashboard/` |
| `app/src/hooks/useFileUpload.ts` | Queue pattern only |
| `app/src-tauri/tauri.conf.json` | CSP, window, updater template |

---

## Session checklist (for you / the agent)

Before each coding session:

1. API running and reachable at `VITE_API_URL`
2. Last step's **Verify** passed
3. Paste **one** prompt from this doc
4. After implementation, run verify commands and commit (if you use git)

---

## Estimated calendar

| Phase | Steps | ~Weeks |
|-------|-------|--------|
| D0 | 0.1–0.6 | 1–2 |
| D1 | 1.1–1.4 | 3–4 |
| D2 | 2.1–2.4 | 3–4 |
| D3 | 3.1–3.4 | 2–3 |
| D4 | 4.1–4.2 | 1–2 |
| **Total** | | **10–14** |

---

*Start with Step 0.1 prompt in a fresh agent chat when ready to code.*
