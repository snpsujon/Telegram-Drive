# Telegram Drive v2 — Platform (SaaS)

This folder is the **planning home** for the next version of Telegram Drive: a **web-first SaaS** where users sign into **your app**, link **multiple Telegram accounts**, and manage files from any browser—later extended to Android and desktop clients.

| Document | Purpose |
|----------|---------|
| **[GETTING_STARTED.md](./GETTING_STARTED.md)** | **Start here** — step-by-step prompts to give the AI |
| **[ROADMAP.md](./ROADMAP.md)** | Full vision, architecture, phases, stack, and how to get there |
| **[docs/DECISIONS.md](./docs/DECISIONS.md)** | Locked MVP decisions (Step 0 ✅) |
| **[docs/DATABASE.md](./docs/DATABASE.md)** | Postgres `telegram_drive_v2` setup |

The current desktop app (`app/`) remains **v1** until v2 is ready.

```
v2/
  api/          # Go API — go run ./cmd/server
  web/          # Next.js — npm run dev
  infra/        # docker compose up -d
  docs/         # DECISIONS, DATABASE
```

**Quick start:** see [api/README.md](./api/README.md) and [web/README.md](./web/README.md).
