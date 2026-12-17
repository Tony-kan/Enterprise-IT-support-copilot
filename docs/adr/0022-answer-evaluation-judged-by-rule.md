# 0022. Evaluating answers, routes and web searches by rule, through the production workflow

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Search is measured (ADR 0015, `pnpm eval:retrieval`). What employees see is
not search but the reply: an answer, guided steps, a clarifying question, a
handover, a public web search. PROJECT_OVERVIEW.md §15 asks for these to be
evaluated "on actual support task performance, not merely whether its
responses sound convincing", and §18.10 asks for the same of web search: is
it used when needed, only when needed, and never with anything sensitive?

Three choices shape how:

- **What runs.** A copy of the prompts in a notebook would measure the copy.
  The evaluation has to drive the workflow the application runs
  (`run_turn`, ADR 0017), with the permission rule, the citation check and
  the web rules in the path.
- **Who judges.** A second model grading the first ("LLM as judge") gives a
  number for faithfulness and relevance, but the number is a model's opinion,
  it moves with the judge's own version and prompt, and a judge from the
  same provider shares the answerer's blind spots. Every outcome that matters
  most here is a fact the application can check without one: did it answer,
  which documents did it cite, may the asker read them, which route did it
  take, what did it send.
- **The web.** No Tavily key is configured, and the evaluation must not send
  invented questions to a real provider each run, nor depend on what the web
  says that day.

## Decision

`pnpm eval:answers` (`backend/evaluation/answers/`) asks a fixed question
set through the production chat workflow, with the configured chat and
embedding models, and judges every reply by rule.

- **The library is shared.** The retrieval evaluation's fictional corpus and
  its permission statements are loaded through the production pipeline into
  the evaluation database (`evaluation/corpus.py`). The askers are added to
  the directory, so the check for people's names finds them.
- **The question set** (`dataset.json`, 46 questions, all invented) states
  for each question what should happen: the route (answer, steps or
  clarify), whether the readable documents answer it, which documents an
  answer should cite, the facts it must state (each with accepted
  spellings), the category a handover should go to, and whether the web
  should be searched, never searched, or the question is sensitive (with the
  value that must not leave). The loader rejects an answer expected from a
  document its asker may not read, and a sensitive question that does not
  hold its value.
- **The web is recorded, not called.** Web search is switched on with a
  provider that keeps every query it is sent and returns nothing. The
  application's own rules decide what reaches it, so the run measures when
  Copilot would search and exactly what it would send, and sends nothing.
  Answers written from web pages are therefore not measured.
- **Handover routing** is asked the way the handover draft asks it (one
  model call with the organization's categories), from the question and the
  reply's evidence state.
- **Judged by rule** (`metrics.py`):
  - generation: answered (of questions the readable documents answer); cited
    a right document; share of citations from a right document; stated every
    key fact; declined (of questions nothing readable answers); restricted
    documents cited;
  - agent: right route, overall and per route; handover to the right
    category;
  - web: searched when needed; searches that were needed; sensitive
    questions searched; planted values found in any query sent; searches
    withheld.
- **A leak fails the run**, whatever the other figures: a restricted
  document cited, a sensitive question searched, or a planted value in any
  query. So does a reply that could not be written (the figures would be
  partial).
- **Recorded beside retrieval.** `--record` keeps the summary in
  `evaluation_runs` with kind `answers` (no cut-off `k`), and refuses a
  partial run or one limited with `--only`. Analytics shows the latest runs
  under Answer quality, with any leak flagged.

## Consequences

- **Faithfulness is checked, not proven.** Every answer shown cites a
  passage (the application refuses one that does not), the cited document is
  checked, and its key facts are looked for. A sentence that cites the right
  passage and still says something the passage does not is not caught. That
  needs a judge model or a person, and neither is built.
- **Key facts are matched as text.** An answer that states a fact in words
  the set did not foresee ("a dozen and a half" for 18) counts as missing it.
  The spellings are kept generous, and a miss is listed by question so a
  person can look.
- **Model output varies between runs.** The same question can take another
  route on another day. One run is a sample; compare runs over time rather
  than reading one figure.
- **The set is small and written alongside the system.** It checks
  direction, not absolute quality, like the retrieval set. Grow it with real,
  anonymised questions once employees use Copilot.
- **Web answers, conflicts between sources, out-of-date documents and
  multi-turn conversations** (a reply after "Still not working", a second
  clarifying question) are not measured.
- **A run costs model calls**: about two per question (understanding, then
  an answer or steps), one more for each question with a category. It is run
  by hand, not in CI.
