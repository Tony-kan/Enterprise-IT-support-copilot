# Frontend

Next.js (App Router) application for the Enterprise IT Support Copilot. See the
[root README](../README.md) and [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md)
for what the product does.

**Status:** every area runs on the backend. The screens were built one per
roadmap step from
[docs/design/frontend-prototype.md](../docs/design/frontend-prototype.md).
**Sign-in is real** (roadmap step 1): people sign in through the
organization's identity provider, and each sees only the areas their roles
allow. Chat (`/chat`) runs through `src/services/agent.ts` (answers from
public web pages are labelled as such, ADR 0021), My tickets
(`/tickets`) and IT's ticket queue (`/queue`) through
`src/services/tickets.ts`, the incident workspace (`/workspace`) through
`src/services/investigations.ts`, the knowledge library (`/knowledge`)
through `src/services/knowledge.ts`, search (`/search`) through
`src/services/retrieval.ts`, analytics (`/analytics`) through
`src/services/analytics.ts` and administration (`/admin`) through
`src/services/admin.ts`. Uploads go to `/api/v1` as multipart forms, and
`src/proxy.ts` must keep skipping `/api/`, or Next.js would cut bodies at
10 MB.

## Stack

Next.js 16, React 19, strict TypeScript, Tailwind CSS 4, shadcn/ui, TanStack
Query, Zod, Motion for animation, Vitest with Testing Library. Sign-in uses
`openid-client`, with sessions in Redis through `@redis/client`.

## Requirements

- Node.js 22.12 or later
- pnpm, pinned through the `packageManager` field in `package.json`. Run
  `corepack enable` once, or prefix commands with `corepack`
  (for example `corepack pnpm install`).

## Setup

```bash
cp .env.example .env.local
pnpm install
```

Every variable is read by the Next.js server only: the backend URL, the OIDC
client and its secret, and the Redis URL. None is prefixed `NEXT_PUBLIC_`, so
none reaches the browser. They are checked when first used, so `pnpm build`
needs none of them. Start Keycloak, Redis and the backend first
(see [docs/development.md](../docs/development.md)).

## Sign-in and API calls

The Next.js server is a backend-for-frontend
([ADR 0011](../docs/adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)):

- **Signing in.** `/auth/login` starts the OIDC authorization-code flow with
  PKCE at the identity provider, and `/auth/callback` finishes it. Locally,
  the provider's page carries this app's design through a Keycloak theme
  (`infrastructure/keycloak/themes/itsc`), so people see one sign-in page in
  one design. A failed attempt lands on `/auth/error?error=…`, which explains
  it and offers "Try again". A successful return from the provider for a
  sign-in this browser no longer holds (left open past ten minutes, or
  replaced by one started in another tab) starts sign-in again once instead,
  and lands on chat. Tokens are stored in Redis; the browser gets
  only a random session id in an httpOnly cookie. `POST /auth/logout` ends
  both the ITSC session and the provider's, then shows `/auth/signed-out`.
- **Calling the API.** The browser calls `/api/v1/*` on this app. The route
  handler refreshes the access token when needed, attaches it and forwards
  the call to FastAPI. Call it through `api` from `@/lib/api`, never with a
  bare `fetch`.
- **Signed out.** `src/proxy.ts` sends visitors without a session cookie
  straight to `/auth/login`, and so does a 401 from any API call
  (`src/app/providers.tsx`). If the provider's session is still alive, the
  person is signed back in without seeing a page.
- **Roles.** `useCurrentUser()` loads the person from `/identity/me`. The
  sidebar lists only the areas their roles allow, and each page wraps its
  content in `<AreaGate areaHref="…">`. This is presentation only: the
  backend enforces access on every call.

## Commands

| Command          | What it does                        |
|------------------|-------------------------------------|
| `pnpm dev`       | Start the dev server on port 3000   |
| `pnpm build`     | Production build                    |
| `pnpm start`     | Serve the production build          |
| `pnpm lint`      | ESLint                              |
| `pnpm typecheck` | TypeScript, no emit                 |
| `pnpm test`      | Vitest, single run                  |

## Layout

```text
src/
├── app/
│   ├── globals.css        # Design tokens (palette, shadcn mapping, focus ring)
│   ├── layout.tsx         # Root layout: fonts, metadata, providers
│   ├── providers.tsx      # TanStack Query (401 -> sign in), Motion and tooltip providers
│   ├── auth/              # login, callback, logout route handlers; error and signed-out pages
│   ├── api/v1/[...path]/  # Forwards browser API calls to FastAPI with the access token
│   └── (app)/             # Signed-in shell: sidebar and header
│       ├── chat/  tickets/  workspace/  knowledge/  analytics/  admin/
├── components/
│   ├── app-shell/         # Sidebar, signed-in person, AreaGate, backend status, planned placeholder
│   ├── auth/              # Split layout, illustration and "Try again" button for signed-out pages
│   ├── common/            # Product components shared by screens (Pill, PageHeader...)
│   └── ui/                # shadcn/ui components
├── features/
│   ├── identity/          # useCurrentUser()
│   ├── chat/              # Chat with Copilot: conversation, composer, replies, handover to IT
│   ├── tickets/           # My tickets: list, detail, new ticket, hooks, text helpers
│   ├── knowledge/         # Knowledge library: list, detail, document form, versions, processing
│   ├── search/            # Search knowledge: query, highlighted passages
│   ├── queue/             # IT's ticket queue and triage panel (with escalation)
│   ├── workspace/         # Incident workspace: assigned tickets, Copilot's investigation
│   ├── analytics/         # Analytics & evaluation: figures counted by the backend
│   └── admin/             # Administration: teams and categories, people, audit log, AI settings
├── hooks/
├── lib/
│   ├── api/               # API client: Zod-validated responses, ApiError
│   ├── auth/              # Server-only sign-in, sessions, token refresh, API proxy
│   ├── roles.ts           # Product roles and their labels
│   └── navigation.ts      # The product areas, their audience, status and roles
├── mocks/                 # The fictional CRDG's name and demo ticket text
├── services/              # Data access for screens, through src/lib/api
├── proxy.ts               # Sends visitors without a session to sign in
└── types.ts               # Shared presentation types (Tone, Organization)
```

`/` redirects to `/chat` (`next.config.ts`).

### Screens and data

Screens read data through `src/services`, whose functions return Promises
and call the backend through `api` from `src/lib/api`. `src/mocks` keeps
only the fictional Chuma Retail & Distribution Group's name and the demo
text for a new ticket. The header says the build is early and that CRDG
and its data are fictional.

### Design system

Tokens live in `src/app/globals.css` and are described in
[docs/design/frontend-prototype.md §2](../docs/design/frontend-prototype.md#2-design-tokens).
The brand terracotta is the `terra` colour family (`bg-terra`,
`text-terra-text`), since shadcn's `accent` is a neutral hover colour. Status
colours come as `*-soft` backgrounds with `*-ink` text. Product buttons use
`size="touch"` for 44px targets.

Call the backend through `api` from `@/lib/api`, never with a bare `fetch`. It
validates each response with a Zod schema and rejects with one error type,
`ApiError`, whose `kind` says whether the backend answered with an error
(`http`), could not be reached (`network`) or sent an unexpected shape
(`invalid_response`). Screens show those states differently from an empty
result.

`src/hooks/use-mobile.ts` was generated by shadcn/ui and adapted to
`useSyncExternalStore`; re-adding the sidebar with `--overwrite` would revert
it.
