"""Embedding resolved tickets for search by meaning (ADR 0019).

When a ticket is resolved or closed, the API asks the worker to embed it;
the request does not wait for the model. If the broker or the model cannot
be reached, the ticket is still found by keyword, and
`python -m app.embed_missing` embeds it later. Embedding the same ticket
twice is harmless: the vector is replaced.
"""

import asyncio
import logging
import uuid
from typing import Protocol

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.modules.tickets.models import Ticket, TicketStatus

logger = logging.getLogger(__name__)

TASK_NAME = "tickets.embed_ticket"
RESOLVED = (TicketStatus.RESOLVED.value, TicketStatus.CLOSED.value)
# Long descriptions are cut: the start says what the problem is.
TEXT_LENGTH = 4000


class TicketIndexQueue(Protocol):
    def enqueue_ticket(self, ticket_id: uuid.UUID) -> None: ...


def embedding_text(ticket: Ticket) -> str:
    """What is embedded for a ticket: the problem first, then how it was fixed."""
    parts = [ticket.title]
    if ticket.affected_service:
        parts.append(f"Affected: {ticket.affected_service}")
    parts.append(ticket.description)
    if ticket.resolution:
        parts.append(f"Resolution: {ticket.resolution}")
    return "\n\n".join(parts)[:TEXT_LENGTH]


async def index_later(queue: TicketIndexQueue | None, ticket_id: uuid.UUID) -> None:
    """Ask the worker to embed a resolved ticket. Never fails the request that asks."""
    if queue is None:
        return
    try:
        await asyncio.to_thread(queue.enqueue_ticket, ticket_id)
    except Exception:
        # Found by keyword until `python -m app.embed_missing` runs.
        logger.exception("Could not queue ticket %s for embedding", ticket_id)


async def embed_ticket(session: AsyncSession, embedder: Embedder, ticket_id: uuid.UUID) -> bool:
    """Embed a resolved ticket. False when it is not resolved (any more) or does not exist.

    Raises EmbeddingError when the model fails, so the worker can retry.
    """
    ticket = await session.scalar(
        select(Ticket).where(Ticket.id == ticket_id, Ticket.status.in_(RESOLVED))
    )
    if ticket is None or not ticket.resolution:
        return False
    text = embedding_text(ticket)
    # End the read transaction while the model works.
    await session.commit()
    [vector] = await embedder.embed_passages([text])
    await session.execute(
        update(Ticket)
        .where(Ticket.id == ticket_id)
        .values(embedding=vector, embedding_model=embedder.model_id)
    )
    await session.commit()
    return True


async def tickets_to_embed(session: AsyncSession, model_id: str) -> list[uuid.UUID]:
    """Resolved tickets with no vector from `model_id`, oldest first."""
    rows = await session.scalars(
        select(Ticket.id)
        .where(
            Ticket.status.in_(RESOLVED),
            Ticket.resolution.is_not(None),
            Ticket.embedding_model.is_distinct_from(model_id),
        )
        .order_by(Ticket.created_at)
    )
    return list(rows)
