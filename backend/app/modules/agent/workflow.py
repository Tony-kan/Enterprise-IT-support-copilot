"""One conversation turn as an explicit LangGraph workflow (PROJECT_OVERVIEW.md §7.5; ADR 0017).

```
START ─┬─ a step result ──► advance ───────────────────────────────► END
       └─ a typed message ► understand ─┬─ clarify ────────────────► END
                                        ├─ current ► search_web ─┐
                                        └─ retrieve ─┬─ nothing ───► END
                                                     ├─ fix  ► plan ► END
                                                     └─ info ► answer ► END
```

Public web search (PROJECT_OVERVIEW.md §18.3; ADR 0021) is a detour, taken
only when it is switched on and the message is not about the organization:

- a question about what is current goes to `search_web` first, and back
  to `retrieve` if the web gives no answer;
- a general technical question goes there after `retrieve`, `answer` or
  `plan` found nothing in the documents that answers it;
- `search_web` decides what may be sent (web.py) and records it in the
  audit log before sending; `answer_web` writes the reply from the results.

Web search happens at most once a turn. An answer from the documents is
never replaced by one from the web.

The graph decides; it writes nothing. The service stores the user's message
before the graph runs and the outcome after it, so a failure part-way loses
nothing the person typed.

Limits, so a turn always ends (§7.5, "execution limits"):

- at most three model calls: understanding, an answer or a plan, and an
  answer from web results;
- at most `RECURSION_LIMIT` graph steps;
- at most `MAX_CLARIFICATIONS` clarifying questions in a row;
- a procedure has at most `troubleshooting.MAX_STEPS` steps, and moving
  between them needs no model call.

Everything the model sees comes from retrieval, inside the permission rule,
or from the public web. A step is checked against that rule again before it
is shown, since the documents may have changed since the steps were
written.

The graph decides and writes nothing, with one exception: `search_web`
commits the audit record of a public search before the query leaves, so
there is no search without one (§18.4, "outbound audit trail").
"""

import logging
import operator
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from typing import Annotated, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditAction, record_audit_event
from app.core.embeddings import Embedder
from app.core.llm import ChatError, ChatModel, Completion, Speaker
from app.core.web_search import WebResult, WebSearch, WebSearchError
from app.modules.agent.answering import SYSTEM_PROMPT, question_message, read_reply
from app.modules.agent.models import Evidence, MessageKind, StepResult
from app.modules.agent.troubleshooting import PLAN_PROMPT, Plan, plan_message, read_plan
from app.modules.agent.understanding import (
    UNDERSTAND_PROMPT,
    Kind,
    Scope,
    Understanding,
    fallback,
    read_understanding,
    understand_message,
)
from app.modules.agent.web import WEB_PROMPT, WebStatus, outbound, usable, web_message
from app.modules.identity.service import CurrentUser
from app.modules.retrieval.service import Passage, Semantic, find_passages, passages_by_id

logger = logging.getLogger(__name__)

# Passages retrieved for a message, and at most how many the model sees in
# all, with those the previous reply cited.
RETRIEVED_PASSAGES = 6
CONTEXT_PASSAGES = 8
MAX_MODEL_CALLS = 3
MAX_CLARIFICATIONS = 2
RECURSION_LIMIT = 10
NO_CHAT_MODEL = "No chat model is configured (LLM_CHAT_MODEL is not set)."
UNEXPECTED_FAILURE = "Writing the reply failed unexpectedly."


class ModelCallLimitError(ChatError):
    def __init__(self) -> None:
        super().__init__("The turn reached its limit of model calls.", transient=False)


@dataclass(frozen=True)
class WebAccess:
    """Public web search and its policy, when it is switched on (ADR 0021)."""

    search: WebSearch
    blocked_terms: tuple[str, ...]
    max_age_days: int


@dataclass(frozen=True)
class Deps:
    """What the nodes need for one turn; never part of the graph's state."""

    session: AsyncSession
    user: CurrentUser
    embedder: Embedder | None
    chat: ChatModel | None
    web: WebAccess | None = None
    # For the audit record of a public search.
    conversation_id: uuid.UUID | None = None
    now: datetime | None = None


@dataclass(frozen=True)
class WebLookup:
    """How the turn's public search went. `status` None: results wait for an answer."""

    status: WebStatus | None
    results: list[WebResult] = field(default_factory=list)
    failure: str | None = None


@dataclass(frozen=True)
class ActiveStep:
    """The step the employee is reporting on, and the steps after it."""

    procedure_id: uuid.UUID
    number: int
    total: int
    # Chunk ids cited by the next step, to check it is still readable; None
    # when this is the last step.
    next_chunks: list[uuid.UUID] | None


@dataclass(frozen=True)
class Outcome:
    """What Copilot replies. Stored by the service exactly as decided here."""

    kind: MessageKind
    evidence: Evidence | None = None
    text: str | None = None
    # Source numbers the reply cites; numbered as in `passages`.
    cited: frozenset[int] = frozenset()
    passages: list[Passage] = field(default_factory=list)
    semantic: Semantic | None = None
    failure: str | None = None
    # A new procedure, for kind STEP after planning.
    plan: Plan | None = None
    # For a step result: the step to show next, or the one the procedure ended on.
    step_number: int | None = None
    # How a public search went, when one was considered; with USED, the reply
    # cites `web_results` (numbered from 1) and `passages` is empty.
    web: WebStatus | None = None
    web_results: list[WebResult] = field(default_factory=list)
    web_failure: str | None = None


class Turn(TypedDict, total=False):
    # Input: a typed message, or a result for the active step.
    message: str
    step_result: StepResult
    active: ActiveStep
    history: list[tuple[Speaker, str]]
    carried: list[uuid.UUID]
    tried: list[str]
    may_clarify: bool
    # The employee's earlier messages: the only words a web query may use.
    typed: list[str]
    # Public web search is switched on for this turn.
    web_on: bool
    # Working state.
    understanding: Understanding
    web: WebLookup
    passages: list[Passage]
    semantic: Semantic
    completions: Annotated[list[Completion], operator.add]
    # Result.
    outcome: Outcome


async def _call(
    state: Turn, chat: ChatModel, system: str, turns: list[tuple[Speaker, str]]
) -> Completion:
    if len(state.get("completions", [])) >= MAX_MODEL_CALLS:
        raise ModelCallLimitError()
    return await chat.complete(system, turns)


# ---- Nodes ----------------------------------------------------------------------------


async def understand(state: Turn, runtime: Runtime[Deps]) -> Turn:
    message = state["message"]
    chat = runtime.context.chat
    if chat is None:
        return {"understanding": fallback(message)}
    try:
        completion = await _call(
            state,
            chat,
            UNDERSTAND_PROMPT,
            [*state.get("history", []), ("user", understand_message(message))],
        )
    except ChatError as exc:
        # Not fatal: search with the message as it is.
        logger.warning("Message not understood: %s", exc)
        return {"understanding": fallback(message)}
    except Exception:
        logger.exception("Unexpected failure understanding a message")
        return {"understanding": fallback(message)}
    understanding = read_understanding(
        completion.text, message, may_clarify=state.get("may_clarify", False)
    )
    return {"understanding": understanding, "completions": [completion]}


async def clarify(state: Turn, runtime: Runtime[Deps]) -> Turn:
    return {"outcome": Outcome(MessageKind.CLARIFY, text=state["understanding"].ask)}


async def retrieve(state: Turn, runtime: Runtime[Deps]) -> Turn:
    deps = runtime.context
    found = await find_passages(
        deps.session,
        deps.user,
        state["understanding"].search,
        limit=RETRIEVED_PASSAGES,
        embedder=deps.embedder,
    )
    carried = await passages_by_id(deps.session, deps.user, state.get("carried", []))
    passages: list[Passage] = []
    for passage in [*found.passages, *carried]:
        if passage.chunk_id not in {p.chunk_id for p in passages}:
            passages.append(passage)
    # End the read transaction: the model may take a while.
    await deps.session.commit()
    return {"passages": passages[:CONTEXT_PASSAGES], "semantic": found.semantic}


async def nothing_found(state: Turn, runtime: Runtime[Deps]) -> Turn:
    semantic = state["semantic"]
    # Meaning could not be searched: the knowledge was not fully checked.
    evidence = (
        Evidence.SEARCH_UNAVAILABLE if semantic == Semantic.UNAVAILABLE else Evidence.NOT_FOUND
    )
    return {"outcome": Outcome(MessageKind.ANSWER, evidence=evidence, semantic=semantic)}


def _unavailable(state: Turn, failure: str) -> Turn:
    return {
        "outcome": Outcome(
            MessageKind.ANSWER,
            evidence=Evidence.ANSWER_UNAVAILABLE,
            passages=state["passages"],
            semantic=state["semantic"],
            failure=failure,
        )
    }


async def _write(
    state: Turn, runtime: Runtime[Deps], system: str, prompt: str
) -> Completion | Turn:
    """The model's reply, or the outcome to give when there is none."""
    chat = runtime.context.chat
    if chat is None:
        return _unavailable(state, NO_CHAT_MODEL)
    try:
        return await _call(state, chat, system, [*state.get("history", []), ("user", prompt)])
    except ChatError as exc:
        logger.warning("No reply written: %s", exc)
        return _unavailable(state, str(exc))
    except Exception:
        logger.exception("Unexpected failure writing a reply")
        return _unavailable(state, UNEXPECTED_FAILURE)


def _answer_from(state: Turn, completion: Completion) -> Outcome:
    reply = read_reply(completion.text, len(state["passages"]))
    return Outcome(
        MessageKind.ANSWER,
        # A reply that is NO_ANSWER, or cites nothing, is not an answer (§18.7).
        evidence=Evidence.ANSWERED if reply.text is not None else Evidence.NOT_FOUND,
        text=reply.text,
        cited=reply.cited,
        passages=state["passages"],
        semantic=state["semantic"],
    )


async def answer(state: Turn, runtime: Runtime[Deps]) -> Turn:
    written = await _write(
        state, runtime, SYSTEM_PROMPT, question_message(state["message"], state["passages"])
    )
    if not isinstance(written, Completion):
        return written
    return {"outcome": _answer_from(state, written), "completions": [written]}


async def plan(state: Turn, runtime: Runtime[Deps]) -> Turn:
    written = await _write(
        state,
        runtime,
        PLAN_PROMPT,
        plan_message(state["message"], state["passages"], state.get("tried", [])),
    )
    if not isinstance(written, Completion):
        return written
    steps = read_plan(written.text, len(state["passages"]))
    if steps is None:
        # No cited steps: perhaps the sources answer it in prose instead, and
        # if not, it is not found. Either way it is checked like an answer.
        return {"outcome": _answer_from(state, written), "completions": [written]}
    first = steps.steps[0]
    outcome = Outcome(
        MessageKind.STEP,
        evidence=Evidence.ANSWERED,
        text=first.text,
        cited=first.cited | steps.intro_cited,
        passages=state["passages"],
        semantic=state["semantic"],
        plan=steps,
        step_number=1,
    )
    return {"outcome": outcome, "completions": [written]}


async def search_web(state: Turn, runtime: Runtime[Deps]) -> Turn:
    deps = runtime.context
    web = deps.web
    if web is None:
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure="Web search is off.")}
    now = deps.now or datetime.now(UTC)
    target = str(deps.conversation_id) if deps.conversation_id else None
    understanding = state["understanding"]
    recent = understanding.scope is Scope.CURRENT
    decided = await outbound(
        deps.session,
        search=understanding.search,
        message=state["message"],
        typed=state.get("typed", []),
        blocked_terms=web.blocked_terms,
    )
    if decided.query is None:
        # Why, never what: the text holds what must stay inside.
        record_audit_event(
            deps.session,
            action=AuditAction.WEB_SEARCH_WITHHELD,
            actor_user_id=deps.user.id,
            occurred_at=now,
            target_type="conversation",
            target_id=target,
            details={"reason": decided.withheld.value if decided.withheld else None},
        )
        await deps.session.commit()
        return {"web": WebLookup(WebStatus.WITHHELD)}
    # The exact text sent, recorded before it leaves (§18.4).
    record_audit_event(
        deps.session,
        action=AuditAction.WEB_SEARCH,
        actor_user_id=deps.user.id,
        occurred_at=now,
        target_type="conversation",
        target_id=target,
        details={"provider": web.search.provider, "query": decided.query, "recent": recent},
    )
    await deps.session.commit()
    try:
        results = await web.search.search(decided.query, recent=recent)
    except WebSearchError as exc:
        logger.warning("Web search failed: %s", exc)
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure=str(exc))}
    except Exception:
        logger.exception("Unexpected failure searching the web")
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure="Web search failed unexpectedly.")}
    kept = usable(results, recent=recent, max_age_days=web.max_age_days, today=now.date())
    if not kept:
        return {"web": WebLookup(WebStatus.NO_RESULT)}
    return {"web": WebLookup(None, kept)}


async def answer_web(state: Turn, runtime: Runtime[Deps]) -> Turn:
    results = state["web"].results
    chat = runtime.context.chat
    if chat is None:
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure=NO_CHAT_MODEL)}
    try:
        completion = await _call(
            state,
            chat,
            WEB_PROMPT,
            [*state.get("history", []), ("user", web_message(state["message"], results))],
        )
    except ChatError as exc:
        logger.warning("No reply written from web results: %s", exc)
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure=str(exc))}
    except Exception:
        logger.exception("Unexpected failure writing a reply from web results")
        return {"web": WebLookup(WebStatus.UNAVAILABLE, failure=UNEXPECTED_FAILURE)}
    reply = read_reply(completion.text, len(results))
    if reply.text is None:
        # Not answered, or not from the results: nothing from the web is shown.
        return {"web": WebLookup(WebStatus.NO_RESULT), "completions": [completion]}
    outcome = Outcome(
        MessageKind.ANSWER,
        evidence=Evidence.ANSWERED,
        text=reply.text,
        cited=reply.cited,
        web=WebStatus.USED,
        web_results=results,
    )
    return {
        "outcome": outcome,
        "web": WebLookup(WebStatus.USED, results),
        "completions": [completion],
    }


async def advance(state: Turn, runtime: Runtime[Deps]) -> Turn:
    """What happens after a step result. Decided by rule, with no model call."""
    active = state["active"]
    if state["step_result"] == StepResult.FIXED:
        return {"outcome": Outcome(MessageKind.RESOLVED, step_number=active.number)}
    if active.next_chunks is None:
        # Every step tried: it needs IT.
        return {"outcome": Outcome(MessageKind.UNRESOLVED, step_number=active.number)}
    deps = runtime.context
    readable = await passages_by_id(deps.session, deps.user, active.next_chunks)
    if len(readable) < len(set(active.next_chunks)):
        # The guide behind the next step changed or may no longer be read:
        # stop rather than show steps it no longer supports.
        return {"outcome": Outcome(MessageKind.UNRESOLVED, step_number=active.number)}
    return {"outcome": Outcome(MessageKind.STEP, step_number=active.number + 1)}


# ---- Transitions ----------------------------------------------------------------------


def _entry(state: Turn) -> Literal["advance", "understand"]:
    return "advance" if "step_result" in state else "understand"


# END, typed as the literal it is, for transitions that may end the turn.
FINISH: Literal["__end__"] = "__end__"
if FINISH != END:  # pragma: no cover - a LangGraph upgrade renamed it
    raise RuntimeError("LangGraph's END is no longer '__end__'")


def _may_search_web(state: Turn, *scopes: Scope) -> bool:
    """Switched on, not yet searched this turn, and not about the organization."""
    return (
        state.get("web_on", False) and "web" not in state and state["understanding"].scope in scopes
    )


def _after_understanding(state: Turn) -> Literal["clarify", "search_web", "retrieve"]:
    if state["understanding"].kind is Kind.CLARIFY:
        return "clarify"
    # What is current is not in the documents, nor in the model (§18.7).
    return "search_web" if _may_search_web(state, Scope.CURRENT) else "retrieve"


def _after_retrieval(state: Turn) -> Literal["nothing_found", "search_web", "plan", "answer"]:
    if not state["passages"]:
        return "search_web" if _may_search_web(state, Scope.GENERAL) else "nothing_found"
    return "plan" if state["understanding"].kind is Kind.FIX else "answer"


def _after_writing(state: Turn) -> Literal["search_web", "__end__"]:
    # The documents were found but do not answer it: a general question may
    # still be answered from the web. A model failure is not a reason to.
    if state["outcome"].evidence is Evidence.NOT_FOUND and _may_search_web(state, Scope.GENERAL):
        return "search_web"
    return FINISH


def _after_web(state: Turn) -> Literal["answer_web", "retrieve", "nothing_found", "__end__"]:
    lookup = state["web"]
    if lookup.status is None:
        return "answer_web"
    return _without_web(state)


def _after_web_answer(state: Turn) -> Literal["retrieve", "nothing_found", "__end__"]:
    if state["web"].status is WebStatus.USED:
        return FINISH
    return _without_web(state)


def _without_web(state: Turn) -> Literal["retrieve", "nothing_found", "__end__"]:
    """The web gave no answer: the documents' reply stands, or is still to be found."""
    if "passages" not in state:
        return "retrieve"
    return FINISH if "outcome" in state else "nothing_found"


def _build() -> StateGraph[Turn, Deps, Turn, Turn]:
    graph = StateGraph(Turn, context_schema=Deps)
    graph.add_node("understand", understand)
    graph.add_node("clarify", clarify)
    graph.add_node("retrieve", retrieve)
    graph.add_node("nothing_found", nothing_found)
    graph.add_node("answer", answer)
    graph.add_node("plan", plan)
    graph.add_node("search_web", search_web)
    graph.add_node("answer_web", answer_web)
    graph.add_node("advance", advance)
    graph.add_conditional_edges(START, _entry)
    graph.add_conditional_edges("understand", _after_understanding)
    graph.add_conditional_edges("retrieve", _after_retrieval)
    graph.add_conditional_edges("answer", _after_writing)
    graph.add_conditional_edges("plan", _after_writing)
    graph.add_conditional_edges("search_web", _after_web)
    graph.add_conditional_edges("answer_web", _after_web_answer)
    for node in ("clarify", "nothing_found", "advance"):
        graph.add_edge(node, END)
    return graph


WORKFLOW = _build().compile()


@dataclass(frozen=True)
class Usage:
    model: str | None
    input_tokens: int | None
    output_tokens: int | None
    latency_ms: int | None


def usage(completions: Sequence[Completion]) -> Usage:
    """Model calls in one turn, added up."""
    if not completions:
        return Usage(None, None, None, None)

    def total(values: list[int | None]) -> int | None:
        known = [v for v in values if v is not None]
        return sum(known) if known else None

    return Usage(
        model=completions[-1].model,
        input_tokens=total([c.input_tokens for c in completions]),
        output_tokens=total([c.output_tokens for c in completions]),
        latency_ms=sum(c.latency_ms for c in completions),
    )


async def run_turn(turn: Turn, deps: Deps) -> tuple[Outcome, Usage]:
    result = await WORKFLOW.ainvoke(turn, config={"recursion_limit": RECURSION_LIMIT}, context=deps)
    outcome: Outcome = result["outcome"]
    lookup: WebLookup | None = result.get("web")
    if lookup is not None and outcome.web is None:
        # Answered from the documents, or not at all: say how the web went too.
        outcome = replace(outcome, web=lookup.status, web_failure=lookup.failure)
    return outcome, usage(result.get("completions", []))
