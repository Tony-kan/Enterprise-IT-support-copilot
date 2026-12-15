"""Queue every document and resolved ticket not embedded with the configured model.

    python -m app.embed_missing

Run it after first setting EMBEDDING_MODEL, or after changing the model or
EMBEDDING_DIMENSIONS: until then those documents are found by keyword only
(docs/adr/0015). It queues the current, processed version of each active
document whose passages lack vectors from the configured model, so the
worker must be running. Repeating it is safe: reprocessing replaces a version's passages.

It also queues resolved tickets without a vector from the model, so past
resolutions are found by meaning as well as by keyword (ADR 0019).
"""

import asyncio
import sys
import uuid
from datetime import UTC, datetime

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.modules.ingestion.queue import create_queue, start_processing
from app.modules.ingestion.service import mark_queued
from app.modules.knowledge.models import (
    Document,
    DocumentStatus,
    DocumentVersion,
    ProcessingStatus,
)
from app.modules.tickets.indexing import index_later, tickets_to_embed


async def versions_to_embed(session: AsyncSession, model_id: str) -> list[uuid.UUID]:
    rows = await session.scalars(
        select(DocumentVersion.id)
        .join(
            Document,
            and_(
                Document.id == DocumentVersion.document_id,
                Document.current_version == DocumentVersion.number,
            ),
        )
        .where(
            Document.status == DocumentStatus.ACTIVE.value,
            # A failed version would fail again; it needs a new file or a Reprocess.
            DocumentVersion.processing_status == ProcessingStatus.READY.value,
            or_(
                DocumentVersion.embedding_model.is_(None),
                DocumentVersion.embedding_model != model_id,
            ),
        )
        .order_by(DocumentVersion.uploaded_at)
    )
    return list(rows)


async def main() -> int:
    settings = get_settings()
    if settings.embedding_model_id is None:
        print("EMBEDDING_MODEL is not set: there is nothing to embed with.", file=sys.stderr)
        return 1
    queue = create_queue(settings)
    if queue is None:
        print("CELERY_BROKER_URL is not set: the worker cannot be reached.", file=sys.stderr)
        return 1
    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            versions = await versions_to_embed(session, settings.embedding_model_id)
            for version_id in versions:
                await mark_queued(session, version_id)
                await start_processing(session, queue, version_id, now=datetime.now(UTC))
            tickets = await tickets_to_embed(session, settings.embedding_model_id)
            for ticket_id in tickets:
                await index_later(queue, ticket_id)
    finally:
        await engine.dispose()
    print(
        f"Queued {len(versions)} document(s) and {len(tickets)} resolved ticket(s)"
        f" for {settings.embedding_model_id}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
