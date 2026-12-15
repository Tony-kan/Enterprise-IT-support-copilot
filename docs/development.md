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

PostgreSQL (with pgvector), Redis, Keycloak and SeaweedFS run in Docker. The
backend needs PostgreSQL, Keycloak (for its signing keys) and SeaweedFS (for
uploaded documents). The frontend needs Redis (sign-in
sessions) and Keycloak (sign-in).

```bash
cp .env.example .env       # repository root, first time only
docker compose up -d --wait
```

Postgres listens on `127.0.0.1:5434`, Redis on `127.0.0.1:6380`, Keycloak on
`127.0.0.1:8180` and SeaweedFS's S3 API on `127.0.0.1:8333`. Sign in as one of the fictional CRDG demo users listed in
[infrastructure/README.md](../infrastructure/README.md#keycloak). Their password
is `KEYCLOAK_DEMO_USER_PASSWORD` in the root `.env`.

## Frontend

```bash
cd frontend
cp .env.example .env.local      # OIDC_CLIENT_SECRET and REDIS_URL must match the root .env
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
cp .env.example .env            # DATABASE_URL must match the root .env; OIDC_* point at Keycloak
alembic upgrade head            # apply database migrations
python -m app.seed seed/crdg.json   # support teams and ticket categories
uvicorn --factory app.main:create_app --reload   # http://localhost:8000
celery -A app.worker worker --loglevel=INFO --pool=solo   # in a second terminal
```

The worker processes uploaded documents so they can be searched. Without it,
uploads wait as "queued"; without `CELERY_BROKER_URL`, they are marked failed
with the reason.

The backend refuses to start without `DATABASE_URL`, `OIDC_ISSUER` and
`OIDC_AUDIENCE`. With the database down it still starts, and
`GET /api/v1/health/ready` answers 503. With Keycloak down, authenticated
routes answer 503 `identity_provider_unavailable`.

Full command list: [backend/README.md](../backend/README.md).

### Search by meaning

Search works by keyword with no model at all. To add search by meaning
([ADR 0015](adr/0015-hybrid-retrieval-with-gemini-embeddings.md)), put a
Gemini API key in `backend/.env` as `LLM_API_KEY`, uncomment
`EMBEDDING_MODEL=gemini-embedding-2`, restart the API and the worker, then
embed the documents processed before:

```bash
python -m app.embed_missing   # queues them; the worker must be running
```

New uploads are embedded as they are processed. If the provider cannot be
reached, documents stay searchable by keyword, and the library says why.

To measure retrieval, see [evaluation.md](evaluation.md).

### Answers in chat

Chat answers from the documents with `LLM_CHAT_MODEL`
([ADR 0016](adr/0016-grounded-answers-with-cited-sources.md)), using the
same `LLM_API_KEY`. Without it, chat still searches and lists the documents
it found, but writes no answer. Restart the API after changing it.

## Running from the repository root

After each application has been set up once (above), the root `package.json`
provides shortcuts:

| Command | What it does |
|---|---|
| `pnpm dev` | Outside VS Code: opens three GNOME Terminal windows: backend, frontend and worker. Inside VS Code's terminal, or without a graphical session: same as `dev:inline`. |
| `pnpm dev:inline` | All three in the current terminal, output prefixed per process. One Ctrl+C stops them all. |
| `pnpm dev:frontend` | Next.js dev server on http://localhost:3000 |
| `pnpm dev:backend` | FastAPI dev server on http://localhost:8000 (extra args go to uvicorn) |
| `pnpm dev:worker` | Celery worker for document processing (extra args go to `celery worker`) |
| `pnpm infra:up` | Start Postgres, Redis and Keycloak and wait until healthy |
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

The browser talks only to the frontend (http://localhost:3000). The
frontend's server forwards API calls to the backend at `API_BASE_URL` (default
`http://localhost:8000`) with the signed-in person's access token
([ADR 0011](adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)). The
backend still allows the frontend's origin through `CORS_ORIGINS`, for tools
such as Swagger UI.

## Checks before committing

These are the same checks CI runs.

| App | Commands |
|---|---|
| Frontend | `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` |
| Backend | `ruff check .`, `ruff format --check .`, `mypy app tests evaluation`, `pytest` |

Backend tests marked `db` run only when `TEST_DATABASE_URL` points at a
PostgreSQL database with pgvector. They migrate it up and down, so use a
disposable database, never the development one:

```bash
docker compose exec postgres psql -U copilot -d copilot -c "CREATE DATABASE copilot_test"
TEST_DATABASE_URL=postgresql+psycopg://copilot:<password>@localhost:5434/copilot_test pytest
```

CI runs them against a PostgreSQL service container. No test needs Keycloak:
backend tests sign tokens with a throwaway key, and frontend tests mock the
identity provider and Redis.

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
prefixed `NEXT_PUBLIC_` is shipped to the browser and must never hold a secret;
the frontend has none today.

Three values must match across files:

| Value | Root `.env` | Application file |
|---|---|---|
| Keycloak client secret | `KEYCLOAK_ITSC_WEB_CLIENT_SECRET` | `OIDC_CLIENT_SECRET` in the frontend's env file |
| Redis password | `REDIS_PASSWORD` | Inside `REDIS_URL` in the frontend's env file and `CELERY_BROKER_URL` in `backend/.env` |
| Postgres credentials | `POSTGRES_*` | `DATABASE_URL` in `backend/.env` |
| S3 credentials | `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | The same names in `backend/.env` |
