# Architecture decision records

Each ADR records one decision: the context, what was decided, and what follows
from it. ADRs are not rewritten once accepted. A changed decision gets a new
ADR that supersedes the old one, and the old one's status is updated to point
at it.

Copy [template.md](template.md) and number the file sequentially.

| # | Decision | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-separate-frontend-and-backend-in-one-repository.md) | Separate frontend and backend in one repository | Accepted |
| [0003](0003-authorisation-enforced-in-the-backend.md) | Authorisation enforced in the backend, before retrieval reaches the LLM | Accepted |
| [0004](0004-pnpm-for-the-frontend.md) | pnpm for the frontend | Accepted |
| [0005](0005-backend-packaging-with-pip.md) | Backend packaged with pyproject.toml and pip | Accepted |
| [0006](0006-add-dependencies-with-the-feature-that-needs-them.md) | Add dependencies with the feature that needs them | Accepted |
| [0007](0007-external-web-search-behind-a-provider-interface.md) | External web search behind a provider interface, Tavily first | Accepted |
| [0008](0008-single-organisation-deployment.md) | Single-organisation deployment; multi-tenancy out of scope | Accepted |
| [0009](0009-rfc-9457-problem-details-for-errors.md) | RFC 9457 problem details for API errors | Accepted |
| [0010](0010-database-access-with-sqlalchemy-and-alembic.md) | Database access with async SQLAlchemy, psycopg 3 and Alembic | Accepted |
| [0011](0011-oidc-sign-in-with-a-backend-for-frontend.md) | OIDC sign-in through a backend-for-frontend; the API validates access tokens | Accepted |
| [0012](0012-ticket-visibility-and-organisation-data.md) | Ticket visibility, and support teams and categories as organisation data | Accepted |
| [0013](0013-document-storage-through-the-s3-api.md) | Document storage through the S3 API, SeaweedFS locally | Accepted |
| [0014](0014-background-processing-and-keyword-search.md) | Background document processing with Celery, keyword search in PostgreSQL | Accepted |
| [0015](0015-hybrid-retrieval-with-gemini-embeddings.md) | Hybrid retrieval: Gemini embeddings in pgvector, fused with keyword search | Accepted |
| [0016](0016-grounded-answers-with-cited-sources.md) | Grounded answers in chat, with cited sources and a named evidence state | Accepted |
| [0017](0017-guided-troubleshooting-as-a-langgraph-workflow.md) | Guided troubleshooting as a LangGraph workflow, with its state in our tables | Accepted |
| [0018](0018-handover-to-it-drafted-then-confirmed.md) | Handing a conversation to IT: drafted by the application, sent only on confirmation | Accepted |
| [0019](0019-technician-investigations-and-past-resolutions.md) | Technician investigations from permitted documents and past resolutions | Accepted |
| [0020](0020-administration-and-analytics-from-recorded-facts.md) | Administration, and analytics counted from what the application records | Accepted |
| [0021](0021-public-web-search-from-the-employees-own-words.md) | Public web search, from the employee's own words, when the documents cannot answer | Accepted |
| [0022](0022-answer-evaluation-judged-by-rule.md) | Evaluating answers, routes and web searches by rule, through the production workflow | Accepted |
