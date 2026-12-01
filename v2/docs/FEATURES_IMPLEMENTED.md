# Features implemented (2026-05-22 batch)

## Table stakes

| Feature | Status |
|---------|--------|
| Link flow + 2FA | Existing wizard; **Relink** for `error` accounts (`POST /tg-accounts/{id}/link/relink`) |
| Upload/download + progress | SSE + Redis; upload cap raised to **500 MiB** |
| **Bandwidth limits** | Enforced on upload/download (`BANDWIDTH_LIMIT` / 402) |
| Transfer history | `transfer_logs` table + `GET /me/hub/transfers` |
| Search / move / delete | **Drive UI**: search bar, move to folder, share link button |
| Billing → plan limits | Existing; bandwidth now enforced |
| Privacy page | `/privacy` |
| Session revoke | Settings (existing) |

## Command center

- **Dashboard** top panel: stats, search all linked accounts, recent files
- API: `GET /me/hub/dashboard`, `/me/hub/search`, `/me/hub/recent`, `/me/hub/transfers`

## Share links

- Create from drive (selected file)
- Manage: `/shares`
- Public download: `/share/[token]`

## Teams

- UI: `/teams` — create team, invite by email (needs SMTP)

## PWA

- `manifest.json` + `public/sw.js` (shell cache)
- `PwaRegister` in root layout

## Not in this batch (next)

- User webhooks delivery + automation rules UI
- Scheduled backup / folder sync
- Offline upload queue (IndexedDB)
- Shared team vault (org drive browser)
- S3 resumable multi-GB uploads

## Restart required

```powershell
# API — migration 013
cd v2/api
go run ./cmd/server

# Web
cd v2/web
npm run dev
```

Migration: `013_activity_hub.sql`
