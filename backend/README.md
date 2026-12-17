# Backend

FastAPI application for the Enterprise IT Support Copilot. See the
[root README](../README.md) and [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md)
for what the product does.

**Status:** identity is implemented (roadmap step 1,
[ADR 0011](../docs/adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).
The API validates OIDC access tokens, records each person and their department,
enforces product roles and audits changes and refusals. It serves
`GET /api/v1/identity/me` and the liveness and readiness checks.

Tickets are implemented too (roadmap step 2,
[ADR 0012](../docs/adr/0012-ticket-visibility-and-organisation-data.md)):
raising, the IT queue, triage, replies and internal notes, resolving and
closing, with every change kept in the ticket's history.

The knowledge library is implemented (roadmap step 3,
[ADR 0013](../docs/adr/0013-document-storage-through-the-s3-api.md)):
uploads checked by content, metadata, audiences, versions, archiving and
permission-checked downloads, with files in S3-compatible storage.

Uploads are processed in the background and can be searched by keyword
(roadmap step 4,
[ADR 0014](../docs/adr/0014-background-processing-and-keyword-search.md)).
A Celery worker extracts and splits their text, and `/retrieval/search`
returns passages only from documents the caller may read.

Later steps add hybrid search, grounded answers, guided troubleshooting,
handover to IT and technicians' investigations (ADRs 0015-0019).
Administration and analytics (roadmap step 10,
[ADR 0020](../docs/adr/0020-administration-and-analytics-from-recorded-facts.md))
serve `/admin`: people, departments, support teams and categories (which IT
administrators rename, re-route and retire), the audit log, the
configuration without secrets, and analytics counted from what the
application records. Optional public web search (roadmap step 11,
[ADR 0021](../docs/adr/0021-public-web-search-from-the-employees-own-words.md))
lets chat answer a general or current question the documents do not cover
from Tavily results; it is off unless `TAVILY_ENABLED` and `TAVILY_API_KEY`
are set. The answer evaluation (roadmap step 12,
[ADR 0022](../docs/adr/0022-answer-evaluation-judged-by-rule.md)) asks
fictional questions through the chat workflow and scores the replies by
rule (`python -m evaluation.answers`). `ingestion` has its router mounted
but no routes.

## Stack

Python 3.11+, FastAPI, Pydantic Settings, Uvicorn, SQLAlchemy 2 (async) with
psycopg 3, Alembic, PyJWT (token validation), httpx2 (fetching the identity
provider's keys), boto3 (document storage), python-multipart (uploads),
Celery with Redis (background processing), pypdf and defusedxml (text
extraction), pgvector (vector columns), and LangChain (`langchain-openai`,
for OpenAI-compatible embedding and chat endpoints) with LangGraph (the chat
workflow). Tooling: pytest, Ruff, mypy (strict). Each dependency was added
with the first feature that needed it.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env     # set DATABASE_URL to match the root .env
alembic upgrade head
python -m app.seed seed/crdg.json   # support teams and ticket categories (fictional CRDG)
```

The database and Keycloak come from the root `docker-compose.yml`
(`pnpm infra:up` from the repository root).

## Authentication

Every route except health needs `Authorization: Bearer <access token>`, issued
by the identity provider named in `OIDC_ISSUER` for the audience in
`OIDC_AUDIENCE`. Both are required: the app refuses to start without them.

- **Locally** that is Keycloak's `crdg` realm. Sign in through the frontend
  and it attaches the token for you.
- **To call the API by hand**, get a token through the frontend's sign-in or
  Keycloak's account console. The realm disables the password grant on
  purpose.
- **Department and roles** are read from the claims named in
  `OIDC_DEPARTMENT_CLAIM` and `OIDC_ROLES_CLAIM` (defaults `department` and
  `roles`; a dotted path reaches a nested claim, e.g. `realm_access.roles`).
- **Protecting a route:**
  - `user: CurrentUserDep` for any signed-in person;
  - `user: Annotated[CurrentUser, Depends(require_any_role(Role.X))]` to
    require a role. Refusals are written to the audit log.

## Commands

Run from `backend/` with the virtual environment active.

| Command                                  | What it does                          |
|------------------------------------------|---------------------------------------|
| `uvicorn --factory app.main:create_app --reload` | Dev server on http://localhost:8000 |
| `celery -A app.worker worker --loglevel=INFO --pool=solo` | Worker that processes uploaded documents and embeds resolved tickets |
| `pytest`                                 | Tests (`db` tests need `TEST_DATABASE_URL`; no identity provider needed) |
| `ruff check .` / `ruff format .`         | Lint / format                         |
| `mypy app tests evaluation`              | Type check                            |
| `alembic upgrade head`                   | Apply migrations                      |
| `python -m app.seed seed/crdg.json`      | Load support teams and ticket categories (idempotent) |
| `python -m app.embed_missing`            | Queue documents and resolved tickets not yet embedded with the configured model |
| `python -m evaluation.retrieval`         | Retrieval evaluation; needs `EVAL_DATABASE_URL` (docs/evaluation.md) |
| `python -m evaluation.answers`           | Answer evaluation through the chat workflow; needs the chat model too (docs/evaluation.md) |
| `alembic revision --autogenerate -m "…"` | New migration from model changes      |

Interactive API docs are at http://localhost:8000/docs outside production.

## Layout

```text
app/
├── main.py            # create_app(): settings, database engine, CORS, errors, routers
├── core/
│   ├── audit.py       # Append-only audit log: model and record_audit_event()
│   ├── storage.py     # ObjectStore interface and the S3 implementation (ADR 0013)
│   ├── embeddings.py  # Embedder: any OpenAI-compatible /embeddings, safe errors (ADR 0015)
│   ├── llm.py         # ChatModel: any OpenAI-compatible chat endpoint (ADR 0016)
│   ├── web_search.py  # WebSearch interface and Tavily over HTTP, safe errors (ADR 0021)
│   ├── providers.py   # Provider errors mapped to safe, transient-or-not errors
│   ├── config.py      # Settings, read from the environment / .env
│   └── errors.py      # RFC 9457 problem responses (ADR 0009)
├── db/
│   ├── base.py        # Declarative base with constraint naming convention
│   ├── models.py      # Imports every module's models for Alembic
│   └── session.py     # Async engine, sessions, SessionDep
├── api/
│   ├── router.py      # Mounts health and every module router under /api/v1
│   └── routes/health.py
└── modules/           # One package per functional area (overview §7)
    ├── identity/      # §7.1  OIDC token validation, users, departments, roles
    │   ├── tokens.py        # JWKS cache and TokenVerifier
    │   ├── principal.py     # Role, and claims -> Principal
    │   ├── models.py        # users, departments, user_roles
    │   ├── service.py       # sync_user(): keep the local record in step, audit changes
    │   ├── dependencies.py  # CurrentUserDep, require_any_role()
    │   └── router.py        # GET /identity/me
    ├── knowledge/     # §7.2  documents, metadata, permissions
    │   ├── files.py         # upload checks: type by content, macros, encryption, zip bombs
    │   ├── permissions.py   # who may read a document, as one SQL condition
    │   ├── service.py       # library rules, versions, audit
    │   └── router.py        # /knowledge routes
    ├── ingestion/     # §7.3  async document pipeline
    │   ├── extract.py       # text and headings from PDF, DOCX, TXT, MD
    │   ├── chunking.py      # passages for search
    │   ├── service.py       # queued -> processing -> ready | failed; embeds passages
    │   └── queue.py         # publishing to Celery; app/worker.py runs the tasks
    ├── retrieval/     # §7.4  permission-aware search
    │   └── service.py       # hybrid search: keyword + meaning, fused; same rule as downloads
    ├── agent/         # §7.4-§7.6, §7.8  conversations, answers, troubleshooting, handover
    │   ├── workflow.py      # one turn as a LangGraph graph; limits (ADR 0017)
    │   ├── understanding.py # fix / info / clarify, and the search to run
    │   ├── answering.py     # prompt, quoted sources, checking citations in a reply
    │   ├── troubleshooting.py # cited steps from passages, checked
    │   ├── handover.py      # classifying for a ticket, the handover note (ADR 0018)
    │   ├── investigation.py # a technician's investigation: prompt and checks (ADR 0019)
    │   ├── investigating.py # running and storing investigations; the technician's own
    │   ├── web.py           # §18: what may be sent to web search, which results are used (ADR 0021)
    │   ├── models.py        # conversations, messages, sources, procedures, steps, handovers
    │   ├── service.py       # context, storing replies, step results, handovers; owner-only
    │   └── router.py        # /agent/conversations routes
    ├── tickets/       # §7.7, §7.8  tickets and handover
    │   ├── models.py        # tickets, ticket_events, support_teams, ticket_categories
    │   ├── service.py       # visibility, status rules, triage, escalation, history
    │   ├── similar.py       # resolved tickets like this one: keyword + meaning (ADR 0019)
    │   ├── indexing.py      # embedding resolved tickets, through the worker
    │   └── router.py        # /tickets routes
    └── admin/         # §5.3, §5.4, §7.9  administration and analytics (ADR 0020)
        ├── organisation.py  # people and departments (read only); teams and categories
        ├── audit_log.py     # the audit log, newest first, by cursor
        ├── analytics.py     # every figure counted from recorded rows, per window
        ├── models.py        # evaluation_runs, written by the evaluations with `--record`
        └── router.py        # /admin routes
migrations/            # Alembic environment and versions
evaluation/corpus.py   # Loads the fictional corpus for both evaluations
evaluation/retrieval/  # Fictional corpus, its permissions, and the retrieval evaluation
evaluation/answers/    # Questions for Copilot's replies and routes, scored by rule (ADR 0022)
app/embed_missing.py   # Queue documents and resolved tickets for embedding after a model change
seed/crdg.json         # Organisation data for the fictional CRDG (app/seed.py loads it)
tests/                 # Unit tests; tests/integration needs a database
                       # tests/identity_support.py signs test tokens with a throwaway key
```

Each module starts with a `router.py`. Add `schemas.py`, `service.py` and
`models.py` to a module when its first feature needs them; import new models in
`app/db/models.py`.
