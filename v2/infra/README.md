# v2 — Local infrastructure

**Full stack (API + web + Postgres + Redis):** from repo root see [../DOCKER.md](../DOCKER.md).

**Infra only** (run API/web on the host):

```powershell
cd infra
docker compose up -d
```

| Service  | Port(s) | Notes |
|----------|---------|--------|
| Postgres | `5433` → 5432 | User/pass/db: `tgdrive` / `tgdrive` / `telegram_drive_v2` |
| Redis    | `6379` | `REDIS_URL=redis://localhost:6379` |
| MinIO    | `9000` (API), `9001` (console) | `minioadmin` / `minioadmin` |

**Remote Postgres (Step 0):** keep `DATABASE_URL` in `v2/.env` pointing at `144.79.133.230` — you do not need the compose Postgres service.

**Local Postgres URL (compose):**

```env
DATABASE_URL=postgres://tgdrive:tgdrive@localhost:5433/telegram_drive_v2?sslmode=disable
```

Stop:

```powershell
docker compose down
```
