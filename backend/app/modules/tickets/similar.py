"""Finding how similar tickets were resolved (PROJECT_OVERVIEW.md §5.2, workflow E; ADR 0019).

Only tickets that were resolved with a written resolution are searched: an
open ticket has nothing to teach yet. They are ranked as documents are
(ADR 0015), by keyword and by meaning, and the rankings fused. Visibility is
the tickets' own rule (`_visible_to`): IT sees every ticket, a requester
only their own, so the search never returns a ticket its caller could not
open.

A ticket's query is longer than a typed search, so the keyword ranking asks
for a smaller share of its words than document search does.
"""

import logging
import math
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import Float, Select, Text, cast, func, select
from sqlalchemy.dialects.postgresql import ARRAY, REGCONFIG
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder, EmbeddingError
from app.modules.identity.service import CurrentUser
from app.modules.ingestion.models import SEARCH_CONFIG
from app.modules.retrieval.service import Candidate, Semantic, any_word_query, fuse
from app.modules.tickets.models import Ticket, TicketStatus
from app.modules.tickets.service import reference, visible_to

logger = logging.getLogger(__name__)

# Share of the query's words a ticket must contain to be found by keyword,
# and the most that is ever asked for.
KEYWORD_MIN_SHARE = 0.25
KEYWORD_MAX_WORDS = 3
CANDIDATES = 30
RESOLVED = (TicketStatus.RESOLVED.value, TicketStatus.CLOSED.value)


@dataclass(frozen=True)
class PastTicket:
    id: uuid.UUID
    ref: str
    title: str
    description: str
    affected_service: str | None
    resolution: str
    resolved_at: datetime | None


@dataclass(frozen=True)
class SimilarOutcome:
    tickets: list[PastTicket]
    semantic: Semantic


def _config() -> Any:
    return cast(SEARCH_CONFIG, REGCONFIG)


def _resolved_tickets(viewer: CurrentUser, exclude: uuid.UUID | None) -> Select[uuid.UUID]:
    statement = visible_to(select(Ticket.id), viewer).where(
        Ticket.status.in_(RESOLVED), Ticket.resolution.is_not(None)
    )
    if exclude is not None:
        statement = statement.where(Ticket.id != exclude)
    return statement


async def _keyword(
    session: AsyncSession, viewer: CurrentUser, query: str, exclude: uuid.UUID | None
) -> list[uuid.UUID]:
    words: list[str] = list(
        await session.scalar(select(func.tsvector_to_array(func.to_tsvector(_config(), query))))
        or []
    )
    if not words:
        return []
    terms = any_word_query(query)
    vector = Ticket.search_vector
    matched = func.length(vector) - func.length(func.ts_delete(vector, cast(words, ARRAY(Text))))
    needed = min(KEYWORD_MAX_WORDS, max(1, math.ceil(len(words) * KEYWORD_MIN_SHARE)))
    rows = await session.scalars(
        _resolved_tickets(viewer, exclude)
        .where(vector.op("@@")(terms), matched >= needed)
        .order_by(func.ts_rank_cd(vector, terms).desc(), Ticket.id)
        .limit(CANDIDATES)
    )
    return list(rows)


async def _meaning(
    session: AsyncSession,
    viewer: CurrentUser,
    vector: list[float],
    embedder: Embedder,
    exclude: uuid.UUID | None,
) -> list[uuid.UUID]:
    distance = Ticket.embedding.op("<=>", return_type=Float)(vector)
    statement = _resolved_tickets(viewer, exclude).where(
        Ticket.embedding_model == embedder.model_id, Ticket.embedding.is_not(None)
    )
    if embedder.min_similarity is not None:
        statement = statement.where(distance <= 1 - embedder.min_similarity)
    rows = await session.scalars(statement.order_by(distance, Ticket.id).limit(CANDIDATES))
    return list(rows)


def _ranked(ids: list[uuid.UUID]) -> list[Candidate]:
    # Fusion works on candidates; a ticket is its own "document".
    return [Candidate(chunk_id=id_, document_id=id_) for id_ in ids]


async def find_similar(
    session: AsyncSession,
    viewer: CurrentUser,
    query: str,
    *,
    limit: int,
    embedder: Embedder | None,
    exclude: uuid.UUID | None = None,
) -> SimilarOutcome:
    """The resolved tickets most like `query` that `viewer` may see, best first."""
    rankings = [_ranked(await _keyword(session, viewer, query, exclude))]

    semantic = Semantic.NOT_CONFIGURED
    if embedder is not None:
        try:
            vector = await embedder.embed_query(query)
        except EmbeddingError as exc:
            logger.warning("Similar tickets fell back to keywords: %s", exc)
            semantic = Semantic.UNAVAILABLE
        else:
            semantic = Semantic.USED
            rankings.append(_ranked(await _meaning(session, viewer, vector, embedder, exclude)))

    chosen = [candidate.chunk_id for candidate, _ in fuse(rankings)][:limit]
    if not chosen:
        return SimilarOutcome([], semantic)
    rows = await session.scalars(visible_to(select(Ticket), viewer).where(Ticket.id.in_(chosen)))
    by_id = {ticket.id: ticket for ticket in rows}
    tickets = [
        PastTicket(
            id=ticket.id,
            ref=reference(ticket.number),
            title=ticket.title,
            description=ticket.description,
            affected_service=ticket.affected_service,
            resolution=ticket.resolution or "",
            resolved_at=ticket.resolved_at or ticket.closed_at,
        )
        for ticket in (by_id.get(id_) for id_ in chosen)
        if ticket is not None and ticket.resolution
    ]
    return SimilarOutcome(tickets, semantic)
