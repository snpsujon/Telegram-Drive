# Telegram Drive v2 — API

Go HTTP API (Chi). Step 1: health check only — no Telegram yet.

## Prerequisites

- Go 1.22+
- `DATABASE_URL` in `v2/.env` (remote Postgres) **or** local stack from `v2/infra/docker-compose.yml`

## Setup

```powershell
cd v2/api
go mod download
```

Ensure `v2/.env` exists (copy from `v2/.env.example`). Minimum:

```env
DATABASE_URL=postgres://...
API_HOST=0.0.0.0
API_PORT=8080
```

## Run

From `v2/api`:

```powershell
go run ./cmd/server
```

Loads env from `v2/.env` when run from this directory (via `godotenv`).

## API docs (Swagger)

With the server running:

- **Swagger UI:** http://localhost:8080/swagger/
- **OpenAPI spec:** http://localhost:8080/swagger/openapi.yaml

See [docs/README.md](./docs/README.md) for how to authorize requests in the UI.

## Verify

```powershell
curl http://localhost:8080/health
```

### Auth (Step 2)

| Method | Path | Auth |
|--------|------|------|
| POST | `/auth/register` | — |
| POST | `/auth/login` | — |
| POST | `/auth/refresh` | body: `{ "refresh_token" }` |
| POST | `/auth/logout` | body: `{ "refresh_token" }` |
| GET | `/auth/me` | `Authorization: Bearer <access>` |

```powershell
# Register
Invoke-RestMethod http://localhost:8080/auth/register -Method POST `
  -Body '{"email":"you@example.com","password":"password123"}' `
  -ContentType "application/json"
```

Migrations run automatically on startup (`internal/store/migrations/`).

### Telegram accounts (Step 3, metadata only)

| Method | Path | Auth |
|--------|------|------|
| GET | `/tg-accounts` | Bearer |
| POST | `/tg-accounts` | Bearer — `{ label, api_id, api_hash, phone? }` |
| DELETE | `/tg-accounts/{id}` | Bearer |

Tier limits (DECISIONS.md): **free=1**, **pro=5**, **team=20** (`403` + code `ACCOUNT_LIMIT`).  
Local override: `DEV_MAX_TG_ACCOUNTS=5` in `v2/.env`. User `plan` column on `users` table.

`GET /tg-accounts` returns `{ accounts, plan, account_limit, account_count }`.

### Telegram link (Step 4, gotd)

| Method | Path | Body |
|--------|------|------|
| POST | `/tg-accounts/{id}/link/code` | `{ "phone": "+..." }` |
| POST | `/tg-accounts/{id}/link/sign-in` | `{ "code": "12345" }` → may return `next_step: "password"` |
| POST | `/tg-accounts/{id}/link/password` | `{ "password": "..." }` |

On success, status becomes `linked` and `session_encrypted` stores the MTProto session (AES-256-GCM).

### Drive browse (Step 5, read-only)

| Method | Path | Notes |
|--------|------|------|
| GET | `/tg-accounts/{id}/folders` | Saved Messages (`id: null`) + `[TD]` channels |
| GET | `/tg-accounts/{id}/files` | Omit `folder_id` for Saved Messages; `?folder_id=<channel_id>` for folders |

Returns `409` if the account is not `linked`. File list capped at 300 per folder (v1 parity for first pass).

### File transfer (Step 6)

| Method | Path | Notes |
|--------|------|------|
| POST | `/tg-accounts/{id}/files` | Multipart: `file`, `transfer_id`, optional `folder_id` |
| GET | `/tg-accounts/{id}/files/{messageId}/download` | `transfer_id` + optional `folder_id` |
| DELETE | `/tg-accounts/{id}/files/{messageId}` | optional `folder_id` |
| GET | `/tg-accounts/{id}/transfers/events` | SSE progress for `?transfer_id=` |

### Media stream + previews (Step 8)

| Method | Path | Notes |
|--------|------|------|
| POST | `/tg-accounts/{id}/files/{messageId}/stream-token` | Returns `{ stream_url, token, expires_at }` on API host |
| GET | `/tg-accounts/{id}/files/{messageId}/stream` | `?token=` (public); Range supported |
| GET | `/tg-accounts/{id}/files/{messageId}/thumbnail` | Small image (Bearer or `?token=`) |
| GET | `/tg-accounts/{id}/files/{messageId}/preview` | Image preview up to 5 MiB |

**Required env:** `DATABASE_URL`, `JWT_SECRET`, `SESSION_ENCRYPTION_KEY` (32-byte hex) in `v2/.env`.

## Project layout

```
api/
  cmd/server/main.go    # entrypoint
  internal/config/      # env
  internal/handler/     # HTTP handlers
  internal/store/       # Postgres pool
```

## Local infra (optional)

Redis and MinIO for later steps; Postgres in compose is optional if you use remote DB:

```powershell
cd v2/infra
docker compose up -d
```

Point `DATABASE_URL` at compose Postgres or keep remote `telegram_drive_v2` on `144.79.133.230`.
