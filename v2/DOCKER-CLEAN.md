# Clean Docker deploy (single compose file)

Use **`docker-compose.clean.yml`** + **`.env`** when you want one simple file (external Postgres, bundled Redis).

## 1. Create `.env`

```bash
cd ~/proj/telegram-drive-v2
cp .env.prod .env
# Or: cp .env.clean.example .env && nano .env
```

Fill in:

| Variable | Purpose |
|----------|---------|
| `SESSION_ENCRYPTION_KEY` | 64 hex chars (`openssl rand -hex 32`) |
| `JWT_SECRET` | Random string |
| `ADMIN_API_KEY` | Admin panel secret |
| `NEXT_PUBLIC_ADMIN_API_KEY` | Same as `ADMIN_API_KEY` |
| `DATABASE_URL` | Postgres URL reachable **from Docker** |
| `WEB_APP_URL` | Public app URL (`https://tg-drive...`) |
| `API_PUBLIC_URL` | Public API URL (`https://tgapi...`) |
| `NEXT_PUBLIC_API_URL` | **Same as** `API_PUBLIC_URL` (used when building web) |
| `CORS_ORIGINS` | App domain(s), comma-separated |
| `HOST_WEB_PORT` / `HOST_API_PORT` | Host ports nginx points to (default 9050 / 9060) |

You do **not** need `v2/web/.env.local` for this setup.

## 2. Build and run

```bash
docker compose -f docker-compose.clean.yml build --no-cache
docker compose -f docker-compose.clean.yml up -d
docker compose -f docker-compose.clean.yml ps
curl -s http://127.0.0.1:9060/health
```

Change `9060` if you set a different `HOST_API_PORT`.

## 3. Nginx

| Domain | Proxy to |
|--------|----------|
| `tg-drive.snpsujon.me` | `http://127.0.0.1:9050` |
| `tgapi.snpsujon.me` | `http://127.0.0.1:9060` |

Enable SSL with certbot as usual.

## 4. When to rebuild

| Change | Command |
|--------|---------|
| API code / `.env` secrets (not URLs) | `docker compose -f docker-compose.clean.yml up -d --build api` |
| Domain or `NEXT_PUBLIC_API_URL` | `docker compose -f docker-compose.clean.yml build --no-cache web && docker compose -f docker-compose.clean.yml up -d web` |
| Everything | `docker compose -f docker-compose.clean.yml up -d --build` |

## 5. Logs / stop

```bash
docker compose -f docker-compose.clean.yml logs -f api
docker compose -f docker-compose.clean.yml logs -f web
docker compose -f docker-compose.clean.yml down
```
