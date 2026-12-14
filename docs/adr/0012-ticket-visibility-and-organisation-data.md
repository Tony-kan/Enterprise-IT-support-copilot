# 0012. Ticket visibility, and support teams and categories as organisation data

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Tickets (PROJECT_OVERVIEW.md §7.7) hold what people report about their work:
devices, locations, sometimes colleagues. Two questions had to be settled
before any ticket could be stored.

1. **Who may read a ticket?** Employees raise tickets about their own
   problems. Technicians and IT administrators have to work across all of
   them (§5.2, §5.3). Investigation notes are written for IT, not for the
   requester.
2. **Where do support teams and categories come from?** Every organisation
   has its own teams, and some categories are industry-specific: "Retail and
   warehouse technology" (§3.7) means nothing to a hospital. The core must
   stay industry-agnostic (§13).

## Decision

- **Visibility is decided in the backend's queries, by role:**
  - holders of `it_technician` or `it_administrator` see every ticket and
    every history line;
  - anyone else sees only the tickets they raised, and on those, never an
    internal note;
  - a department grants nothing on its own.
- **A ticket the caller may not see reads exactly like one that does not
  exist**: 404 `ticket_not_found`, with the same body. Existence is not
  disclosed. This follows the rule for restricted knowledge (§18.7).
- **Routes check roles as well:**
  - raising tickets and reading your own needs `employee`;
  - the queue, triage options and changes need an IT role.

  Refusals go to the audit log (ADR 0011).
- **Every change to a ticket is kept in its history** (`ticket_events`), with
  its author and time. That history is the ticket's audit trail; it is not
  duplicated into `audit_events`.
- **Resolving or closing needs a written resolution.** Only a requester who
  closes their own ticket ("It's fixed") is exempt. A database constraint
  backs the rule.
- **Support teams and categories are organisation data.**
  - They are rows, loaded from a file with `python -m app.seed <file>`.
    Loading is additive and idempotent.
  - No migration and no code names a team or a category.
  - The fictional CRDG's data is `backend/seed/crdg.json`.
  - A category may name a default team, which is applied when a technician
    sets the category on a ticket with no team.

## Consequences

- Every technician sees every ticket. If an organisation needs confidential
  queues (HR, security cases), visibility by team or category will need a new
  decision; nothing in today's schema prevents adding it.
- A technician can be assigned a ticket only after their first sign-in, since
  people are recorded from their tokens (ADR 0011).
- Changing a team or category name in the seed file adds a new row and keeps
  the old one, because tickets may refer to it. Renaming or retiring entries
  belongs to administration (§7.9, roadmap step 10).
- Priority starts from who the requester says is affected: customers P2, a
  team P3, one person P4. Technicians set P1 and adjust the rest. There is no
  separate severity field yet.
