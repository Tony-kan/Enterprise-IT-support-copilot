# Local development

The frontend and backend are independent applications. Each can be set up and
run on its own; neither depends on the other to start.

## Prerequisites

| Tool | Version | Used by |
|---|---|---|
| Node.js | 22.12 or later | Frontend |
| corepack | Bundled with Node.js | Provides the pinned pnpm |
| Python | 3.11 or later | Backend |
| Docker with Compose | Any recent version | Local data services (see infrastructure) |

## Data services

PostgreSQL (with pgvector) and Redis run in Docker. The backend needs
PostgreSQL; nothing uses Redis yet.

```bash
cp .env.example .env       # repository root, first time only
docker compose up -d --wait
```

Postgres listens on `127.0.0.1:5434` and Redis on `127.0.0.1:6380`. Details:
[infrastructure/README.md](../infrastructure/README.md).

## Frontend

```bash
cd frontend
cp .env.example .env.local
corepack pnpm install
corepack pnpm dev          # http://localhost:3000
```

Run `corepack enable` once to type `pnpm` without the `corepack` prefix.
Full command list: [frontend/README.md](../frontend/README.md).

## Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env            # DATABASE_URL must match the root .env
alembic upgrade head            # apply database migrations
uvicorn --factory app.main:create_app --reload   # http://localhost:8000
```

The backend refuses to start without `DATABASE_URL`. With the database down it
still starts, and `GET /api/v1/health/ready` answers 503.

Full command list: [backend/README.md](../backend/README.md).

## Running from the repository root

After each application has been set up once (above), the root `package.json`
provides shortcuts:

| Command | What it does |
|---|---|
| `pnpm dev` | Outside VS Code: opens two GNOME Terminal windows, one per app. Inside VS Code's terminal, or without a graphical session: same as `dev:inline`. |
| `pnpm dev:inline` | Both apps in the current terminal, output prefixed per app. One Ctrl+C stops both. |
| `pnpm dev:frontend` | Next.js dev server on http://localhost:3000 |
| `pnpm dev:backend` | FastAPI dev server on http://localhost:8000 (extra args go to uvicorn) |
| `pnpm infra:up` | Start Postgres and Redis and wait until healthy |
| `pnpm infra:down` | Stop them, keeping data |
| `pnpm db:migrate` | Apply backend database migrations (`alembic upgrade head`) |

### In VS Code

Run the **dev** task: **Ctrl+Shift+B** (it is the default build task), or
*Terminal → Run Task… → dev*. Each server gets its own integrated terminal,
split side by side in the panel. Stop one with the trash icon or Ctrl+C in its
terminal. The task definitions are in `.vscode/tasks.json`; `dev: backend` and
`dev: frontend` can also be run on their own.

### In external windows

In the two-window mode, Ctrl+C in a window stops that server; the window
then stays open showing its last output until you press Enter. Set
`DEV_TERMINAL=inline` to force the single-terminal mode, or
`DEV_TERMINAL=windows` to open external windows from VS Code's terminal.

The root `package.json` holds scripts only: no dependencies and no
workspaces, so nothing needs installing at the root.

Typing plain `pnpm` needs `corepack enable` once. Where Node.js is installed
system-wide (for example in `/usr/local/bin`), that needs `sudo corepack
enable`. Without it, prefix commands with `corepack`, e.g.
`corepack pnpm dev`.

The frontend reads the backend's
address from `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`), and
the backend allows the frontend's origin through `CORS_ORIGINS` (default
`["http://localhost:3000"]`).

## Checks before committing

These are the same checks CI runs.

| App | Commands |
|---|---|
| Frontend | `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` |
| Backend | `ruff check .`, `ruff format --check .`, `mypy app tests`, `pytest` |

Backend tests marked `db` run only when `TEST_DATABASE_URL` points at a
PostgreSQL database with pgvector. They migrate it up and down, so use a
disposable database, never the development one:

```bash
docker compose exec postgres psql -U copilot -d copilot -c "CREATE DATABASE copilot_test"
TEST_DATABASE_URL=postgresql+psycopg://copilot:<password>@localhost:5434/copilot_test pytest
```

CI runs them against a PostgreSQL service container.

## Continuous integration

GitHub Actions run on pushes to `main` and on pull requests:

- [.github/workflows/frontend.yml](../.github/workflows/frontend.yml) when
  `frontend/` changes
- [.github/workflows/backend.yml](../.github/workflows/backend.yml) when
  `backend/` changes

## Environment files

Each application has its own `.env.example`. Copy it to `.env.local`
(frontend) or `.env` (backend). The root `.env.example` is read by
`docker-compose.yml` only. Real env files are gitignored. Anything
prefixed `NEXT_PUBLIC_` is shipped to the browser and must never hold a secret.
