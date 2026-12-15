"""Copilot's investigations of tickets, for technicians (PROJECT_OVERVIEW.md §5.2; ADR 0019).

Workflow E: a technician asks Copilot to look into a ticket, optionally
saying what to look into. Copilot searches the documents that technician may
read and the tickets IT has resolved, and writes the most likely cause and
next steps, each cited. The technician decides; nothing is done to the
ticket.

- **One model call** per investigation, none when nothing is found.
- **The technician's own.** An investigation is written from what its
  technician may read, so only they see it: shown to another technician it
  could carry text from a document restricted from them (§18.7). Anyone
  else asking for it gets 404, as if it did not exist.
- **Evidence states** as in chat: `answered`, `not_found`,
  `search_unavailable` (searching by meaning failed and nothing was found
  by keyword) and `answer_unavailable` (sources found, no model reply).
- **Sources are read again on every view**: a document the technician may no
  longer open is marked unavailable, and a past ticket shows how it stands now.
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.core.errors import NotFoundError
from app.core.llm import ChatError, ChatModel, Completion
from app.modules.agent.investigation import (
    INVESTIGATE_PROMPT,
    PAST_DESCRIPTION_LENGTH,
    TicketFacts,
    investigation_message,
    read_investigation,
    search_query,
)
from app.modules.agent.models import (
    Evidence,
    Investigation,
    InvestigationSource,
    InvestigationStep,
    SourceKind,
    Verdict,
)
from app.modules.agent.workflow import NO_CHAT_MODEL, UNEXPECTED_FAILURE
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import Document
from app.modules.knowledge.permissions import readable_by
from app.modules.retrieval.service import Semantic, find_passages
from app.modules.tickets import service as tickets
from app.modules.tickets.models import EventKind, Ticket
from app.modules.tickets.similar import find_similar

logger = logging.getLogger(__name__)

DOCUMENT_PASSAGES = 6
PAST_TICKETS = 4
# Investigations shown for a ticket, newest first.
SHOWN = 3


class InvestigationNotFoundError(NotFoundError):
    code = "investigation_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such investigation of this ticket, or it is not yours.")


@dataclass(frozen=True)
class DocumentSourceView:
    number: int
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    last_reviewed_on: date | None
    next_review_on: date | None
    cited: bool
    # The technician may open the document now.
    available: bool


@dataclass(frozen=True)
class TicketSourceView:
    number: int
    ref: str
    # As the ticket stands now.
    title: str
    status: str
    resolution: str | None
    cited: bool


@dataclass(frozen=True)
class InvestigationView:
    id: uuid.UUID
    ticket_ref: str
    created_at: datetime
    focus: str | None
    evidence: Evidence
    semantic: Semantic
    cause: str | None
    steps: list[str]
    documents: list[DocumentSourceView]
    tickets: list[TicketSourceView]
    verdict: Verdict | None


def _tried(view: tickets.TicketView) -> str | None:
    notes = [e.body for e in view.events if e.kind == EventKind.HANDOVER.value and e.body]
    return "\n\n".join(notes) or None


def _combined(*states: Semantic) -> Semantic:
    # Unavailable anywhere means the knowledge was not fully checked.
    for state in (Semantic.UNAVAILABLE, Semantic.USED):
        if state in states:
            return state
    return Semantic.NOT_CONFIGURED


async def investigate(
    session: AsyncSession,
    user: CurrentUser,
    ref: str,
    *,
    focus: str | None,
    chat: ChatModel | None,
    embedder: Embedder | None,
    now: datetime,
) -> InvestigationView:
    """Look into a ticket for the technician `user`, and keep what was found."""
    view = await tickets.get_ticket(session, user, ref)
    ticket = view.ticket
    focus = (focus or "").strip() or None
    facts = TicketFacts(
        title=ticket.title,
        description=ticket.description,
        affected_service=ticket.affected_service,
        category=view.category.name if view.category else None,
        tried=_tried(view),
    )
    query = search_query(facts, focus)
    found = await find_passages(session, user, query, limit=DOCUMENT_PASSAGES, embedder=embedder)
    # Past tickets are matched on the whole problem unless the technician narrowed it.
    similar_query = query if focus else f"{query}\n{ticket.description[:PAST_DESCRIPTION_LENGTH]}"
    past = await find_similar(
        session, user, similar_query, limit=PAST_TICKETS, embedder=embedder, exclude=ticket.id
    )
    semantic = _combined(found.semantic, past.semantic)
    passages, past_tickets = found.passages, past.tickets
    # End the read transaction: the model may take a while.
    await session.commit()

    completion: Completion | None = None
    failure: str | None = None
    cause: str | None = None
    steps: list[str] = []
    cited: set[int] = set()
    if not passages and not past_tickets:
        evidence = (
            Evidence.SEARCH_UNAVAILABLE if semantic == Semantic.UNAVAILABLE else Evidence.NOT_FOUND
        )
    elif chat is None:
        evidence, failure = Evidence.ANSWER_UNAVAILABLE, NO_CHAT_MODEL
    else:
        message = investigation_message(facts, passages, past_tickets, focus)
        try:
            completion = await chat.complete(INVESTIGATE_PROMPT, [("user", message)])
        except ChatError as exc:
            logger.warning("No investigation written: %s", exc)
            evidence, failure = Evidence.ANSWER_UNAVAILABLE, str(exc)
        except Exception:
            logger.exception("Unexpected failure writing an investigation")
            evidence, failure = Evidence.ANSWER_UNAVAILABLE, UNEXPECTED_FAILURE
        else:
            plan = read_investigation(completion.text, len(passages) + len(past_tickets))
            if plan is None:
                # Nothing cited: not shown, never answered from the model's memory.
                evidence = Evidence.NOT_FOUND
            else:
                evidence = Evidence.ANSWERED
                cause = plan.intro
                steps = [step.text for step in plan.steps]
                cited = set(plan.intro_cited).union(*(step.cited for step in plan.steps))

    record = Investigation(
        ticket_id=ticket.id,
        requested_by=user.id,
        created_at=now,
        focus=focus,
        query=query,
        evidence=evidence.value,
        semantic=semantic.value,
        cause=cause,
        failure=failure,
        model=completion.model if completion else None,
        input_tokens=completion.input_tokens if completion else None,
        output_tokens=completion.output_tokens if completion else None,
        latency_ms=completion.latency_ms if completion else None,
    )
    session.add(record)
    await session.flush()
    session.add_all(
        InvestigationStep(investigation_id=record.id, number=n, text=text)
        for n, text in enumerate(steps, start=1)
    )
    for number, passage in enumerate(passages, start=1):
        session.add(
            InvestigationSource(
                investigation_id=record.id,
                number=number,
                kind=SourceKind.DOCUMENT.value,
                chunk_id=passage.chunk_id,
                document_id=passage.document_id,
                version=passage.version,
                heading=passage.heading,
                page=passage.page,
                last_reviewed_on=passage.last_reviewed_on,
                next_review_on=passage.next_review_on,
                title=passage.title,
                cited=number in cited,
            )
        )
    for number, past_ticket in enumerate(past_tickets, start=len(passages) + 1):
        session.add(
            InvestigationSource(
                investigation_id=record.id,
                number=number,
                kind=SourceKind.TICKET.value,
                ticket_id=past_ticket.id,
                title=past_ticket.title,
                cited=number in cited,
            )
        )
    await session.commit()
    [shown] = await _views(session, user, tickets.reference(ticket.number), [record])
    return shown


async def list_investigations(
    session: AsyncSession, user: CurrentUser, ref: str
) -> list[InvestigationView]:
    """The caller's latest investigations of a ticket, newest first."""
    view = await tickets.load_ticket(session, user, ref)
    rows = await session.scalars(
        select(Investigation)
        .where(Investigation.ticket_id == view.ticket.id, Investigation.requested_by == user.id)
        .order_by(Investigation.created_at.desc(), Investigation.id)
        .limit(SHOWN)
    )
    return await _views(session, user, tickets.reference(view.ticket.number), list(rows))


async def record_verdict(
    session: AsyncSession,
    user: CurrentUser,
    ref: str,
    investigation_id: uuid.UUID,
    verdict: Verdict,
    *,
    now: datetime,
) -> InvestigationView:
    """The technician says whether the investigation was accurate. They may change their mind."""
    view = await tickets.load_ticket(session, user, ref)
    record = await session.scalar(
        select(Investigation).where(
            Investigation.id == investigation_id,
            Investigation.ticket_id == view.ticket.id,
            Investigation.requested_by == user.id,
        )
    )
    if record is None:
        raise InvestigationNotFoundError()
    record.verdict = verdict.value
    record.verdict_at = now
    await session.commit()
    [shown] = await _views(session, user, tickets.reference(view.ticket.number), [record])
    return shown


async def _views(
    session: AsyncSession, user: CurrentUser, ref: str, records: list[Investigation]
) -> list[InvestigationView]:
    ids = [record.id for record in records]
    steps: dict[uuid.UUID, list[str]] = {}
    for step in await session.scalars(
        select(InvestigationStep)
        .where(InvestigationStep.investigation_id.in_(ids))
        .order_by(InvestigationStep.investigation_id, InvestigationStep.number)
    ):
        steps.setdefault(step.investigation_id, []).append(step.text)
    sources = list(
        await session.scalars(
            select(InvestigationSource)
            .where(InvestigationSource.investigation_id.in_(ids))
            .order_by(InvestigationSource.investigation_id, InvestigationSource.number)
        )
    )
    document_ids = {s.document_id for s in sources if s.document_id is not None}
    readable = set(
        await session.scalars(
            select(Document.id).where(Document.id.in_(document_ids), readable_by(user))
        )
    )
    ticket_ids = {s.ticket_id for s in sources if s.ticket_id is not None}
    # Past tickets as they stand now, and only those the caller may see.
    current = {
        t.id: t
        for t in await session.scalars(
            tickets.visible_to(select(Ticket), user).where(Ticket.id.in_(ticket_ids))
        )
    }

    documents: dict[uuid.UUID, list[DocumentSourceView]] = {}
    past: dict[uuid.UUID, list[TicketSourceView]] = {}
    for source in sources:
        if source.kind == SourceKind.DOCUMENT.value and source.document_id is not None:
            documents.setdefault(source.investigation_id, []).append(
                DocumentSourceView(
                    number=source.number,
                    document_id=source.document_id,
                    title=source.title,
                    version=source.version or 0,
                    heading=source.heading,
                    page=source.page,
                    last_reviewed_on=source.last_reviewed_on,
                    next_review_on=source.next_review_on,
                    cited=source.cited,
                    available=source.document_id in readable,
                )
            )
        elif source.ticket_id is not None and source.ticket_id in current:
            ticket = current[source.ticket_id]
            past.setdefault(source.investigation_id, []).append(
                TicketSourceView(
                    number=source.number,
                    ref=tickets.reference(ticket.number),
                    title=ticket.title,
                    status=ticket.status,
                    resolution=ticket.resolution,
                    cited=source.cited,
                )
            )
    return [
        InvestigationView(
            id=record.id,
            ticket_ref=ref,
            created_at=record.created_at,
            focus=record.focus,
            evidence=Evidence(record.evidence),
            semantic=Semantic(record.semantic),
            cause=record.cause,
            steps=steps.get(record.id, []),
            documents=documents.get(record.id, []),
            tickets=past.get(record.id, []),
            verdict=Verdict(record.verdict) if record.verdict else None,
        )
        for record in records
    ]
