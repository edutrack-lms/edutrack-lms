#!/usr/bin/env bash
set -euo pipefail
preview_repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$preview_repo_root/frontend"
export VITE_API_URL=/api/v1
export EDUTRACK_PREVIEW_API_TARGET="${EDUTRACK_PREVIEW_API_TARGET:-http://127.0.0.1:5174}"
exec npm run dev -- --host 127.0.0.1 --port 5182 --strictPort
