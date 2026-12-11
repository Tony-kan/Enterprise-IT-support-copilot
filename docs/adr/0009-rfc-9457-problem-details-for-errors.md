# 0009. RFC 9457 problem details for API errors

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

CLAUDE.md requires one consistent error format across the API. The frontend has
to tell apart a request the backend rejected, a backend it could not reach and
a response it did not expect, and show each differently from an empty result.
Error responses must also never leak internal detail: stack traces, driver
messages, connection strings, or the sensitive values a user submitted.

## Decision

Every error response uses RFC 9457 Problem Details, media type
`application/problem+json`, with two extension members:

- `code`: a stable, machine-readable string such as `not_found` or
  `validation_failed`. Clients branch on it.
- `errors`: on validation failures only, a list of `location`, `message` and
  `type` per invalid field, without the submitted value.

`detail` is written to be shown to a user. Expected failures raise an
`AppError` subclass that carries a safe `detail`. Anything else becomes a
generic 500 with `code: "internal_error"`; the cause is logged on the server.

## Consequences

- One handler module (`backend/app/core/errors.py`) shapes every error,
  including FastAPI's own 404, 405 and 422 responses.
- The frontend's `ApiError` reads the same shape and adds `kind` for failures
  that never reached the backend.
- Titles are pinned to RFC 9110 names where Python versions differ (422).
- The format is documented in [docs/api/README.md](../api/README.md).
