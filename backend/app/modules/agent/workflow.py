"""One conversation turn as an explicit LangGraph workflow (PROJECT_OVERVIEW.md §7.5; ADR 0017).

```
START ─┬─ a step result ──► advance ───────────────────────────────► END
       └─ a typed message ► understand ─┬─ clarify ────────────────► END
                                        └─ retrieve ─┬─ nothing ───► END
                                                     ├─ fix  ► plan ► END
                                                     └─ info ► answer ► END
```

The graph decides; it writes nothing. The service stores the user's message
before the graph runs and the outcome after it, so a failure part-way loses
nothing the person typed.

Limits, so a turn always ends (§7.5, "execution limits"):

- at most two model calls: understanding, then an answer or a plan;
- at most `RECURSION_LIMIT` graph steps;
- at most `MAX_CLARIFICATIONS` clarifying questions in a row;
- a procedure has at most `troubleshooting.MAX_STEPS` steps, and moving
  between them needs no model call.

Everything the model sees comes from retrieval, inside the permission rule.
A step is checked against that rule again before it is shown, since the
documents may have changed since the steps were written.
"""

import logging
import operator
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Annotated, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.core.llm import ChatError, ChatModel, Completion, Speaker
from app.modules.agent.answering import SYSTEM_PROMPT, question_message, read_reply
from app.modules.agent.models import Evidence, MessageKind, StepResult
from app.modules.agent.troubleshooting import PLAN_PROMPT, Plan, plan_message, read_plan
from app.modules.agent.understanding import (
    UNDERSTAND_PROMPT,
    Kind,
    Understanding,
    fallback,
    read_understanding,
    understand_message,
)
from app.modules.identity.service import CurrentUser
from app.modules.retrieval.service import Passage, Semantic, find_passages, passages_by_id

logger = logging.getLogger(__name__)

# Passages retrieved for a message, and at most how many the model sees in
# all, with those the previous reply cited.
RETRIEVED_PASSAGES = 6
CONTEXT_PASSAGES = 8
MAX_MODEL_CALLS = 2
MAX_CLARIFICATIONS = 2
RECURSION_LIMIT = 10
NO_CHAT_MODEL = "No chat model is configured (LLM_CHAT_MODEL is not set)."
UNEXPECTED_FAILURE = "Writing the reply failed unexpectedly."


class ModelCallLimitError(ChatError):
    def __init__(self) -> None:
        super().__init__("The turn reached its limit of model calls.", transient=False)


@dataclass(frozen=True)
class Deps:
    """What the nodes need for one turn; never part of the graph's state."""

    session: AsyncSession
    user: CurrentUser
    embedder: Embedder | None
    chat: ChatModel | None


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


class Turn(TypedDict, total=False):
    # Input: a typed message, or a result for the active step.
    message: str
    step_result: StepResult
    active: ActiveStep
    history: list[tuple[Speaker, str]]
    carried: list[uuid.UUID]
    tried: list[str]
    may_clarify: bool
    # Working state.
    understanding: Understanding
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


def _after_understanding(state: Turn) -> Literal["clarify", "retrieve"]:
    return "clarify" if state["understanding"].kind is Kind.CLARIFY else "retrieve"


def _after_retrieval(state: Turn) -> Literal["nothing_found", "plan", "answer"]:
    if not state["passages"]:
        return "nothing_found"
    return "plan" if state["understanding"].kind is Kind.FIX else "answer"


def _build() -> StateGraph[Turn, Deps, Turn, Turn]:
    graph = StateGraph(Turn, context_schema=Deps)
    graph.add_node("understand", understand)
    graph.add_node("clarify", clarify)
    graph.add_node("retrieve", retrieve)
    graph.add_node("nothing_found", nothing_found)
    graph.add_node("answer", answer)
    graph.add_node("plan", plan)
    graph.add_node("advance", advance)
    graph.add_conditional_edges(START, _entry)
    graph.add_conditional_edges("understand", _after_understanding)
    graph.add_conditional_edges("retrieve", _after_retrieval)
    for node in ("clarify", "nothing_found", "answer", "plan", "advance"):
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
    return result["outcome"], usage(result.get("completions", []))
