"""Keyword search over the knowledge library (PROJECT_OVERVIEW.md §7.4, roadmap step 4).

Search returns passages only from documents the caller may read: the same rule
as downloads (knowledge/permissions.py), applied inside the query, so a
restricted passage is never selected, let alone returned (ADR 0003). The rule
has no administrator exception: search answers "what may I read", the way
answers will be built later.

Only the current, processed version of an active document is searched.
Highlights are marked with control characters, not HTML, so document text is
never interpreted as markup by a client.
"""

import uuid
from dataclasses import dataclass
from datetime import date

from sqlalchemy import Integer, and_, cast, func, literal_column, select
from sqlalchemy.dialects.postgresql import REGCONFIG
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.service import CurrentUser
from app.modules.ingestion.models import SEARCH_CONFIG, DocumentChunk
from app.modules.knowledge.models import Document, DocumentVersion, ProcessingStatus
from app.modules.knowledge.permissions import readable_by

# Start and end of a highlighted match in a snippet.
HIGHLIGHT_START = "\u0002"
HIGHLIGHT_END = "\u0003"
HEADLINE_OPTIONS = (
    f"StartSel={HIGHLIGHT_START}, StopSel={HIGHLIGHT_END}, MaxWords=40, MinWords=15,"
    ' MaxFragments=2, FragmentDelimiter=" … "'
)
# A heading is short: mark every match in it.
HEADING_OPTIONS = f"StartSel={HIGHLIGHT_START}, StopSel={HIGHLIGHT_END}, HighlightAll=true"
PASSAGES_PER_DOCUMENT = 2


@dataclass(frozen=True)
class SearchHit:
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    snippet: str
    rank: float
    next_review_on: date | None


async def search(
    session: AsyncSession, viewer: CurrentUser, query: str, *, limit: int
) -> list[SearchHit]:
    config = cast(SEARCH_CONFIG, REGCONFIG)
    terms = func.websearch_to_tsquery(config, query)
    rank = func.ts_rank_cd(DocumentChunk.search_vector, terms).label("rank")
    ranked = (
        select(
            DocumentChunk.id.label("chunk_id"),
            DocumentChunk.document_id,
            DocumentChunk.version_number,
            DocumentChunk.heading,
            DocumentChunk.page,
            DocumentChunk.text,
            Document.title,
            Document.next_review_on,
            rank,
            func.row_number()
            .over(partition_by=DocumentChunk.document_id, order_by=rank.desc())
            .label("place"),
        )
        .join(
            Document,
            and_(
                Document.id == DocumentChunk.document_id,
                Document.current_version == DocumentChunk.version_number,
            ),
        )
        .join(
            DocumentVersion,
            and_(
                DocumentVersion.document_id == Document.id,
                DocumentVersion.number == Document.current_version,
                DocumentVersion.processing_status == ProcessingStatus.READY.value,
            ),
        )
        .where(DocumentChunk.search_vector.op("@@")(terms), readable_by(viewer))
        .subquery()
    )
    snippet = func.ts_headline(
        config,
        ranked.c.text,
        terms,
        HEADLINE_OPTIONS,
    )
    heading = func.ts_headline(config, ranked.c.heading, terms, HEADING_OPTIONS)
    rows = await session.execute(
        select(
            ranked.c.document_id,
            ranked.c.title,
            ranked.c.version_number,
            heading.label("heading"),
            ranked.c.page,
            snippet.label("snippet"),
            ranked.c.rank,
            ranked.c.next_review_on,
        )
        .where(ranked.c.place <= literal_column(str(PASSAGES_PER_DOCUMENT), Integer))
        .order_by(ranked.c.rank.desc(), ranked.c.chunk_id)
        .limit(limit)
    )
    return [
        SearchHit(
            document_id=row.document_id,
            title=row.title,
            version=row.version_number,
            heading=row.heading,
            page=row.page,
            snippet=row.snippet,
            rank=float(row.rank),
            next_review_on=row.next_review_on,
        )
        for row in rows
    ]
