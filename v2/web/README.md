# Telegram Drive v2 — Web

Next.js 15 (App Router) + Tailwind CSS 4. Step 1: home page calls API `GET /health`.

## Prerequisites

- Node.js 18+
- API running on port **8080** (see `v2/api/README.md`)

## Setup

```powershell
cd v2/web
npm install
```

Copy env (or rely on root `v2/.env` values):

```powershell
copy .env.local.example .env.local
```

Set:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080
```

## Run

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should see **API connected** when the Go server is up.

### Auth (Step 2)

| Page | URL |
|------|-----|
| Register | [/register](http://localhost:3000/register) |
| Sign in | [/login](http://localhost:3000/login) |
| Dashboard | [/dashboard](http://localhost:3000/dashboard) (protected) |

## Verify stack

1. Terminal 1 — API:

   ```powershell
   cd v2/api
   go run ./cmd/server
   ```

2. Terminal 2 — Web:

   ```powershell
   cd v2/web
   npm run dev
   ```

3. Optional — local Redis/MinIO/Postgres:

   ```powershell
   cd v2/infra
   docker compose up -d
   ```

## Project layout

```
web/
  src/app/
    layout.tsx
    page.tsx      # health check UI
    globals.css
```

No Telegram or auth yet — Step 2+.
