# 0020. Administration, and analytics counted from what the application records

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Every other area runs on the backend. Administration was a placeholder, and
analytics showed invented sample figures. The overview asks for:

- **§5.3:** IT administrators manage users and permissions, departments and
  support teams, support categories, escalation rules, system configuration,
  audit records, AI provider settings, and analytics and evaluation.
- **§5.4:** organization administrators manage organization-level
  configuration, structure and access to the platform.
- **§7.9:** visibility into:
  - request volumes, resolved and unresolved incidents;
  - escalation rates, response and resolution times;
  - frequently reported problems and frequently retrieved articles;
  - ingestion success and failure, and agent execution failures;
  - AI usage and cost;
  - retrieval and generation evaluation results.
- **§18.7:** not-found answers are recorded as knowledge gaps, so
  administrators see which documentation is missing.
- **ADR 0012** left renaming and retiring teams and categories to this step.

Most of this is already recorded, and nothing needs to be tracked twice:
- tickets and their history;
- each reply's evidence state;
- model, tokens, latency and failure on every chat reply, handover and
  investigation;
- procedures and how they ended;
- technicians' verdicts on investigations;
- document processing status and review dates;
- the audit log.

## Decision

- **People, departments and roles are shown, not edited.**
  - The identity provider owns them, and would overwrite any local change
    at the person's next sign-in (ADR 0011).
  - Administration lists everyone who has signed in, with department and
    roles as of their last sign-in, searchable by name, username or email
    and filterable by role.
  - Departments are listed with how many people are in each.
- **Support teams and ticket categories belong to the application.**
  - IT administrators create and rename them, route a category to a team
    (the escalation rule a ticket follows), and retire or bring them back.
  - Names are unique regardless of case, retired ones included.
  - **Retiring keeps history.** A retired team or category keeps its
    tickets and its name on them. It is offered nowhere: not in triage, not
    for escalation, not as a category's team, and not in the categories
    Copilot may suggest for a handover. A handover drafted before its
    category was retired is raised uncategorised, for IT to sort.
  - A team cannot be retired while an active category still sends it
    tickets (409 `team_in_use`), so no category routes to nobody.
  - Re-routing a category affects new tickets only.
  - Every change is audited.
  - The seed file now only adds names that are missing. A re-run never
    undoes an administrator's change.
- **Who may do what.**
  - IT and organization administrators read the organisation, the audit log
    and the configuration.
  - Only IT administrators change teams and categories, and only they see
    analytics, which counts Copilot's use and failures across everyone's
    conversations.
  - The API enforces this. The screen offers the edit controls only to IT
    administrators, and none at all while the person's roles are unknown.
- **The audit log is read newest first, a page at a time.** Pages follow a
  cursor of time and id, not an offset, because new entries would shift an
  offset and repeat rows on the next page.
- **Configuration is shown read-only, without secrets.**
  - Shown: the chat and embedding models, the host of the model endpoint,
    whether model prices are set, and whether storage and background
    processing are on. Never a key.
  - It is changed in the deployment's configuration, not on a screen. A
    screen that stores provider keys would be a new secret store, and
    nothing needs one yet.
- **Analytics is counted from records, for the last 7, 30 or 90 days.**
  - One endpoint returns every figure. Where a figure is compared, the
    comparison is with the window before. Definitions:
    - **Escalated:** tickets raised in the window that were later passed to
      another team.
    - **First response:** the first action on the ticket by anyone other
      than its requester.
    - **Guided fixes that worked:** resolved guided fixes out of those
      finished (resolved or unresolved). A fix the employee abandoned is not
      counted either way.
    - **Copilot's replies:** one per question, by evidence state, with
      clarifying questions counted on their own. Each step of a guided fix
      is stored with its own evidence state, so only its first step is
      counted: a five-step fix is one answer, not five.
    - **Most cited documents:** citations in chat replies and in
      investigations.
    - **AI use, per feature:** requests, failures with their reasons,
      tokens and median latency. Embedding calls are not counted.
  - **Cost is shown only when prices are configured.**
    `LLM_INPUT_PRICE_PER_MILLION` and `LLM_OUTPUT_PRICE_PER_MILLION` come
    from the provider's own price list, with `LLM_PRICE_CURRENCY`. No price
    is assumed, because a wrong built-in price would be an invented fact
    (§20.12).
- **Knowledge gaps are shown without who asked.**
  - Administrators see a gap as the question was asked, cut to 200
    characters, with its time.
  - Never shown with it: the asker's name, department or the rest of the
    conversation. Conversations otherwise stay private to their owner
    (ADR 0016).
  - The chat tells the employee, on every not-found reply, that IT
    administrators see unanswered questions without their name.
  - A restricted document reads like no document (§18.7), so a gap may be
    one the asker cannot see rather than one that is missing. The screen
    says so.
- **Evaluation results are recorded runs, not estimates.**
  - `python -m evaluation.retrieval --record` (or `pnpm eval:retrieval
    --record`) writes the summary of hybrid search at the configured
    similarity floor to `evaluation_runs` in the application's database.
  - Analytics lists the latest runs, and flags any run that showed a
    restricted document.
  - Generation and agent evaluation (§15) are not built, so nothing is shown
    for them. The technicians' verdicts on investigations are shown as
    their own rating, not as an evaluation.

## Consequences

- **No new tracking table for usage.** Analytics reads the rows the features
  already write, so it is only as complete as they are. For example, a chat
  turn's understanding and answering calls are counted as one request.
- **The analytics queries run live.** That suits one organization's volumes.
  If they grow slow, the queries are the place to add summaries; the
  endpoint can stay the same.
- **Not built in this step:**
  - **Restricted-document misses** (§18.7, "recorded for administrators"):
    retrieval never sees documents the asker may not read, so recording them
    needs a second, unfiltered search. That is a separate decision.
  - **Owner notifications** for out-of-date or conflicting documents. They
    are listed as due for review instead.
  - **Configurable freshness windows** (§18.7).
  - **Editing roles and departments.** They stay with the identity
    provider.
  - **External web search settings**, which arrive with web search (§18;
    since shown, ADR 0021).
- **Priorities have no separate rule set yet.** Impact still sets the
  starting priority (ADR 0012), and escalation rules are a category's
  default team.
