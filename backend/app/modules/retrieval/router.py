import uuid
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel

from app.core.embeddings import Embedder
from app.core.errors import Problem
from app.db.session import SessionDep
from app.modules.identity.dependencies import require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.retrieval import service

router = APIRouter(prefix="/retrieval", tags=["retrieval"])

# Anyone holding a product role may search; what they find is their own to read.
Reader = Annotated[CurrentUser, Depends(require_any_role(*Role))]


def query_embedder(request: Request) -> Embedder | None:
    embedder: Embedder | None = request.app.state.embedder
    return embedder


EmbedderDep = Annotated[Embedder | None, Depends(query_embedder)]


class SearchResult(BaseModel):
    document_id: uuid.UUID
    title: str
    version: int
    # `heading` and `snippet` wrap matches in \u0002 … \u0003. Render them as
    # text, highlighting between the markers; never as markup.
    heading: str | None
    page: int | None
    snippet: str
    # Reciprocal-rank-fusion score: higher is better; comparable only within
    # one response.
    score: float
    # The document is past its review date: it may be out of date (§18.7).
    review_due: bool


class SearchResponse(BaseModel):
    query: str
    # Whether search by meaning took part: `used`; `not_configured` on a
    # server without an embedding model; `unavailable` when the model could
    # not be reached just now. Otherwise the results come from keywords only.
    semantic: service.Semantic
    results: list[SearchResult]


@router.get(
    "/search",
    responses={
        401: {"model": Problem, "description": "No valid access token"},
        403: {"model": Problem, "description": "The caller holds no product role"},
    },
)
async def search(
    user: Reader,
    session: SessionDep,
    embedder: EmbedderDep,
    q: Annotated[str, Query(min_length=2, max_length=200, description="Words to look for")],
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> SearchResponse:
    """Search the documents the caller may read, by keyword and by meaning, best first."""
    today: date = datetime.now(UTC).date()
    outcome = await service.search(session, user, q.strip(), limit=limit, embedder=embedder)
    return SearchResponse(
        query=q,
        semantic=outcome.semantic,
        results=[
            SearchResult(
                document_id=hit.document_id,
                title=hit.title,
                version=hit.version,
                heading=hit.heading,
                page=hit.page,
                snippet=hit.snippet,
                score=hit.score,
                review_due=hit.next_review_on is not None and hit.next_review_on <= today,
            )
            for hit in outcome.hits
        ],
    )
