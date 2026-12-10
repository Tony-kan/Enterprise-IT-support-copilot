# 0004. pnpm for the frontend

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The frontend needs one package manager so the lockfile is reproducible. During
setup, npm also refused to install the test tooling because of a conflicting
optional peer dependency (Babel 7 and Babel 8) that pnpm tolerates.

## Decision

Use pnpm, pinned through the `packageManager` field in
`frontend/package.json` and run through corepack. Version 10.34.9 is pinned
because corepack 0.33, bundled with Node.js 22, cannot launch pnpm 12, which
ships as a native binary.

## Consequences

- Only `pnpm-lock.yaml` is committed; `package-lock.json` and `yarn.lock` must
  not be added.
- CI installs the same pnpm version from the `packageManager` field.
- Moving to pnpm 12 needs a newer corepack (or Node.js 24) on every developer
  machine. That upgrade gets its own ADR.
