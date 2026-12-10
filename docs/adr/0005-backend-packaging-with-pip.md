# 0005. Backend packaged with pyproject.toml and pip

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The backend needs a reproducible way to declare and install dependencies. The
development machine has Python 3.11 and pip, but not uv or Poetry.

## Decision

Declare the backend as a package in `backend/pyproject.toml` (hatchling
build backend), with runtime dependencies under `dependencies` and tooling
under the `dev` extra. Install it into `backend/.venv` with
`pip install -e ".[dev]"`. Ruff, mypy (strict) and pytest are configured in the
same file.

## Consequences

- Only standard Python tooling is required to get started.
- There is no lockfile: versions are pinned to minor ranges in
  `pyproject.toml`, so two installs can resolve different patch releases.
  Adopting a lock tool (uv or pip-tools) would close that gap and needs its own
  ADR.
