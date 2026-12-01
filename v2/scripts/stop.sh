#!/usr/bin/env bash
# Stop Telegram Drive v2 Docker stack (uses saved .deploy.config if present).
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/publish.sh" stop "$@"
