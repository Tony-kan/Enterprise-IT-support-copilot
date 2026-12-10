# Architecture overview

## What exists today

| Component | State |
|---|---|
| Frontend (`frontend/`) | Next.js app with a placeholder page, TanStack Query provider and validated API URL config. No product screens. |
| Backend (`backend/`) | FastAPI app with CORS and `GET /api/v1/health`. No database, auth, RAG or agent code. |
| CI | GitHub Actions running lint, typecheck and tests for each app. |
| Data services | Docker Compose runs PostgreSQL 18 with pgvector and Redis 8 locally. Nothing connects to them yet. No object storage. |

No product feature from [PROJECT_OVERVIEW.md](../../PROJECT_OVERVIEW.md) §16
is implemented yet. Everything below this section is the **target**, not the
current system.

## Target architecture (planned)

```mermaid
flowchart LR
    subgraph Browser
        FE[Next.js frontend]
    end

    subgraph Backend["FastAPI backend"]
        API[REST API]
        AUTHZ[Authorisation<br/>tenant · department · role]
        RAG[Retrieval<br/>hybrid search + rerank]
        AGENT[LangGraph agent]
        TOOLS[Agent tools<br/>Level 1 + Level 2 only]
        LLM[LLM provider adapters<br/>OpenAI · Gemini]
    end

    subgraph Workers["Celery workers"]
        INGEST[Document ingestion<br/>parse · OCR · chunk · embed]
    end

    IDP[(Keycloak / OIDC)]
    PG[(PostgreSQL + pgvector)]
    REDIS[(Redis)]
    OBJ[(Object storage)]

    FE -->|HTTPS + bearer token| API
    FE -.->|login| IDP
    API --> AUTHZ
    AUTHZ --> RAG
    AUTHZ --> AGENT
    AGENT --> RAG
    AGENT --> TOOLS
    AGENT --> LLM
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
- **Backend API:** every authorisation decision. Tenant, department and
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
    API->>API: Resolve tenant, department, roles
    API->>AG: Run turn with caller's identity
    AG->>M: Classify issue
    AG->>R: Search VPN procedures (caller's permissions)
    R-->>AG: Permitted chunks + sources
    AG->>M: Draft next step, grounded in chunks
    AG-->>API: Reply + citations (+ ticket if escalated)
    API-->>FE: Response
    FE-->>E: Step-by-step guidance with sources
```

## Trust boundaries

User messages, uploaded files, retrieved document text and ticket content are
all untrusted. Instructions found inside them never change policy, permissions
or tool limits (overview §10). Prompt-injection defences belong at the points
where that content enters a prompt.

## Open questions

Decisions not yet made. Each becomes an ADR once settled.

- Embedding model and reranker (BGE-M3 and a BGE reranker are the candidates)
  and how they are hosted.
- Tenant isolation mechanism in PostgreSQL: a tenant column with enforced
  query filters, row-level security, or both.
- Standard API error response format (see [api/README.md](../api/README.md)).
- Whether Keycloak runs in local development or is stubbed.
- Object storage for uploaded documents. MinIO no longer publishes a public
  community image; SeaweedFS, RustFS and Garage are S3-compatible
  candidates.
