# Telegram Drive v2 — Desktop Client Roadmap

**Status:** Beta (`2.0.0-beta.1`)  
**Last updated:** 2026-05-24  
**Depends on:** [ROADMAP.md](../ROADMAP.md) (web SaaS phases 0–4), [FEATURES_IMPLEMENTED.md](./FEATURES_IMPLEMENTED.md)  
**Implementation:** [DESKTOP_IMPLEMENTATION_PLAN.md](./DESKTOP_IMPLEMENTATION_PLAN.md) — step-by-step prompts

---

## 1. Executive summary

| Question | Recommendation |
|----------|----------------|
| **Best stack?** | **Tauri 2** (Rust shell) + **Vite + React + TypeScript** UI |
| **Telegram logic where?** | **Only on v2 Go API** — desktop is a thin client (no Grammers in the app) |
| **Reuse what?** | v1 `app/` for **native patterns** (dialogs, FS, updater, drag-drop); v2 `web/` for **API client + drive UX** |
| **Where in repo?** | New `v2/desktop/` (do not embed MTProto in `app/` long-term) |
| **Fastest MVP?** | 6–8 weeks after v2 web drive is stable; 10–14 weeks for v1-class native polish |

**Do not** ship a second Telegram implementation on desktop. v1 proved local MTProto works; v2’s SaaS model requires the server to own sessions.

---

## 2. Why desktop still matters (with v2 web live)

Web + PWA (`manifest.json`, `sw.js`) covers “install from browser,” but desktop wins on:

| Capability | Web / PWA | Desktop (Tauri) |
|------------|-----------|-----------------|
| Save-as to arbitrary path | Download only | Native **save dialog** + resume |
| Drag files **from Explorer/Finder** into app | Limited | Reliable (v1 already solved this) |
| Large upload queue (multi-GB, background) | Tab sleep, memory | **Background process** + tray |
| Auto-update channel | Browser cache | **Tauri updater** (you already ship this for v1) |
| System integration | Weak | Tray, protocol handler `tgdrive://`, file associations (later) |
| Offline | Poor | Optional **queued uploads** (IndexedDB → sync when online) |

Desktop is **Phase 5** in [ROADMAP.md](../ROADMAP.md) — start after web MVP is stable in production, not in parallel with core API work.

---

## 3. Architecture choice (options compared)

```mermaid
flowchart LR
    subgraph Desktop["v2/desktop — Tauri 2"]
        UI["Vite + React UI"]
        Native["Rust: FS, dialog, updater, tray"]
    end

    subgraph SaaS["v2 SaaS — unchanged"]
        API["Go API :8080"]
        TG["gotd workers"]
    end

    UI -->|HTTPS JWT + SSE| API
    Native --> UI
    API --> TG
```

### Option A — **Tauri + dedicated Vite client** (recommended)

- New `v2/desktop/` calls the same REST/SSE as `v2/web`.
- Port or share UI from `v2/web/src/components/drive/*` and `v2/web/src/lib/*`.
- Rust side: file pickers, download to disk, updater, optional local cache — **no** `grammers-client`.

| Pros | Cons |
|------|------|
| Matches v2 security model (encrypted sessions on server) | Two UIs to maintain unless you extract a shared package |
| Reuses v1 release CI patterns | Initial port effort from Next → Vite pages |
| Small binaries, native feel | Rust toolchain required for contributors |

### Option B — Tauri shell loading hosted Next.js URL

- WebView → `https://your-domain.com/dashboard`.

| Pros | Cons |
|------|------|
| Fastest path (days, not weeks) | OAuth redirects, cookies, CORS, offline = fragile |
| Zero UI duplication | Feels like “browser in a frame”; weak offline story |
| | `output: "standalone"` today — not designed for embedded WebView |

**Verdict:** Good for **internal dogfood only**, not the product desktop.

### Option C — Electron

| Pros | Cons |
|------|------|
| Familiar to many teams | ~150MB+ installs; higher RAM |
| | You already invested in Tauri v1 + signing + AppImage CI |

**Verdict:** Skip unless you abandon Rust entirely.

### Option D — Extend v1 `app/` in place (Grammers local)

| Pros | Cons |
|------|------|
| Fastest “desktop that works” | **Two products**: no SaaS login, no multi-account cloud, privacy story differs |
| | Duplicates Telegram logic; fights v2 direction |

**Verdict:** Maintenance mode only. Optional **v1.2 “cloud mode”** later (login to v2 API) is a bridge, not the main v2 desktop.

### Option E — PWA only (no native app)

| Pros | Cons |
|------|------|
| Zero extra repo | No real save-as, weak drag-drop, no tray/updater |
| Already started in v2 web | Power users expect a `.exe` / `.dmg` |

**Verdict:** Keep PWA; **add** native desktop for parity with v1 marketing.

---

## 4. Recommended target layout

```
v2/
  api/                    # unchanged — single Telegram implementation
  web/                    # Next.js — canonical web UI
  desktop/                # NEW — Tauri 2 + Vite + React
    src/                  # UI (pages: login, dashboard, drive, settings)
    src-tauri/            # Rust: commands for FS, paths, updater
  packages/
    client/               # OPTIONAL — shared api.ts, auth.ts, transfer.ts, types
```

**Shared package (recommended by Phase D2):** extract `v2/web/src/lib/{api,auth,transfer,types,api-url}.ts` into `v2/packages/client` so web and desktop do not fork HTTP logic.

**UI sharing strategy:**

| Approach | When |
|----------|------|
| Copy drive components once | Phase D1–D2 (fastest) |
| `@tgdrive/ui` package | When desktop + web diverge on styling |
| Do **not** embed Next.js inside Tauri | Always |

---

## 5. What desktop calls (v2 API — already exists)

Map v1 `invoke` → v2 HTTP (desktop uses the same as web):

| Feature | v2 API (today) | Desktop notes |
|---------|----------------|---------------|
| SaaS login / refresh | `POST /auth/login`, refresh flow | Store tokens in Tauri secure store |
| Link Telegram | `POST /tg-accounts`, link/relink endpoints | Wizard UI like web |
| List folders / files | Drive routes under `/tg-accounts/{id}/...` | Virtual grid from v1/v2 web |
| Upload | Multipart + **SSE** progress | Add **native file path** → read in Rust, stream to API |
| Download | Download endpoint + SSE | Rust: save dialog + write chunks to disk |
| Search / move / delete | Drive ops handlers | Port `DriveSearchMove` behavior |
| Stream / preview | Media routes + tokens | WebView or open system player |
| Bandwidth / billing | 402 + usage endpoints | Show in settings |
| Hub / command center | `/me/hub/*` | Optional v2 differentiator panel |

**Remaining gaps (post-beta):**

| Gap | Priority | Status |
|-----|----------|--------|
| Resumable multi-GB upload | High for desktop | API: tus/S3 staging or chunked upload session |
| Desktop OAuth redirect | Medium | Done — `tgdrive://auth/oauth-complete` + `?client=desktop` |
| `X-Client: desktop/2.0.0-beta.1` | Low | Done |
| Offline upload queue | D5.1 | Done |
| Shared UI package (`@tgdrive/ui`) | D5.2 | Done |
| Signed release CI + install docs | D4.2 | Done |

---

## 6. Phased delivery plan

### Phase D0 — Foundation ✅

**Goal:** Empty Tauri app that logs into v2 API and shows “connected.”

- [x] `v2/desktop/` — Tauri 2 + Vite + React + Tailwind
- [x] `VITE_API_URL` + runtime override in Settings
- [x] Email/password auth + `@tgdrive/client`
- [x] Token storage: plugin-store + localStorage
- [x] CI: `.github/workflows/desktop-v2.yml`

### Phase D1 — Drive read path ✅

- [x] Account sidebar, link wizard, virtualized file grid
- [x] Thumbnails, preview, PDF/media players

### Phase D2 — Transfers ✅

- [x] Rust upload/download, SSE progress, delete/move/search
- [x] Transfers panel + command center lite

### Phase D3 — Native polish ✅

- [x] OS drag-and-drop upload
- [x] Tauri updater config + startup check
- [x] System tray (open, pause uploads, quit)
- [x] Google OAuth via `tgdrive://auth/oauth-complete`
- [x] Settings: usage, privacy link, bandwidth (402) in transfer errors

### Phase D4 — Ship ✅ (beta)

- [x] **4.1** Production config (`.env.production.example`), DEPLOY.md, docs, version `2.0.0-beta.1`, CORS notes
- [x] **4.2** GitHub Actions release on `v2-desktop-v*`, `latest-v2-desktop.json`, AppImage patch, [INSTALL.md](../desktop/INSTALL.md)

**Exit (beta):** Tag a release → CI publishes installers; users follow INSTALL.md.

### Phase D5 — Advanced (post-beta, optional)

- [x] Offline upload queue (IndexedDB; flush when API is back online).
- [x] Shared UI package [`@tgdrive/ui`](../packages/ui) — `FileCard`, `DriveBrowserLayout`, `AccountSidebarView`.
- [ ] Local encrypted cache of thumbnails (not full files by default).
- [x] PC folder sync (watcher → upload) — Settings → PC folder sync.
- [ ] Two-way sync (cloud → PC downloads into sync folder).
- [ ] v1 migration wizard: “Sign in with cloud account” for existing v1 users.

---

## 7. Auth & OAuth on desktop

| Method | Approach |
|--------|----------|
| Email / password | Direct `POST /auth/login` — trivial |
| Google OAuth | **Custom URL scheme** `tgdrive://auth/oauth-complete?...` registered in Tauri; web callback page redirects to scheme |
| Token refresh | Same as web `refresh` cookie or body — store refresh token securely in Rust store |
| Self-hosted API | Settings field: API base URL (required for self-host edition) |

Register redirect URI in Google Cloud Console for both web and desktop schemes.

---

## 8. What to reuse from v1 vs v2

| Source | Reuse |
|--------|--------|
| `app/src-tauri/` | Updater config, CI AppImage patch, dialog/fs plugins, **not** `commands/auth.rs` / Grammers |
| `app/src/hooks/useFileUpload.ts` | Queue + event listen pattern → adapt to HTTP+SSE |
| `app/src/components/dashboard/*` | Virtual grid, drag-drop UX |
| `v2/web/src/lib/api.ts` | Extract to shared package |
| `v2/web/src/components/drive/*` | Visual parity for drive |
| `v2/web/src/lib/transfer.ts` | SSE progress — use as-is |

---

## 9. Timeline (relative to today)

Assumes v2 web drive is **production-stable** (Phases 1–3 of main ROADMAP largely done — your repo shows strong progress).

| Milestone | Duration | Cumulative |
|-----------|----------|------------|
| D0 Foundation | 1–2 wk | ~2 wk |
| D1 Read-only drive | 2–3 wk | ~5 wk |
| D2 Transfers | 3–4 wk | ~9 wk |
| D3 Native polish | 2–3 wk | ~12 wk |
| D4 Release | 2 wk | **~14 wk** |

**Parallel work:** one developer can start D0 while web finishes billing polish; do not split Telegram API work.

---

## 10. Success criteria

**Desktop MVP**

- Install on Win/macOS/Linux without Node installed.
- Log into v2 SaaS account, link ≥1 Telegram account, browse/upload/download.
- No local MTProto session file required for cloud mode.

**Desktop “v1 parity”**

- Multi-file queue, drag-drop upload, auto-update, save-as download.
- Same `[TD]` folder semantics as web and v1.

**Platform alignment**

- Single OpenAPI contract; desktop version declared in `User-Agent` or `X-Client: desktop/2.0.0`.
- Optional: free tier allows 1 TG account on web **and** desktop (same user record).

---

## 11. Risks

| Risk | Mitigation |
|------|------------|
| Maintaining two UIs (Next + Vite) | Extract `packages/client` early; share drive components when painful |
| Large uploads through API memory | Prioritize resumable/chunked API before marketing desktop to heavy users |
| OAuth on desktop | Device code or custom URL scheme; test on Windows first |
| User expects v1 “local-only privacy” | Clear onboarding: cloud sessions; link to `/privacy` |
| CI complexity | Clone v1 Tauri release workflow paths for `v2/desktop` |

---

## 12. Immediate next steps (when you start)

1. **Confirm gate:** web dashboard + link flow stable on your production API.
2. `npm create tauri-app@latest` → `v2/desktop` (React + TypeScript).
3. Copy `v2/web/src/lib/auth.ts` + `api.ts` (or scaffold `packages/client`).
4. Implement login screen + token store (D0).
5. Add `v2/desktop` to release workflow (draft builds only until D4).

---

## 13. Relationship to documents

| Doc | Role |
|-----|------|
| [ROADMAP.md](../ROADMAP.md) | Platform phases 0–5; desktop = Phase 5 detail |
| [ANDROID_ROADMAP.md](./ANDROID_ROADMAP.md) | Android client (same codebase, Tauri mobile) |
| [ANDROID_IMPLEMENTATION_PLAN.md](./ANDROID_IMPLEMENTATION_PLAN.md) | Step-by-step Android prompts |
| [FEATURES_IMPLEMENTED.md](./FEATURES_IMPLEMENTED.md) | API/features desktop can assume |
| [DEPLOY.md](../DEPLOY.md) | Production API URL for desktop default endpoint |
| v1 `app/README` | UX reference only |

---

*Amend this file when stack or scope changes; note date and rationale at the top.*
