"""Text embeddings through any OpenAI-compatible endpoint (docs/adr/0015).

Gemini, OpenAI and local servers all expose `/embeddings` in the OpenAI shape,
so one LangChain client covers them; only settings differ. Provider errors
become `EmbeddingError`, whose message is safe to show an administrator: it
never carries the provider's response, which can echo the request.
"""

import asyncio
from collections.abc import Awaitable
from typing import Protocol, TypeVar

import openai
from langchain_core.embeddings import Embeddings
from langchain_openai import OpenAIEmbeddings
from pydantic import SecretStr

from app.core.config import Settings

T = TypeVar("T")

NOT_CONFIGURED = "Search by meaning is not set up on this server (EMBEDDING_MODEL is not set)."


class EmbeddingError(RuntimeError):
    """`str(error)` is safe to show. `transient` says whether trying later may help."""

    def __init__(self, message: str, *, transient: bool) -> None:
        super().__init__(message)
        self.transient = transient


class Embedder(Protocol):
    # The model and vector size, stored with each vector (Settings.embedding_model_id).
    model_id: str
    # Least cosine similarity for a passage to match a query by meaning, or None.
    min_similarity: float | None

    async def embed_passages(self, texts: list[str]) -> list[list[float]]: ...

    async def embed_query(self, text: str) -> list[float]: ...


class ProviderEmbedder:
    def __init__(self, settings: Settings, embeddings: Embeddings | None = None) -> None:
        model_id = settings.embedding_model_id
        if model_id is None or settings.embedding_model is None:
            raise ValueError("EMBEDDING_MODEL is not set")
        self.model_id = model_id
        self.min_similarity = settings.embedding_min_similarity
        self._query_prefix = settings.embedding_query_prefix
        self._query_timeout = settings.embedding_query_timeout_seconds
        api_key = settings.effective_embedding_api_key
        self._embeddings = embeddings or OpenAIEmbeddings(
            model=settings.embedding_model,
            # A local server may need no key; the client insists on one.
            openai_api_key=api_key or SecretStr("not-needed"),
            openai_api_base=settings.effective_embedding_base_url,
            dimensions=settings.embedding_dimensions,
            # Send text, not token ids: only OpenAI's own endpoint accepts ids.
            check_embedding_ctx_length=False,
            chunk_size=100,  # passages per request, within Gemini's batch limit
            max_retries=2,
            request_timeout=60,
        )

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = await self._call(self._embeddings.aembed_documents(texts))
        _check(vectors, expected=len(texts))
        return vectors

    async def embed_query(self, text: str) -> list[float]:
        call = self._embeddings.aembed_query(self._query_prefix + text)
        try:
            vector = await self._call(asyncio.wait_for(call, self._query_timeout))
        except TimeoutError as exc:
            raise EmbeddingError("The embedding provider took too long.", transient=True) from exc
        _check([vector], expected=1)
        return vector

    @staticmethod
    async def _call(call: Awaitable[T]) -> T:
        try:
            return await call
        except openai.AuthenticationError as exc:
            raise EmbeddingError(
                "The embedding provider rejected the API key.", transient=False
            ) from exc
        except openai.PermissionDeniedError as exc:
            raise EmbeddingError(
                "The embedding provider refused access to the model.", transient=False
            ) from exc
        except openai.RateLimitError as exc:
            raise EmbeddingError(
                "The embedding provider is limiting requests. Try again later.", transient=True
            ) from exc
        except (openai.BadRequestError, openai.NotFoundError) as exc:
            raise EmbeddingError(
                # Gemini answers a bad API key with 400, not 401.
                "The embedding provider rejected the request (check EMBEDDING_MODEL and the"
                " API key).",
                transient=False,
            ) from exc
        except openai.APIError as exc:
            # Connection failures, timeouts and server errors.
            raise EmbeddingError(
                "The embedding provider could not be reached.", transient=True
            ) from exc


def _check(vectors: list[list[float]], *, expected: int) -> None:
    sizes = {len(vector) for vector in vectors}
    if len(vectors) != expected or 0 in sizes or len(sizes) != 1:
        raise EmbeddingError("The embedding model returned unusable vectors.", transient=False)


def create_embedder(settings: Settings) -> Embedder | None:
    """The configured embedder, or None when search by meaning is switched off."""
    return ProviderEmbedder(settings) if settings.embedding_model else None
