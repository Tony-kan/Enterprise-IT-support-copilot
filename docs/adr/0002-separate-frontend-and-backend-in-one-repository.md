# 0002. Separate frontend and backend in one repository

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The product has a TypeScript web client and a Python service with different
toolchains, dependencies and release concerns. The two still change together
often, for example when an API contract changes.

## Decision

Keep both in one repository as independent applications: `frontend/`
(Next.js) and `backend/` (FastAPI). Each has its own manifest, lockfile,
environment file, README and CI workflow. They communicate only over the
documented REST API. No monorepo tooling (Nx, Turborepo, workspaces) and no
shared packages until a concrete need appears.

## Consequences

- An API change and its consumer can land in a single commit.
- Each application can be set up, tested and run without the other.
- API contracts must be kept in step by hand, through
  [docs/api/README.md](../api/README.md) and validation on both sides, since
  there is no shared type package.
