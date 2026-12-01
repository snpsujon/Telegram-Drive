# Production deploy (Linux server)

Interactive script: env prompts → Docker → Nginx → SSL.

## Prerequisites (Ubuntu/Debian server)

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx curl git
sudo usermod -aG docker $USER   # log out/in after this
```

Point DNS **A records** to your server before SSL:

- `drive.example.com` → server IP (app)
- `api.example.com` → server IP (API)

## Commands

```bash
sudo ./scripts/publish.sh setup      # first time: prompts, saves config, nginx, SSL
./scripts/publish.sh start             # start from saved .deploy.config + .env
./scripts/publish.sh stop              # stop all containers
./scripts/publish.sh restart           # stop + start
./scripts/publish.sh status            # show saved settings + docker ps
sudo ./scripts/publish.sh setup --reconfigure   # change domains/ports/DB choice
./scripts/publish.sh start --build       # rebuild images then start
```

Settings are saved to **`.deploy.config`** (domains, ports, bundled DB flags). Secrets stay in **`.env`**. Re-run `setup` to change; use `start`/`stop` day to day.

## Run (first time)

```bash
git clone https://github.com/YOUR_USER/telegram-drive-v2.git
cd telegram-drive-v2

chmod +x scripts/publish.sh
sudo ./scripts/publish.sh setup
```

After the first setup, use `./scripts/publish.sh start` and `./scripts/publish.sh stop` without re-entering everything.

The script asks for:

| Prompt | Purpose |
|--------|---------|
| App domain | Next.js public URL (`WEB_APP_URL`) |
| API domain | Go API public URL (`API_PUBLIC_URL`, `NEXT_PUBLIC_API_URL`) |
| Let's Encrypt email | SSL certificate notifications |
| Web/API local ports | Nginx upstream (default `3000` / `8080`, localhost only) |
| Bundled Postgres / Redis | Bundled Docker services or external URLs |
| Secrets | Auto-generate or enter `SESSION_ENCRYPTION_KEY`, `JWT_SECRET`, `ADMIN_API_KEY` |
| Google OAuth | Optional |
| Skip email verification | Optional dev-style flag |

It writes **`v2/.env`**, runs **`docker compose`**, installs **nginx** config, runs **certbot**.

## Flags (setup)

```bash
sudo ./scripts/publish.sh setup --docker-only   # no nginx/ssl (no root)
sudo ./scripts/publish.sh setup --skip-ssl      # nginx HTTP only, certbot later
sudo ./scripts/publish.sh setup --reconfigure   # ignore saved prompts, re-enter settings
```

Or use `./scripts/stop.sh` (same as `./scripts/publish.sh stop`).

## After deploy

- App: `https://your-app-domain`
- Admin: `https://your-app-domain/admin/login` (use `ADMIN_API_KEY` from `.env`)
- Logs: `docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f`

## External Postgres (remote DATABASE_URL)

When you answer **n** to bundled Postgres in `publish.sh`:

- **No** `tgdrive-v2-postgres` container is created or started
- Only **api**, **web**, and **redis** run
- Your `DATABASE_URL` (e.g. `postgres://...@144.79.133.230:5432/...`) is used as-is

Ensure the remote DB allows connections **from the Docker host/server IP** (not from your laptop unless the DB is on the same machine).

## Update

```bash
git pull
# Bundled Postgres:
sudo docker compose --profile bundled-db -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.bundled-db.yml up -d --build
# External Postgres (your case):
sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build api web redis
```

## Port already in use

### Root cause (fixed)

Production merges `docker-compose.yml` + `docker-compose.prod.yml`. If **both** define `ports` for api/web, Docker binds the same host port **twice** → `address already in use` (even when `ss` shows nothing).

**Fix:** base `docker-compose.yml` has **no** host ports; only `docker-compose.prod.yml` publishes `127.0.0.1:PORT`.

After pulling:

```bash
cd ~/SNP/telegram-drive-v2
git pull

# Must show exactly ONE port line each for api and web:
docker compose -f docker-compose.yml -f docker-compose.prod.yml config | grep -A6 '^  api:'
docker compose -f docker-compose.yml -f docker-compose.prod.yml config | grep -A6 '^  web:'

docker rm -f tgdrive-v2-api tgdrive-v2-web 2>/dev/null || true
./scripts/publish.sh start
```

If you still see **two** `published` / port lines under `api:`, your server has an old `docker-compose.yml` — remove the `ports:` blocks under `api` and `web` in that file.

### If a port is genuinely taken by another app

**1. See what holds the port**

```bash
ss -tlnp | grep :4071
docker ps -a | grep tgdrive
```

**2. Option A — remove stuck Created containers** (port looks free but api/web won't start)

```bash
cd ~/SNP/telegram-drive-v2
docker rm -f tgdrive-v2-api tgdrive-v2-web
./scripts/publish.sh start
```

Or: `./scripts/publish.sh stop` then `./scripts/publish.sh start` (script auto-removes stuck api/web).

**3. Option B — use a different port** (common on busy servers; `8080` is often taken)

```bash
# Find a free port
for p in 4072 4073 8095 8096 9080; do ss -tln | grep -q ":$p " || echo "free: $p"; done

# Edit BOTH files to the same new API port (e.g. 4072)
nano .env              # API_PORT=4072
nano .deploy.config    # API_PORT=4072

sudo ./scripts/publish.sh nginx   # sync nginx upstream
./scripts/publish.sh start
```

`WEB_PORT` and `API_PORT` in `.env` and `.deploy.config` must match. Nginx must point to the same ports.

## Manual SSL retry

```bash
sudo certbot --nginx -d drive.example.com -d api.example.com
```

## Desktop client (optional)

The [v2 desktop app](desktop/README.md) is a **Tauri 2** thin client — it does not run Telegram locally. It talks to the same Go API over HTTPS with `Authorization: Bearer` (no session cookies).

### API CORS

The API allows these origins by default (see `api/internal/config/config.go`):

| Origin | Use |
|--------|-----|
| `https://tauri.localhost` | Production desktop WebView |
| `http://localhost:1420` | `npm run tauri dev` |
| Your `WEB_APP_URL` | Next.js web app |

For self-hosted production, you usually **do not** need extra CORS entries for desktop — `https://tauri.localhost` is already allowed. Add your public web URL if it is not localhost:

```env
# v2/.env — comma-separated, no spaces
CORS_ORIGINS=https://drive.example.com,https://www.drive.example.com
```

Desktop auth does **not** rely on `AllowCredentials` cookies; the client sends Bearer tokens only.

### Building installers (CI or local)

```bash
cd v2/desktop
cp .env.production.example .env.production
# Edit VITE_API_URL=https://api.example.com and VITE_WEB_URL=https://drive.example.com
npm ci
npm run tauri build
```

Artifacts: `v2/desktop/src-tauri/target/release/bundle/`

GitHub Actions: workflow [`.github/workflows/desktop-v2.yml`](../.github/workflows/desktop-v2.yml) — push tag `v2-desktop-v*` to publish a GitHub Release with Windows/macOS/Linux installers and updater manifest. See [desktop/INSTALL.md](desktop/INSTALL.md).

Users can override the API URL in **Settings** after install (stored locally); the build-time `VITE_API_URL` is the default.

## Android client (optional)

The [v2 Android app](desktop/ANDROID.md) is the **same Tauri project** as desktop (`v2/desktop/`), built with `npm run tauri:android:build`. It does not run on your server — only the Go API and Next.js web app do.

### API CORS

Android (like desktop) authenticates with **`Authorization: Bearer`** only — no session cookies. The app does **not** need your API `CORS_ORIGINS` to include an Android-specific origin. Default CORS entries (`https://tauri.localhost`, dev localhost) are enough for the shared backend; you do **not** need to add Play Store or package-name origins for the native client.

### Building release APK/AAB (local or CI)

```bash
cd v2/desktop
cp .env.production.android.example .env
# Edit VITE_API_URL and VITE_WEB_URL to your production domains
npm ci
npm run tauri:android:build
```

Artifacts: `v2/desktop/src-tauri/gen/android/app/build/outputs/` (`.apk` / `.aab`).

GitHub Actions: [`.github/workflows/android-v2.yml`](../.github/workflows/android-v2.yml) — tag `v2-android-v*` or manual workflow with `vite_api_url` / `vite_web_url`. See [desktop/ANDROID.md](desktop/ANDROID.md).

**Play Console — privacy policy URL:** use your public web app, e.g. `https://your-app-domain/privacy` (same page as web; must match `VITE_WEB_URL` baked into the build).

**Signed AAB / Play upload:** configure GitHub secrets per [desktop/ANDROID_SIGNING.md](desktop/ANDROID_SIGNING.md), tag `v2-android-v*`, then follow [desktop/ANDROID.md#google-play-console-a42](desktop/ANDROID.md#google-play-console-a42).
