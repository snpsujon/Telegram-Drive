# v2 Android Client — Decision, Plan & Step-by-Step Prompts

**Last updated:** 2026-05-26  
**Version target:** `2.0.0-beta.1` (aligned with desktop)  
**Companion:** [ANDROID_ROADMAP.md](./ANDROID_ROADMAP.md)  
**Mirror of:** [DESKTOP_IMPLEMENTATION_PLAN.md](./DESKTOP_IMPLEMENTATION_PLAN.md) — same API, same shared packages, mobile-native shell

**Progress:** **A0–A5.3 complete.** A5.1 offline upload queue, A5.2 Hub / Command Center tab, and A5.3 opt-in FCM transfer-complete notifications are implemented. **Prerequisite:** Desktop D0–D4 beta complete ([DESKTOP_ROADMAP.md](./DESKTOP_ROADMAP.md)).

---

## Final decision (our best option)

| Layer | Choice |
|-------|--------|
| **Shell** | **Tauri 2 Android** inside existing `v2/desktop/` |
| **UI** | **Same Vite + React 19 + Tailwind 4** — responsive layout + platform guards |
| **Backend** | **v2 Go API only** — JWT, drive REST, transfer SSE |
| **Telegram** | **Never on device** — sessions stay on server |
| **Shared code** | `@tgdrive/client`, `@tgdrive/ui` (extend platform type for `android`) |
| **Not doing** | Second React Native app (unless Tauri Android blocked), Grammers, local MTProto, PC folder sync on phone |

**Why:** Desktop already proved the thin-client model. Android = same HTTP + SSE + most React screens, with mobile pickers, app links, and Play Store release instead of tray/updater.

---

## Prerequisites (before Step 1)

- [ ] v2 API runs locally or stable prod URL
- [ ] Desktop beta verified: login, link, browse, upload, download on Win/macOS/Linux
- [ ] [Android Studio](https://developer.android.com/studio) + SDK + emulator or USB device
- [ ] [Tauri Android prerequisites](https://v2.tauri.app/start/prerequisites/#android)
- [ ] Node 18+, Rust toolchain (same as desktop)

**Default API URL:** `http://10.0.2.2:8080` for emulator (maps to host `localhost`); physical device uses LAN IP or prod URL in `.env`.

---

## How to use these prompts

1. Complete steps **in order** — each assumes the previous one merged.
2. Copy the **Prompt** block into a new Cursor chat (or continue one thread).
3. Run **Verify** before moving on.
4. One step ≈ one PR-sized chunk.
5. When a step says “port from desktop,” open the cited `v2/desktop/src/...` file — do not re-read from web unless desktop diverged.

**Desktop ↔ Android step map**

| Android | Desktop equivalent |
|---------|-------------------|
| A0 | D0 |
| A1 | D1 |
| A2 | D2 |
| A3 | D3 (minus tray / drag-drop) |
| A4 | D4 (Play Store instead of GitHub updater MSI) |
| A5 | D5 (optional) |

---

## Phase A0 — Foundation

### Step 0.1 — Add Tauri Android target

**Goal:** `tauri android dev` opens app on emulator/device.

**Prompt:**

```
Extend v2/desktop for Tauri 2 Android (do not create a separate Telegram implementation):

1. From v2/desktop, run/document: npm run tauri android init
2. Update src-tauri/tauri.conf.json:
   - Add android bundle config (identifier com.telegramdrive.app or com.telegramdrive.android)
   - deep-link plugin: android scheme tgdrive for OAuth (mirror desktop desktop.schemes)
   - Disable or omit desktop-only plugins on Android where unsupported (tray, updater, single-instance)
3. Add npm scripts in v2/desktop/package.json:
   - "tauri:android:dev": "tauri android dev"
   - "tauri:android:build": "tauri android build"
4. Add v2/desktop/ANDROID.md with emulator API URL note (10.0.2.2:8080)
5. lib.rs already has mobile_entry_point — ensure Android build compiles

Do NOT add Grammers. Do NOT duplicate src/ into v2/android/ unless init forces gen/android only.

Link v2/README.md and ANDROID_ROADMAP.md from ANDROID.md.
```

**Verify:**

```powershell
cd v2/desktop
npm run tauri android dev
```

App opens; placeholder or existing desktop UI visible (may be cramped — fixed in 0.3).

---

### Step 0.2 — Android platform in `@tgdrive/client`

**Goal:** API requests tagged `X-Client: android/2.0.0-beta.1`.

**Prompt:**

```
Update v2/packages/client/src/platform.ts:

1. ClientPlatform = "web" | "desktop" | "android"
2. ANDROID_VERSION = "2.0.0-beta.1"
3. getClientHeader(): android → `android/${ANDROID_VERSION}`
4. Export setClientPlatform("android")

In v2/desktop/src/main.tsx (or app entry):
- If import.meta.env.TAURI_PLATFORM === "android", call setClientPlatform("android")
- Else if desktop Tauri, setClientPlatform("desktop")
- Document in packages/client/README.md

Do not break web default.
```

**Verify:** Network tab or API logs show `X-Client: android/2.0.0-beta.1` from Android dev build.

---

### Step 0.3 — Responsive mobile shell

**Goal:** Login and dashboard usable on phone width.

**Prompt:**

```
Add mobile layout to v2/desktop (shared with Android):

1. Create src/lib/platform.ts:
   - isAndroid, isDesktop, isTauri from import.meta.env.TAURI_PLATFORM
2. Create src/components/MobileShell.tsx:
   - Bottom nav: Drive (/dashboard), Transfers (anchor or route), Settings (/settings)
   - Hide desktop-only: SyncFolderRunner, UpdateBanner on Android, system tray hooks
3. Update AuthenticatedLayout:
   - Desktop: keep sidebar layout
   - Android: MobileShell + single column main
4. Tailwind: touch-friendly buttons (min-h-11), safe-area padding

Reference desktop pages: LoginPage, DashboardPage, SettingsPage — no feature changes yet.

Match dark theme from desktop login.
```

**Verify:** Emulator 390×844 — login form and nav usable without horizontal scroll.

---

### Step 0.4 — Secure token storage on Android

**Goal:** Tokens survive app restart (same as desktop 0.3).

**Prompt:**

```
Ensure v2/desktop/src/lib/token-store.ts works on Android:

1. plugin-store on Android for access + refresh tokens
2. Hydrate localStorage from store on cold start (before Router)
3. Test logout clears both

No custom Rust unless plugin-store fails on Android — then thin invoke set/get tokens.

Match @tgdrive/client AuthTokens type.
```

**Verify:** Login → force-stop app → reopen → still on dashboard.

---

### Step 0.5 — Network security + API URL

**Goal:** HTTPS prod API and dev LAN/10.0.2.2 work.

**Prompt:**

```
Android networking for v2/desktop:

1. Document VITE_API_URL for:
   - Emulator: http://10.0.2.2:8080
   - Device: http://<LAN-IP>:8080 or prod https://api.example.com
2. If needed, add Android network security config in src-tauri/gen/android for cleartext dev only (debug manifest)
3. Settings page: API override saved to plugin-store (already on desktop) — verify on Android
4. Optional: useNetworkStatus /health probe — port from desktop hooks/useNetworkStatus.ts

Update ANDROID.md troubleshooting section.
```

**Verify:** Login against local API from emulator and from physical device on same Wi‑Fi.

---

### Step 0.6 — CI draft (AAB)

**Goal:** GitHub Actions can build Android artifact.

**Prompt:**

```
Add .github/workflows/android-v2.yml:

- Trigger: workflow_dispatch and tags v2-android-v*
- Setup: JDK 17, Android SDK, Rust, Node
- working-directory: v2/desktop
- steps: npm ci, npm run tauri android build
- Upload .apk or .aab artifact (unsigned OK for draft)
- Document signing secrets (keystore base64, passwords) in ANDROID.md — no secrets in repo

Reference .github/workflows/desktop-v2.yml for Node/Rust cache patterns.
```

**Verify:** Workflow YAML valid; optional local `npm run tauri android build` if SDK installed.

---

## Phase A1 — Drive read path

### Step 1.1 — Dashboard + account switcher

**Prompt:**

```
Port desktop dashboard shell to Android layout:

1. Use v2/desktop/src/pages/DashboardPage.tsx and components/dashboard/AccountSidebar.tsx
2. On Android: account switcher as bottom sheet or dropdown in header (not fixed wide sidebar)
3. listTelegramAccounts(), fetchMe(), account-selection.ts localStorage keys — same as desktop
4. Empty state: CTA to /link

Use @tgdrive/client only. Use @tgdrive/ui AccountSidebarView if it reduces duplication.
```

**Verify:** Dashboard lists linked TG accounts on emulator.

---

### Step 1.2 — Link Telegram wizard

**Prompt:**

```
Ensure /link works on Android:

Port v2/desktop/src/pages/LinkPage.tsx + TelegramLinkWizard.tsx + TelegramApiCredentialsNote.tsx

- Full flow: createTelegramAccount, linkRequestCode, linkSignIn, linkPassword
- Keyboard-safe forms (scroll on focus)
- On success → /dashboard

No changes to v2/api.
```

**Verify:** Link one account end-to-end on device.

---

### Step 1.3 — Folders + file grid (read-only)

**Prompt:**

```
Integrate drive browsing on Android Dashboard:

1. Port v2/desktop/src/components/drive/DriveBrowser.tsx (or compose @tgdrive/ui DriveBrowserLayout + FileExplorer)
2. listFolders, listFiles with virtualized grid — reduce column count on narrow width (2 cols phone, 4+ tablet)
3. Read-only: tap file → toast "Download in next step"
4. Pull-to-refresh on folder view (touch gesture)

Reference desktop FileCard, FileTypeIcon. dragDropEnabled irrelevant on Android — use FAB for upload later.
```

**Verify:** Browse Saved Messages and [TD] folders; scroll large folders smoothly on emulator.

---

### Step 1.4 — Thumbnails and preview

**Prompt:**

```
Wire thumbnails and preview on Android:

1. Port desktop PreviewModal, MediaPlayer, PdfViewer patterns
2. CSP / WebView: allow img-src and media-src for API host (tauri.conf android section)
3. Pinch-zoom optional for images
4. Fallback: open video/PDF in external app via tauri-plugin-opener / shell if inline player fails

Same media URL + token approach as desktop FileCard.
```

**Verify:** Image thumbnail loads; tap opens preview on device.

---

## Phase A2 — Transfers

### Step 2.1 — Download to device storage

**Prompt:**

```
Implement download on Android (mirror desktop Step 2.1):

Frontend:
- use @tgdrive/client downloadDriveFile() + subscribeTransferEvents()
- On download tap: pick folder or default to Downloads via Tauri/Rust command

Rust (src-tauri/src/commands/download.rs):
- Add #[cfg(target_os = "android")] path: stream HTTP to app-scoped Downloads or user-picked URI
- cmd_download_to_path(url, dest_path, auth_header) — reuse desktop streaming logic where possible
- Emit progress events to frontend

TransfersPanel at bottom or Transfers tab — port v2/desktop/src/components/transfer/TransfersPanel.tsx

Handle ApiRequestError 402 with user-visible message (bandwidth).
```

**Verify:** Download a file; appears in Downloads (or chosen folder); progress visible.

---

### Step 2.2 — Upload from system picker

**Prompt:**

```
Implement upload on Android (mirror desktop Step 2.2):

1. FAB or toolbar button → Tauri dialog / Android picker for multi-select files
2. Queue in React (port useFileUpload from v2/desktop/src/hooks/useFileUpload.ts)
3. uploadDriveFile() + SSE per file; warn if > 500MB
4. If FormData from content:// URI fails, Rust command: read URI stream → multipart to API with Authorization header

Show queue in TransfersPanel. Refresh grid after upload completes.
```

**Verify:** Upload 2+ files from device gallery/files; progress shown; files appear after refresh.

---

### Step 2.3 — Delete, move, search

**Prompt:**

```
Add drive mutations on Android (mirror desktop Step 2.3):

- deleteDriveFile, moveDriveFiles, searchDriveFiles from @tgdrive/client
- Long-press or ⋮ menu on FileCard for delete/move
- Port DriveSearchMove from v2/desktop — collapsible search on mobile header
- confirm-alert.ts or native confirm before delete

Match web/desktop API behavior.
```

**Verify:** Delete, move, search on emulator against API.

---

### Step 2.4 — Transfer history panel

**Prompt:**

```
Transfers experience on Android:

1. Dedicated route /transfers or bottom nav tab
2. Active uploads/downloads with SSE percent — TransfersPanel
3. Optional: fetchHubTransfers() for history list (desktop CommandCenterLite pattern)

Port v2/desktop/src/components/dashboard/CommandCenterLite.tsx if useful for recent activity.
```

**Verify:** Two concurrent transfers show independent progress.

---

## Phase A3 — Mobile polish

### Step 3.1 — Share intent (receive files)

**Prompt:**

```
Android share target (replaces desktop drag-drop Step 3.1):

1. Register intent filter ACTION_SEND / SEND_MULTIPLE for images, video, application/*
2. Tauri plugin or Rust: on new intent, extract content URIs → enqueue upload to current account/folder (or prompt folder if none)
3. UI: toast "Added N files from share"

Do not implement Explorer-style drag on Android.

Reference desktop upload queue; destination folder = last browsed folder or Saved Messages default.
```

**Verify:** Gallery → Share → Telegram Drive → files enqueue and upload.

---

### Step 3.2 — Google OAuth (app link)

**Prompt:**

```
Google sign-in on Android (mirror desktop Step 3.4):

1. tauri-plugin-deep-link android scheme tgdrive://auth/oauth-complete
2. GoogleSignInButton opens Custom Tab / browser to API Google URL with ?client=android (or desktop param if API unified)
3. OAuthDeepLinkListener sets tokens — port v2/desktop/src/components/OAuthDeepLinkListener.tsx
4. LoginPage shows Google button when fetchGoogleAuthEnabled()

Test on physical device (emulator may differ for Chrome tabs).

If API needs change, add android redirect in handler only — minimal diff.
```

**Verify:** Google login lands on dashboard on device.

---

### Step 3.3 — Settings + usage + external links

**Prompt:**

```
Android settings parity with desktop SettingsPage:

1. API URL override, logout, app version
2. fetchUsage() — bandwidth/plan display
3. Open privacy / billing in browser via tauri-plugin-opener (shell)
4. Hide "PC folder sync" section when isAndroid

Optional: biometric app lock using local plugin (document as experimental).
```

**Verify:** Settings persist; usage loads; external link opens browser.

---

### Step 3.4 — Register + password flows (optional)

**Prompt:**

```
Add mobile routes if not present:

- /register — port fields from v2/web/src/app/register/page.tsx (email, password)
- /forgot-password, /reset-password — deep link from email may open web; document hybrid approach

Or: "Create account" opens web register URL in browser for MVP.

Keep scope minimal — email login required for MVP.
```

**Verify:** New user can register from phone OR via web link documented in ANDROID.md.

---

## Phase A4 — Play Store release

### Step 4.1 — Production config + docs

**Prompt:**

```
Finalize Android beta config:

1. v2/desktop/.env.production.android.example with VITE_API_URL=https://api.yourdomain.com
2. versionName 2.0.0-beta.1, versionCode 1 in tauri android bundle
3. Update v2/DEPLOY.md — Android optional; API CORS not required for Bearer-only native fetch
4. Update ANDROID_ROADMAP.md status section
5. Privacy policy URL in Play Console points to web /privacy
```

**Verify:** Release build points at prod API; login works.

---

### Step 4.2 — Signed AAB + Play internal track

**Prompt:**

```
Complete .github/workflows/android-v2.yml:

- On tag v2-android-v*: build signed AAB (secrets: ANDROID_KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD)
- Upload artifact to GitHub Release
- Document Play Console steps in v2/desktop/ANDROID.md:
  - Internal testing
  - Data safety form (account data, files on device)
  - Content rating questionnaire

No Tauri updater on Android — store updates only.
```

**Verify:**

1. Tag `v2-android-v2.0.0-beta.1` produces AAB in CI (or local signed build).
2. Install internal track build on physical device.

---

## Phase A5 — Later (optional prompts)

### Step 5.1 — Offline upload queue

**Prompt:**

```
Port desktop offline queue to Android:

- Reuse v2/desktop/src/lib/upload-queue-db.ts (IndexedDB) OR SQLite if WebView storage unreliable
- useNetworkStatus /health probe
- useFileUpload deferred status + restore on launch
- Foreground notification while flushing queue (optional)

Do not add Telegram logic locally.
```

**Verify:** Airplane mode queue → online → uploads resume.

---

### Step 5.2 — Hub / Command Center tab

**Prompt:**

```
Optional native Command Center:

- fetchHubDashboard, hubSearch, fetchHubTransfers from @tgdrive/client
- New tab or section in dashboard header
- Port CommandCenterLite layout for phone

Skip teams/shares admin — link to web.
```

**Done:** Android bottom navigation includes a `/hub` Command Center page with dashboard summary, cross-account search, recent files, server transfer history, and browser links for teams/shares.

---

### Step 5.3 — Push on transfer complete

**Prompt:**

```
Optional FCM:

- Device token registration endpoint on API (if not exists, stub doc only)
- Notify when upload/download completes in background
- User opt-in in Settings

Defer if API has no push infrastructure.
```

**Done:** The API exposes authenticated Android FCM device registration and sends transfer-complete notifications when Firebase is configured. Android Settings supplies explicit opt-in, permission/token handling, and notification display through the `transfers` channel.

---

## Quick reference: what to copy from desktop

| Desktop source | Android use |
|----------------|-------------|
| `src/main.tsx` | Add `setClientPlatform("android")` branch |
| `src/lib/token-store.ts` | Same |
| `src/pages/LoginPage.tsx` | Same + mobile layout |
| `src/pages/DashboardPage.tsx` | Same + bottom nav |
| `src/pages/LinkPage.tsx` | Same |
| `src/pages/SettingsPage.tsx` | Hide PC sync |
| `src/components/drive/*` | Same + touch menus |
| `src/hooks/useFileUpload.ts` | Same + content URI handling |
| `src/hooks/useFileDownload.ts` | Same + Downloads path |
| `src/components/transfer/TransfersPanel.tsx` | Transfers tab |
| `src/components/OAuthDeepLinkListener.tsx` | App link |
| `src-tauri/src/commands/download.rs` | Extend for Android paths |
| `@tgdrive/client` | All HTTP |
| `@tgdrive/ui` | FileCard, FileExplorer, layouts |

**Do not port to Android**

| Desktop-only | Reason |
|--------------|--------|
| `SyncFolderRunner.tsx` | PC folder watcher |
| `useUpdateCheck.ts` / UpdateBanner | Use Play Store |
| `system-tray.ts` | N/A |
| `useOsFileDrop.ts` | Use share intent instead |

---

## Master prompt — “implement like desktop” (full parity)

Use this when you want one agent session to implement a **large slice** (after A0 is done). Adjust phase scope.

```
Implement Telegram Drive v2 Android client feature parity with v2/desktop (Tauri beta), NOT v1 Grammers.

Rules:
- Telegram/MTProto ONLY on v2 Go API. No grammers, no local session files.
- Reuse @tgdrive/client and @tgdrive/ui. setClientPlatform("android") at startup.
- Work in v2/desktop: add Tauri Android target if missing; branch UI with src/lib/platform.ts (isAndroid / isDesktop).
- Port behavior from v2/desktop/src, not from scratch from v2/web, unless desktop file missing.
- Match desktop API usage: login, refresh tokens in plugin-store, listTelegramAccounts, link wizard, DriveBrowser, uploadDriveFile/downloadDriveFile + subscribeTransferEvents, delete/move/search, Settings fetchUsage, Google OAuth via tgdrive://auth/oauth-complete.
- Mobile replacements: bottom nav instead of sidebar; system file picker + share intent instead of drag-drop; download to Downloads instead of save-as dialog; no tray, no PC folder sync, no Tauri updater (Play Store later).
- Handle 402 bandwidth errors in transfer UI.
- Responsive Tailwind; 2-column grid on phone.

Current phase: [A0 | A1 | A2 | A3 | A4] — only implement steps for this phase from v2/docs/ANDROID_IMPLEMENTATION_PLAN.md.

Verify: npm run tauri android dev on emulator; document API URL 10.0.2.2:8080 for local API.

Do not modify v2/api unless Android OAuth requires ?client=android redirect — keep diff minimal.
```

---

## Session checklist

Before each coding session:

1. API running and reachable from emulator/device (`10.0.2.2` or prod URL)
2. Desktop beta behavior confirmed for feature you are porting
3. Paste **one** prompt from this doc (or the master prompt with a single phase)
4. Run verify steps; commit only if user asked

---

## Estimated calendar

| Phase | Steps | ~Weeks |
|-------|-------|--------|
| A0 | 0.1–0.6 | 1–2 |
| A1 | 1.1–1.4 | 2–3 |
| A2 | 2.1–2.4 | 3–4 |
| A3 | 3.1–3.4 | 2 |
| A4 | 4.1–4.2 | 2–3 |
| **Total** | | **10–14** |

---

*Start with Step 0.1 in a fresh agent chat when desktop beta is installed and API is reachable from an emulator.*
