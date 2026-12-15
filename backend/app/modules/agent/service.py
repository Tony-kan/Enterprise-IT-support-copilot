"""Conversations, answers and guided troubleshooting (PROJECT_OVERVIEW.md §7.4-§7.6, §18.7).

ADR 0016 covers answers and ADR 0017 covers troubleshooting. For each
message the employee sends:

1. The message is stored, so it is not lost if anything after fails. A typed
   message stops any troubleshooting in progress; a step result is checked
   against the step actually waiting for one.
2. The turn runs as a LangGraph workflow (workflow.py). It understands the
   message, then asks one question, answers it, or writes troubleshooting
   steps, always from passages the asker may read. For a step result it
   moves on by rule, with no model call.
3. The application decides the evidence state, not the model (§18.7):
   - nothing found: `not_found`, the same whether documents are missing or
     restricted, unless search by meaning could not run, in which case the
     knowledge was not fully checked: `search_unavailable`;
   - passages found but no model, or the model failed: `answer_unavailable`,
     and the passages are still offered;
   - otherwise the reply must cite the passages, or it is `not_found` after
     all.
4. The reply is stored with every passage the model saw and which it cited,
   and new steps with their procedure.

A conversation is its owner's alone: anyone else is told it does not exist.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.core.errors import ConflictError, NotFoundError
from app.core.llm import ChatModel, Speaker
from app.modules.agent.answering import HISTORY_EXCHANGES
from app.modules.agent.models import (
    Conversation,
    ConversationMessage,
    MessageKind,
    MessageSource,
    Procedure,
    ProcedureStatus,
    ProcedureStep,
    StepResult,
)
from app.modules.agent.models import Speaker as MessageSpeaker
from app.modules.agent.troubleshooting import uncited
from app.modules.agent.workflow import (
    MAX_CLARIFICATIONS,
    ActiveStep,
    Deps,
    Outcome,
    Turn,
    Usage,
    run_turn,
)
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import Document
from app.modules.knowledge.permissions import readable_by

TITLE_LENGTH = 80
# How a step result reads in the conversation; the client's buttons say the same.
STEP_RESULT_TEXT = {StepResult.FIXED: "That fixed it", StepResult.NOT_FIXED: "Still not working"}


class ConversationNotFoundError(NotFoundError):
    code = "conversation_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such conversation, or it is not yours.")


class StepNotCurrentError(ConflictError):
    code = "step_not_current"

    def __init__(self) -> None:
        super().__init__(
            "That step is not waiting for a result any more. Load the conversation again."
        )


# ---- Reading --------------------------------------------------------------------------


@dataclass(frozen=True)
class SourceView:
    number: int
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    last_reviewed_on: date | None
    next_review_on: date | None
    cited: bool
    # The asker may open the document now. Decided on every read.
    available: bool


@dataclass(frozen=True)
class StepView:
    procedure_id: uuid.UUID
    number: int
    total: int
    # What the problem most likely is; on the first step only.
    intro: str | None
    # This step is the one waiting for the employee to say how it went.
    awaiting: bool


@dataclass(frozen=True)
class MessageView:
    id: uuid.UUID
    speaker: str
    kind: str
    text: str | None
    evidence: str | None
    semantic: str | None
    created_at: datetime
    sources: list[SourceView]
    step: StepView | None


@dataclass(frozen=True)
class ConversationView:
    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[MessageView]


async def _owned(
    session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID
) -> Conversation:
    conversation = await session.get(Conversation, conversation_id)
    if conversation is None or conversation.owner_id != user.id:
        raise ConversationNotFoundError()
    return conversation


async def list_conversations(
    session: AsyncSession, user: CurrentUser, *, limit: int
) -> list[Conversation]:
    rows = await session.scalars(
        select(Conversation)
        .where(Conversation.owner_id == user.id)
        .order_by(Conversation.updated_at.desc(), Conversation.id)
        .limit(limit)
    )
    return list(rows)


async def _sources(
    session: AsyncSession, user: CurrentUser, message_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[SourceView]]:
    sources = list(
        await session.scalars(
            select(MessageSource)
            .where(MessageSource.message_id.in_(message_ids))
            .order_by(MessageSource.message_id, MessageSource.number)
        )
    )
    readable = set(
        await session.scalars(
            select(Document.id).where(
                Document.id.in_({s.document_id for s in sources}), readable_by(user)
            )
        )
    )
    by_message: dict[uuid.UUID, list[SourceView]] = {}
    for source in sources:
        by_message.setdefault(source.message_id, []).append(
            SourceView(
                number=source.number,
                document_id=source.document_id,
                title=source.title,
                version=source.version,
                heading=source.heading,
                page=source.page,
                last_reviewed_on=source.last_reviewed_on,
                next_review_on=source.next_review_on,
                cited=source.cited,
                available=source.document_id in readable,
            )
        )
    return by_message


@dataclass(frozen=True)
class _ProcedureState:
    status: str
    intro: str | None
    total: int
    # The first step without a result; None when every step has one.
    current: int | None


async def _procedures(
    session: AsyncSession, conversation_id: uuid.UUID
) -> dict[uuid.UUID, _ProcedureState]:
    procedures = list(
        await session.scalars(select(Procedure).where(Procedure.conversation_id == conversation_id))
    )
    steps = list(
        await session.scalars(
            select(ProcedureStep)
            .where(ProcedureStep.procedure_id.in_([p.id for p in procedures]))
            .order_by(ProcedureStep.procedure_id, ProcedureStep.number)
        )
    )
    states: dict[uuid.UUID, _ProcedureState] = {}
    for procedure in procedures:
        own = [s for s in steps if s.procedure_id == procedure.id]
        states[procedure.id] = _ProcedureState(
            status=procedure.status,
            intro=procedure.intro,
            total=len(own),
            current=next((s.number for s in own if s.result is None), None),
        )
    return states


def _step_view(
    message: ConversationMessage, procedures: dict[uuid.UUID, _ProcedureState]
) -> StepView | None:
    if message.procedure_id is None or message.step_number is None:
        return None
    state = procedures[message.procedure_id]
    is_step = message.kind == MessageKind.STEP
    return StepView(
        procedure_id=message.procedure_id,
        number=message.step_number,
        total=state.total,
        intro=state.intro if is_step and message.step_number == 1 else None,
        awaiting=is_step
        and state.status == ProcedureStatus.ACTIVE
        and state.current == message.step_number,
    )


async def get_conversation(
    session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID
) -> ConversationView:
    conversation = await _owned(session, user, conversation_id)
    messages = list(
        await session.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conversation.id)
            .order_by(ConversationMessage.seq)
        )
    )
    sources = await _sources(session, user, [m.id for m in messages])
    procedures = await _procedures(session, conversation.id)
    return ConversationView(
        id=conversation.id,
        title=conversation.title,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        messages=[
            MessageView(
                id=m.id,
                speaker=m.speaker,
                kind=m.kind,
                text=m.text,
                evidence=m.evidence,
                semantic=m.semantic,
                created_at=m.created_at,
                sources=sources.get(m.id, []),
                step=_step_view(m, procedures),
            )
            for m in messages
        ],
    )


# ---- Context for a turn ---------------------------------------------------------------


@dataclass(frozen=True)
class _Context:
    history: list[tuple[Speaker, str]]
    # Passages the last reply with sources cited, to keep a follow-up in context.
    carried: list[uuid.UUID]
    # Steps that did not fix it, so new steps do not repeat them.
    tried: list[str]
    may_clarify: bool


def _as_turn(message: ConversationMessage) -> tuple[Speaker, str]:
    """A stored message as the model reads it in the history."""
    if message.speaker == MessageSpeaker.USER:
        return "user", message.text or ""
    match message.kind:
        case MessageKind.STEP:
            return "assistant", f"Step {message.step_number}: {message.text}"
        case MessageKind.RESOLVED:
            return "assistant", "(The step fixed it.)"
        case MessageKind.UNRESOLVED:
            return "assistant", "(The steps did not fix it; IT will need to help.)"
        case _:
            return "assistant", message.text or "(No answer was given.)"


async def _context(session: AsyncSession, conversation_id: uuid.UUID) -> _Context:
    recent = list(
        await session.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conversation_id)
            .order_by(ConversationMessage.seq.desc())
            .limit(HISTORY_EXCHANGES * 2)
        )
    )[::-1]
    history = [_as_turn(m) for m in recent]
    # The model expects turns to start with the user.
    while history and history[0][0] != "user":
        history.pop(0)

    clarifications = 0
    for message in reversed(recent):
        if message.speaker == MessageSpeaker.ASSISTANT:
            if message.kind != MessageKind.CLARIFY:
                break
            clarifications += 1

    last_with_sources = await session.scalar(
        select(ConversationMessage.id)
        .join(MessageSource, MessageSource.message_id == ConversationMessage.id)
        .where(ConversationMessage.conversation_id == conversation_id)
        .order_by(ConversationMessage.seq.desc())
        .limit(1)
    )
    carried: list[uuid.UUID] = []
    if last_with_sources is not None:
        carried = list(
            await session.scalars(
                select(MessageSource.chunk_id)
                .where(MessageSource.message_id == last_with_sources, MessageSource.cited)
                .order_by(MessageSource.number)
            )
        )
    tried = [
        uncited(text)
        for text in await session.scalars(
            select(ProcedureStep.text)
            .join(Procedure, Procedure.id == ProcedureStep.procedure_id)
            .where(
                Procedure.conversation_id == conversation_id,
                ProcedureStep.result == StepResult.NOT_FIXED,
            )
            .order_by(Procedure.created_at, ProcedureStep.number)
        )
    ]
    return _Context(
        history=history,
        carried=carried,
        tried=tried,
        may_clarify=clarifications < MAX_CLARIFICATIONS,
    )


# ---- Storing a reply ------------------------------------------------------------------


def _message(
    conversation_id: uuid.UUID, outcome: Outcome, use: Usage, now: datetime
) -> ConversationMessage:
    return ConversationMessage(
        conversation_id=conversation_id,
        speaker=MessageSpeaker.ASSISTANT.value,
        kind=outcome.kind.value,
        text=outcome.text,
        evidence=outcome.evidence.value if outcome.evidence else None,
        semantic=outcome.semantic.value if outcome.semantic else None,
        failure=outcome.failure,
        model=use.model,
        input_tokens=use.input_tokens,
        output_tokens=use.output_tokens,
        latency_ms=use.latency_ms,
        created_at=now,
    )


async def _store_reply(
    session: AsyncSession,
    conversation_id: uuid.UUID,
    outcome: Outcome,
    use: Usage,
    *,
    issue: str,
    now: datetime,
) -> None:
    """A reply to a typed message: an answer, a question, or the first of new steps."""
    reply = _message(conversation_id, outcome, use, now)
    if outcome.plan is not None:
        procedure = Procedure(
            conversation_id=conversation_id,
            status=ProcedureStatus.ACTIVE.value,
            issue=issue,
            intro=outcome.plan.intro,
            created_at=now,
        )
        session.add(procedure)
        await session.flush()
        session.add_all(
            ProcedureStep(
                procedure_id=procedure.id, number=number, text=step.text, cites=sorted(step.cited)
            )
            for number, step in enumerate(outcome.plan.steps, start=1)
        )
        reply.procedure_id = procedure.id
        reply.step_number = 1
    session.add(reply)
    await session.flush()
    session.add_all(
        MessageSource(
            message_id=reply.id,
            number=number,
            chunk_id=passage.chunk_id,
            document_id=passage.document_id,
            version=passage.version,
            title=passage.title,
            heading=passage.heading,
            page=passage.page,
            last_reviewed_on=passage.last_reviewed_on,
            next_review_on=passage.next_review_on,
            cited=number in outcome.cited,
        )
        for number, passage in enumerate(outcome.passages, start=1)
    )
    await session.commit()


async def _first_step(session: AsyncSession, procedure_id: uuid.UUID) -> ConversationMessage:
    message = await session.scalar(
        select(ConversationMessage).where(
            ConversationMessage.procedure_id == procedure_id,
            ConversationMessage.kind == MessageKind.STEP,
            ConversationMessage.step_number == 1,
        )
    )
    if message is None:
        raise RuntimeError(f"Procedure {procedure_id} has no first step message")
    return message


async def _store_advance(
    session: AsyncSession,
    conversation_id: uuid.UUID,
    procedure: Procedure,
    steps: list[ProcedureStep],
    outcome: Outcome,
    now: datetime,
) -> None:
    """What follows a step result: the next step, or the end of the procedure."""
    reply = _message(conversation_id, outcome, Usage(None, None, None, None), now)
    reply.procedure_id = procedure.id
    reply.step_number = outcome.step_number
    if outcome.kind == MessageKind.STEP and outcome.step_number is not None:
        step = steps[outcome.step_number - 1]
        first = await _first_step(session, procedure.id)
        reply.text = step.text
        reply.evidence = first.evidence
        reply.semantic = first.semantic
        session.add(reply)
        await session.flush()
        # The sources the procedure was written from, numbered as its steps cite them.
        for source in await session.scalars(
            select(MessageSource).where(MessageSource.message_id == first.id)
        ):
            session.add(
                MessageSource(
                    message_id=reply.id,
                    number=source.number,
                    chunk_id=source.chunk_id,
                    document_id=source.document_id,
                    version=source.version,
                    title=source.title,
                    heading=source.heading,
                    page=source.page,
                    last_reviewed_on=source.last_reviewed_on,
                    next_review_on=source.next_review_on,
                    cited=source.number in step.cites,
                )
            )
    else:
        procedure.status = (
            ProcedureStatus.RESOLVED.value
            if outcome.kind == MessageKind.RESOLVED
            else ProcedureStatus.UNRESOLVED.value
        )
        procedure.closed_at = now
        session.add(reply)
    await session.commit()


# ---- Asking ---------------------------------------------------------------------------


async def _active(session: AsyncSession, conversation_id: uuid.UUID) -> Procedure | None:
    """The procedure waiting for the employee, locked until the turn is stored."""
    procedure: Procedure | None = await session.scalar(
        select(Procedure)
        .where(
            Procedure.conversation_id == conversation_id,
            Procedure.status == ProcedureStatus.ACTIVE,
        )
        .with_for_update()
    )
    return procedure


async def _ask(
    session: AsyncSession,
    user: CurrentUser,
    conversation: Conversation,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> None:
    conversation_id = conversation.id
    context = await _context(session, conversation_id)
    active = await _active(session, conversation_id)
    if active is not None:
        # A typed message moves on from the steps in progress.
        active.status = ProcedureStatus.STOPPED.value
        active.closed_at = now
    session.add(
        ConversationMessage(
            conversation_id=conversation_id,
            speaker=MessageSpeaker.USER.value,
            kind=MessageKind.QUESTION.value,
            text=question,
            created_at=now,
        )
    )
    conversation.updated_at = now
    await session.commit()

    turn: Turn = {
        "message": question,
        "history": context.history,
        "carried": context.carried,
        "tried": context.tried,
        "may_clarify": context.may_clarify,
    }
    outcome, use = await run_turn(turn, Deps(session, user, embedder, chat))
    await _store_reply(session, conversation_id, outcome, use, issue=question, now=now)


async def start_conversation(
    session: AsyncSession,
    user: CurrentUser,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> uuid.UUID:
    title = question if len(question) <= TITLE_LENGTH else question[: TITLE_LENGTH - 1] + "…"
    conversation = Conversation(owner_id=user.id, title=title, created_at=now, updated_at=now)
    session.add(conversation)
    await session.flush()
    conversation_id = conversation.id
    await _ask(session, user, conversation, question, embedder=embedder, chat=chat, now=now)
    return conversation_id


async def ask(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> None:
    conversation = await _owned(session, user, conversation_id)
    await _ask(session, user, conversation, question, embedder=embedder, chat=chat, now=now)


async def report_step(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    step: int,
    result: StepResult,
    *,
    now: datetime,
) -> None:
    """Record how the waiting step went, and move on. No model is called.

    The procedure stays locked from the check to the stored reply, so a
    repeated click cannot record the same step twice.
    """
    conversation = await _owned(session, user, conversation_id)
    procedure = await _active(session, conversation_id)
    if procedure is None:
        raise StepNotCurrentError()
    steps = list(
        await session.scalars(
            select(ProcedureStep)
            .where(ProcedureStep.procedure_id == procedure.id)
            .order_by(ProcedureStep.number)
        )
    )
    current = next((s for s in steps if s.result is None), None)
    if current is None or current.number != step:
        raise StepNotCurrentError()
    current.result = result.value
    session.add(
        ConversationMessage(
            conversation_id=conversation_id,
            speaker=MessageSpeaker.USER.value,
            kind=MessageKind.STEP_RESULT.value,
            text=STEP_RESULT_TEXT[result],
            procedure_id=procedure.id,
            step_number=step,
            created_at=now,
        )
    )
    conversation.updated_at = now

    following = steps[step] if step < len(steps) else None
    next_chunks: list[uuid.UUID] | None = None
    if following is not None:
        first = await _first_step(session, procedure.id)
        next_chunks = list(
            await session.scalars(
                select(MessageSource.chunk_id).where(
                    MessageSource.message_id == first.id,
                    MessageSource.number.in_(following.cites),
                )
            )
        )
    turn: Turn = {
        "step_result": result,
        "active": ActiveStep(procedure.id, step, len(steps), next_chunks),
    }
    # Moving on needs no model, so none is passed.
    outcome, _ = await run_turn(turn, Deps(session, user, None, None))
    await _store_advance(session, conversation_id, procedure, steps, outcome, now)
