# Enterprise IT Support Copilot

An AI-assisted internal IT support platform. Employees describe IT problems in
plain language, such as a VPN that will not connect, an MFA prompt on a replaced
phone or a printer that never prints. The copilot finds the organisation's
approved procedures, walks the employee through them step by step, and opens or
escalates a ticket when the problem needs a technician. Technicians use the same
knowledge, plus past incident resolutions, to investigate faster.

It combines permission-aware retrieval over internal IT documentation (RAG) with
agentic troubleshooting workflows, ticketing and human handover. Every action
the agent takes stays inside defined permission boundaries.

The reference customer, **Chuma Retail & Distribution Group (CRDG)**, is
entirely fictional. The product itself is industry-agnostic.

## Status

**Early build. Sign-in and identity are implemented** (roadmap step 1: OIDC
sign-in, users, departments, roles and an audit log;
[ADR 0011](docs/adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).
Every other capability in the specification is planned, not built.

- Frontend: the ITSC design system and app shell, and a clickable prototype
  of the screens being built step by step on sample data
  ([docs/design/frontend-prototype.md](docs/design/frontend-prototype.md));
  areas not yet built are marked planned. A typed API client and a backend
  readiness card. Real sign-in through the organization's identity provider
  (Keycloak locally), with navigation and pages shown by role. My tickets
  and the IT ticket queue run on the backend, and so do the knowledge
  library and search.
- Backend: OIDC access-token validation, people, departments and roles kept
  in step with the identity provider, role checks and an append-only audit
  log, and `GET /api/v1/identity/me`. Tickets: raising, the IT queue,
  triage, replies and internal notes, resolution, and a full history per
  ticket. Knowledge library: uploads checked by content, who may read each
  document, versions and archiving, with files in S3-compatible storage.
  Background processing (Celery) and permission-aware hybrid search: by
  keyword and by meaning (Gemini embeddings), measured by a retrieval
  evaluation (`pnpm eval:retrieval`). The
  other functional areas have routers mounted but no routes yet. PostgreSQL access through SQLAlchemy and
  Alembic; a standard error format; liveness and readiness checks.
- Infrastructure: Docker Compose for PostgreSQL with pgvector, Redis,
  Keycloak (local identity provider with fictional CRDG demo users) and
  SeaweedFS (S3-compatible document storage).

## Repository layout

```text
├── frontend/          # Next.js application
├── backend/           # FastAPI application
├── docs/              # Technical docs, architecture decisions, diagrams
├── infrastructure/    # Docker, database and infrastructure configuration
├── scripts/           # Development and maintenance scripts
├── .env.example       # Placeholders for docker-compose.yml
├── docker-compose.yml # Local data services
├── package.json       # Root dev scripts only (no dependencies)
├── CLAUDE.md
└── PROJECT_OVERVIEW.md
```

## Documentation

- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md): the authoritative product
  specification. It covers the problem, users, scope, security and agent
  boundaries, and the MVP.
- [docs/](docs/README.md): local development, architecture, API conventions
  and architecture decision records.
- [CLAUDE.md](CLAUDE.md): engineering rules and conventions for working on the
  repository.

## Getting started

Set up each application once from its README, and copy `.env.example` to
`.env` at the root for the data services:

- [frontend/README.md](frontend/README.md): Next.js, pnpm
- [backend/README.md](backend/README.md): FastAPI, pip and a virtual environment

Then, from the repository root:

```bash
pnpm infra:up       # Postgres + Redis
pnpm dev            # frontend and backend together
```

In VS Code, **Ctrl+Shift+B** runs the `dev` task instead, giving each server
its own integrated terminal. `pnpm dev:frontend` and `pnpm dev:backend` start
one at a time. More in
[docs/development.md](docs/development.md).

Never commit real keys or secrets.
