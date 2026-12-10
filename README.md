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

**Planning stage. No application code exists yet.** The repository currently
holds the product specification, the working conventions and the empty
directory layout below. Everything described in the specification is planned,
not implemented.

## Repository layout

```text
├── frontend/          # Next.js application (not yet initialised)
├── backend/           # FastAPI application (not yet initialised)
├── docs/              # Technical docs, architecture decisions, diagrams
├── infrastructure/    # Docker, database and infrastructure configuration
├── scripts/           # Development and maintenance scripts
├── .env.example       # Environment variable placeholders
├── CLAUDE.md
└── PROJECT_OVERVIEW.md
```

## Documentation

- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md): the authoritative product
  specification. It covers the problem, users, scope, security and agent
  boundaries, and the MVP.
- [CLAUDE.md](CLAUDE.md): engineering rules and conventions for working on the
  repository.

## Getting started

Setup and run instructions will be added here once the frontend and backend
are initialised. Copy `.env.example` to `.env` for local configuration, and
never commit real keys or secrets.
