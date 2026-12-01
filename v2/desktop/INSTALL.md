# Install Telegram Drive Desktop (v2)

**Version channel:** `2.0.0-beta.1` and later (`v2-desktop-v*` releases)

Download installers from [GitHub Releases](https://github.com/caamer20/Telegram-Drive/releases) — filter by tag prefix `v2-desktop-v` or open the latest `v2-desktop-v*` release.

## Windows

| File | Use |
|------|-----|
| `Telegram Drive_*_x64-setup.exe` | **Recommended** — NSIS installer; adds Start Menu entry and uninstaller |
| `Telegram Drive_*_x64-setup.nsis.zip` | Tauri updater bundle (auto-update only; not for manual install) |
| `Telegram Drive_*_x64_en-US.msi` | WiX MSI installer (if present) |

1. Download the `.exe` installer from the release assets.
2. Run the installer and follow the prompts.
3. On first launch, sign in with email/password or **Continue with Google**.
4. If you self-host the API, open **Settings** and set your API URL (or use a build configured with your `VITE_API_URL`).

**SmartScreen:** Unsigned beta builds may show “Windows protected your PC”. Choose *More info* → *Run anyway*, or use a signed release once signing is configured in CI.

## macOS

| File | Use |
|------|-----|
| `Telegram Drive_*_aarch64.dmg` | Apple Silicon (M1/M2/M3) |
| `Telegram Drive_*_x64.dmg` | Intel Mac |
| `.app.tar.gz` / updater `.tar.gz` | Auto-update artifacts |

1. Open the `.dmg` matching your Mac (Apple Silicon vs Intel).
2. Drag **Telegram Drive** into **Applications**.
3. First open: if Gatekeeper blocks the app, right-click the app → **Open** → **Open** again.
4. Sign in; allow the browser to return via `tgdrive://` for Google OAuth.

## Linux

| File | Use |
|------|-----|
| `Telegram Drive_*_amd64.AppImage` | **Recommended** — universal x86_64, no install |
| `.deb` | Debian/Ubuntu — `sudo dpkg -i Telegram_Drive_*_amd64.deb` |
| `.rpm` | Fedora/RHEL — `sudo rpm -i Telegram_Drive-*.rpm` |

### AppImage

```bash
chmod +x Telegram\ Drive_*.AppImage
./Telegram\ Drive_*.AppImage
```

CI builds patch the AppImage for better GPU/EGL compatibility on non-Ubuntu distros. If the window fails to open, try:

```bash
LIBGL_ALWAYS_SOFTWARE=1 ./Telegram\ Drive_*.AppImage
```

### Dependencies (deb/rpm)

WebKitGTK 4.1 and GTK 3 are required. On Ubuntu/Debian:

```bash
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0 libayatana-appindicator3-1
```

## Auto-update

The app checks for updates on startup when built with a signing key. The updater reads:

`https://github.com/caamer20/Telegram-Drive/releases/download/v2-desktop-latest/latest-v2-desktop.json`

Tag releases (`v2-desktop-v*`) publish installers and refresh that manifest via CI.

## Self-hosted API

Production builds should set (CI repo variables or `.env.production`):

- `VITE_API_URL` — your public API, e.g. `https://api.example.com`
- `VITE_WEB_URL` — your web app, e.g. `https://app.example.com` (privacy link, OAuth fallback)

Users can override the API URL in **Settings** after install.
