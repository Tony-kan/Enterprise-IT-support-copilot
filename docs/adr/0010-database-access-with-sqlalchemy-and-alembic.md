# 0010. Database access with async SQLAlchemy, psycopg 3 and Alembic

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

Every planned module stores data in PostgreSQL (overview §12). The scaffold
needs a working connection, migrations and a readiness check, so that the first
feature builds on a tested foundation rather than introducing all three at
once. The agent and retrieval paths will spend most of their time waiting on
the database and on model providers, so the request path should not block.

## Decision

- **SQLAlchemy 2** with its asyncio extension, one `AsyncSession` per request
  through the `SessionDep` dependency.
- **psycopg 3** as the driver (`postgresql+psycopg://`), which supports both
  sync and async use and is maintained by the PostgreSQL driver's authors.
  The settings reject any other URL scheme.
- **Alembic** for migrations, in `backend/migrations`, configured from
  `pyproject.toml`. The database URL always comes from `DATABASE_URL`, never
  from a config file.
- The first migration enables the pgvector extension, so every database reaches
  the same state, not only the Docker Compose one.

This applies [ADR 0006](0006-add-dependencies-with-the-feature-that-needs-them.md):
the readiness check and migrations are the first code that needs a database.

## Consequences

- `DATABASE_URL` is required; the backend refuses to start without it.
- The app is built by `create_app()`; run it with
  `uvicorn --factory app.main:create_app`.
- Tests that need a real database are marked `db` and run when
  `TEST_DATABASE_URL` is set. CI provides a pgvector service container.
- pgvector's Python package is not installed yet; it comes with the first model
  that stores embeddings.
