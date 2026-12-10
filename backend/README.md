# Backend

FastAPI application for the Enterprise IT Support Copilot. See the
[root README](../README.md) and [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md)
for what the product does.

**Status:** initialised only. The API serves a health check and nothing else.

## Stack

Python 3.11+, FastAPI, Pydantic Settings, Uvicorn. Tooling: pytest, Ruff, mypy
(strict).

SQLAlchemy, Alembic, LangChain/LangGraph, Celery and the provider SDKs listed
in the overview are not installed yet. Each is added with the first feature
that needs it.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
```

## Commands

Run from `backend/` with the virtual environment active.

| Command                                  | What it does                          |
|------------------------------------------|---------------------------------------|
| `uvicorn app.main:app --reload`          | Dev server on http://localhost:8000   |
| `pytest`                                 | Tests                                 |
| `ruff check .` / `ruff format .`         | Lint / format                         |
| `mypy app`                               | Type check                            |

Interactive API docs are at http://localhost:8000/docs outside production.

## Layout

```text
app/
├── main.py          # create_app(): CORS, routers
├── core/config.py   # Settings, read from the environment / .env
└── api/routes/      # Route modules, mounted under /api/v1
tests/
```
