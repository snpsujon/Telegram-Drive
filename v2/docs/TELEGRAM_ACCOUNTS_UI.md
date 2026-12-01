# Telegram accounts form (dashboard sidebar)

The **Label / API ID / API Hash / Save & link** UI is on the **user dashboard**, not the admin panel.

## Where it lives in the repo

| Layer | Path |
|-------|------|
| **Page** | `v2/web/src/app/dashboard/page.tsx` — renders `AccountSidebar` + `DriveBrowser` |
| **UI (your screenshot)** | `v2/web/src/components/dashboard/AccountSidebar.tsx` — lines ~189–241 (`showForm` form) |
| **Link wizard (after save)** | `v2/web/src/components/TelegramLinkWizard.tsx` — phone code / 2FA |
| **Alternate layout** | `v2/web/src/components/TelegramAccountsSection.tsx` — similar form on settings-style pages |
| **API client** | `v2/web/src/lib/api.ts` — `createTelegramAccount`, `listTelegramAccounts`, link helpers |
| **Backend routes** | `v2/api/cmd/server/main.go` — `/tg-accounts` |
| **Handlers** | `v2/api/internal/handler/telegram_account.go`, `telegram_link.go` |
| **DB** | `telegram_accounts` table (migrations under `v2/api/internal/store/migrations/`) |

## User flow

1. Open **http://localhost:3000/dashboard** (must be logged in).
2. Click **+** next to “Telegram accounts” to show the form.
3. **Save & link** → `POST /tg-accounts` with `{ label, api_id, api_hash, phone? }`.
4. Sidebar opens **TelegramLinkWizard** to complete Telegram sign-in (`/tg-accounts/{id}/link/...`).

## Where to get API ID & API Hash

Create an app at [https://my.telegram.org/apps](https://my.telegram.org/apps) (Telegram’s developer portal). Use the **api_id** and **api_hash** from that page—not the bot token.

## Runtime error: `Cannot read properties of undefined (reading 'call')`

This is almost always a **stale or broken Next.js build** (webpack chunk missing), not a bug in the Telegram form. It often appears when opening **`/dashboard`** because that page loads the largest JS bundles (drive, PDF preview, etc.).

**Fix:**

```powershell
cd v2\web
# Stop npm run dev first (Ctrl+C)
npm run dev:clean
```

Or manually:

```powershell
node scripts/clean-next.mjs
npm run dev
```

Then hard-refresh the browser (Ctrl+Shift+R) or use a private window.

If it keeps happening on OneDrive-synced folders, try running the project from a non-synced path or pause OneDrive sync while developing—sync can corrupt `.next` chunks.
