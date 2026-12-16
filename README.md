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

**Early build. Roadmap steps 1–11 are implemented**: sign-in and identity,
tickets, the knowledge library, background processing and hybrid search,
grounded answers in chat, guided troubleshooting, handover to IT, the
technician workspace, administration and analytics, and optional public web
search (Tavily, off unless switched on; no live call has been made yet). See
[CLAUDE.md](CLAUDE.md#current-status) and the
[architecture decisions](docs/adr/README.md) for what each step does.

- Frontend: the ITSC design system and app shell, with every area running
  on the backend: chat, my tickets, the IT queue, the incident workspace,
  the knowledge library, search, analytics and administration. Real sign-in
  through the organization's identity provider (Keycloak locally), with
  navigation and pages shown by role.
- Backend: OIDC token validation, people, departments and roles, and an
  append-only audit log. Tickets with history, escalation and search over
  past resolutions. The knowledge library with files in S3-compatible
  storage, background processing (Celery) and permission-aware hybrid
  search (keyword and meaning, Gemini embeddings), measured by a retrieval
  evaluation (`pnpm eval:retrieval`). Grounded, cited answers and guided
  troubleshooting as a LangGraph workflow, handover to IT, technicians'
  investigations, administration of teams and categories, analytics
  counted from recorded facts, and optional public web search for general
  and current questions the documents do not answer, sent only in the
  employee's own words and never with anything internal.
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
