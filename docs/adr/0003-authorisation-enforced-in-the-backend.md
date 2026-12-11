# 0003. Authorisation enforced in the backend, before retrieval reaches the LLM

- **Status:** Accepted. Tenant references amended by [ADR 0008](0008-single-organisation-deployment.md).
- **Date:** 2026-12-10

## Context

The copilot answers from internal documents that carry tenant, department and
role restrictions. An LLM cannot be relied on to withhold content it has been
given, and instructions inside documents or user messages may try to change
its behaviour (PROJECT_OVERVIEW.md §7.4, §10).

## Decision

- Every authorisation decision is made in backend application code.
- Retrieval applies the caller's tenant, department and document permissions
  as part of the search query itself. Content the caller may not see is never
  loaded into a prompt.
- Agent tools check the caller's permissions independently of the LLM's
  request to use them, and are limited to execution Levels 1 and 2 (§9).
- Frontend gating is presentation only.

## Consequences

- A prompt-injection success cannot widen what a user sees, because the
  content was never retrieved.
- Retrieval tests must include cross-tenant and cross-department cases that
  assert restricted chunks are absent from results.
- Every chunk must carry its access-control metadata from ingestion onward.
