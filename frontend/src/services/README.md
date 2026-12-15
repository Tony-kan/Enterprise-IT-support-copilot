# Services

Data access for the screens. Each function returns a Promise, so a component
does not know or care where the data comes from.

Every service calls the backend through `api` from `src/lib/api`
(Zod-validated, rejects with `ApiError`): `agent`, `tickets`,
`investigations`, `knowledge`, `retrieval`, `analytics` and `admin`.
