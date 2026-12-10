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

PostgreSQL (with pgvector) and Redis run in Docker. No application code uses
them yet.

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
cp .env.example .env
uvicorn app.main:app --reload   # http://localhost:8000
```

Full command list: [backend/README.md](../backend/README.md).

## Running both

Start each in its own terminal as above. The frontend reads the backend's
address from `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`), and
the backend allows the frontend's origin through `CORS_ORIGINS` (default
`["http://localhost:3000"]`).

## Checks before committing

These are the same checks CI runs.

| App | Commands |
|---|---|
| Frontend | `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` |
| Backend | `ruff check .`, `ruff format --check .`, `mypy app tests`, `pytest` |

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
