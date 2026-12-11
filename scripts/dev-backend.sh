#!/usr/bin/env bash
# Start the FastAPI dev server from anywhere in the repository.
# Extra arguments are passed to uvicorn, e.g. `pnpm dev:backend --port 8001`.
set -euo pipefail

cd "$(dirname "$0")/../backend"

if [[ ! -x .venv/bin/uvicorn ]]; then
  echo "backend/.venv is missing or incomplete. Set it up first:" >&2
  echo "  cd backend && python3 -m venv .venv && .venv/bin/pip install -e \".[dev]\"" >&2
  exit 1
fi

exec .venv/bin/uvicorn --factory app.main:create_app --reload "$@"
