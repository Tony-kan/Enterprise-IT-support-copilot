# HTTP API

The frontend talks to the backend only through this REST API. When an
endpoint is added or changed, update this file in the same commit.

The browser never calls the backend directly. It calls `/api/v1/*` on the
Next.js server, which attaches the signed-in person's access token and
forwards the request ([ADR 0011](../adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).

## Conventions

| Topic | Convention | State |
|---|---|---|
| Base path | `/api/v1` | Decided |
| Format | JSON request and response bodies | Decided |
| Validation | Pydantic models on the backend, Zod schemas on the frontend | Decided |
| CORS | Allowed origins come from the backend `CORS_ORIGINS` setting. The app itself no longer needs it: its calls arrive from the Next.js server. | Implemented |
| Authentication | OIDC bearer access token (`Authorization: Bearer …`) on every endpoint except health. Validated against the identity provider's signing keys, issuer, audience and lifetime ([ADR 0011](../adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)) | Implemented |
| Identity | The caller's user, department and roles come from the authenticated token, never from a request parameter | Implemented |
| Roles | `employee`, `it_technician`, `it_administrator`, `org_administrator` (overview §5), assigned by the identity provider. A route that needs one depends on `require_any_role`; refusals are audited. | Implemented |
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
| `GET` | `/api/v1/identity/me` | Bearer | The signed-in person (below). The first call records them locally; later calls keep that record in step with their token. | Implemented |

Module routers are also mounted under `/api/v1/knowledge`, `/ingestion`,
`/retrieval`, `/agent`, `/tickets` and `/admin`, with no routes yet.

### `GET /api/v1/identity/me`

```json
{
  "id": "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
  "username": "kondwani.phiri",
  "display_name": "Kondwani Phiri",
  "email": "kondwani.phiri@crdg.example",
  "department": { "id": "5646cca7-7e0b-4da6-a307-a0041756ad47", "name": "Information Technology" },
  "roles": ["employee", "it_technician"]
}
```

`department` is null when the token names none. `roles` lists only product
roles and may be empty: the person is signed in but may use nothing.

## Authentication errors

| Status | `code` | When | What the client does |
|---|---|---|---|
| 401 | `unauthenticated` | No token, or an invalid one (expired, wrong issuer or audience, bad signature). `WWW-Authenticate: Bearer`, with `error="invalid_token"` when a token was sent. | Sign in again |
| 403 | `forbidden` | Signed in, but without a role the route requires. Recorded in the audit log. | Show "no access"; do not retry |
| 503 | `identity_provider_unavailable` | The provider's signing keys could not be fetched, or (from the Next.js server) a token refresh could not reach the provider | Retry later; the person is not signed out |

The Next.js server adds three of its own, in the same format:

| Status | `code` | When |
|---|---|---|
| 403 | `cross_site_request` | A state-changing request without this app's `Origin` |
| 502 | `backend_unreachable` | The backend did not answer |
| 503 | `session_unavailable` | The session store (Redis) did not answer |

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
