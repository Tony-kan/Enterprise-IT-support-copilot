"""Search over the knowledge library (PROJECT_OVERVIEW.md §7.4, roadmap steps 4 and 5).

Search returns passages only from documents the caller may read: the same rule
as downloads (knowledge/permissions.py), applied inside every query, so a
restricted passage is never selected, let alone returned (ADR 0003). The rule
has no administrator exception: search answers "what may I read", the way
answers will be built later.

Two rankings are combined (docs/adr/0015):

- keyword: PostgreSQL full-text search, any of the query's words, so a
  passage matching more of them ranks higher without one missing word
  excluding it;
- meaning: cosine distance between the query's embedding and each passage's,
  among passages embedded with the configured model.

Each yields its best candidates; reciprocal rank fusion merges them, so a
passage both find rises to the top and neither ranking's scores need to be
comparable. If the query cannot be embedded, search is keyword-only and says
so. Only the current, processed version of an active document is searched.

Highlights are marked with control characters, not HTML, so document text is
never interpreted as markup by a client.
"""

import logging
import math
import uuid
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import date
from enum import StrEnum
from typing import Any, Literal, TypeVar

from sqlalchemy import Float, Select, Text, and_, cast, func, select
from sqlalchemy.dialects.postgresql import ARRAY, REGCONFIG, TSQUERY
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder, EmbeddingError
from app.modules.identity.service import CurrentUser
from app.modules.ingestion.models import SEARCH_CONFIG, DocumentChunk
from app.modules.knowledge.models import Document, DocumentVersion, ProcessingStatus
from app.modules.knowledge.permissions import readable_by

logger = logging.getLogger(__name__)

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
# Share of a query's words a passage must contain to be found by keyword.
# Any one word is too loose: "how do I order new business cards" would find
# every passage with "new" (docs/evaluation.md).
KEYWORD_MIN_SHARE = 0.5
# Candidates each ranking contributes before fusion.
CANDIDATES = 50
# Reciprocal rank fusion constant: the usual 60 damps the difference between
# neighbouring ranks, so agreement between rankings matters more than position.
RRF_K = 60

AnySelect = TypeVar("AnySelect", bound=Select[*tuple[Any, ...]])

Ranking = Literal["keyword", "meaning"]
BOTH: tuple[Ranking, ...] = ("keyword", "meaning")


class Semantic(StrEnum):
    """Whether search by meaning took part in a search."""

    USED = "used"
    NOT_CONFIGURED = "not_configured"  # no embedding model on this server
    UNAVAILABLE = "unavailable"  # the model could not embed the query just now


@dataclass(frozen=True)
class SearchHit:
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    snippet: str
    score: float
    next_review_on: date | None


@dataclass(frozen=True)
class SearchOutcome:
    hits: list[SearchHit]
    semantic: Semantic


@dataclass(frozen=True)
class Candidate:
    chunk_id: uuid.UUID
    document_id: uuid.UUID


def _config() -> Any:
    return cast(SEARCH_CONFIG, REGCONFIG)


def any_word_query(query: str) -> Any:
    """A tsquery matching passages with any of the query's words.

    plainto_tsquery joins the words with & (all of them); turning that into |
    lets ranking reward passages that match more words instead of dropping
    those that miss one.
    """
    all_words = cast(func.plainto_tsquery(_config(), query), Text)
    # Cast, not to_tsquery(): the words are already normalised, and must not
    # be stemmed a second time.
    return cast(func.replace(all_words, "&", "|"), TSQUERY)


def _searchable(statement: AnySelect, viewer: CurrentUser) -> AnySelect:
    """Passages of the current, processed version of documents the viewer may read."""
    return (
        statement.join(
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
        .where(readable_by(viewer))
    )


async def keyword_candidates(
    session: AsyncSession, viewer: CurrentUser, query: str, *, limit: int = CANDIDATES
) -> list[Candidate]:
    # The query's distinct words, normalised as the index normalises them.
    words: list[str] = list(
        await session.scalar(select(func.tsvector_to_array(func.to_tsvector(_config(), query))))
        or []
    )
    if not words:
        return []
    terms = any_word_query(query)
    vector = DocumentChunk.search_vector
    # How many of the query's words the passage contains: its words, less
    # those left once the query's are deleted.
    matched = func.length(vector) - func.length(func.ts_delete(vector, cast(words, ARRAY(Text))))
    rank = func.ts_rank_cd(vector, terms)
    rows = await session.execute(
        _searchable(select(DocumentChunk.id, DocumentChunk.document_id), viewer)
        .where(vector.op("@@")(terms), matched >= math.ceil(len(words) * KEYWORD_MIN_SHARE))
        .order_by(rank.desc(), DocumentChunk.id)
        .limit(limit)
    )
    return [Candidate(row.id, row.document_id) for row in rows]


async def meaning_candidates(
    session: AsyncSession,
    viewer: CurrentUser,
    vector: list[float],
    model_id: str,
    *,
    min_similarity: float | None = None,
    limit: int = CANDIDATES,
) -> list[Candidate]:
    # Cosine distance (<=>), 1 - similarity. Exact: every embedded passage the
    # viewer may read is compared, fast enough for a library of this size
    # (ADR 0015).
    distance = DocumentChunk.embedding.op("<=>", return_type=Float)(vector)
    statement = _searchable(select(DocumentChunk.id, DocumentChunk.document_id), viewer).where(
        DocumentChunk.embedding_model == model_id, DocumentChunk.embedding.is_not(None)
    )
    if min_similarity is not None:
        # Nearest is not the same as relevant: without a floor, any query finds
        # something.
        statement = statement.where(distance <= 1 - min_similarity)
    rows = await session.execute(statement.order_by(distance, DocumentChunk.id).limit(limit))
    return [Candidate(row.id, row.document_id) for row in rows]


def fuse(
    rankings: Sequence[Sequence[Candidate]], *, k: int = RRF_K
) -> list[tuple[Candidate, float]]:
    """Reciprocal rank fusion: each ranking adds 1 / (k + rank) to a candidate."""
    scores: dict[Candidate, float] = {}
    for ranking in rankings:
        for place, candidate in enumerate(ranking, start=1):
            scores[candidate] = scores.get(candidate, 0.0) + 1.0 / (k + place)
    return sorted(scores.items(), key=lambda item: (-item[1], str(item[0].chunk_id)))


def best_per_document(
    fused: Sequence[tuple[Candidate, float]], *, per_document: int, limit: int
) -> list[tuple[Candidate, float]]:
    chosen: list[tuple[Candidate, float]] = []
    taken: dict[uuid.UUID, int] = {}
    for candidate, score in fused:
        if taken.get(candidate.document_id, 0) >= per_document:
            continue
        taken[candidate.document_id] = taken.get(candidate.document_id, 0) + 1
        chosen.append((candidate, score))
        if len(chosen) == limit:
            break
    return chosen


async def _hits(
    session: AsyncSession,
    viewer: CurrentUser,
    query: str,
    chosen: Sequence[tuple[Candidate, float]],
) -> list[SearchHit]:
    if not chosen:
        return []
    terms = any_word_query(query)
    snippet = func.ts_headline(_config(), DocumentChunk.text, terms, HEADLINE_OPTIONS)
    heading = func.ts_headline(_config(), DocumentChunk.heading, terms, HEADING_OPTIONS)
    # The permission rule again: a passage chosen a moment ago may have become
    # unreadable since, and this query is what returns text.
    rows = await session.execute(
        _searchable(
            select(
                DocumentChunk.id,
                DocumentChunk.document_id,
                DocumentChunk.version_number,
                DocumentChunk.page,
                Document.title,
                Document.next_review_on,
                heading.label("heading"),
                snippet.label("snippet"),
            ),
            viewer,
        ).where(DocumentChunk.id.in_([candidate.chunk_id for candidate, _ in chosen]))
    )
    by_id = {row.id: row for row in rows}
    hits = []
    for candidate, score in chosen:
        row = by_id.get(candidate.chunk_id)
        if row is None:
            continue
        hits.append(
            SearchHit(
                document_id=row.document_id,
                title=row.title,
                version=row.version_number,
                heading=row.heading,
                page=row.page,
                snippet=row.snippet,
                score=score,
                next_review_on=row.next_review_on,
            )
        )
    return hits


async def _choose(
    session: AsyncSession,
    viewer: CurrentUser,
    query: str,
    *,
    limit: int,
    embedder: Embedder | None,
    rankings: Collection[Ranking],
) -> tuple[list[tuple[Candidate, float]], Semantic]:
    """Rank, fuse and pick the best passages; say whether meaning took part."""
    lists: list[list[Candidate]] = []
    if "keyword" in rankings:
        lists.append(await keyword_candidates(session, viewer, query))

    semantic = Semantic.NOT_CONFIGURED
    if "meaning" in rankings and embedder is not None:
        try:
            vector = await embedder.embed_query(query)
        except EmbeddingError as exc:
            logger.warning("Search fell back to keywords: %s", exc)
            semantic = Semantic.UNAVAILABLE
        else:
            semantic = Semantic.USED
            lists.append(
                await meaning_candidates(
                    session,
                    viewer,
                    vector,
                    embedder.model_id,
                    min_similarity=embedder.min_similarity,
                )
            )

    chosen = best_per_document(fuse(lists), per_document=PASSAGES_PER_DOCUMENT, limit=limit)
    return chosen, semantic


async def search(
    session: AsyncSession,
    viewer: CurrentUser,
    query: str,
    *,
    limit: int,
    embedder: Embedder | None,
    rankings: Collection[Ranking] = BOTH,
) -> SearchOutcome:
    """The best passages for `query` among those `viewer` may read, as snippets.

    `rankings` exists for evaluation, to measure each ranking on its own.
    """
    chosen, semantic = await _choose(
        session, viewer, query, limit=limit, embedder=embedder, rankings=rankings
    )
    return SearchOutcome(hits=await _hits(session, viewer, query, chosen), semantic=semantic)


# ---- Whole passages, for answers (roadmap step 6) -----------------------------------


@dataclass(frozen=True)
class Passage:
    """A passage in full, with what an answer needs to cite and date it."""

    chunk_id: uuid.UUID
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    text: str
    last_reviewed_on: date | None
    next_review_on: date | None


@dataclass(frozen=True)
class PassageOutcome:
    passages: list[Passage]
    semantic: Semantic


async def passages_by_id(
    session: AsyncSession, viewer: CurrentUser, chunk_ids: Sequence[uuid.UUID]
) -> list[Passage]:
    """These passages, in this order, leaving out any the viewer may not read now.

    The permission rule is applied again on every read: a passage cited
    yesterday may be restricted or archived today.
    """
    if not chunk_ids:
        return []
    rows = await session.execute(
        _searchable(
            select(
                DocumentChunk.id,
                DocumentChunk.document_id,
                DocumentChunk.version_number,
                DocumentChunk.heading,
                DocumentChunk.page,
                DocumentChunk.text,
                Document.title,
                Document.last_reviewed_on,
                Document.next_review_on,
            ),
            viewer,
        ).where(DocumentChunk.id.in_(chunk_ids))
    )
    by_id = {
        row.id: Passage(
            chunk_id=row.id,
            document_id=row.document_id,
            title=row.title,
            version=row.version_number,
            heading=row.heading,
            page=row.page,
            text=row.text,
            last_reviewed_on=row.last_reviewed_on,
            next_review_on=row.next_review_on,
        )
        for row in rows
    }
    return [by_id[chunk_id] for chunk_id in chunk_ids if chunk_id in by_id]


async def find_passages(
    session: AsyncSession,
    viewer: CurrentUser,
    query: str,
    *,
    limit: int,
    embedder: Embedder | None,
) -> PassageOutcome:
    """The best whole passages for `query` among those `viewer` may read."""
    chosen, semantic = await _choose(
        session, viewer, query, limit=limit, embedder=embedder, rankings=BOTH
    )
    passages = await passages_by_id(session, viewer, [c.chunk_id for c, _ in chosen])
    return PassageOutcome(passages=passages, semantic=semantic)
