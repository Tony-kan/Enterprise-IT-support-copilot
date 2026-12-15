# 0015. Hybrid retrieval: Gemini embeddings in pgvector, fused with keyword search

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Keyword search (ADR 0014) finds a passage only when it shares the asker's
words. Employees describe problems in their own words ("customers can't pay
by card at the till"), not the document's ("card reader offline, E-42").
PROJECT_OVERVIEW.md §7.4 asks for hybrid, permission-aware retrieval, and §15
asks for it to be measured (Recall@K, Precision@K, MRR, NDCG).

The model layer must stay provider-neutral, with embeddings configured apart
from the chat model (§11). The organization chose Gemini for both embeddings
and generation for now, the same arrangement as an earlier internal project.

## Decision

- **Embeddings go through an OpenAI-compatible endpoint, with LangChain's
  `OpenAIEmbeddings`.**
  - Gemini (`gemini-embedding-2`), OpenAI and local servers all expose
    `/embeddings` in that shape, so switching provider is a matter of settings.
  - `EMBEDDING_MODEL`, `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY`,
    `EMBEDDING_DIMENSIONS` and `EMBEDDING_QUERY_PREFIX` configure it. The URL
    and key fall back to the `LLM_*` ones, so a single Gemini key serves both.
  - Text is sent as text, not token ids (`check_embedding_ctx_length=False`),
    because only OpenAI's own endpoint accepts ids.
  - Provider errors become `EmbeddingError`, whose message is written for an
    administrator and never carries the provider's response. Each error is
    marked as transient or not.
- **Vectors live in PostgreSQL with pgvector**, on the passages themselves.
  - Each passage stores its vector and the id of the model that made it
    (the model name, plus `@size` when `EMBEDDING_DIMENSIONS` is set). Search
    compares only vectors from the configured model, so changing the model
    never mixes vector spaces.
  - The column has no fixed size, so there is no vector index. Search scans
    every embedded passage the caller may read, exactly: simple, and enough
    for a library the size of an IT department's.
- **Embedding happens during processing, and is not required for a version
  to be ready.**
  - If the model is not configured or cannot be reached, the passages are
    stored without vectors. They are found by keyword, and the version
    records why (`embedding_error`).
  - Reprocess embeds them again. `python -m app.embed_missing` queues every
    document not embedded with the configured model, for a new model or a
    first setup.
  - Each passage is embedded with its heading above it, which gives short
    passages their context.
- **Search runs two rankings and fuses them with reciprocal rank fusion**
  (k = 60). Each ranking contributes up to 50 candidates; a passage both find
  rises.
  - **Keyword:** any of the query's words, with `ts_rank_cd`, but a passage
    must contain at least half of the query's distinct words. Requiring all
    of them failed on questions whose words fall in neighbouring passages,
    and on codes like "E-42": `websearch_to_tsquery` reads the hyphen as
    "not". Any single word was too loose.
  - **Meaning:** cosine distance to the query's embedding. Gemini embeds the
    query with the prefix `task: search result | query: `.
  - **A similarity floor** (`EMBEDDING_MIN_SIMILARITY`, 0.55 for
    `gemini-embedding-2`) keeps unrelated passages out. Nearest is not
    relevant: without a floor, every query finds something.
  - **The permission rule is applied inside both rankings**, and again in
    the query that returns text. A restricted passage is never a candidate.
- **If the query cannot be embedded, search still answers, by keyword**, and
  the response says so (`semantic: "unavailable"`). The page tells the person
  that results match their words only. A server without a model answers
  `not_configured` and the page says nothing: keyword search is then its
  normal state.
- **Retrieval is evaluated with a fixed, fictional question set**
  (`backend/evaluation/retrieval/`, `pnpm eval:retrieval`; see
  docs/evaluation.md). It runs the production pipeline and search, asks every
  question as the person named in the set, and fails if any result comes from
  a document that person may not read.

## Consequences

- On the evaluation set, hybrid search with the 0.55 floor scores MRR 1.000
  and Recall@5 1.000. Keyword search alone scores MRR 0.73 and search by
  meaning alone 0.98 (docs/evaluation.md). The set is small (35 questions,
  14 documents), so these numbers check direction, not absolute quality.
- The floor is model-specific: changing `EMBEDDING_MODEL` means measuring it
  again. At 0.60 the same model already misses relevant documents.
- Each search makes one call to the embedding provider (`EMBEDDING_QUERY_TIMEOUT_SECONDS`,
  8 seconds by default, before falling back). Document text leaves the
  deployment for embedding; with Gemini that is Google's API, under the
  organization's agreement with Google. Queries go there too.
- Without an index, cost grows linearly with the library. Past tens of
  thousands of passages, fix the size (`EMBEDDING_DIMENSIONS`) and add an HNSW
  index on that size; vectors over 2,000 dimensions need `halfvec`.
- `rank` in the search response became `score`: the fused score, comparable
  only within one response.
- Answers (step 6) will use the same search, with the same permission rule,
  before any passage reaches a model.
