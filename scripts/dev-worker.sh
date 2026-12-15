#!/usr/bin/env bash
# Start the Celery worker that processes uploaded documents (docs/adr/0014).
# It reads backend/.env like the API. Extra arguments go to `celery worker`.
set -euo pipefail

cd "$(dirname "$0")/../backend"

if [[ ! -x .venv/bin/celery ]]; then
  echo "backend/.venv is missing or incomplete. Set it up first:" >&2
  echo "  cd backend && python3 -m venv .venv && .venv/bin/pip install -e \".[dev]\"" >&2
  exit 1
fi

# --pool=solo: one task at a time in the main process, enough for local work
# and the simplest to stop with Ctrl+C.
exec .venv/bin/celery -A app.worker worker --loglevel=INFO --pool=solo "$@"
