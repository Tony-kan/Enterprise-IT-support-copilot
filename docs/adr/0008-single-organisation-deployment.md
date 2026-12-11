# 0008. Single-organisation deployment; multi-tenancy out of scope

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

The product overview originally asked for a multi-tenant platform: several
organisations served from one deployment, with their data isolated from each
other across the database, APIs, retrieval and agent tools. Building that
layer first means tenant identifiers on every table, tenant-scoped queries and
cross-tenant tests, before there is a second organisation to serve.

The immediate need is one organisation, with CRDG as the reference customer.

## Decision

The platform is built for a single organisation. One deployment serves one
organisation. No tenant identifiers, tenant tables or tenant-scoped logic are
added.

Permissions within the organisation are unchanged: department, role and
document permissions are still enforced in the backend, before content reaches
an LLM ([ADR 0003](0003-authorisation-enforced-in-the-backend.md)).

The product stays industry-agnostic. Another organisation would get its own
deployment, configured for its environment.

## Consequences

- PROJECT_OVERVIEW.md §13 now describes single-organisation deployment, and
  tenant references elsewhere in the overview and docs were removed.
- Where [ADR 0003](0003-authorisation-enforced-in-the-backend.md) and
  [ADR 0007](0007-external-web-search-behind-a-provider-interface.md) mention
  tenants, read "the organisation". Cross-tenant retrieval tests are not
  needed; cross-department ones still are.
- External web search is switched on or off per deployment, which is the
  organisation's switch.
- Adding multi-tenancy later is a new ADR and a schema migration. Not designing
  for it now is a deliberate trade-off, accepted to keep the first version
  simpler.
