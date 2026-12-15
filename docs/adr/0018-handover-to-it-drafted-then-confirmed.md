# 0018. Handing a conversation to IT: drafted by the application, sent only on confirmation

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Guided troubleshooting (ADR 0017) ends with "Raise a ticket". That opened the
ticket form with the problem and the steps tried, pasted in as text. IT got
whatever the employee left in the form. Nothing was linked to the
conversation, the ticket was not classified, and the documents Copilot used
were lost.

The overview asks for more:

- **§7.5:** the agent classifies the incident, creates the ticket and
  escalates it.
- **§7.8:** a handover carries the original problem, the affected service,
  the person, the troubleshooting performed and its results, the knowledge
  sources retrieved, the operational impact and a suggested next step.
- **§9:** creating a ticket is execution level 2, a controlled operation. It
  writes to a system of record on the employee's behalf.

The rules of ADR 0016 and 0017 still hold. The application decides what the
model sees and what is stored. Model output is checked before use. Providers
differ on structured output (§11).

## Decision

- **A handover has two phases, and only the second one writes a ticket.**
  - **Draft:** `POST /agent/conversations/{id}/handovers` (201). This stores
    a `handovers` row and returns exactly what IT would see. No ticket is
    created or changed.
  - **Send:** `POST …/handovers/{hid}/send`, with the employee's title,
    impact, affected service and anything they want to add. This raises the
    ticket, or adds to the open one, and returns the conversation.
  - Nothing reaches IT until the employee has seen it and pressed send. That
    is the control on this level-2 action.
- **The model suggests the classification, and nothing else.**
  - One call (`CLASSIFY_PROMPT`) returns four plain lines: TITLE, CATEGORY,
    IMPACT (`ME`, `TEAM` or `CUSTOMERS`) and SERVICE.
  - The category must name one of the organization's ticket categories
    exactly, ignoring case. Anything else is dropped. The ticket goes to that
    category's default team, so routing is organization data
    (ADR 0012) and not model output.
  - An unreadable value is dropped field by field. If the call fails, or no
    model is configured, the draft still works. The title then falls back to
    the employee's first message and the impact to "just me". The draft says
    that Copilot did not classify it.
  - The employee can change the title, impact and service before sending.
    Priority follows from impact, by the existing rule.
- **The application writes the handover, from stored data.**
  - **Description:** the employee's own messages, verbatim (up to the last
    six), and then anything they added when sending.
  - **Handover note** (a `handover` ticket event, written by the system):
    the steps tried with their results, then a suggested next step. The next
    step is chosen by rule from how the steps ended and from the evidence
    state. Some examples:
    - every step failed, so it needs hands-on investigation;
    - the guide changed part way through;
    - they stopped with steps untried;
    - no approved document covered it, so it may need a knowledge article.
  - **Sources:** the cited documents the employee may still read. They are
    stored with the event and filtered again for each viewer when the ticket
    is read, through the same permission rule as retrieval. A technician
    outside a document's audience does not learn its title.
  - **The person** is the ticket's requester, with their department, as on
    any ticket.
- **One open ticket per conversation thread.**
  - If the conversation's last handover raised a ticket that is still open,
    the next handover adds to it. It covers only what happened since, and
    starts "Said in chat since:". Title, impact, service and team are left
    to IT, so the draft makes no model call.
  - If that ticket has closed, the next handover raises a new one.
- **Sending is guarded against races and staleness.**
  - The draft row is locked for update while sending. A second send answers
    409 `handover_already_sent`.
  - The draft records the last message it covered. If anything was said
    after that, sending answers 409 `handover_out_of_date`, so the employee
    never sends something they have not seen.
  - If the ticket to add to closes in between, sending answers 409
    `ticket_closed`.
  - With nothing new since the last handover, drafting answers 409
    `nothing_to_hand_over`.
  - Only the conversation's owner may draft or send. Anyone else gets 404.
- **The conversation records the handover.** A `handed_over` or
  `ticket_updated` message links to the ticket, and the chat shows its
  current status. Each send is audited (`agent.ticket.raised`,
  `agent.ticket.updated`), with the suggested and the chosen impact.
- **The draft keeps the classification call's model, tokens and latency**,
  as answers do, and the reason for any failure.

## Consequences

- IT receives each §7.8 item from data rather than from the employee's
  memory. The note says which steps were tried and how each went.
- A handover costs at most one model call, and none when adding to an open
  ticket.
- Classification can only pick from what the organization configured. A new
  category or team is a seed-data change, not a prompt change.
- Drafts that are never sent stay in `handovers`. They record what Copilot
  suggested and are small. Analytics (step 10) can compare suggestions with
  what was sent.
- The ticket form no longer takes text prefilled from chat. Raising a ticket
  by hand still works for anything that did not start in chat.
- Sources on a ticket can go out of view for one reader and stay in view for
  another. That is intended (§18.7).

## Alternatives considered

- **Let the agent create the ticket as a tool call, without confirmation.**
  This is quicker, but it writes to the system of record on the model's
  judgement. Tool calling also differs by provider (§11). The confirmed draft
  keeps the employee in control and the model out of the write.
- **Have the model write the handover summary.** It would read more
  smoothly, but it could misstate what was tried or invent a result. The
  facts are already stored, so the application states them.
- **Let the model choose the team directly.** Teams are organization data
  with a default per category. Choosing the category, checked against the
  list, and routing by rule keeps the model's choice small and checkable.
- **Keep the prefilled ticket form.** It loses the link to the conversation
  and the sources, and IT gets whatever the employee left in the text.
