# Telegram Drive v2

Web-first SaaS: users sign in to your app, link multiple Telegram accounts, and manage files from any browser.

| Document | Purpose |
|----------|---------|
| [GETTING_STARTED.md](./GETTING_STARTED.md) | Step-by-step dev setup |
| [DOCKER.md](./DOCKER.md) | **Docker Compose** — run full stack |
| [DEPLOY.md](./DEPLOY.md) | **Production** — `scripts/publish.sh` + nginx + SSL |
| [GIT.md](./GIT.md) | Publish as a **standalone Git** repo |
| [ROADMAP.md](./ROADMAP.md) | Architecture and phases |
| [docs/DESKTOP_ROADMAP.md](./docs/DESKTOP_ROADMAP.md) | Desktop client strategy |
| [docs/DESKTOP_IMPLEMENTATION_PLAN.md](./docs/DESKTOP_IMPLEMENTATION_PLAN.md) | Desktop build steps + copy-paste prompts |
| [docs/ANDROID_ROADMAP.md](./docs/ANDROID_ROADMAP.md) | Android client strategy (Tauri, shared with desktop) |
| [docs/ANDROID_IMPLEMENTATION_PLAN.md](./docs/ANDROID_IMPLEMENTATION_PLAN.md) | Android build steps + copy-paste prompts |
| [docs/DECISIONS.md](./docs/DECISIONS.md) | MVP decisions |
| [docs/DATABASE.md](./docs/DATABASE.md) | Postgres setup |

## Stack

- **API** — Go, Chi, Postgres, Redis (`api/`)
- **Web** — Next.js 15, Tailwind (`web/`)
- **Desktop** — Tauri 2, Vite, React (`desktop/`) — **beta** `2.0.0-beta.1` — see [desktop/README.md](./desktop/README.md)
- **Android** — same `desktop/` codebase + Tauri Android target — **beta** `2.0.0-beta.1` (A0–A3 + A4.1 prod config) — see [desktop/ANDROID.md](./desktop/ANDROID.md), CI: `.github/workflows/android-v2.yml`
- **Shared client** — `@tgdrive/client` (`packages/client/`)
- **Infra** — Postgres 16, Redis 7, optional MinIO (`infra/`)

## Quick start (Docker)

```powershell
cp .env.docker.example .env
# Fill SESSION_ENCRYPTION_KEY, JWT_SECRET, ADMIN_API_KEY in .env

docker compose up -d --build
```

- App: http://localhost:3000  
- API: http://localhost:8080  

Details: [DOCKER.md](./DOCKER.md)

## Quick start (local dev)

```powershell
# 1. Infrastructure
cd infra
docker compose up -d
cd ..

# 2. Config
cp .env.example .env
# Set DATABASE_URL, JWT_SECRET, SESSION_ENCRYPTION_KEY, etc.
cp .env.docker.example web/.env.local
# Or copy NEXT_PUBLIC_* lines into web/.env.local

# 3. API
cd api
go run ./cmd/server

# 4. Web (another terminal)
cd web
npm install
npm run dev
```

## Project layout

```
.
├── api/                 # Go API
├── web/                 # Next.js frontend
├── desktop/             # Tauri 2 desktop client (v2 API)
├── infra/               # Postgres, Redis, MinIO (compose fragment)
├── docs/
├── docker-compose.yml   # Full stack (api + web + infra)
├── .env.example
└── .env.docker.example
```

## Admin

- URL: http://localhost:3000/admin/login  
- API key: `ADMIN_API_KEY` from `.env` (same as `NEXT_PUBLIC_ADMIN_API_KEY` for the web login form locally)

## Desktop (beta)

Native client for Windows, macOS, and Linux — same cloud API as the web app.

| Item | Location |
|------|----------|
| Dev | `cd desktop && npm run tauri dev` |
| Production build | [desktop/.env.production.example](./desktop/.env.production.example) → `npm run tauri build` |
| Deploy notes | [DEPLOY.md](./DEPLOY.md#desktop-client-optional) (CORS, optional CI builds) |
| Roadmap / status | [docs/DESKTOP_ROADMAP.md](./docs/DESKTOP_ROADMAP.md) |

**Version:** `2.0.0-beta.1` — drive browse, upload/download, tray, updater, Google OAuth (`tgdrive://`).  
**Install:** [desktop/INSTALL.md](./desktop/INSTALL.md) · **Release CI:** push tag `v2-desktop-v*`

## License

See repository license file when published.
