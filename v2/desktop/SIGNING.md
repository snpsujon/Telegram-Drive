# Desktop updater signing

## Files (local only — gitignored)

| File | Purpose |
|------|---------|
| `tauri-signing.key` | **Private** minisign key — never commit |
| `tauri-signing.key.pub` | Public key copy (also embedded in `src-tauri/tauri.conf.json`) |

## Build with signing

```powershell
cd v2/desktop
npm run tauri:build:signed
```

Produces:

- `src-tauri/target/release/bundle/msi/*.msi`
- Updater zip + `.sig` next to bundles (for GitHub `latest-v2-desktop.json`)

## GitHub Actions

Repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

1. **`TAURI_SIGNING_PRIVATE_KEY`** — open `tauri-signing.key` in a text editor, copy **all** lines, paste as the secret value.
2. **`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`** — only if you set a password when generating the key (you used an empty password, so skip this).

Then push a tag: `git tag v2-desktop-v2.0.0-1 && git push origin v2-desktop-v2.0.0-1`

## Key rotation

If you generate a new key pair, update `plugins.updater.pubkey` in `src-tauri/tauri.conf.json` and rebuild. Existing installs signed with the old key will not trust updates until users install a fresh build.
