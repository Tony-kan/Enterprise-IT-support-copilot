# 0011. OIDC sign-in through a backend-for-frontend; the API validates access tokens

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

IT Support Copilot (ITSC) must sign people in through the organization's own identity provider
(PROJECT_OVERVIEW.md §7.1: "OIDC identity provider integration"). The customer
already runs one, such as Entra ID, Okta or Google Workspace. That provider is
where passwords, MFA and account recovery live. ITSC must never hold them
(§3.1; CLAUDE.md: no secret handling).

The caller's department and roles decide what they may see, including in
retrieval (ADR 0003). They must come from the authenticated identity, never
from a request parameter (docs/api/README.md).

Three questions had to be answered:

1. **Which service owns sign-in?** One option was an embedded authentication
   framework (Better Auth was considered). That would make ITSC a user store
   with its own accounts, passwords and MFA. It also runs only in a
   JavaScript/TypeScript server, which would move identity out of the backend
   (CLAUDE.md: the backend owns authentication and authorisation enforcement).
2. **What runs locally?** Developers and demos need a real OIDC provider, with
   the fictional CRDG people, departments and roles.
3. **Where do the tokens live in the browser session?** Tokens held in page
   JavaScript can be read by any script injected into the page.

## Decision

- **The backend is an OIDC resource server.**
  - It validates bearer access tokens: signature against the provider's JWKS,
    `iss`, `aud`, `exp`/`nbf`/`iat` and `sub`, with asymmetric algorithms only.
  - It reads the caller's department and roles from configurable claims.
  - Nothing in the code is specific to one provider: switching from Keycloak
    to Entra ID is a configuration change (`OIDC_ISSUER`, `OIDC_AUDIENCE`,
    claim names).
  - Tokens use PyJWT; the key set is fetched with httpx2.
- **Product roles are `employee`, `it_technician`, `it_administrator` and
  `org_administrator`** (§5).
  - The identity provider assigns them; they are additive.
  - Roles the product does not define are ignored. A malformed claim grants
    nothing.
  - A department is an attribute, never a substitute for a role.
- **The backend keeps a local record of each person and department**, updated
  from each token.
  - Other modules use it to refer to people.
  - Authorization uses the roles in the current token, not the stored copy.
  - Changes are written to an append-only audit log, as are refused role
    checks.
- **The Next.js server is a backend-for-frontend (BFF).**
  - It is a confidential OIDC client: authorization code with PKCE, state and
    nonce, via `openid-client`.
  - Tokens are kept in a Redis-backed server-side session. The browser holds
    only a random session id, in an httpOnly, SameSite=Lax cookie.
  - The browser calls `/api/v1/*` on the Next.js server, which attaches the
    access token, refreshing it when needed, and forwards the call to FastAPI.
  - The proxy builds its target only from validated path segments under
    `/api/v1`. It requires a same-origin `Origin` header on state-changing
    requests, forwards no cookies, and never follows redirects.
  - The BFF makes no authorization decision. Without a session it forwards
    without a token, and the backend answers 401.
- **Keycloak is the local stand-in identity provider.**
  - It runs in `docker-compose.yml`, with the realm imported from
    `infrastructure/keycloak/import/crdg-realm.json`.
  - That file holds the fictional CRDG users and placeholders for every
    secret.
  - Deployments use the customer's provider. Keycloak is an option only for an
    organization that has none.
- **Tests never need an identity provider.** Backend tests sign tokens with a
  throwaway key. Frontend tests mock the provider and the session store.

## Consequences

- No token is readable by scripts in the page. The cost is more server code
  (sign-in routes, session store, proxy) and Redis becomes a runtime
  dependency of the frontend server.
- The frontend has no public configuration. `NEXT_PUBLIC_API_BASE_URL` is
  replaced by the server-only `API_BASE_URL`, and the browser no longer calls
  FastAPI directly. FastAPI's CORS setting stays for tools such as Swagger UI.
- Failures stay distinct:
  - a bad token is 401;
  - an unreachable provider is 503 `identity_provider_unavailable`, never a
    sign-out;
  - an unreachable backend is 502 `backend_unreachable`.
- Frontend role gating is presentation only. Each page wraps its content in
  `AreaGate`, and the backend enforces with `require_any_role`, which audits
  refusals.
- Two limits remain:
  - A locally validated access token stays usable until it expires (5 minutes
    in the local realm), even if the person is disabled at the provider.
  - Single-flight refresh works within one Next.js process; across processes
    it relies on the provider not revoking a used refresh token, which is
    Keycloak's default.
- Recreating the Keycloak container resets its users, including MFA
  enrolment, because dev mode keeps its data inside the container.
