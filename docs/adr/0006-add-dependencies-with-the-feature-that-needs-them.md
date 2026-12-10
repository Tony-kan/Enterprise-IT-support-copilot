# 0006. Add dependencies with the feature that needs them

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

PROJECT_OVERVIEW.md §12 lists a broad proposed stack (SQLAlchemy, Alembic,
LangChain, LangGraph, Celery, Docling, PaddleOCR, Langfuse, OpenTelemetry and
more) and also says technology choices must be justified by real requirements.
Installing all of it up front adds weight, attack surface and upgrade work for
code that does not yet exist.

## Decision

A library is added in the same change as the first feature that uses it, and
that change states why it is needed. The §12 stack is the default direction,
not a list to install in advance.

## Consequences

- The backend currently depends only on FastAPI, Uvicorn and Pydantic Settings.
- Each later addition is reviewable on its own.
- Choosing an alternative to a §12 item (for example a different reranker)
  is recorded in an ADR.
