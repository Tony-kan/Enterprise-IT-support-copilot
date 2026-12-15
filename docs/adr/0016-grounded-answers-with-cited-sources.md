# 0016. Grounded answers in chat, with cited sources and a named evidence state

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Search (ADR 0015) finds the passages an employee may read. It does not answer
the question. PROJECT_OVERVIEW.md §7.4 asks Copilot to answer from approved
documentation and cite it. §18.7 asks it to say plainly when the knowledge is
missing, restricted, out of date or unavailable, and never to answer from
model memory.

Three constraints shape the design:

- **Authorization stays in application code.** A model must never see a
  passage the asker may not read (§10).
- **Retrieved text is untrusted data** (CLAUDE.md). A document can contain
  instructions aimed at the model.
- **The model layer stays provider-neutral** (§11). Providers do not share
  tool-calling or structured-output behaviour. Gemini is the chat model for
  now, through the same OpenAI-compatible endpoint as embeddings.

## Decision

- **The chat model goes through an OpenAI-compatible endpoint**, using
  LangChain's `ChatOpenAI` behind a small `ChatModel` protocol
  (`app/core/llm.py`).
  - `LLM_CHAT_MODEL`, `LLM_TIMEOUT_SECONDS` and `LLM_MAX_RETRIES` configure
    it, with `LLM_BASE_URL` and `LLM_API_KEY`.
  - Provider errors become `ChatError`. The message is written for an
    administrator and is marked transient or not. Embeddings share the same
    error mapping (`app/core/providers.py`).
  - With no chat model configured, chat still searches and shows the
    documents it found, but writes no answer.
- **The model sees only what retrieval chose, through the permission rule.**
  - Each question runs the hybrid search: 6 passages, at most 2 per
    document.
  - For a follow-up question, the passages the previous answer cited are
    added. They are fetched again through the same rule, so a document
    archived or restricted since then drops out.
  - At most 8 passages go to the model. If none are found, no model call is
    made.
- **Answers are plain text with `[n]` citations, not structured output.**
  Every provider can do that.
  - The system prompt says to:
    - answer only from the numbered sources;
    - cite every statement;
    - reply exactly `NO_ANSWER` when the sources do not answer the question;
    - say what a partial answer does not cover;
    - never ask for or repeat secrets.
  - Passages are quoted inside `<source>` tags. Any `<source` or
    `</source` inside a passage is escaped, so a document cannot close its
    own quote. The prompt says that text inside the tags is information,
    not instructions.
  - The last three exchanges go with the question, so follow-ups make
    sense.
- **The application, not the model, decides what the reply is.** It sets
  one evidence state on every assistant message:
  - `answered`: the reply cites at least one source that was given to the
    model. Citation numbers that name no source are removed, and `[1, 2]`
    becomes `[1][2]`.
  - `not_found`: no passage was found, the model said `NO_ANSWER`, or the
    reply cited nothing valid. A reply with no valid citation is not shown,
    because it may come from model memory.
    - Restricted documents read exactly like missing ones.
  - `search_unavailable`: nothing was found by keyword while matching by
    meaning was unavailable, so nobody knows whether the documents cover
    the question.
  - `answer_unavailable`: passages were found but no answer was written.
    The model may be unreachable, refusing, or not configured. The client
    shows the passages found.
- **Each source records what the answer relied on.** That is the document,
  its version, section, page and review dates, and whether the answer cited
  it.
  - The response marks a source `review_due` when its document is past its
    review date, and `available` when the asker may still open it.
  - The page warns when a cited document may be out of date.
- **Conversations are stored and private to their owner.** Messages record
  the model, token counts, latency and any failure reason for later
  evaluation (§15) and cost reporting. Another person, administrators
  included, gets 404 for a conversation that is not theirs.
- **The reply is returned whole, not streamed.** It is checked before
  anyone sees it, and it is short.

## Consequences

- On a fictional library with `gemini-3.5-flash-lite`, a supported question
  gets a cited answer in about 3 seconds, and an unsupported one gets
  `not_found`. An instruction planted in a document was ignored. These are
  spot checks, not measurements. There is no evaluation set for generation
  yet; retrieval has one (docs/evaluation.md).
- The question is stored before the model is called. If the request fails
  part-way, the conversation keeps the question without a reply, and the
  client shows what the server holds.
- A model that answers correctly but forgets to cite is shown as
  `not_found`. That is the safe direction: it is never shown as an answer.
- The passages the model is given leave the deployment, along with the
  question. With Gemini they go to Google's API, as embeddings already do.
- Guided troubleshooting (§7.5) and handing a conversation to a ticket
  (§7.8) build on these conversations in roadmap steps 7 and 8. For now,
  "Raise a ticket" carries only the question into the ticket form.

## Alternatives considered

- **Structured output (JSON with answer and citations).** It is not
  portable across providers (§11), and the check can be done on plain text.
- **Letting the model search through tool calls.** The application would no
  longer choose what the model sees before it sees it. Agent tools arrive
  with LangGraph in step 7, still behind the same permission rule.
- **Streaming tokens to the browser.** The reply could not be checked
  before it is shown. That is worth revisiting if answers grow long.
