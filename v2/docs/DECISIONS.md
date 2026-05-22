# v2 — Locked Decisions (Step 0)

**Date:** 2026-05-22  
**Status:** Approved for Phase 1 implementation

These choices unblock scaffolding and MVP. Change only via explicit amendment at the bottom.

---

## 1. API credentials (Telegram)

| Choice | **BYO `api_id` + `api_hash` per linked account** |
|--------|-----------------------------------------------------|

**Why (MVP):**

- Matches v1 (`my.telegram.org`) and keeps Telegram ToS risk on the user’s own app registration.
- Avoids one shared platform key hitting global rate limits for all customers.
- SaaS stores credentials **encrypted** per `telegram_accounts` row.

**Later:** Optional “quick start” with platform-provided keys on paid tier (requires legal review).

**UI:** Link-Telegram wizard step: “Enter API ID and API Hash” (link to my.telegram.org), same as v1 `AuthWizard`.

---

## 2. Session hosting region

| Choice | **Single region for MVP — server where Postgres already runs** |
|--------|----------------------------------------------------------------|

**Current DB host:** `144.79.133.230` (same provider as existing `clicktofood` DB).

**Rule:** All encrypted Telegram session blobs and API workers for MVP stay in this region. Multi-region deferred to Phase 4.

---

## 3. Max linked Telegram accounts per tier

| Tier | Max linked TG accounts | Notes |
|------|------------------------|--------|
| **Free** | **1** | MVP default |
| **Pro** | **5** | Post–Phase 4 billing |
| **Team** | **20** | Org billing + admin |

**Enforcement:** API returns `403` with code `ACCOUNT_LIMIT` when linking exceeds tier.

**Worker cap:** Max **3** concurrent MTProto connections per app user on free tier (only 1 account anyway); scale in Pro.

---

## 4. File upload path

| Choice | **Stream upload: browser → API → Telegram** (no S3 staging for MVP) |
|--------|------------------------------------------------------------------------|

**Why:** Simpler, fewer moving parts. Large files use chunked multipart + streaming on Go side.

**Later:** Optional S3 staging for resumable uploads > 2 GB or slow networks (Phase 3+).

---

## 5. Self-hosted edition

| Choice | **Defer** — design API so a second deploy mode is possible (env-based), no work in MVP |
|--------|-------------------------------------------------------------------------------------------|

---

## 6. Brand

| Choice | **“Telegram Drive”** product name; v2 codename **“Telegram Drive Cloud”** in UI subtitle only |
|--------|------------------------------------------------------------------------------------------------|

Public domain/TBD before beta.

---

## 7. Database (Step 0 setup)

| Item | Value |
|------|--------|
| **Engine** | PostgreSQL (remote) |
| **Database name** | `telegram_drive_v2` |
| **Separate from** | `clicktofood` (do not share schema) |
| **Migrations** | Go migrate or golang-migrate in `v2/api` (Step 2) |

Connection string lives in **`v2/.env`** (gitignored). Template: `v2/.env.example`.

---

## 8. Stack (confirmed)

| Layer | Technology |
|-------|------------|
| Web | Next.js (App Router) + React + Tailwind |
| API | Go + Chi (or Fiber) |
| Telegram | gotd |
| DB | PostgreSQL (`telegram_drive_v2`) |
| Cache / queues | Redis (Step 1 docker-compose or managed later) |
| Object storage | MinIO/S3 (Step 1 compose; previews in Phase 3) |

---

## 9. Security baseline (MVP)

- `telegram_session` + `api_hash` encrypted at rest (AES-256-GCM; key from `SESSION_ENCRYPTION_KEY` env).
- SaaS passwords: bcrypt or argon2.
- JWT access token short-lived (15m); refresh token in HTTP-only cookie or DB session table.
- Never log phone codes, 2FA passwords, or session blobs.

---

## 10. Step 0 exit checklist

- [x] Decisions documented (this file)
- [x] Database `telegram_drive_v2` created on Postgres server
- [x] `v2/.env.example` added
- [x] `v2/.env` created locally (gitignored)
- [x] Step 1: scaffold API + web + infra
- [x] Step 2: SaaS auth (users, sessions, JWT)
- [x] Step 3: `telegram_accounts` metadata API + dashboard UI
- [x] Step 4: gotd link flow + encrypted `session_encrypted`

---

## Amendments

| Date | Change | Reason |
|------|--------|--------|
| 2026-05-22 | Initial lock | Step 0 complete |
