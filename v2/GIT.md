# Git — standalone repository

This folder (`telegram-drive-v2`) is intended as its **own Git repository**, separate from the legacy v1 desktop app.

## First-time setup (new GitHub repo)

```powershell
cd path\to\telegram-drive-v2

git init
git add .
git commit -m "Initial commit: Telegram Drive v2 platform"

git branch -M main
git remote add origin https://github.com/YOUR_USER/telegram-drive-v2.git
git push -u origin main
```

## What is ignored

See [.gitignore](./.gitignore). Never commit:

- `.env`, `web/.env.local`
- `node_modules/`, `web/.next/`
- `data/`, uploaded site assets

## If this folder still lives inside the old monorepo

To publish only v2:

1. Copy or move the entire `v2` folder to a new directory (e.g. `telegram-drive-v2`).
2. Run `git init` there (do not reuse the parent `.git` unless you want a monorepo).
3. Push to a new remote.

Optional — export history for only `v2/` from the parent repo (advanced):

```powershell
git subtree split --prefix=v2 -b v2-only
```

Then push `v2-only` to the new remote.
