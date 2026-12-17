# Architecture overview

## What exists today

| Component | State |
|---|---|
| Frontend (`frontend/`) | ITSC design system and app shell, and the screens built step by step from [docs/design/frontend-prototype.md](../design/frontend-prototype.md), reaching data through a service layer. Typed API client (Zod-validated responses, one `ApiError` type) and a backend readiness card on Administration. **Sign-in is real:** the Next.js server is a backend-for-frontend that runs OIDC sign-in, keeps tokens in Redis and forwards API calls with the access token; pages and navigation are gated by role (UX only). **Every area runs on the backend:** chat, my tickets, the IT ticket queue, the incident workspace, the knowledge library, search, analytics and administration. |
| Backend (`backend/`) | FastAPI app factory with CORS, RFC 9457 error responses, async SQLAlchemy sessions, Alembic migrations (pgvector enabled), and liveness and readiness checks. **Identity is implemented:** OIDC access-token validation, users, departments and role grants kept in step with tokens, `require_any_role`, an append-only audit log and `GET /identity/me`. **Tickets are implemented:** raising, queue, triage, replies and internal notes, resolution and per-ticket history, with visibility enforced in queries. **The knowledge library is implemented:** uploads checked by content, audiences per document as one SQL rule, versions, archiving and S3 storage. **Processing and hybrid search are implemented:** a Celery worker extracts, chunks and embeds uploads (Gemini embeddings in pgvector); search fuses PostgreSQL full-text and vector rankings, both inside the same permission rule, and is measured by a retrieval evaluation. **Grounded answers are implemented:** conversations answered by a Gemini chat model from permitted passages only, with `[n]` citations checked by the application and an evidence state on every reply (answered, not found, search or answer unavailable). **Guided troubleshooting is implemented** (agent level 1): each turn is a LangGraph workflow that understands the message, asks one clarifying question or retrieves, then answers or writes cited steps the application walks through one at a time, with permissions re-checked before each step. **Handover to IT is implemented** (agent level 2): the application drafts what IT will see from the stored conversation, the model only suggests a title, impact, service and one of the organization's categories (which routes to its team), and the ticket is raised or updated only when the employee confirms. Other modules have their routers mounted but no routes. Raising and updating tickets from chat is the only level-2 action. **The technician workspace is implemented:** resolved tickets are searchable by keyword and meaning (embedded by the worker), and Copilot investigates a ticket for the technician who asks, citing the documents they may read and past resolutions; investigations are private to that technician. Technicians escalate tickets to another team with an internal note. **Administration and analytics are implemented:** people, departments and roles shown read only, support teams and categories that IT administrators rename, re-route and retire, the audit log, the configuration without secrets, and analytics counted from recorded facts (tickets, evidence states, guided fixes, citations, processing, knowledge gaps without who asked, AI use and cost, verdicts and recorded evaluations). **Optional public web search is implemented** ([ADR 0021](../adr/0021-public-web-search-from-the-employees-own-words.md)): off unless Tavily is switched on; understanding names a scope, and only a general question the documents do not answer, or a question about what is current, is searched, in the employee's own words, never when it holds anything internal, and audited before it leaves. Results are checked, quoted as untrusted data and must be cited; web answers are labelled as public pages, not company procedure. |
| CI | GitHub Actions running lint, typecheck and tests for each app; backend database tests run against a pgvector service container. |
| Data services | Docker Compose runs PostgreSQL 18 with pgvector, Redis 8 and Keycloak 26 locally. The backend uses PostgreSQL and SeaweedFS (S3 API) for uploaded documents, and Redis as the Celery broker; the frontend's server keeps sessions in Redis; Keycloak is the local identity provider. |

Of the MVP in [PROJECT_OVERVIEW.md](../../PROJECT_OVERVIEW.md) §16,
authentication and organizational users (item 1; people and roles are
managed in the identity provider and shown read only), knowledge document upload and management (item 2),
asynchronous document ingestion (item 3, without OCR) and IT ticket creation
and management (item 8) are implemented. Permission-aware hybrid retrieval
(item 4: keyword and Gemini embeddings, fused) is implemented and evaluated
([docs/evaluation.md](../evaluation.md)). The conversational support
interface (item 5), agentic troubleshooting with LangGraph (item 6,
read-only so far) and source-grounded responses with citations (item 7) are
implemented, and so are tickets created from a conversation, escalation to
the right team and handover (item 9), on the employee's confirmation. The
technician workspace is implemented: investigations cited from permitted
documents and past resolutions, and escalation between teams. Basic
administration and analytics (item 10) are implemented. Evaluation (part of
item 11) measures retrieval, and answers, routes and web-search routing
through the production workflow, judged by rule
([ADR 0022](../adr/0022-answer-evaluation-judged-by-rule.md)); results are
recorded for analytics. Observability (tracing) is not built. Optional
external web search (§18) is implemented as a second tier behind the
documents; mixed answers and conflict detection are not. Everything below this section is the **target**,
not the current system.

## Target architecture (planned)

```mermaid
flowchart LR
    subgraph Browser
        FE[Next.js frontend]
    end

    subgraph Backend["FastAPI backend"]
        API[REST API]
        AUTHZ[Authorisation<br/>department · role · document]
        RAG[Retrieval<br/>hybrid search + rerank]
        AGENT[LangGraph agent]
        TOOLS[Agent tools<br/>Level 1 + Level 2 only]
    WEB[Web search tool<br/>provider interface]
        LLM[LLM provider adapters<br/>OpenAI · Gemini]
    end

    subgraph Workers["Celery workers"]
        INGEST[Document ingestion<br/>parse · OCR · chunk · embed]
    end

    IDP[(Keycloak / OIDC)]
    PG[(PostgreSQL + pgvector)]
    REDIS[(Redis)]
    OBJ[(Object storage)]
    SEARCH[(External search provider<br/>Tavily first)]

    FE -->|HTTPS + bearer token| API
    FE -.->|login| IDP
    API --> AUTHZ
    AUTHZ --> RAG
    AUTHZ --> AGENT
    AGENT --> RAG
    AGENT --> TOOLS
    AGENT --> LLM
    AGENT -->|sanitised query, if permitted| WEB
    WEB --> SEARCH
    RAG --> PG
    TOOLS --> PG
    API -->|enqueue| REDIS
    REDIS --> INGEST
    INGEST --> OBJ
    INGEST --> PG
```

### Responsibilities

- **Frontend:** presentation and user-facing states only. Any role gating it
  does is UX; it enforces nothing.
- **Backend API:** every authorisation decision. Department, role and
  document permissions are applied in application code.
- **Retrieval:** returns only chunks the caller may see. The permission filter
  is part of the database query, so restricted content never reaches the LLM
  (overview §7.4, §10).
- **Agent:** a LangGraph state machine with explicit states, transition limits
  and error handling. It calls tools; it does not decide what the user is
  allowed to do.
- **Tools:** Level 1 (read-only) and Level 2 (controlled operations such as
  creating tickets). Level 3 infrastructure operations are out of scope for the
  MVP (overview §9).
- **Web search tool:** optional, off unless switched on in configuration. Takes only a sanitised
  query, never internal document text, and returns structured, dated results
  that the agent validates before use. The provider sits behind an interface
  so Tavily can be replaced (overview §18).
- **Ingestion workers:** run asynchronously so uploads never block a request.
  Document metadata and access-control data travel with every chunk.

## Request flow: an employee support conversation (planned)

```mermaid
sequenceDiagram
    actor E as Employee
    participant FE as Frontend
    participant API as Backend API
    participant AG as Agent
    participant R as Retrieval
    participant M as LLM

    E->>FE: "VPN will not connect from home"
    FE->>API: POST message (bearer token)
    API->>API: Resolve user, department, roles
    API->>AG: Run turn with caller's identity
    AG->>M: Classify issue
    AG->>R: Search VPN procedures (caller's permissions)
    R-->>AG: Permitted chunks + sources
    AG->>M: Draft next step, grounded in chunks
    AG-->>API: Reply + citations (+ ticket if escalated)
    API-->>FE: Response
    FE-->>E: Step-by-step guidance with sources
```

## Retrieval routing (planned)

The agent decides per question whether to use internal knowledge, the web, both
or neither, and what to say when the evidence is not enough. The full
specification, including the evidence states for missing, restricted, stale and
unavailable knowledge, is [overview §18](../../PROJECT_OVERVIEW.md#18-external-web-search-and-knowledge-retrieval).

![Agentic RAG component architecture (planned)](agentic-rag-architecture.svg)

The SVG is generated by
[scripts/generate-architecture-diagram.py](../../scripts/generate-architecture-diagram.py).
Edit the script and regenerate rather than editing the SVG by hand.

## Trust boundaries

User messages, uploaded files, retrieved document text and ticket content are
all untrusted. Instructions found inside them never change policy, permissions
or tool limits (overview §10). Prompt-injection defences belong at the points
where that content enters a prompt.

External search adds a boundary in the other direction: data leaving the
system. Queries sent to a search provider are sanitised for credentials,
personal data and internal infrastructure details, and each one is
audit-logged with the exact text sent (overview §18.4).

## Open questions

Decisions not yet made. Each becomes an ADR once settled.

- Embedding model and reranker (BGE-M3 and a BGE reranker are the candidates)
  and how they are hosted.
- How document permissions are enforced in PostgreSQL: filters built into
  every retrieval query, row-level security, or both.
- How sensitivity detection works before an external call: rules,
  a classifier, an LLM check, or a combination, and how it is evaluated.
- Default freshness windows per question type, and whether administrators can
  change them (overview §18.7).
- Whether to add audio interaction (overview §19) at all, and if so which
  speech-to-text and text-to-speech providers, or a self-hosted model for
  organizations that cannot send audio out.
