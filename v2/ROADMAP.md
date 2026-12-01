# Telegram Drive v2 — Platform Roadmap

**Status:** Planning  
**Last updated:** 2026-05-22  
**Goal:** Web SaaS in Chrome (and all browsers) → multi–Telegram-account file manager → later Android + Windows/macOS/Linux clients sharing the same backend.

---

## 1. Is this goal achievable?

**Yes.** The v1 desktop app already proves the core product (Telegram as a cloud drive with folders, upload/download, previews, search). v2 changes **where** the Telegram client runs and **who** owns login:

| v1 (today) | v2 (target) |
|------------|-------------|
| One Windows/macOS/Linux install | One URL in Chrome (any OS) |
| One Telegram session per machine | **Many Telegram accounts per app user** |
| Session on local disk | Session on **your backend** (encrypted) |
| Tauri + Rust `invoke` | Browser + **REST/WebSocket API** |
| No app login (only Telegram) | **SaaS account** (email/OAuth) + linked TG accounts |

**Not trivial:** expect a **new backend**, **new auth model**, and **months** of work for MVP parity with v1. Native apps later reuse the same API—not a second Telegram implementation.

---

## 2. Product vision (what you described)

### 2.1 User-facing story

1. User signs up / logs into **Telegram Drive** (your product account).
2. User **links** one or more Telegram accounts (phone + code + 2FA per account).
3. User switches between linked accounts in the UI (sidebar or account switcher).
4. Per account: same mental model as v1—Saved Messages + `[TD]` folder channels, file grid, upload, download, preview, search.
5. Works in **Chrome** without installing anything.
6. Later: **Android** and **desktop** apps are thin clients calling the **same API**.

### 2.2 Why this is a strong direction

- **All platforms** from one backend (web, mobile, desktop).
- **Multi-account** is a clear SaaS differentiator vs single-session desktop.
- v1 UI patterns (virtual grid, dashboard, queues) can be reused in a Next.js (or React) web app.
- v1 Rust logic is a **specification** for API behavior even if the backend is rewritten in Go.

### 2.3 What changes vs v1 (honest)

- Privacy story: data no longer “only on device”—you must **encrypt** Telegram sessions at rest and document trust.
- You operate **servers**, bandwidth, and abuse/rate limits.
- Telegram **API credentials** policy: decide BYO `api_id`/`api_hash` per user vs one app key (legal/product decision).
- Compliance: ToS, GDPR-style deletion, session revocation, audit logs.

---

## 3. High-level architecture

```mermaid
flowchart TB
    subgraph Clients["Clients (phase order)"]
        Web["Web — Next.js / React"]
        Android["Android — later"]
        Desktop["Windows/macOS/Linux — Tauri or Electron later"]
    end

    subgraph SaaS["Your platform"]
        API["API Gateway — HTTPS"]
        Auth["App auth — JWT / sessions"]
        TGWorker["Telegram workers — MTProto per linked account"]
        Media["Media service — stream / cache / S3"]
        DB[(Postgres)]
        Redis[(Redis — queues, locks)]
    end

    TG["Telegram MTProto"]

    Web --> API
    Android --> API
    Desktop --> API
    API --> Auth
    API --> TGWorker
    API --> Media
    Auth --> DB
    TGWorker --> DB
    TGWorker --> Redis
    TGWorker --> TG
    Media --> TGWorker
    Media --> Redis
```

### 3.1 Two layers of “accounts”

| Layer | Example | Stored in |
|-------|---------|-----------|
| **App user** | `user@company.com` | Your DB (`users`) |
| **Linked Telegram** | `@john` phone +234…, `@work` phone +1… | `telegram_accounts` + encrypted session blob |

Every API call is scoped: `app_user_id` + `telegram_account_id` (header or path).

### 3.2 Telegram session lifecycle (per linked account)

1. User starts link flow → backend `request_login_code(phone, api_hash)`.
2. User submits code → `sign_in` → optional 2FA → persist **encrypted** session (v1’s `telegram.session` equivalent).
3. Worker loads session into memory (or connection pool) for that `telegram_account_id`.
4. Idle timeout / disconnect policy to limit open MTProto connections.
5. User can **unlink** → delete session + revoke tokens.

**Multi-TG constraint:** each linked account = one MTProto client (memory + file descriptors). Plan **worker pool** and limits (e.g. max 5 accounts per user on free tier).

---

## 4. Recommended stack (v2)

Aligned with your preference for a **Go backend** and **web UI**.

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **Web UI** | **Next.js 15+** (App Router) + React + Tailwind | SSR optional, API routes for BFF, Chrome-first PWA later |
| **API** | **Go 1.22+** — Chi or Fiber | Concurrency for many TG clients; single binary deploy |
| **Telegram** | **gotd** (or TDLib via CGO if needed) | User MTProto in Go; no browser MTProto |
| **DB** | **PostgreSQL** | Users, linked accounts metadata, billing, audit |
| **Cache / queue** | **Redis** + optional **NATS** or Redis streams | Upload jobs, progress, worker coordination |
| **Object storage** | **S3-compatible** (R2, MinIO, AWS) | Large uploads, preview cache, optional download staging |
| **Media streaming** | Go HTTP handler with **Range** support | Replace v1 `localhost:14201` Actix server |
| **App auth** | JWT (short) + refresh cookie or session table | Standard SaaS |
| **Secrets** | Vault / cloud KMS | Encrypt `telegram_session` columns |

**Alternative (faster if Rust team):** extract v1 `app/src-tauri/src/commands/*` into a Rust Axum service—same API contract as below. Go is still fine for a greenfield SaaS team.

### 4.1 Proposed repo layout (when coding starts)

```
v2/
  README.md
  ROADMAP.md                 ← this file
  docs/
    api-contract.md          ← OpenAPI (to add in Phase 0)
    data-model.md            ← to add in Phase 0
  web/                       ← Next.js app
  api/                       ← Go monolith or services
  worker/                    ← optional separate TG worker process
  infra/                     ← Docker, compose, k8s manifests
```

Keep v1 in `app/` untouched until v2 reaches feature parity for your launch criteria.

---

## 5. API surface (map from v1)

v1 uses Tauri `invoke`. v2 exposes REST + WebSocket/SSE for progress.

| v1 command (Rust) | v2 HTTP (sketch) | Notes |
|-------------------|------------------|-------|
| `cmd_auth_request_code` | `POST /tg-accounts/{id}/auth/code` | Part of link flow |
| `cmd_auth_sign_in` | `POST /tg-accounts/{id}/auth/sign-in` | |
| `cmd_auth_check_password` | `POST /tg-accounts/{id}/auth/password` | 2FA |
| `cmd_connect` | Internal on worker start | Not public |
| `cmd_logout` | `DELETE /tg-accounts/{id}` | Unlink |
| `cmd_get_files` | `GET /tg-accounts/{id}/folders/{folderId}/files` | Pagination |
| `cmd_scan_folders` | `GET /tg-accounts/{id}/folders` | |
| `cmd_create_folder` | `POST /tg-accounts/{id}/folders` | |
| `cmd_upload_file` | `POST /tg-accounts/{id}/files` multipart + WS progress | |
| `cmd_download_file` | `GET /tg-accounts/{id}/files/{msgId}/download` | |
| `cmd_delete_file` | `DELETE ...` | |
| `cmd_move_files` | `POST .../move` | |
| `cmd_search_global` | `GET .../search?q=` | |
| `cmd_get_preview` / thumbnail | `GET .../preview` | Cache in S3 |
| `cmd_get_stream_info` | `GET .../stream` | Tokenized URL on **your** domain |
| `cmd_get_bandwidth` | `GET /me/usage` | Per app user or per TG account |
| — | `POST /auth/register`, `POST /auth/login` | SaaS layer (new) |
| — | `GET /me/tg-accounts` | List linked accounts |

Detail OpenAPI in Phase 0 (`docs/api-contract.md`).

---

## 6. Data model (sketch)

```sql
-- App (SaaS) layer
users (id, email, password_hash, created_at, plan_tier)
sessions (id, user_id, refresh_token_hash, expires_at)

-- Telegram layer
telegram_accounts (
  id,
  user_id,                    -- owner app user
  label,                      -- "Personal", "Work"
  phone,
  api_id,                   -- or platform-wide api_id
  api_hash_encrypted,
  session_blob_encrypted,   -- MTProto session
  status,                     -- linked | pending_2fa | error
  last_connected_at,
  created_at
)

-- Optional metadata cache (not source of truth)
folder_cache (telegram_account_id, folder_id, title, updated_at)
file_index_cache (...)          -- optional for faster search
```

Telegram remains source of truth for files; DB caches folder list and job state.

---

## 7. Phased delivery plan

### Phase 0 — Foundation (2–4 weeks)

- [ ] Finalize stack (Go + Next.js).
- [ ] `docs/api-contract.md` (OpenAPI).
- [ ] `docs/data-model.md`.
- [ ] Docker Compose: API + Postgres + Redis + MinIO.
- [ ] SaaS auth: register, login, JWT.
- [ ] CI for `v2/api` and `v2/web`.

**Exit:** User can log into empty dashboard (no Telegram yet).

### Phase 1 — MVP web (8–12 weeks)

- [ ] Link **one** Telegram account (full auth flow).
- [ ] List folders + files (Saved Messages + `[TD]` channels).
- [ ] Upload / download / delete.
- [ ] Basic grid UI (port v1 components where possible).
- [ ] Encrypted session storage + one worker process.

**Exit:** Single-account web parity with core v1 file ops in Chrome.

### Phase 2 — Multi-account SaaS (4–6 weeks)

- [ ] Link/unlink multiple Telegram accounts per user.
- [ ] Account switcher in UI.
- [ ] Per-account connection pool + limits by plan.
- [ ] Usage/bandwidth metering per account.

**Exit:** Your stated differentiator—manage multiple TG accounts in one login.

### Phase 3 — Media & polish (4–6 weeks)

- [ ] Stream video/audio/PDF via API (fix v1 port/token drift in design).
- [ ] Thumbnails + preview cache (S3).
- [ ] Global search.
- [ ] Move files between folders.
- [ ] Progress UI (SSE/WebSocket).

**Exit:** Feature parity with v1 README claims (including real browser drag-drop upload).

### Phase 4 — Production SaaS (4–8 weeks)

- [ ] Billing (Stripe) + plans (account limits, storage/bandwidth caps).
- [ ] Rate limits, audit logs, admin panel.
- [ ] Security review (session encryption, CORS, CSRF).
- [ ] Deploy staging + production (K8s or managed containers).

**Exit:** Public beta.

### Phase 5 — Native clients (parallel / after beta)

| Client | Approach | Docs |
|--------|----------|------|
| **Windows / macOS / Linux** | Tauri 2 + Vite in `v2/desktop/` → same REST API | [docs/DESKTOP_ROADMAP.md](./docs/DESKTOP_ROADMAP.md) — **beta** |
| **Android** | **Same `v2/desktop/`** + Tauri Android target → same REST API | [docs/ANDROID_ROADMAP.md](./docs/ANDROID_ROADMAP.md), [docs/ANDROID_IMPLEMENTATION_PLAN.md](./docs/ANDROID_IMPLEMENTATION_PLAN.md) |

Do **not** embed grammers in each client again—one Telegram implementation on the server.

**Android default:** extend desktop React app (not a separate Kotlin/RN app) unless Tauri mobile is blocked—see Android roadmap §3.

---

## 8. What to reuse from v1

| Asset | Reuse how |
|-------|-----------|
| React components (`FileExplorer`, `FileCard`, themes) | Copy/adapt into `v2/web` |
| UX flows (`AuthWizard` steps) | Split into “SaaS login” + “Link Telegram” wizard |
| Rust `commands/*.rs` | **Behavior spec** for Go port; optional short-term Axum sidecar |
| Folder markers `[TD]` | **Keep compatible** so v1 and v2 see same folders |
| `ROADMAP` streaming lessons | Single `GET /stream` contract; no hardcoded ports in UI |

---

## 9. Key decisions (resolve before Phase 1)

**Resolved (Step 0, 2026-05-22):** see **[docs/DECISIONS.md](./docs/DECISIONS.md)**.

| # | Decision | MVP choice |
|---|----------|------------|
| 1 | API credentials | **BYO** `api_id` / `api_hash` per linked account |
| 2 | Session hosting region | **Single region** (DB host `144.79.133.230`) |
| 3 | Max linked accounts per tier | **Free: 1**, Pro: 5, Team: 20 |
| 4 | File upload path | **Direct** browser → API → Telegram |
| 5 | Self-hosted edition | **Deferred** |
| 6 | Brand | **Telegram Drive** (+ “Cloud” subtitle in v2 UI) |

**Database:** `telegram_drive_v2` on Postgres — see [docs/DATABASE.md](./docs/DATABASE.md).

---

## 10. Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Telegram rate limits / FLOOD_WAIT | Queue + backoff; expose wait time in UI (v1 already has patterns) |
| Too many open MTProto connections | Worker pool; disconnect idle; cap accounts per user |
| Session theft | Encrypt at rest; short JWT; IP binding optional; audit unlink |
| Large file memory | Stream upload/download; don’t buffer full file in API memory |
| Legal / ToS | Document user data flow; allow export/delete account |
| Scope creep | Phase 1 = **one** TG account until stable |

---

## 11. Success criteria (definition of “achieved”)

**MVP achieved when:**

- User opens site in Chrome, registers, links Telegram, sees files, uploads and downloads without installing.
- No dependency on Tauri or local `invoke`.

**SaaS vision achieved when:**

- Same user links **2+** Telegram accounts and switches between them.
- Same API documented and used by at least one non-web client prototype (Android or desktop).

**Platform achieved when:**

- Billing, limits, and production deploy are live.
- v1 desktop can optionally migrate to “login to cloud account” mode using v2 API (optional long-term).

---

## 12. Immediate next steps (when you start building)

1. Create `v2/docs/api-contract.md` from the table in §5.
2. Scaffold `v2/api` (Go module) + `v2/web` (Next.js).
3. Implement SaaS auth + `telegram_accounts` table + one link flow.
4. Port one read path: `cmd_scan_folders` + `cmd_get_files` behavior in Go.
5. Build account switcher UI shell before Phase 2 features.

---

## 13. Relationship to v1 repo

```
Telegram-Drive/
  app/              ← v1 desktop (maintain until v2 launch)
  v2/               ← v2 planning + future code (this folder)
    ROADMAP.md      ← you are here
    README.md
```

Questions or stack changes (e.g. Rust API instead of Go) should be recorded as amendments at the top of this file with date and rationale.

---

*This document is the single source of truth for v2 direction until implementation begins.*
