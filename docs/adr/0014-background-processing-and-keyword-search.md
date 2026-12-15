# 0014. Background document processing with Celery, keyword search in PostgreSQL

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Uploaded documents (ADR 0013) have to become searchable: text extracted,
cleaned and split into passages (PROJECT_OVERVIEW.md §7.3). That work is too
slow and too failure-prone to run inside an upload request, and the spec asks
for it to run asynchronously.

Search must return only what the caller may read, decided before any text
could reach a model (ADR 0003, §7.4). Answers from a model come later
(roadmap steps 5 and 6). This step needs keyword search an employee can
already use, and a base that semantic search can build on.

## Decision

- **Processing runs in a Celery worker, with Redis as the broker.** That is
  the queue §12 names, and Redis was already running.
  - The API only publishes the task, and does so without retrying, so a down
    broker fails the publish at once. The worker (`app/worker.py`,
    `pnpm dev:worker`) processes it.
  - The broker is Redis database 1; database 0 holds the frontend's sessions.
  - A task is acknowledged only once done, and retried a few times while
    storage is unreachable.
- **Each version records where it is in processing:** `queued` →
  `processing` → `ready`, or `failed`, with a reason written for the
  administrator.
  - An upload is never lost to a processing problem: when the broker is down
    or not configured, the document is kept and marked failed with the
    reason.
  - Reprocess runs it again. Reprocessing replaces a version's passages
    rather than adding to them.
- **Extraction:**
  - PDF through `pypdf`, keeping page numbers;
  - DOCX by reading `word/document.xml` with `defusedxml`, which refuses
    entity tricks, keeping headings;
  - text and Markdown, with `#` headings.
- **OCR is not done.** A scanned PDF fails with "needs OCR, which is not
  available yet", not with silence.
- **Passages** are at most about 1,200 characters. Each stays under one
  heading, splits at paragraph and then sentence boundaries, and overlaps its
  neighbour a little.
- **Keyword search uses PostgreSQL full-text search:** a generated, weighted
  `tsvector` (headings above body text), a GIN index,
  `websearch_to_tsquery` and `ts_headline`. The text configuration is
  `english` in both the index and the query.
- **Permissions are applied at query time, not copied onto passages.**
  - Each passage joins its document, and the document's audience is checked
    with the same condition as downloads (`knowledge/permissions.py`).
  - A permission change or an archive therefore applies to search at once,
    without reprocessing. (ADR 0003 asked every chunk to "carry" its
    access-control metadata; it carries it through its document.)
  - Search has no administrator exception: it answers "what may I read".
- **Only the current, `ready` version of an active document is searched**,
  at most two passages per document.
- **Highlights are marked with control characters, not HTML**, and clients
  render them as text.

## Consequences

- Development now runs three processes: frontend, backend and worker. The
  `dev` scripts and VS Code task start all three.
- While its current version is reprocessing, or after reprocessing failed, a
  document drops out of search. Its earlier passages stay stored but are not
  used.
- English-only stemming suits the reference organisation. Other languages
  would need a configuration per document.
- Ranking is keyword ranking. Semantic and hybrid retrieval, and evaluation
  (Recall@K, MRR), are roadmap step 5. They build on these passages and
  reuse the same permission condition.
- Processing metrics for administration (§7.9) can be read from the version
  statuses. Nothing aggregates them yet.
