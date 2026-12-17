"""Support analytics for administrators (PROJECT_OVERVIEW.md §7.9, §15, §18.7; docs/adr/0020).

Every figure is counted from what the application already records: tickets
and their history, Copilot's replies with their evidence states and model
use, guided fixes, handovers, investigations and their verdicts, document
processing, and recorded evaluation runs. Nothing is estimated or sampled.

A window is the last `days` days up to now; where a figure is compared, the
comparison is with the `days` before that.

Questions Copilot could not answer are listed as knowledge gaps (§18.7)
without who asked or the rest of their conversation.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import Select, and_, func, or_, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.audit import AuditAction, AuditEvent
from app.core.config import Settings
from app.core.errors import UnprocessableError
from app.modules.admin.models import EvaluationRun
from app.modules.agent.models import (
    Conversation,
    ConversationMessage,
    Evidence,
    Handover,
    Investigation,
    InvestigationSource,
    MessageKind,
    MessageSource,
    Procedure,
    ProcedureStatus,
    SourceKind,
    Speaker,
    Verdict,
)
from app.modules.knowledge.models import Document, DocumentStatus, DocumentVersion, ProcessingStatus
from app.modules.tickets.models import (
    OPEN_STATUSES,
    EventKind,
    Ticket,
    TicketCategory,
    TicketEvent,
    TicketStatus,
)

WINDOWS = (7, 30, 90)


class InvalidWindowError(UnprocessableError):
    code = "invalid_window"

    def __init__(self) -> None:
        super().__init__("Analytics covers the last 7, 30 or 90 days.")


TOP = 8
GAPS_SHOWN = 10
FAILURES_SHOWN = 5
EVALUATIONS_SHOWN = 8
# A gap is shown as asked, cut to this many characters.
GAP_LENGTH = 200


@dataclass(frozen=True)
class Window:
    since: datetime
    until: datetime

    @property
    def previous(self) -> "Window":
        return Window(self.since - (self.until - self.since), self.since)

    def holds(self, column: Any) -> Any:
        return and_(column >= self.since, column < self.until)


@dataclass(frozen=True)
class Compared:
    current: int
    previous: int


# ---- Support -------------------------------------------------------------------


@dataclass(frozen=True)
class CategoryCount:
    name: str | None
    raised: int
    resolved: int


@dataclass(frozen=True)
class Support:
    raised: Compared
    raised_from_chat: int
    resolved: Compared
    open_now: int
    # Of the tickets raised in the window, those passed to another team.
    escalated: int
    # Of the tickets raised in the window, those no one in IT has acted on yet.
    awaiting_response: int
    median_first_response_minutes: float | None
    median_resolution_hours: float | None
    by_category: list[CategoryCount]


RESOLVED = (TicketStatus.RESOLVED.value, TicketStatus.CLOSED.value)


async def _count(session: AsyncSession, query: Select[Any]) -> int:
    return (await session.scalar(query)) or 0


async def _compared(session: AsyncSession, window: Window, column: Any, *where: Any) -> Compared:
    def count(span: Window) -> Select[Any]:
        return select(func.count()).select_from(column.table).where(span.holds(column), *where)

    return Compared(
        current=await _count(session, count(window)),
        previous=await _count(session, count(window.previous)),
    )


def _median(expression: Any) -> Any:
    return func.percentile_cont(0.5).within_group(expression)


async def support(session: AsyncSession, window: Window) -> Support:
    raised_in = window.holds(Ticket.created_at)
    from_chat = await _count(
        session,
        select(func.count())
        .select_from(TicketEvent)
        .join(Ticket, Ticket.id == TicketEvent.ticket_id)
        .where(
            raised_in,
            TicketEvent.kind == EventKind.CREATED.value,
            TicketEvent.data["via"].astext == "copilot",
        ),
    )
    escalated = await _count(
        session,
        select(func.count(func.distinct(TicketEvent.ticket_id)))
        .join(Ticket, Ticket.id == TicketEvent.ticket_id)
        .where(raised_in, TicketEvent.kind == EventKind.ESCALATION.value),
    )
    open_now = await _count(
        session,
        select(func.count()).where(Ticket.status.in_([s.value for s in OPEN_STATUSES])),
    )

    # The first thing anyone other than the requester did on the ticket.
    first_response = (
        select(TicketEvent.ticket_id, func.min(TicketEvent.occurred_at).label("at"))
        .join(Ticket, Ticket.id == TicketEvent.ticket_id)
        .where(
            raised_in,
            TicketEvent.author_id.is_not(None),
            TicketEvent.author_id != Ticket.requester_id,
        )
        .group_by(TicketEvent.ticket_id)
        .subquery()
    )
    response_minutes = await session.scalar(
        select(_median(func.extract("epoch", first_response.c.at - Ticket.created_at) / 60)).join(
            first_response, first_response.c.ticket_id == Ticket.id
        )
    )
    awaiting = await _count(
        session,
        select(func.count())
        .select_from(Ticket)
        .outerjoin(first_response, first_response.c.ticket_id == Ticket.id)
        .where(
            raised_in,
            first_response.c.ticket_id.is_(None),
            Ticket.status.in_([s.value for s in OPEN_STATUSES]),
        ),
    )
    resolution_hours = await session.scalar(
        select(_median(func.extract("epoch", Ticket.resolved_at - Ticket.created_at) / 3600)).where(
            window.holds(Ticket.resolved_at)
        )
    )

    by_category = await session.execute(
        select(
            TicketCategory.name,
            func.count(),
            func.count().filter(Ticket.status.in_(RESOLVED)),
        )
        .select_from(Ticket)
        .outerjoin(TicketCategory, TicketCategory.id == Ticket.category_id)
        .where(raised_in)
        .group_by(TicketCategory.name)
        .order_by(func.count().desc(), TicketCategory.name)
        .limit(TOP)
    )
    return Support(
        raised=await _compared(session, window, Ticket.created_at),
        raised_from_chat=from_chat,
        resolved=await _compared(session, window, Ticket.resolved_at),
        open_now=open_now,
        escalated=escalated,
        awaiting_response=awaiting,
        median_first_response_minutes=_float(response_minutes),
        median_resolution_hours=_float(resolution_hours),
        by_category=[CategoryCount(name, raised, done) for name, raised, done in by_category],
    )


def _float(value: Any) -> float | None:
    return None if value is None else round(float(value), 1)


# ---- Copilot ---------------------------------------------------------------------


@dataclass(frozen=True)
class Copilot:
    conversations: Compared
    questions: int
    # Replies to questions by evidence state: answered, not_found,
    # search_unavailable, answer_unavailable. A guided fix is one reply, however
    # many steps it walks through; each step is stored with its own evidence.
    replies: dict[str, int]
    # Questions answered with a clarifying question, which carry no evidence.
    clarified: int
    # Guided fixes started in the window, by how they ended so far.
    guided: dict[str, int]
    # Finished guided fixes (resolved or unresolved) in the window before.
    guided_previous: dict[str, int]
    handovers_sent: int


async def _by_status(session: AsyncSession, span: Window) -> dict[str, int]:
    rows = await session.execute(
        select(Procedure.status, func.count())
        .where(span.holds(Procedure.created_at))
        .group_by(Procedure.status)
    )
    counts = {status.value: 0 for status in ProcedureStatus}
    counts.update({status: count for status, count in rows})
    return counts


async def copilot(session: AsyncSession, window: Window) -> Copilot:
    questions = await _count(
        session,
        select(func.count()).where(
            window.holds(ConversationMessage.created_at),
            ConversationMessage.speaker == Speaker.USER.value,
            ConversationMessage.kind == MessageKind.QUESTION.value,
        ),
    )
    rows = await session.execute(
        select(ConversationMessage.evidence, func.count())
        .where(
            window.holds(ConversationMessage.created_at),
            ConversationMessage.evidence.is_not(None),
            or_(
                ConversationMessage.kind == MessageKind.ANSWER.value,
                and_(
                    ConversationMessage.kind == MessageKind.STEP.value,
                    ConversationMessage.step_number == 1,
                ),
            ),
        )
        .group_by(ConversationMessage.evidence)
    )
    replies = {evidence.value: 0 for evidence in Evidence}
    replies.update({evidence: count for evidence, count in rows if evidence})
    return Copilot(
        conversations=await _compared(session, window, Conversation.created_at),
        questions=questions,
        replies=replies,
        clarified=await _count(
            session,
            select(func.count()).where(
                window.holds(ConversationMessage.created_at),
                ConversationMessage.kind == MessageKind.CLARIFY.value,
            ),
        ),
        guided=await _by_status(session, window),
        guided_previous=await _by_status(session, window.previous),
        handovers_sent=await _count(
            session, select(func.count()).where(window.holds(Handover.sent_at))
        ),
    )


# ---- Knowledge ---------------------------------------------------------------------


@dataclass(frozen=True)
class CitedDocument:
    id: uuid.UUID
    title: str
    archived: bool
    citations: int


@dataclass(frozen=True)
class FailedVersion:
    document_id: uuid.UUID
    title: str
    version: int
    error: str | None
    at: datetime | None


@dataclass(frozen=True)
class OverdueDocument:
    id: uuid.UUID
    title: str
    next_review_on: date


@dataclass(frozen=True)
class Gap:
    question: str
    asked_at: datetime


@dataclass(frozen=True)
class Knowledge:
    most_cited: list[CitedDocument]
    processed: dict[str, int]
    waiting: int
    failures: list[FailedVersion]
    overdue_reviews: int
    overdue: list[OverdueDocument]
    gaps: int
    recent_gaps: list[Gap]


async def knowledge(session: AsyncSession, window: Window, today: date) -> Knowledge:
    in_chat = (
        select(MessageSource.document_id.label("document_id"))
        .join(ConversationMessage, ConversationMessage.id == MessageSource.message_id)
        .where(MessageSource.cited, window.holds(ConversationMessage.created_at))
    )
    in_investigations = (
        select(InvestigationSource.document_id.label("document_id"))
        .join(Investigation, Investigation.id == InvestigationSource.investigation_id)
        .where(
            InvestigationSource.cited,
            InvestigationSource.kind == SourceKind.DOCUMENT.value,
            window.holds(Investigation.created_at),
        )
    )
    citations = union_all(in_chat, in_investigations).subquery()
    cited = await session.execute(
        select(Document.id, Document.title, Document.status, func.count())
        .join(citations, citations.c.document_id == Document.id)
        .group_by(Document.id)
        .order_by(func.count().desc(), Document.title)
        .limit(TOP)
    )

    processed_rows = await session.execute(
        select(DocumentVersion.processing_status, func.count())
        .where(
            window.holds(DocumentVersion.processed_at),
            DocumentVersion.processing_status.in_(
                [ProcessingStatus.READY.value, ProcessingStatus.FAILED.value]
            ),
        )
        .group_by(DocumentVersion.processing_status)
    )
    processed = {ProcessingStatus.READY.value: 0, ProcessingStatus.FAILED.value: 0}
    processed.update({status: count for status, count in processed_rows})
    waiting = await _count(
        session,
        select(func.count()).where(
            DocumentVersion.processing_status.in_(
                [ProcessingStatus.QUEUED.value, ProcessingStatus.PROCESSING.value]
            )
        ),
    )
    failures = await session.execute(
        select(
            Document.id,
            Document.title,
            DocumentVersion.number,
            DocumentVersion.processing_error,
            DocumentVersion.processed_at,
        )
        .join(Document, Document.id == DocumentVersion.document_id)
        .where(
            window.holds(DocumentVersion.processed_at),
            DocumentVersion.processing_status == ProcessingStatus.FAILED.value,
        )
        .order_by(DocumentVersion.processed_at.desc())
        .limit(FAILURES_SHOWN)
    )

    overdue_where = (
        Document.status == DocumentStatus.ACTIVE.value,
        Document.next_review_on < today,
    )
    overdue_count = await _count(session, select(func.count()).where(*overdue_where))
    overdue = await session.execute(
        select(Document.id, Document.title, Document.next_review_on)
        .where(*overdue_where)
        .order_by(Document.next_review_on, Document.title)
        .limit(TOP)
    )

    gaps, recent_gaps = await _gaps(session, window)
    return Knowledge(
        most_cited=[
            CitedDocument(id_, title, status == DocumentStatus.ARCHIVED.value, count)
            for id_, title, status, count in cited
        ],
        processed=processed,
        waiting=waiting,
        failures=[FailedVersion(*row) for row in failures],
        overdue_reviews=overdue_count,
        overdue=[OverdueDocument(id_, title, due) for id_, title, due in overdue if due],
        gaps=gaps,
        recent_gaps=recent_gaps,
    )


async def _gaps(session: AsyncSession, window: Window) -> tuple[int, list[Gap]]:
    """Questions with no permitted evidence (§18.7), newest first, as they were asked.

    Only the question's own words are returned: not who asked, their
    department, or anything else from the conversation. A restricted
    document reads the same as no document, so a gap may be one the asker
    cannot see rather than one that does not exist.
    """
    reply = aliased(ConversationMessage)
    question = aliased(ConversationMessage)
    not_found = (
        window.holds(reply.created_at),
        reply.speaker == Speaker.ASSISTANT.value,
        reply.evidence == Evidence.NOT_FOUND.value,
    )
    total = await _count(session, select(func.count()).select_from(reply).where(*not_found))
    # The employee's message the reply answered: the last question before it.
    asked = (
        select(question.text)
        .where(
            question.conversation_id == reply.conversation_id,
            question.seq < reply.seq,
            question.speaker == Speaker.USER.value,
            question.kind == MessageKind.QUESTION.value,
        )
        .order_by(question.seq.desc())
        .limit(1)
        .scalar_subquery()
    )
    rows = await session.execute(
        select(asked, reply.created_at)
        .where(*not_found)
        .order_by(reply.created_at.desc())
        .limit(GAPS_SHOWN)
    )
    return total, [
        Gap(_shorten(text), asked_at) for text, asked_at in rows if text and text.strip()
    ]


def _shorten(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= GAP_LENGTH else text[: GAP_LENGTH - 1].rstrip() + "…"


# ---- AI use ------------------------------------------------------------------------


@dataclass(frozen=True)
class FeatureUse:
    # chat, handover or investigation.
    feature: str
    # Requests that used the model or tried to; a chat turn may make two calls.
    requests: int
    failures: int
    input_tokens: int
    output_tokens: int
    median_latency_ms: int | None


@dataclass(frozen=True)
class Cost:
    currency: str
    amount: Decimal


@dataclass(frozen=True)
class FailureReason:
    feature: str
    reason: str
    count: int
    last_at: datetime


@dataclass(frozen=True)
class WebUse:
    """Public web search (ADR 0021): queries sent and withheld, and how replies went."""

    # None when web search is off.
    provider: str | None
    # Queries sent to the provider, each one in the audit log.
    searched: int
    # Not sent: the question held something that stays inside.
    withheld: int
    # Replies written from public pages, or by what stopped them.
    used: int
    no_result: int
    unavailable: int


@dataclass(frozen=True)
class AiUse:
    chat_model: str | None
    embedding_model: str | None
    features: list[FeatureUse]
    # None unless the chat model's prices are configured.
    cost: Cost | None
    failures: list[FailureReason]
    web: WebUse


async def _web_use(session: AsyncSession, window: Window, provider: str | None) -> WebUse:
    audited = dict(
        (
            await session.execute(
                select(AuditEvent.action, func.count())
                .where(
                    window.holds(AuditEvent.occurred_at),
                    AuditEvent.action.in_(
                        [AuditAction.WEB_SEARCH, AuditAction.WEB_SEARCH_WITHHELD]
                    ),
                )
                .group_by(AuditEvent.action)
            )
        ).all()
    )
    replies = dict(
        (
            await session.execute(
                select(ConversationMessage.web, func.count())
                .where(
                    window.holds(ConversationMessage.created_at),
                    ConversationMessage.web.is_not(None),
                )
                .group_by(ConversationMessage.web)
            )
        ).all()
    )
    return WebUse(
        provider=provider,
        searched=audited.get(AuditAction.WEB_SEARCH, 0),
        withheld=audited.get(AuditAction.WEB_SEARCH_WITHHELD, 0),
        used=replies.get("used", 0),
        no_result=replies.get("no_result", 0),
        unavailable=replies.get("unavailable", 0),
    )


def _model_rows(window: Window) -> list[tuple[str, Any, Any]]:
    """Each feature's table, with the time column and what counts as a model request."""
    return [
        (
            "chat",
            ConversationMessage,
            and_(
                window.holds(ConversationMessage.created_at),
                ConversationMessage.speaker == Speaker.ASSISTANT.value,
                (ConversationMessage.model.is_not(None))
                | (ConversationMessage.failure.is_not(None)),
            ),
        ),
        (
            "handover",
            Handover,
            and_(
                window.holds(Handover.created_at),
                (Handover.model.is_not(None)) | (Handover.failure.is_not(None)),
            ),
        ),
        (
            "investigation",
            Investigation,
            and_(
                window.holds(Investigation.created_at),
                (Investigation.model.is_not(None)) | (Investigation.failure.is_not(None)),
            ),
        ),
    ]


async def ai_use(
    session: AsyncSession, window: Window, settings: Settings, web_provider: str | None = None
) -> AiUse:
    features: list[FeatureUse] = []
    reasons: list[FailureReason] = []
    for feature, model, where in _model_rows(window):
        requests, failures, tokens_in, tokens_out, latency = (
            await session.execute(
                select(
                    func.count(),
                    func.count().filter(model.failure.is_not(None)),
                    func.coalesce(func.sum(model.input_tokens), 0),
                    func.coalesce(func.sum(model.output_tokens), 0),
                    _median(model.latency_ms),
                ).where(where)
            )
        ).one()
        features.append(
            FeatureUse(
                feature,
                requests,
                failures,
                tokens_in,
                tokens_out,
                None if latency is None else round(latency),
            )
        )
        for reason, count, last_at in await session.execute(
            select(model.failure, func.count(), func.max(model.created_at))
            .where(where, model.failure.is_not(None))
            .group_by(model.failure)
        ):
            reasons.append(FailureReason(feature, reason, count, last_at))
    # Why the public web could not be checked.
    for reason, count, last_at in await session.execute(
        select(
            ConversationMessage.web_failure,
            func.count(),
            func.max(ConversationMessage.created_at),
        )
        .where(
            window.holds(ConversationMessage.created_at),
            ConversationMessage.web_failure.is_not(None),
        )
        .group_by(ConversationMessage.web_failure)
    ):
        if reason:
            reasons.append(FailureReason("web_search", reason, count, last_at))

    return AiUse(
        chat_model=settings.llm_chat_model,
        embedding_model=settings.embedding_model,
        features=features,
        cost=_cost(features, settings),
        failures=sorted(reasons, key=lambda r: (-r.count, -r.last_at.timestamp()))[:FAILURES_SHOWN],
        web=await _web_use(session, window, web_provider),
    )


def _cost(features: Sequence[FeatureUse], settings: Settings) -> Cost | None:
    input_price = settings.llm_input_price_per_million
    output_price = settings.llm_output_price_per_million
    if input_price is None or output_price is None:
        return None
    tokens_in = sum(f.input_tokens for f in features)
    tokens_out = sum(f.output_tokens for f in features)
    amount = (tokens_in * input_price + tokens_out * output_price) / Decimal(1_000_000)
    # Four places: a quiet week can cost less than a cent.
    return Cost(settings.llm_price_currency, amount.quantize(Decimal("0.0001")))


# ---- Quality -------------------------------------------------------------------------


@dataclass(frozen=True)
class Evaluation:
    id: uuid.UUID
    ran_at: datetime
    model: str
    questions: int
    # The cut-off of the @k metrics; None for answer evaluations.
    k: int | None
    metrics: dict[str, Any]


@dataclass(frozen=True)
class Quality:
    # Investigations in the window, and how the technicians who asked rated them.
    investigations: int
    accurate: int
    needs_correction: int
    # The latest recorded retrieval evaluations, whatever the window.
    evaluations: list[Evaluation]
    # The latest recorded answer evaluations, whatever the window (ADR 0022).
    answer_evaluations: list[Evaluation]


async def _evaluations(session: AsyncSession, kind: str) -> list[Evaluation]:
    runs = await session.scalars(
        select(EvaluationRun)
        .where(EvaluationRun.kind == kind)
        .order_by(EvaluationRun.ran_at.desc())
        .limit(EVALUATIONS_SHOWN)
    )
    return [
        Evaluation(run.id, run.ran_at, run.model, run.questions, run.k, run.metrics) for run in runs
    ]


async def quality(session: AsyncSession, window: Window) -> Quality:
    total, accurate, needs_correction = (
        await session.execute(
            select(
                func.count(),
                func.count().filter(Investigation.verdict == Verdict.ACCURATE.value),
                func.count().filter(Investigation.verdict == Verdict.NEEDS_CORRECTION.value),
            ).where(window.holds(Investigation.created_at))
        )
    ).one()
    return Quality(
        investigations=total,
        accurate=accurate,
        needs_correction=needs_correction,
        evaluations=await _evaluations(session, "retrieval"),
        answer_evaluations=await _evaluations(session, "answers"),
    )


# ---- Together ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Overview:
    days: int
    since: datetime
    until: datetime
    support: Support
    copilot: Copilot
    knowledge: Knowledge
    ai: AiUse
    quality: Quality


async def overview(
    session: AsyncSession,
    settings: Settings,
    *,
    days: int,
    now: datetime,
    web_provider: str | None = None,
) -> Overview:
    window = Window(now - timedelta(days=days), now)
    result = Overview(
        days=days,
        since=window.since,
        until=window.until,
        support=await support(session, window),
        copilot=await copilot(session, window),
        knowledge=await knowledge(session, window, now.date()),
        ai=await ai_use(session, window, settings, web_provider),
        quality=await quality(session, window),
    )
    await session.rollback()  # read only
    return result
