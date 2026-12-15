# 0019. Technician investigations from permitted documents and past resolutions

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Technicians can work the queue, triage, reply and resolve (ADR 0012), and
tickets handed over from chat carry what was tried (ADR 0018). The incident
workspace was still sample data. The overview asks for more:

- **§5.2:** technicians investigate incidents, search documentation,
  retrieve previous resolutions, receive AI investigation summaries, manage
  assigned tickets, document resolutions and escalate.
- **Workflow E:** the technician describes the issue; the agent retrieves
  documentation, searches authorized historical incidents, identifies
  previous resolutions and produces an evidence-grounded summary; the
  technician reviews it and acts.
- **§9:** the agent stays at level 1 here. It suggests; only the technician
  acts, through the ticket actions that already exist.
- **§18.7:** a restricted document reads exactly like no document, for
  technicians too.

A written resolution is the organization's best record of what fixed a
problem, but nothing searched it.

## Decision

- **Resolved tickets are searchable.**
  - A generated text-search column on `tickets` holds the title, affected
    service, description and resolution, weighted in that order. A
    resolved ticket also gets a vector for search by meaning.
  - When a ticket is resolved or closed, the API queues
    `tickets.embed_ticket` for the worker, so the request never waits for
    the model. If the broker or the model is unavailable, the ticket is
    still found by keyword. `python -m app.embed_missing` embeds what was
    missed, as it does for documents.
  - Past tickets are ranked as documents are (ADR 0015): by keyword and by
    meaning, fused. Only resolved or closed tickets with a written
    resolution count, never the ticket under investigation, and only those
    the caller may see under the tickets' own rule.
  - A ticket's query is longer than a typed search. Keyword matching
    therefore asks for a quarter of its words, at most three, rather than
    half.
- **An investigation is one model call over the documents and past tickets
  the technician may read.**
  - `POST /agent/tickets/{ref}/investigations`, with an optional focus
    ("What should Copilot look into?"). IT roles only.
  - Search uses the focus if one is given, otherwise the title and affected
    service. Documents go through the permission rule as in chat. Past
    tickets are also matched on the start of the description, unless the
    technician gave a focus.
  - The model sees the documents and past tickets as one numbered list of
    sources, with the ticket and what was tried (Copilot's handover notes)
    quoted as data inside `<ticket>` tags. It writes at most two sentences
    on the likely cause, then at most six numbered next steps, each cited.
  - The reply is checked as troubleshooting steps are (ADR 0017). A step
    with no valid citation is dropped. A reply with no cited step is
    `not_found`, never shown as an answer.
  - Evidence states are those of chat. Nothing found makes no model call.
    When no model is configured, or the model fails, the sources found are
    still listed (`answer_unavailable`).
- **An investigation belongs to the technician who asked.**
  - It is written from what that technician may read, so shown to another
    it could carry text from a document restricted from them.
  - Others get an empty list, and 404 for any one investigation, as if it
    did not exist.
  - Sources are read again on every view: a withdrawn document shows as
    unavailable, and a past ticket shows how it stands now.
- **The technician says whether it was accurate.** `PUT
  …/investigations/{id}/verdict` (`accurate` or `needs_correction`) is
  stored with the investigation, with the model, tokens and latency, for
  evaluation (§15) and analytics (step 10).
- **Escalation is a ticket action.** `POST /tickets/{ref}/escalate` with a
  team and a note (10 to 3000 characters), IT only.
  - The ticket moves to that team, unassigned and logged, so the receiving
    team picks it up as a new one.
  - The note is an internal `escalation` event. The requester sees only
    that the team changed.
  - Refused for the ticket's own team (`same_team`), a resolved ticket
    (`ticket_not_open`) and a closed one (`ticket_closed`).
- **The workspace is a real screen.** `/workspace` lists the open tickets
  assigned to the technician. `?ticket=INC-n` opens any ticket, with the
  investigation between what the requester wrote and the ticket's triage
  and history. The queue links each ticket there ("Investigate with
  Copilot"), and both screens offer "Escalate…" in triage.

## Consequences

- Every resolution written makes the next investigation better. Writing a
  clear resolution now pays off beyond the requester.
- An investigation costs at most one model call, plus two query
  embeddings (documents and tickets).
- Investigations are not shared. A technician who wants a colleague to see
  one writes what matters into an internal note, by their own judgement.
- Resolutions and descriptions of past tickets reach the chat model. They
  are internal ticket text, sent to the same provider that already reads
  employees' questions. Nothing goes to a web search provider.
- Escalation notes are written by technicians. Copilot does not draft
  them, so an investigation's text cannot reach the receiving team
  unreviewed.
- The prototype's confidence percentages, affected-outlet table and
  log, asset and vendor evidence are not built. No data exists for them,
  and inventing them would break §20.12.

## Alternatives considered

- **Share investigations with every technician on the ticket.** This is
  useful, but it would need the text filtered for each reader, or written
  only from documents every IT member may read. Keeping each one personal
  is simple and cannot leak.
- **Let the model write the search query** (as understanding does in
  chat). That is a second model call per investigation. The title, the
  service and an optional focus are short and specific enough, and the
  meaning search uses the description as well.
- **Embed tickets inside the resolve request.** That adds provider
  latency, and a failure mode, to a technician's click. The worker already
  exists for this.
- **Have Copilot draft the escalation note.** It could carry text from
  documents the receiving technicians may not read, and it is the
  technician's judgement that the next team needs.
