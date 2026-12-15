# 0017. Guided troubleshooting as a LangGraph workflow, with its state in our tables

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Chat answers questions from approved documents (ADR 0016). An employee
whose till will not take cards gets the whole procedure in one block. They
must work out where they are in it, and nobody learns which steps they
tried.

The overview asks for more:

- **§7.5:** use LangGraph to understand requests, ask clarifying
  questions, select procedures, guide users through steps and evaluate the
  results. Use explicit workflow states, controlled transitions, execution
  limits and error handling.
- **§7.6:** sequential troubleshooting rather than generic blocks, grounded
  in approved documentation.
- **§9:** this is execution level 1, read-only. Creating tickets and
  escalating (level 2) come in roadmap step 8.

The rules of ADR 0016 still hold. The application decides what the model
may see and what a reply is. Answers are plain text with checked citations,
because providers differ on structured output (§11).

## Decision

- **Each turn runs as one compiled LangGraph `StateGraph`**
  (`app/modules/agent/workflow.py`):

  ```
  START ─┬─ a step result ──► advance ───────────────────────────────► END
         └─ a typed message ► understand ─┬─ clarify ────────────────► END
                                          └─ retrieve ─┬─ nothing ───► END
                                                       ├─ fix  ► plan ► END
                                                       └─ info ► answer ► END
  ```

  - Nodes receive the database session, the asker, the embedder and the
    chat model through LangGraph's run context. These never enter the
    graph state.
  - The graph decides and the service stores. The employee's message is
    stored before the graph runs, and the reply after it.
- **Understanding is one model call that returns three plain lines:**
  - `KIND`, which is `fix`, `info` or `clarify`;
  - `SEARCH`, a standalone query, so "and if that fails?" still finds the
    right guide;
  - `ASK`, the one question to ask, for `clarify` only.

  The application checks the reply:
  - An unreadable reply, or a failed call, falls back to answering the
    message as a question, which is how chat worked before this step.
  - A clarifying question that asks for a password, PIN or code is never
    sent (§3.1).
  - After two clarifying questions in a row, it searches with what it has.
- **For something to fix, the model writes the steps once.**
  - It writes numbered steps, each citing its source, and leaves out steps
    already tried.
  - Steps without a citation are dropped. A reply with no cited step is
    checked as an ordinary answer, so it becomes either `answered` or
    `not_found`.
  - A plan has at most 8 steps.
- **The application then walks the steps one at a time.**
  - The employee answers each step with **That fixed it** or **Still not
    working** (`POST …/step-results`). Moving on is decided by rule: the
    next step, `resolved`, or `unresolved` once every step has failed.
    Moving on makes no model call.
  - Before a step is shown, the passages it cites are read again through
    the permission rule. If the guide has been withdrawn, restricted or
    replaced since, the steps stop as `unresolved` rather than show text the
    guide no longer supports.
  - Typing instead of pressing a button stops the steps. The new message
    goes through the graph with what was tried, so new steps start where
    the old ones left off.
- **Workflow state lives in the application's tables, not in a LangGraph
  checkpointer.**
  - The tables are `procedures` (`active`, `resolved`, `unresolved` or
    `stopped`) and `procedure_steps` (text, cited sources and result).
  - Each message has a `kind`: `question`, `step_result`, `answer`,
    `clarify`, `step`, `resolved` or `unresolved`.
  - A partial unique index allows one active procedure per conversation.
    The procedure row is locked while a step result is handled, so a
    double click cannot record a step twice; a stale one gets 409
    `step_not_current`.
- **Execution limits:**
  - at most two model calls per turn, enforced in code as well as by the
    shape of the graph;
  - a graph recursion limit of 10;
  - two clarifying questions in a row;
  - 8 steps.
- **When the steps do not fix it, the page offers "Raise a ticket".** The
  form is filled in with the problem and the steps tried. Step 8 replaces
  this with a ticket created from the conversation, with a full handover
  (§7.8).

## Consequences

- A problem now costs two model calls, understanding and then the plan, and
  every step after that is free. The usage recorded on a reply is the sum
  of its calls.
- The steps are fixed when written. If the employee's answer changes the
  picture, they type it and get new steps; the model never rewrites a step
  in place.
- An employee can see every step's source, and IT will later see which
  steps were tried and what happened at each, from data rather than from
  the employee's memory.
- Incident classification against the organization's ticket categories
  (§7.5) is not done yet. It arrives with ticket creation in step 8, where
  it is used.
- LangGraph is a new dependency (1.3.3, with `langgraph-checkpoint`,
  `langgraph-prebuilt`, `langgraph-sdk` and `ormsgpack`). No known advisory
  affects these versions. The checkpoint and SDK advisories published in
  2026 concern features not used here: checkpoint stores, caches and the
  hosted SDK.

## Alternatives considered

- **A LangGraph checkpointer (PostgreSQL) holding the workflow state.**
  Each turn is short, and the state that matters (steps, results, sources)
  must be read by the API, by IT in step 9 and by analytics. Keeping it in
  our own tables makes it queryable and keeps serialized framework state
  out of the database. Several of 2026's advisories concerned checkpoint
  deserialization.
- **A model call per step, deciding the next step from the result.** This
  would adapt more, but it costs a call and a wait per click, and lets the
  model drift from the guide between steps. The fixed plan, and new steps
  when the employee types, is easier to check.
- **Tool calling, with the model choosing when to search.** Tool-calling
  behaviour differs by provider (§11). The application would also no longer
  choose what the model sees before it sees it.
