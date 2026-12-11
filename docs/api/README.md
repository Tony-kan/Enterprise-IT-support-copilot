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
| Errors | One consistent error body across all endpoints | **Open:** format not yet chosen |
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
