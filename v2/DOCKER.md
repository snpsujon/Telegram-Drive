# Docker — Telegram Drive v2

Run the full stack with **Docker Compose**: Postgres, Redis, Go API, and Next.js web.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Compose v2.20+ for `include`)
- Git (for cloning this repo)

## Quick start

```powershell
cd telegram-drive-v2   # repo root (this folder)

copy .env.docker.example .env
# Edit .env: set SESSION_ENCRYPTION_KEY, JWT_SECRET, ADMIN_API_KEY (see comments)

docker compose --profile bundled-db -f docker-compose.yml -f docker-compose.dev.yml -f docker-compose.bundled-db.yml up -d --build
```

| Service | URL |
|---------|-----|
| Web app | http://localhost:3000 |
| API | http://localhost:8080 |
| API health | http://localhost:8080/health |
| Postgres | `localhost:5433` (user `tgdrive` / pass `tgdrive`) |
| Redis | `localhost:6379` |

First boot runs DB migrations automatically when the API starts.

## Commands

```powershell
# Logs
docker compose logs -f api
docker compose logs -f web

# Rebuild after code changes
docker compose --profile bundled-db -f docker-compose.yml -f docker-compose.dev.yml -f docker-compose.bundled-db.yml up -d --build api web

# Stop
docker compose down

# Stop and remove DB volume (destructive)
docker compose down -v
```

## Dev: infra in Docker, app on host

Useful for hot reload (`go run`, `npm run dev`):

```powershell
docker compose --profile bundled-db up -d postgres redis

# In v2/.env use host-accessible DB:
# DATABASE_URL=postgres://tgdrive:tgdrive@localhost:5433/telegram_drive_v2?sslmode=disable
# REDIS_URL=redis://localhost:6379

cd api
go run ./cmd/server

cd ../web
npm run dev
```

Or only infra from `infra/`:

```powershell
cd infra
docker compose up -d
```

## Environment

- **`.env`** — used by `docker compose` for `api` (and build args for `web`).
- **`NEXT_PUBLIC_*`** — baked into the web image at **build** time. After changing them, rebuild web:

  ```powershell
  docker compose build web
  docker compose up -d web
  ```

- **Site assets** (logo uploads) persist in volume `api_site_assets`.

## Production notes

- Set strong `JWT_SECRET`, `SESSION_ENCRYPTION_KEY`, and `ADMIN_API_KEY`.
- Point `WEB_APP_URL`, `API_PUBLIC_URL`, and `NEXT_PUBLIC_API_URL` at your real domain.
- Put TLS in front (Caddy, nginx, Traefik) — do not expose Postgres/Redis publicly.
- For remote Postgres, remove the `postgres` service from compose and set `DATABASE_URL` in `.env`.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Web shows API errors / calls `localhost:8080` in prod | Set `NEXT_PUBLIC_API_URL` as **build.args** on `web` (see `docker-compose.standalone.example.yml`), then `docker compose build --no-cache web`. Runtime `environment` alone does not update the browser bundle. |
| `database: context deadline exceeded` | Postgres not ready — `docker compose ps`, wait for `healthy`. |
| Admin site settings 404 | Rebuild API: `docker compose --profile bundled-db -f docker-compose.yml -f docker-compose.dev.yml -f docker-compose.bundled-db.yml up -d --build api`. |
| Port 3000 in use | Set `WEB_PORT=3001` in `.env` and open http://localhost:3001 |
