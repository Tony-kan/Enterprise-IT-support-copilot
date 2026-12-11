# Backend

FastAPI application for the Enterprise IT Support Copilot. See the
[root README](../README.md) and [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md)
for what the product does.

**Status:** scaffolded. One package per functional area, with its router
mounted but no routes yet. The API serves liveness and readiness checks; no
product feature is implemented.

## Stack

Python 3.11+, FastAPI, Pydantic Settings, Uvicorn, SQLAlchemy 2 (async) with
psycopg 3, Alembic. Tooling: pytest, Ruff, mypy (strict).

LangChain/LangGraph, Celery, pgvector's Python package and the provider SDKs
listed in the overview are not installed yet. Each is added with the first
feature that needs it.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env     # set DATABASE_URL to match the root .env
alembic upgrade head
```

The database comes from the root `docker-compose.yml` (`pnpm infra:up` from the
repository root).

## Commands

Run from `backend/` with the virtual environment active.

| Command                                  | What it does                          |
|------------------------------------------|---------------------------------------|
| `uvicorn --factory app.main:create_app --reload` | Dev server on http://localhost:8000 |
| `pytest`                                 | Tests (`db` tests need `TEST_DATABASE_URL`) |
| `ruff check .` / `ruff format .`         | Lint / format                         |
| `mypy app tests`                         | Type check                            |
| `alembic upgrade head`                   | Apply migrations                      |
| `alembic revision --autogenerate -m "…"` | New migration from model changes      |

Interactive API docs are at http://localhost:8000/docs outside production.

## Layout

```text
app/
├── main.py            # create_app(): settings, database engine, CORS, errors, routers
├── core/
│   ├── config.py      # Settings, read from the environment / .env
│   └── errors.py      # RFC 9457 problem responses (ADR 0009)
├── db/
│   ├── base.py        # Declarative base with constraint naming convention
│   ├── models.py      # Imports every module's models for Alembic
│   └── session.py     # Async engine, sessions, SessionDep
├── api/
│   ├── router.py      # Mounts health and every module router under /api/v1
│   └── routes/health.py
└── modules/           # One package per functional area (overview §7)
    ├── identity/      # §7.1  users, roles, departments, OIDC
    ├── knowledge/     # §7.2  documents, metadata, permissions
    ├── ingestion/     # §7.3  async document pipeline
    ├── retrieval/     # §7.4, §18  permission-aware search, web search
    ├── agent/         # §7.5, §7.6  LangGraph agent and tools
    ├── tickets/       # §7.7, §7.8  tickets and handover
    └── admin/         # §7.9  analytics and configuration
migrations/            # Alembic environment and versions
tests/                 # Unit tests; tests/integration needs a database
```

Each module starts with a `router.py`. Add `schemas.py`, `service.py` and
`models.py` to a module when its first feature needs them; import new models in
`app/db/models.py`.
