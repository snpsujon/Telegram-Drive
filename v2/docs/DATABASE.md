# v2 — Database setup

## Production / dev database (Step 0)

A dedicated database was created on your existing Postgres server:

| Property | Value |
|----------|--------|
| Host | `144.79.133.230` |
| Port | `5432` |
| Database | **`telegram_drive_v2`** |
| User | `root` |
| SSL | `disable` (as provided) |

This is **separate** from `clicktofood` — v2 tables will not mix with other apps.

## Local configuration

1. Copy the example env file:

   ```powershell
   cd v2
   copy .env.example .env
   ```

2. Set `DATABASE_URL` in `v2/.env` (already created if you ran Step 0 with the agent).

3. Never commit `v2/.env` — it is gitignored.

## Recreate database (optional)

From `v2/scripts`:

```powershell
npm install
$env:ADMIN_DATABASE_URL = "postgres://USER:PASSWORD@144.79.133.230:5432/postgres?sslmode=disable"
node create-database.mjs
```

Uses env `V2_DB_NAME` (default: `telegram_drive_v2`).

## Verify connection

After Step 2 (API), or with any SQL client:

```sql
SELECT current_database();
-- expected: telegram_drive_v2
```

## Security note

Rotate the Postgres password if it was shared in chat or committed anywhere. Prefer a dedicated DB user for v2 (not `root`) before public beta.
