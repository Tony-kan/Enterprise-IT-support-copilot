# Services

Data access for the screens. Each function returns a Promise, so a component
does not know or care where the data comes from.

Today every service resolves sample data from `src/mocks`: the screens are a
prototype and nothing calls the backend. When a backend endpoint exists, its
service switches to `api` from `src/lib/api` (Zod-validated, rejects with
`ApiError`) and the components stay as they are.
