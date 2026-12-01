# Telegram Drive v2 — Android Client Roadmap

**Status:** **A0–A5.3 complete** — through opt-in FCM transfer-complete notifications. CI: `.github/workflows/android-v2.yml`, signing: `v2/desktop/ANDROID_SIGNING.md`.  
**Last updated:** 2026-05-26  
**Depends on:** [ROADMAP.md](../ROADMAP.md) (platform phases 0–4), [DESKTOP_ROADMAP.md](./DESKTOP_ROADMAP.md) (reference client), [FEATURES_IMPLEMENTED.md](./FEATURES_IMPLEMENTED.md)  
**Implementation:** [ANDROID_IMPLEMENTATION_PLAN.md](./ANDROID_IMPLEMENTATION_PLAN.md) — step-by-step prompts (mirror desktop)

---

## 1. Executive summary

| Question | Recommendation |
|----------|----------------|
| **Best stack?** | **Extend `v2/desktop`** — same Vite + React UI + Tauri 2 **Android target** (one codebase, two shells) |
| **Alternative** | React Native app in `v2/mobile/` if Tauri mobile plugins block you (more UI duplication) |
| **Telegram logic where?** | **Only on v2 Go API** — same rule as desktop; no Grammers / MTProto on device |
| **Reuse what?** | `@tgdrive/client`, `@tgdrive/ui`, and most of `v2/desktop/src/*` after responsive + mobile-native adapters |
| **Where in repo?** | Android target inside `v2/desktop/` (not a second Telegram implementation) |
| **Fastest MVP?** | 4–6 weeks after desktop beta is stable; 8–12 weeks for Play Store polish |

**Goal:** Feature parity with **v2 desktop** for drive operations (browse, upload, download, search, move, delete, link account, transfers, settings). Web-only surfaces (admin, teams admin, full billing checkout) stay on web or deep-link out.

---

## 2. Why Android (with web + desktop live)

| Capability | Web / PWA | Desktop | Android |
|------------|-----------|---------|---------|
| Install from store | Add to Home Screen | `.msi` / `.dmg` / AppImage | **Google Play** |
| Pick files from device | `<input type="file">` | Native dialog + drag-drop | **SAF / photo picker** |
| Save downloads | Browser download folder | Save-as dialog | **Downloads / share sheet** |
| Background transfers | Tab throttled | Tray + process | **Foreground service** (recommended) |
| OAuth return | HTTPS callback | `tgdrive://` deep link | **App link** `tgdrive://` or HTTPS intent filter |
| Offline upload queue | Limited | IndexedDB (done on desktop) | **SQLite / IndexedDB** + WorkManager-style retry |
| PC folder sync | N/A | Desktop-only | **Out of scope** for v1 Android |

Android is **Phase 6** in the platform story (after web SaaS + desktop beta). Do not start until production API + desktop D0–D4 are verified against the same backend.

---

## 3. Architecture

```mermaid
flowchart LR
    subgraph Android["v2/desktop — Tauri Android"]
        UI["Shared React UI"]
        Native["Rust/plugins: FS, intents, notifications"]
    end

    subgraph SaaS["v2 SaaS — unchanged"]
        API["Go API :8080"]
        TG["gotd workers"]
    end

    UI -->|HTTPS JWT + SSE| API
    Native --> UI
    API --> TG
```

### Option A — **Tauri 2 Android in `v2/desktop`** (recommended)

- Run `tauri android init` in existing desktop project.
- Share `src/pages`, `src/components`, `@tgdrive/client`, `@tgdrive/ui`.
- Add `#[cfg(mobile)]` Rust commands only where Web APIs are insufficient (large upload stream, download to MediaStore).
- Desktop-only features gated with `isTauriDesktop()` / `import.meta.env.TAURI_PLATFORM`.

| Pros | Cons |
|------|------|
| Same prompts/structure as [DESKTOP_IMPLEMENTATION_PLAN.md](./DESKTOP_IMPLEMENTATION_PLAN.md) | Mobile plugins differ (no tray, no MSI updater) |
| One PR can fix web + desktop + Android UI bugs in shared components | Play Store review + signing pipeline is new |
| `X-Client: android/x.y.z` on same API contract | UI must become responsive (bottom nav, touch targets) |

### Option B — **React Native** (`v2/mobile/`)

| Pros | Cons |
|------|------|
| Mature Play Store tooling | Rebuild all screens; `@tgdrive/ui` is React-DOM + Tailwind |
| Best native feel for gestures | Two mobile codepaths if you also ship Tauri iOS later |

**Verdict:** Use **Option A** first; only spin up Option B if Tauri Android blocks file I/O or background upload requirements.

### Option C — **Kotlin Compose only**

**Verdict:** Skip for MVP — duplicates every screen and HTTP call already solved in TypeScript.

---

## 4. Feature parity matrix (desktop → Android)

Map desktop milestones (D0–D5) to Android phases (A0–A5). “Port” means adapt UI + native bridge, not rewrite API.

| Desktop (done / planned) | Android phase | Notes |
|--------------------------|---------------|-------|
| D0 — Tauri + login + `@tgdrive/client` | **A0** | `tauri android dev`; `setClientPlatform("android")` |
| D1 — Dashboard, link wizard, file grid | **A1** | Bottom nav; account switcher as sheet |
| D1 — Thumbnails / preview | **A1** | PDF/video in WebView or external app |
| D2 — Download to disk | **A2** | Save to Downloads; open with system viewer |
| D2 — Upload picker + queue | **A2** | SAF multi-select; foreground notification optional |
| D2 — Delete / move / search | **A2** | Long-press menu; mobile search bar |
| D2 — Transfers panel | **A2** | Bottom sheet or dedicated tab |
| D3 — Drag-drop upload | **A3** | **Share intent** + in-app picker (no Explorer drag) |
| D3 — Auto-updater | **A4** | Play in-app updates or store releases (not Tauri updater) |
| D3 — System tray | — | **Skip** on Android |
| D3 — Google OAuth deep link | **A3** | `tgdrive://` intent filter + Chrome Custom Tab |
| D3 — Settings / usage | **A3** | Same API calls as desktop Settings |
| D5 — Offline upload queue | **A4** | Port IndexedDB queue or SQLite via plugin |
| D5 — PC folder sync | — | **Skip** on Android |
| D5 — `@tgdrive/ui` shared | **A0–A1** | Already exists — use in responsive layout |
| Web — Teams, shares, billing | **A5 (optional)** | Deep-link to web or minimal native lists |

---

## 5. What Android calls (same v2 API as desktop)

| Feature | v2 API | Android notes |
|---------|--------|---------------|
| SaaS login / refresh | `POST /auth/login`, refresh | Encrypted `plugin-store` (same as desktop) |
| Google OAuth | Google auth URL + callback | App link / Custom Tab → `tgdrive://auth/oauth-complete` |
| Link Telegram | `/tg-accounts`, link/* | Wizard; BYO `api_id` / `api_hash` |
| Folders / files | Drive routes | Virtual list; pull-to-refresh |
| Upload | Multipart + SSE | Stream from content URI in Rust if FormData fails |
| Download | Download + SSE | Write to scoped storage; 402 bandwidth message |
| Search / move / delete | Drive ops | Touch UX |
| Media preview | Media routes + token | Inline or `ACTION_VIEW` |
| Hub / transfers | `/me/hub/*` | Optional Command Center tab |
| Share links | Share CRUD | Optional; web is canonical |

**API gaps to watch (same as desktop):**

| Gap | Impact on Android |
|-----|-------------------|
| Multi-GB resumable upload | Large video uploads may fail at 500 MiB cap |
| Background upload without app open | Needs API webhook or accept “only while foreground” for MVP |

---

## 6. Phased delivery plan

### Phase A0 — Foundation

**Goal:** APK installs, logs into v2 API, shows “connected.”

- [ ] Tauri Android target in `v2/desktop` (`tauri android init`)
- [x] `setClientPlatform("android")` + `X-Client: android/2.0.0-beta.1`
- [ ] Responsive shell: login, dashboard placeholder, settings
- [ ] CSP / network security config for prod API host
- [ ] Debug: `npm run tauri android dev`

### Phase A1 — Drive read path

- [ ] Account list + link wizard (port from desktop)
- [ ] Folder breadcrumb + virtualized file grid (`@tgdrive/ui`)
- [ ] Thumbnails + preview modal (images/PDF/video)

### Phase A2 — Transfers

- [ ] Upload via system picker (multi-select)
- [ ] Download to device storage + progress SSE
- [ ] Delete, move, search
- [ ] Transfers tab / bottom sheet

### Phase A3 — Mobile polish

- [ ] Receive **share intent** (send files to Telegram Drive)
- [ ] Google OAuth via app link
- [ ] Pull-to-refresh, empty states, bandwidth 402 copy
- [ ] Optional: biometric lock (local)

### Phase A4 — Ship (Play Store beta)

- [x] Production env template (`.env.production.android.example`), `versionName` `2.0.0-beta.1`, `versionCode` `1` (A4.1)
- [x] Privacy policy URL documented → web `{WEB_APP_URL}/privacy` for Play Console (A4.1)
- [x] Release signing (Gradle + `ANDROID_*` secrets), signed AAB on tag (A4.2)
- [x] Play Console checklist: internal testing, data safety, content rating (A4.2)
- [ ] Foreground service for long uploads (if required)
- [x] CI: `.github/workflows/android-v2.yml` (signed AAB/APK on tag or manual)
- [ ] Internal testing track live in Play Console (operator step)
- [ ] Open beta → production

### Phase A5 — Advanced (optional)

- [x] Offline upload queue — IndexedDB + `/health` probe, deferred restore (A5.1)
- [x] Hub / Command Center tab — summary, cross-account search, recent transfers (A5.2)
- [x] Push notification when transfer completes — FCM device registration, API send hook, Settings opt-in (A5.3)
- [ ] Teams / shares native screens (or keep web-only)
- [ ] Widget / quick upload shortcut

---

## 7. Auth & OAuth on Android

| Method | Approach |
|--------|----------|
| Email / password | `POST /auth/login` — same as desktop |
| Google OAuth | Custom Tab → web callback → **`tgdrive://auth/oauth-complete`** intent |
| Token refresh | `@tgdrive/client` + `plugin-store` hydrate on cold start |
| Self-hosted API | Settings: API base URL (required for self-host) |

Register in Google Cloud Console:

- Web redirect URIs (existing)
- Android OAuth client (package name + SHA-1) if using Google Sign-In SDK path
- Or keep **browser-based OAuth** with app link return (same as desktop deep link)

---

## 8. Repo layout (target)

```
v2/
  desktop/                 # Tauri — Windows, macOS, Linux, Android
    src/                   # Shared React UI (platform branches where needed)
    src-tauri/
      src/
        lib.rs             # mobile_entry_point already present
        commands/          # desktop + android-specific cfg
      gen/android/         # Created by tauri android init
  packages/
    client/                # Add android to ClientPlatform
    ui/                    # Shared drive components
```

Optional later:

```
v2/mobile/                 # Only if abandoning Tauri Android
```

---

## 9. UI / UX differences from desktop

| Desktop pattern | Android replacement |
|-----------------|---------------------|
| Wide sidebar | Bottom navigation: Drive, Transfers, Settings |
| Window drag-drop | Share intent + FAB upload |
| Save-as dialog | Download manager / system picker |
| System tray | Persistent notification during transfer (optional) |
| Min window 1000×700 | Single-column; safe areas; 48dp touch targets |
| `SyncFolderRunner` | Hide behind `isDesktop` guard |

Use Tailwind responsive classes (`md:`, `lg:`) and a small `src/lib/platform.ts`:

```ts
export const isAndroid = import.meta.env.TAURI_PLATFORM === "android";
export const isDesktop = import.meta.env.TAURI_PLATFORM === "windows" /* | darwin | linux */;
```

---

## 10. Timeline (relative to desktop beta)

Assumes desktop **D0–D4 complete** (current repo state: beta).

| Milestone | Duration | Cumulative |
|-----------|----------|------------|
| A0 Foundation | 1–2 wk | ~2 wk |
| A1 Read-only drive | 2–3 wk | ~5 wk |
| A2 Transfers | 3–4 wk | ~9 wk |
| A3 Mobile polish | 2 wk | ~11 wk |
| A4 Play Store beta | 2–3 wk | **~14 wk** |

**Parallel work:** one developer can run A0 while desktop D5 items land; do not fork Telegram API work.

---

## 11. Success criteria

**Android MVP**

- Install debug/release APK without Node on device.
- Log into v2 SaaS, link ≥1 Telegram account, browse/upload/download.
- No local MTProto session file.

**Android “desktop parity”**

- Multi-file upload queue with SSE progress.
- Search, move, delete match web/desktop behavior.
- Google sign-in completes via app link.

**Platform alignment**

- `X-Client: android/2.0.0` on all API calls.
- Same user record as web/desktop (one billing account).

---

## 12. Risks

| Risk | Mitigation |
|------|------------|
| Tauri Android plugin gaps (FS, background) | Rust `reqwest` upload/download commands; foreground service |
| Large files / OOM | Stream in Rust; warn at 500 MiB |
| Play policy (Telegram API BYO) | Document BYO credentials in onboarding |
| UI too desktop-centric | A0 includes responsive shell before feature port |
| OAuth redirect on Android | Test app links on physical device early in A3 |

---

## 13. Relationship to documents

| Doc | Role |
|-----|------|
| [ROADMAP.md](../ROADMAP.md) | Platform phases; Android = Phase 5/6 native clients |
| [DESKTOP_ROADMAP.md](./DESKTOP_ROADMAP.md) | Reference architecture and completed milestones |
| [DESKTOP_IMPLEMENTATION_PLAN.md](./DESKTOP_IMPLEMENTATION_PLAN.md) | Prompt template to copy per step |
| [ANDROID_IMPLEMENTATION_PLAN.md](./ANDROID_IMPLEMENTATION_PLAN.md) | Android-specific prompts |
| [FEATURES_IMPLEMENTED.md](./FEATURES_IMPLEMENTED.md) | API surface Android can assume |
| [DEPLOY.md](../DEPLOY.md) | Production API URL for release builds |

---

*Amend this file when stack or scope changes; note date and rationale at the top.*
