# Services

Data access for the screens. Each function returns a Promise, so a component
does not know or care where the data comes from.

`agent`, `tickets`, `investigations`, `knowledge` and `retrieval` call the
backend through `api` from `src/lib/api` (Zod-validated, rejects with
`ApiError`). `analytics` still resolves sample data from `src/mocks`; when
its endpoints exist it switches to `api` and the components stay as they are.
