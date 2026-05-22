# v2 — How to Start (Step-by-Step Commands)

Use this file when working with the AI in Cursor. **One step per message** works best. Copy the prompt under each step when you are ready.

**Before anything:** read [ROADMAP.md](./ROADMAP.md) once so the big picture is clear.

---

## How to give commands

| Do | Don't |
|----|--------|
| One phase or one task per message | "Build the entire v2 platform" |
| Say "implement Step X" or paste the prompt below | Vague "make it work" |
| Say if you prefer **Go** or **Rust** for API when asked | Assume stack without confirming |
| Say "continue" after a step finishes | Skip failed steps |

**Good examples:**

- `Implement v2 Step 1: scaffold Go API with health check`
- `Implement v2 Step 3 only — do not start Step 4`
- `Continue Step 2 — migration failed, fix and retry`

**After each step**, you should be able to run something locally (e.g. `docker compose up`, `npm run dev`, `go test ./...`).

---

## Prerequisites (you, once)

- [ ] Node.js 18+
- [ ] Go 1.22+ (for API) — [go.dev/dl](https://go.dev/dl/)
- [ ] Docker Desktop (for Postgres + Redis)
- [ ] Git repo clean enough to commit per step (optional but helpful)

---

## Step order (copy-paste prompts)

### Step 0 — Decisions (no code) ✅ Done 2026-05-22

- [x] [docs/DECISIONS.md](./docs/DECISIONS.md)
- [x] DB `telegram_drive_v2` created — [docs/DATABASE.md](./docs/DATABASE.md)
- [x] `v2/.env` + `.env.example`

**Next:** Step 1 below.

---

### Step 1 — Monorepo scaffold ✅ Done 2026-05-22

- [x] `v2/api` — Go + Chi `GET /health` (DB ping when `DATABASE_URL` set)
- [x] `v2/web` — Next.js + Tailwind health page
- [x] `v2/infra/docker-compose.yml` — Postgres, Redis, MinIO

**You verify:** `go run ./cmd/server` + `npm run dev` → health OK at http://localhost:3000

**Next:** Step 2 (SaaS auth).

---

### Step 2 — SaaS auth (app users) ✅ Done 2026-05-22

- [x] Migrations `users`, `sessions`
- [x] `POST /auth/register|login|refresh|logout`, `GET /auth/me`
- [x] Pages `/register`, `/login`, `/dashboard`

**You verify:** Register → dashboard shows email → sign out.

**Requires:** `JWT_SECRET` in `v2/.env`.

**Next:** Step 4 (Telegram link flow).

---

### Step 3 — Data model for linked Telegram ✅ Done 2026-05-22

- [x] `telegram_accounts` table + `GET|POST|DELETE /tg-accounts`
- [x] Dashboard: add / list / remove (status `pending`)

**You verify:** Dashboard → Add account → see pending row → Remove.

**Next:** Step 5.

---

### Step 4 — Telegram link flow (one account) ✅ Done 2026-05-22

- [x] gotd: `POST .../link/code`, `sign-in`, `password`
- [x] AES-encrypted session in `session_encrypted`
- [x] Dashboard **Link Telegram** wizard (phone → code → 2FA)

**Requires:** `SESSION_ENCRYPTION_KEY` (64 hex chars) in `v2/.env`.

**You verify:** Pending account → Link Telegram → enter real phone/code → status **linked**.

**Next:** Step 8 (stream + previews).

---

### Step 5 — Folders + file list ✅ Done 2026-05-22

- [x] `GET /tg-accounts/{id}/folders` — Saved Messages + `[TD]` / `[telegram-drive-folder]` channels (gotd)
- [x] `GET /tg-accounts/{id}/files?folder_id=` — up to 300 files per folder
- [x] Dashboard **Browse files** → read-only `FileExplorer` (grid/list, virtual scroll)

**You verify:** Linked account → **Browse files** → folders sidebar → file grid loads in Chrome.

---

### Step 6 — Upload + download + delete ✅ Done 2026-05-22

- [x] `POST /tg-accounts/{id}/files` — multipart upload (100 MiB cap)
- [x] `GET /tg-accounts/{id}/files/{messageId}/download` — stream download
- [x] `DELETE /tg-accounts/{id}/files/{messageId}` — delete message
- [x] `GET /tg-accounts/{id}/transfers/events` — SSE progress (`transfer_id` query)
- [x] Dashboard upload/download queues (ported from v1 hooks)

**You verify:** Browse files → Upload a small file → Download it → Delete it.

---

### Step 7 — Multi-account switcher ✅ Done 2026-05-22

- [x] Sidebar account switcher + persisted selection (`localStorage`)
- [x] All drive/link routes scoped by `telegram_account_id` (ownership via `GetByIDForUser`)
- [x] Tier limits from DECISIONS: free=1, pro=5, team=20 (`403` + `ACCOUNT_LIMIT`)
- [x] `GET /auth/me` and `GET /tg-accounts` return `plan` + `account_limit`

**You verify:** Two linked accounts, switch between them, different file lists.

For local testing with **two accounts on free tier**, add to `v2/.env`:

```env
DEV_MAX_TG_ACCOUNTS=5
```

Or set your user to Pro in Postgres: `UPDATE users SET plan = 'pro' WHERE email = 'you@example.com';`

---

### Step 8 — Stream + previews ✅ Done 2026-05-22

- [x] `POST .../stream-token` → tokenized `stream_url` on API host (no port 14200)
- [x] `GET .../stream?token=` — `Accept-Ranges`, HTTP 206 partial content
- [x] `GET .../thumbnail` / `.../preview` — image previews
- [x] `MediaPlayer`, `PdfViewer`, `PreviewModal` + grid thumbnails

**You verify:** Open image preview, play video/audio, scroll PDF; thumbnails on image cards.

---

### Step 9 — API contract doc ✅ Done 2026-05-22

- [x] [docs/api-contract.md](./docs/api-contract.md) — full OpenAPI 3.0.3 + route index
- [x] Canonical spec synced: `api/internal/handler/spec/openapi.yaml` (also at `/swagger/openapi.yaml`)

**You verify:** Open Swagger UI or paste the YAML block from the doc into https://editor.swagger.io

**Next:** Step 10+ (production hardening).

---

### Step 10 — Payment gateways (multi-provider) ✅ Started

**Prompt:**

```
v2 Step 10: Multi payment gateways with dynamic admin enable/disable — Stripe, PayPal, Paddle, Razorpay, SSLCommerz, bKash, Nagad. Sandbox/test creds in v2/.env. Admin API + /admin UI.
```

- [x] DB `payment_gateways`, `payment_checkouts` — migration `005_payment_gateways.sql`
- [x] Providers: Stripe, SSLCommerz (sandbox `testbox`/`qwerty`), bKash, Nagad (partial); PayPal/Paddle/Razorpay stubs
- [x] API: `GET /billing/gateways`, `POST /billing/checkout`, `GET/PATCH /admin/gateways`, `GET /admin/users`
- [x] Docs: [docs/PAYMENTS.md](./docs/PAYMENTS.md)
- [x] Web: http://localhost:3000/admin (gateway toggles)

**You verify:** Set `ADMIN_API_KEY` in `v2/.env`, restart API, open `/admin`, sync gateways, enable SSLCommerz (works with default sandbox creds).

**Next:** Step 11 (admin panel).

---

### Step 11 — Admin panel ✅ Done

- [x] http://localhost:3000/admin — login with `ADMIN_API_KEY`
- [x] **Overview** — user count, gateways, recent activity
- [x] **Users** — change plan, suspend, **login as user** (30 min token + audit log)
- [x] **Payments** — gateway toggles + checkout history
- [x] **Audit log** — admin actions
- [x] API: `/admin/overview`, `/admin/users`, `/admin/users/{id}/impersonate`, etc.

**You verify:** Set `ADMIN_API_KEY` in `v2/.env`, restart API, open `/admin/login`.

**Next:** Step 12 (webhooks + production).

---

### Step 12 — Production deploy (later)

- Docker / cloud deploy
- Android / desktop client shells
- Full webhook hardening

Use ROADMAP.md Phase 4–5 for billing polish and native clients.

---

## Suggested first message (start today)

Copy this as your **first** implementation message:

```
Implement v2 Step 1 only: scaffold v2/api (Go + health), v2/web (Next.js + health check page), v2/infra/docker-compose.yml (Postgres, Redis, MinIO). Follow v2/ROADMAP.md stack. Do not touch app/ v1 code.
```

---

## If something fails

**Prompt:**

```
v2 debug: Step [N] failed with [paste error]. Fix minimal change and tell me what to run to verify.
```

---

## Tracking progress

Optional: check boxes in this file or ask:

```
Update v2/GETTING_STARTED.md — mark Steps 1-3 complete
```

---

## Troubleshooting — Next.js (`Cannot find module`, `ENOENT page.js`)

This project lives under **OneDrive**, which can corrupt `v2/web/.next` while the dev server runs.

**Rules:**

1. Run **only one** `npm run dev` (check the terminal — if port 3000 is busy, stop the old process before starting another).
2. **Stop dev** (Ctrl+C) before deleting `.next`.
3. Use the clean script:

```powershell
cd v2\web
npm run dev:clean
```

Or manually: stop dev → `Remove-Item -Recurse -Force .next` → `npm run dev`.

**Do not** run `npm run build` and `npm run dev` at the same time.

Open **http://localhost:3000** (not 3001 if you only want one server).

Long-term: move the repo to `C:\dev\Telegram-Drive` or exclude `v2/web/.next` from OneDrive sync.

---

## Folder map (after Step 1)

```
v2/
  GETTING_STARTED.md   ← this file
  ROADMAP.md
  README.md
  docs/
    DECISIONS.md       ← after Step 0
    api-contract.md  ← after Step 9
  api/               ← Go backend
  web/               ← Next.js
  infra/
    docker-compose.yml
```
