# HTTP API

The frontend talks to the backend only through this REST API. When an
endpoint is added or changed, update this file in the same commit.

## Conventions

| Topic | Convention | State |
|---|---|---|
| Base path | `/api/v1` | Decided |
| Format | JSON request and response bodies | Decided |
| Validation | Pydantic models on the backend, Zod schemas on the frontend | Decided |
| CORS | Allowed origins come from the backend `CORS_ORIGINS` setting | Implemented |
| Authentication | OIDC bearer token on every endpoint except health | Planned |
| Identity | The caller's user, department and roles come from the authenticated token, never from a request parameter | Planned |
| Errors | RFC 9457 problem details (`application/problem+json`), see below and [ADR 0009](../adr/0009-rfc-9457-problem-details-for-errors.md) | Implemented |
| Pagination | Not yet needed | Open |

## Interactive documentation

Outside production the backend serves its OpenAPI schema and Swagger UI:

- http://localhost:8000/docs
- http://localhost:8000/openapi.json

Production disables both.

## Endpoints

| Method | Path | Auth | Description | State |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | None | Liveness check. Returns `{"status": "ok"}`. | Implemented |
| `GET` | `/api/v1/health/ready` | None | Readiness check. `{"status": "ok", "database": "ok"}`, or 503 when the database does not answer. | Implemented |

Module routers are mounted under `/api/v1/identity`, `/knowledge`,
`/ingestion`, `/retrieval`, `/agent`, `/tickets` and `/admin`, with no routes
yet.

## Error format

Every error response has the media type `application/problem+json` and this
shape:

```json
{
  "type": "about:blank",
  "title": "Unprocessable Content",
  "status": 422,
  "code": "validation_failed",
  "detail": "The request is not valid.",
  "errors": [
    { "location": ["body", "count"], "message": "Input should be a valid integer", "type": "int_parsing" }
  ]
}
```

- `code` is stable and machine-readable; clients branch on it, not on `title`.
- `detail` is safe to show to a user. It is omitted when there is nothing to
  add to `title`.
- `errors` appears on validation failures only. It never echoes the submitted
  value, which may be a password or other sensitive input.
- Unexpected server errors return 500 with `code: "internal_error"` and a
  generic `detail`. The cause is logged on the server, never sent to the client.
