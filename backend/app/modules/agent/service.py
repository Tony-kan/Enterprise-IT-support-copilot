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

Handing over to IT (ADR 0018) is a level-2 action (§9), in two calls. Copilot
drafts the handover, which writes no ticket; the employee reads exactly what
would be sent and confirms it, and only then is the ticket raised or updated.

A conversation is its owner's alone: anyone else is told it does not exist.
"""

import logging
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditAction, record_audit_event
from app.core.embeddings import Embedder
from app.core.errors import ConflictError, NotFoundError
from app.core.llm import ChatError, ChatModel, Completion, Speaker
from app.modules.agent import handover as handing
from app.modules.agent.answering import HISTORY_EXCHANGES
from app.modules.agent.models import (
    Conversation,
    ConversationMessage,
    Evidence,
    Handover,
    MessageKind,
    MessageSource,
    Procedure,
    ProcedureStatus,
    ProcedureStep,
    StepResult,
    WebSource,
)
from app.modules.agent.models import Speaker as MessageSpeaker
from app.modules.agent.troubleshooting import uncited
from app.modules.agent.web import WebStatus
from app.modules.agent.workflow import (
    MAX_CLARIFICATIONS,
    NO_CHAT_MODEL,
    ActiveStep,
    Deps,
    Outcome,
    Turn,
    Usage,
    WebAccess,
    run_turn,
)
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import Document
from app.modules.knowledge.permissions import readable_by
from app.modules.tickets import service as tickets
from app.modules.tickets.models import (
    OPEN_STATUSES,
    Impact,
    SupportTeam,
    Ticket,
    TicketCategory,
)

logger = logging.getLogger(__name__)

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


class HandoverNotFoundError(NotFoundError):
    code = "handover_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such handover in this conversation.")


class HandoverAlreadySentError(ConflictError):
    code = "handover_already_sent"

    def __init__(self) -> None:
        super().__init__("This was already sent to IT.")


class HandoverOutOfDateError(ConflictError):
    code = "handover_out_of_date"

    def __init__(self) -> None:
        super().__init__(
            "The conversation has moved on since this was prepared. Prepare it again, so you "
            "can see what would be sent."
        )


class NothingToHandOverError(ConflictError):
    code = "nothing_to_hand_over"

    def __init__(self) -> None:
        super().__init__("Nothing has happened in this conversation since it was last sent to IT.")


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
class WebSourceView:
    number: int
    url: str
    title: str
    site: str
    published_on: date | None
    cited: bool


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
class TicketLinkView:
    """The ticket a handover raised or updated, as it stands now."""

    ref: str
    title: str
    status: str
    team: str | None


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
    ticket: TicketLinkView | None = None
    # How a public web search went, and the pages a web answer came from.
    web: str | None = None
    web_sources: list[WebSourceView] = field(default_factory=list)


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


async def _web_sources(
    session: AsyncSession, message_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[WebSourceView]]:
    by_message: dict[uuid.UUID, list[WebSourceView]] = {}
    for source in await session.scalars(
        select(WebSource)
        .where(WebSource.message_id.in_(message_ids))
        .order_by(WebSource.message_id, WebSource.number)
    ):
        by_message.setdefault(source.message_id, []).append(
            WebSourceView(
                number=source.number,
                url=source.url,
                title=source.title,
                site=source.site,
                published_on=source.published_on,
                cited=source.cited,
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


async def _ticket_links(
    session: AsyncSession, ticket_ids: set[uuid.UUID]
) -> dict[uuid.UUID, TicketLinkView]:
    # The owner raised these tickets, so they may see them.
    if not ticket_ids:
        return {}
    rows = await session.execute(
        select(Ticket.id, Ticket.number, Ticket.title, Ticket.status, SupportTeam.name)
        .outerjoin(SupportTeam, SupportTeam.id == Ticket.team_id)
        .where(Ticket.id.in_(ticket_ids))
    )
    return {
        id_: TicketLinkView(tickets.reference(number), title, status, team)
        for id_, number, title, status, team in rows
    }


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
    web_sources = await _web_sources(session, [m.id for m in messages])
    procedures = await _procedures(session, conversation.id)
    linked = await _ticket_links(session, {m.ticket_id for m in messages if m.ticket_id})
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
                ticket=linked.get(m.ticket_id) if m.ticket_id else None,
                web=m.web,
                web_sources=web_sources.get(m.id, []),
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
    # Everything the employee typed in the conversation: the only words a
    # public search may use (web.py).
    typed: list[str]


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
        case MessageKind.HANDED_OVER:
            return "assistant", "(Passed to IT as a ticket.)"
        case MessageKind.TICKET_UPDATED:
            return "assistant", "(Added to the ticket IT already has.)"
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
    typed = [
        text
        for text in await session.scalars(
            select(ConversationMessage.text).where(
                ConversationMessage.conversation_id == conversation_id,
                ConversationMessage.speaker == MessageSpeaker.USER.value,
                ConversationMessage.kind == MessageKind.QUESTION.value,
            )
        )
        if text
    ]
    return _Context(
        history=history,
        carried=carried,
        tried=tried,
        may_clarify=clarifications < MAX_CLARIFICATIONS,
        typed=typed,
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
        web=outcome.web.value if outcome.web else None,
        web_failure=outcome.web_failure,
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
    provider: str | None,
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
    session.add_all(
        WebSource(
            message_id=reply.id,
            number=number,
            url=result.url,
            title=result.title,
            site=result.site,
            published_on=result.published_on,
            provider=provider or "unknown",
            cited=number in outcome.cited,
        )
        for number, result in enumerate(outcome.web_results, start=1)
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
    web: WebAccess | None,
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
        "typed": context.typed,
        "web_on": web is not None,
    }
    deps = Deps(session, user, embedder, chat, web, conversation_id=conversation_id, now=now)
    outcome, use = await run_turn(turn, deps)
    provider = web.search.provider if web else None
    await _store_reply(
        session, conversation_id, outcome, use, issue=question, provider=provider, now=now
    )


async def start_conversation(
    session: AsyncSession,
    user: CurrentUser,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    web: WebAccess | None = None,
    now: datetime,
) -> uuid.UUID:
    title = question if len(question) <= TITLE_LENGTH else question[: TITLE_LENGTH - 1] + "…"
    conversation = Conversation(owner_id=user.id, title=title, created_at=now, updated_at=now)
    session.add(conversation)
    await session.flush()
    conversation_id = conversation.id
    await _ask(
        session, user, conversation, question, embedder=embedder, chat=chat, web=web, now=now
    )
    return conversation_id


async def ask(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    web: WebAccess | None = None,
    now: datetime,
) -> None:
    conversation = await _owned(session, user, conversation_id)
    await _ask(
        session, user, conversation, question, embedder=embedder, chat=chat, web=web, now=now
    )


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


# ---- Handing over to IT ---------------------------------------------------------------


@dataclass(frozen=True)
class HandoverDraftView:
    id: uuid.UUID
    # The open ticket this would add to; None for a new ticket.
    update: TicketLinkView | None
    title: str
    impact: Impact
    affected_service: str | None
    category: str | None
    team: str | None
    # False when Copilot could not suggest a title, category or impact.
    classified: bool
    said: list[str]
    steps: list[handing.TriedStep]
    next_step: str
    sources: list[tickets.HandoverSource]
    # Public web pages the latest answer came from, as (title, address).
    web_pages: list[tuple[str, str]] = field(default_factory=list)


@dataclass(frozen=True)
class _Scope:
    """What a handover covers: everything since the last one."""

    after_seq: int
    # The open ticket the last handover raised, to add to; None to raise one.
    update: Ticket | None


async def _scope(session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID) -> _Scope:
    last = (
        await session.execute(
            select(ConversationMessage.seq, Ticket)
            .join(Ticket, Ticket.id == ConversationMessage.ticket_id)
            .where(ConversationMessage.conversation_id == conversation_id)
            .order_by(ConversationMessage.seq.desc())
            .limit(1)
        )
    ).first()
    if last is None:
        return _Scope(0, None)
    seq, ticket = last
    still_open = ticket.status in OPEN_STATUSES and ticket.requester_id == user.id
    return _Scope(seq, ticket if still_open else None)


async def _facts(
    session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID, after_seq: int
) -> tuple[handing.Facts, list[tickets.HandoverSource]]:
    messages = list(
        await session.scalars(
            select(ConversationMessage)
            .where(
                ConversationMessage.conversation_id == conversation_id,
                ConversationMessage.seq > after_seq,
            )
            .order_by(ConversationMessage.seq)
        )
    )
    said = [
        m.text
        for m in messages
        if m.speaker == MessageSpeaker.USER and m.kind == MessageKind.QUESTION and m.text
    ][-handing.SAID_MESSAGES :]

    procedure_ids = [m.procedure_id for m in messages if m.procedure_id is not None]
    steps_by_key = {
        (s.procedure_id, s.number): s
        for s in await session.scalars(
            select(ProcedureStep).where(ProcedureStep.procedure_id.in_(set(procedure_ids)))
        )
    }
    # In the order they were tried.
    tried: list[handing.TriedStep] = []
    for m in messages:
        if m.kind != MessageKind.STEP_RESULT or m.procedure_id is None or m.step_number is None:
            continue
        step = steps_by_key.get((m.procedure_id, m.step_number))
        if step is not None and step.result is not None:
            tried.append(handing.TriedStep(uncited(step.text), StepResult(step.result)))
    status: ProcedureStatus | None = None
    untried: list[handing.TriedStep] = []
    if procedure_ids:
        latest = await session.get(Procedure, procedure_ids[-1])
        if latest is not None:
            status = ProcedureStatus(latest.status)
            untried = [
                handing.TriedStep(uncited(s.text), None)
                for key, s in sorted(steps_by_key.items(), key=lambda item: item[0][1])
                if key[0] == latest.id and s.result is None
            ]
    answers = [m for m in messages if m.kind == MessageKind.ANSWER and m.evidence]
    evidence = Evidence(answers[-1].evidence) if answers and answers[-1].evidence else None
    last_web = WebStatus(answers[-1].web) if answers and answers[-1].web else None
    web_pages: list[tuple[str, str]] = []
    if last_web is WebStatus.USED:
        web_pages = [
            (source.title, source.url)
            for source in await session.scalars(
                select(WebSource)
                .where(WebSource.message_id == answers[-1].id, WebSource.cited)
                .order_by(WebSource.number)
            )
        ]

    # The documents Copilot cited, if the employee may still read them.
    cited = list(
        await session.scalars(
            select(MessageSource)
            .where(
                MessageSource.message_id.in_([m.id for m in messages]),
                MessageSource.cited,
            )
            .join(Document, Document.id == MessageSource.document_id)
            .where(readable_by(user))
            .order_by(MessageSource.message_id, MessageSource.number)
        )
    )
    sources: list[tickets.HandoverSource] = []
    seen: set[tuple[uuid.UUID, str | None]] = set()
    for source in cited:
        if (source.document_id, source.heading) not in seen:
            seen.add((source.document_id, source.heading))
            sources.append(tickets.HandoverSource(source.document_id, source.title, source.heading))
    facts = handing.Facts(
        said=said,
        steps=tried + untried,
        procedure_status=status,
        evidence=evidence,
        web=last_web,
        web_pages=web_pages,
    )
    return facts, sources


async def _latest_seq(session: AsyncSession, conversation_id: uuid.UUID) -> int:
    seq = await session.scalar(
        select(func.max(ConversationMessage.seq)).where(
            ConversationMessage.conversation_id == conversation_id
        )
    )
    return seq or 0


async def _classify(
    chat: ChatModel | None, facts: handing.Facts, categories: list[str]
) -> tuple[handing.Classification, Completion | None, str | None]:
    if chat is None:
        return handing.NOTHING, None, NO_CHAT_MODEL
    try:
        completion = await chat.complete(
            handing.CLASSIFY_PROMPT, [("user", handing.classify_message(facts, categories))]
        )
    except ChatError as exc:
        # Not fatal: the employee chooses, and IT sorts the ticket.
        logger.warning("Handover not classified: %s", exc)
        return handing.NOTHING, None, str(exc)
    return handing.read_classification(completion.text, categories), completion, None


async def _team_name(session: AsyncSession, category: TicketCategory | None) -> str | None:
    if category is None or category.default_team_id is None:
        return None
    team = await session.get(SupportTeam, category.default_team_id)
    return team.name if team else None


async def draft_handover(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    *,
    chat: ChatModel | None,
    now: datetime,
) -> HandoverDraftView:
    """Prepare what would be sent to IT. Raises and updates no ticket."""
    await _owned(session, user, conversation_id)
    scope = await _scope(session, user, conversation_id)
    facts, sources = await _facts(session, user, conversation_id, scope.after_seq)
    if not facts.said and not any(step.result for step in facts.steps):
        raise NothingToHandOverError()

    category: TicketCategory | None = None
    completion: Completion | None = None
    failure: str | None = None
    if scope.update is None:
        categories = list(
            await session.scalars(
                select(TicketCategory)
                .where(TicketCategory.retired_at.is_(None))
                .order_by(TicketCategory.name)
            )
        )
        found, completion, failure = await _classify(chat, facts, [c.name for c in categories])
        category = next((c for c in categories if c.name == found.category), None)
    else:
        # The ticket is already sorted; IT decides any change to it.
        found = handing.NOTHING
    draft = Handover(
        conversation_id=conversation_id,
        created_at=now,
        through_seq=await _latest_seq(session, conversation_id),
        update_ticket_id=scope.update.id if scope.update else None,
        suggested_title=found.title or handing.fallback_title(facts),
        suggested_impact=(found.impact or Impact.ME).value,
        suggested_service=found.service,
        category_id=category.id if category else None,
        failure=failure,
        model=completion.model if completion else None,
        input_tokens=completion.input_tokens if completion else None,
        output_tokens=completion.output_tokens if completion else None,
        latency_ms=completion.latency_ms if completion else None,
    )
    session.add(draft)
    await session.commit()

    update = None
    if scope.update is not None:
        update = (await _ticket_links(session, {scope.update.id}))[scope.update.id]
    return HandoverDraftView(
        id=draft.id,
        update=update,
        title=update.title if update else draft.suggested_title,
        impact=Impact(scope.update.impact) if scope.update else Impact(draft.suggested_impact),
        affected_service=(
            scope.update.affected_service if scope.update else draft.suggested_service
        ),
        category=category.name if category else None,
        team=update.team if update else await _team_name(session, category),
        classified=completion is not None and found != handing.NOTHING,
        said=facts.said,
        steps=facts.steps,
        next_step=handing.next_step(facts),
        sources=sources,
        web_pages=facts.web_pages if facts.web == WebStatus.USED else [],
    )


@dataclass(frozen=True)
class HandoverChoices:
    """What the employee settled on before sending. Ignored when adding to a ticket."""

    title: str | None
    impact: Impact
    affected_service: str | None
    details: str | None


async def send_handover(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    handover_id: uuid.UUID,
    choices: HandoverChoices,
    *,
    now: datetime,
) -> None:
    """Raise the ticket, or add to the open one, on the employee's confirmation.

    The draft must still cover the whole conversation: if anything was said
    since, the employee has not seen what would be sent, and must prepare it
    again. The draft stays locked until the ticket is written, so it is sent
    once at most.
    """
    conversation = await _owned(session, user, conversation_id)
    draft = await session.scalar(
        select(Handover)
        .where(Handover.id == handover_id, Handover.conversation_id == conversation_id)
        .with_for_update()
    )
    if draft is None:
        raise HandoverNotFoundError()
    if draft.sent_at is not None:
        raise HandoverAlreadySentError()
    if await _latest_seq(session, conversation_id) != draft.through_seq:
        raise HandoverOutOfDateError()

    scope = await _scope(session, user, conversation_id)
    # Built again from what is stored now, so a document withdrawn meanwhile is not named.
    facts, sources = await _facts(session, user, conversation_id, scope.after_seq)
    details = (choices.details or "").strip() or None
    body = handing.handover_body(facts)

    if draft.update_ticket_id is not None:
        if scope.update is None or scope.update.id != draft.update_ticket_id:
            raise tickets.TicketClosedError()
        if facts.said:
            body = "\n".join(["Said in chat since:", *facts.said]) + "\n\n" + body
        if details:
            body += f"\n\nAdded when handing over: {details}"
        note = tickets.Handover(conversation_id, body, sources)
        ticket = await tickets.add_handover(
            session, user, tickets.reference(scope.update.number), note, now=now
        )
        kind = MessageKind.TICKET_UPDATED
        action = AuditAction.TICKET_UPDATED_FROM_CONVERSATION
    else:
        category = None
        if draft.category_id is not None:
            category = await session.get(TicketCategory, draft.category_id)
            # Retired since the draft: raise it uncategorised for IT to sort.
            if category is not None and category.retired_at is not None:
                category = None
        ticket = await tickets.raise_ticket(
            session,
            user,
            description=handing.description(facts, details),
            impact=choices.impact,
            title=(choices.title or "").strip() or draft.suggested_title,
            category=category,
            affected_service=choices.affected_service,
            handover=tickets.Handover(conversation_id, body, sources),
            now=now,
        )
        kind = MessageKind.HANDED_OVER
        action = AuditAction.TICKET_RAISED_FROM_CONVERSATION

    session.add(
        ConversationMessage(
            conversation_id=conversation_id,
            speaker=MessageSpeaker.ASSISTANT.value,
            kind=kind.value,
            ticket_id=ticket.id,
            created_at=now,
        )
    )
    conversation.updated_at = now
    draft.sent_at = now
    draft.sent_impact = choices.impact.value if draft.update_ticket_id is None else None
    draft.ticket_id = ticket.id
    record_audit_event(
        session,
        action=action,
        actor_user_id=user.id,
        occurred_at=now,
        target_type="ticket",
        target_id=tickets.reference(ticket.number),
        details={
            "conversation_id": str(conversation_id),
            "handover_id": str(draft.id),
            "category_id": str(ticket.category_id) if ticket.category_id else None,
            "team_id": str(ticket.team_id) if ticket.team_id else None,
            "impact": ticket.impact,
            "suggested_impact": draft.suggested_impact,
        },
    )
    await session.commit()
