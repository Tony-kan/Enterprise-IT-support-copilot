#!/usr/bin/env bash
# Start the frontend, the backend and the document worker with separate logs.
#
# - Inside VS Code's terminal: runs both here with prefixed output and points
#   to the `dev` VS Code task, which gives each server its own integrated
#   terminal. DEV_TERMINAL=windows opens external windows instead.
# - Elsewhere, with GNOME Terminal and a graphical session: one window each.
# - Otherwise, or with DEV_TERMINAL=inline: both here, prefixed (`dev:inline`).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

open_window() {
  local title="$1" script="$2"
  # The window stays open after the server exits so its last logs and any
  # error remain readable. `trap : INT` lets this wrapper survive Ctrl+C
  # (the server still receives it and stops) so the prompt below appears.
  gnome-terminal --window --title="$title" --working-directory="$root" -- \
    bash -c "trap : INT; corepack pnpm $script; status=\$?; echo; read -rp \"$title stopped (exit \$status). Press Enter to close.\""
}

has_display() { [[ -n "${DISPLAY:-}" || -n "${WAYLAND_DISPLAY:-}" ]]; }

# A shell cannot open VS Code's integrated terminals; only a VS Code task can.
if [[ "${TERM_PROGRAM:-}" == "vscode" && "${DEV_TERMINAL:-}" != "windows" ]]; then
  echo "Tip: for separate VS Code terminals, run the 'dev' task (Ctrl+Shift+B)." >&2
  echo "Running all three here with prefixed output. DEV_TERMINAL=windows opens external windows." >&2
  cd "$root"
  exec corepack pnpm dev:inline
fi

if [[ "${DEV_TERMINAL:-}" != "inline" ]] && command -v gnome-terminal >/dev/null && has_display; then
  open_window "Backend - FastAPI :8000" dev:backend
  open_window "Frontend - Next.js :3000" dev:frontend
  open_window "Worker - document processing" dev:worker
  echo "Opened three terminal windows: backend (:8000), frontend (:3000) and the worker."
  echo "Press Ctrl+C in a window to stop that server."
  exit 0
fi

echo "No graphical terminal available; running all three here with prefixed output." >&2
cd "$root"
exec corepack pnpm dev:inline
