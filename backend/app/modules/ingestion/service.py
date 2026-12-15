"""Processing a document version for search (PROJECT_OVERVIEW.md §7.3).

queued -> processing -> ready, or failed with a reason the administrator can
act on. The steps: read the stored file, extract its text and structure,
split it into passages, embed them for search by meaning, and store them.
Passages of an earlier attempt at the same version are replaced, so
reprocessing is safe to repeat.

Embedding is not required for a version to be ready: if the model is not
configured or cannot be reached, the passages are stored without vectors and
found by keyword only, and the version records why (docs/adr/0015).
"""

import logging
import uuid
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import NOT_CONFIGURED, Embedder, EmbeddingError
from app.core.storage import ObjectStore, StorageUnavailableError
from app.modules.ingestion.chunking import Chunk, chunk
from app.modules.ingestion.extract import ExtractionError, extract
from app.modules.ingestion.models import DocumentChunk
from app.modules.knowledge.models import DocumentVersion, ProcessingStatus

logger = logging.getLogger(__name__)

UNEXPECTED_FAILURE = (
    "Processing failed unexpectedly. Use Reprocess to try again; if it fails again, tell IT."
)
EMBEDDING_FAILURE = "Embedding failed unexpectedly."


def embedding_text(piece: Chunk) -> str:
    """What is embedded for a passage: its heading gives the text its context."""
    return f"{piece.heading}\n\n{piece.text}" if piece.heading else piece.text


async def _embed(
    embedder: Embedder | None, chunks: list[Chunk]
) -> tuple[list[list[float]] | None, str | None]:
    """The passages' vectors, or None and the reason there are none."""
    if embedder is None:
        return None, NOT_CONFIGURED
    try:
        return await embedder.embed_passages([embedding_text(piece) for piece in chunks]), None
    except EmbeddingError as exc:
        return None, str(exc)
    except Exception:
        logger.exception("Unexpected failure embedding passages")
        return None, EMBEDDING_FAILURE


async def _version(session: AsyncSession, version_id: uuid.UUID) -> DocumentVersion | None:
    return await session.scalar(
        select(DocumentVersion).where(DocumentVersion.id == version_id).with_for_update()
    )


async def mark_failed(
    session: AsyncSession, version_id: uuid.UUID, reason: str, *, now: datetime
) -> None:
    version = await _version(session, version_id)
    if version is None:
        return
    version.processing_status = ProcessingStatus.FAILED.value
    version.processing_error = reason
    version.processed_at = now
    await session.commit()


async def mark_queued(session: AsyncSession, version_id: uuid.UUID) -> None:
    version = await _version(session, version_id)
    if version is None:
        return
    version.processing_status = ProcessingStatus.QUEUED.value
    version.processing_error = None
    await session.commit()


async def process_version(
    session: AsyncSession,
    store: ObjectStore,
    embedder: Embedder | None,
    version_id: uuid.UUID,
    *,
    now: datetime,
) -> ProcessingStatus | None:
    """Process one version. Returns its final status, or None if it no longer exists.

    Raises StorageUnavailableError when the file cannot be read, so the caller
    can retry later; the version is left queued.
    """
    version = await _version(session, version_id)
    if version is None:
        return None
    version.processing_status = ProcessingStatus.PROCESSING.value
    version.processing_error = None
    storage_key, filename = version.storage_key, version.filename
    document_id, number = version.document_id, version.number
    await session.commit()

    try:
        stored = await store.get(storage_key)
    except StorageUnavailableError:
        await mark_queued(session, version_id)
        raise
    try:
        chunks = chunk(extract(filename, stored.data))
    except ExtractionError as exc:
        await mark_failed(session, version_id, str(exc), now=now)
        return ProcessingStatus.FAILED
    except Exception:
        logger.exception("Unexpected failure extracting %s", version_id)
        await mark_failed(session, version_id, UNEXPECTED_FAILURE, now=now)
        return ProcessingStatus.FAILED

    # Outside any transaction: the model may take a while.
    vectors, embedding_error = await _embed(embedder, chunks)
    model_id = embedder.model_id if embedder is not None and vectors is not None else None

    version = await _version(session, version_id)
    if version is None:
        return None
    await session.execute(
        delete(DocumentChunk).where(
            DocumentChunk.document_id == document_id, DocumentChunk.version_number == number
        )
    )
    session.add_all(
        DocumentChunk(
            document_id=document_id,
            version_number=number,
            position=position,
            text=piece.text,
            heading=piece.heading,
            page=piece.page,
            embedding=vectors[position] if vectors is not None else None,
            embedding_model=model_id,
        )
        for position, piece in enumerate(chunks)
    )
    version.processing_status = ProcessingStatus.READY.value
    version.processing_error = None
    version.processed_at = now
    version.chunk_count = len(chunks)
    version.embedding_model = model_id
    version.embedding_error = embedding_error
    await session.commit()
    logger.info(
        "Processed %s: %d passages, %s",
        version_id,
        len(chunks),
        "embedded" if model_id else f"keyword only ({embedding_error})",
    )
    return ProcessingStatus.READY
