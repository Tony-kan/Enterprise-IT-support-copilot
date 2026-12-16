# 0007. External web search behind a provider interface, Tavily first

- **Status:** Accepted. Tenant references amended by [ADR 0008](0008-single-organisation-deployment.md).
  Built as [ADR 0021](0021-public-web-search-from-the-employees-own-words.md) describes.
- **Date:** 2026-12-10

## Context

Internal documentation will not cover every question employees ask: general
operating-system errors, public vendor documentation, release information and
security advisories live on the public web. PROJECT_OVERVIEW.md §18 adds an
optional external web search tier to cover these, subordinate to internal
knowledge and subject to sensitivity checks before anything leaves the system.

Search providers differ in API shape, pricing and terms, and the choice may
change, or differ between tenants.

## Decision

External web search is reached through a search-provider interface owned by the
backend. The agent calls the interface, never a provider SDK directly. Tavily
is the first implementation. Alternatives such as Brave Search or Exa are added
as further implementations of the same interface.

The capability is off unless enabled both for the deployment and for the
tenant.

## Consequences

- No search-provider dependency is installed until the feature is built
  ([ADR 0006](0006-add-dependencies-with-the-feature-that-needs-them.md)).
  It depends on permission-aware RAG and the LangGraph agent, which come
  first.
- The interface returns structured, dated results with source URLs, so source
  validation and citation do not depend on the provider.
- Provider failures, rate limits and timeouts surface as a distinct "lookup
  unavailable" state, never as "no results" (overview §18.7).
- Each provider's data-retention terms must be reviewed before it is enabled
  for a tenant.
