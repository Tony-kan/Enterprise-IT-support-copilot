"""The embeddings adapter: provider errors become safe, classified errors."""

import asyncio

import httpx2 as httpx
import openai
import pytest
from langchain_core.embeddings import Embeddings

from app.core.embeddings import EmbeddingError, ProviderEmbedder, create_embedder
from tests.conftest import make_settings

REQUEST = httpx.Request("POST", "https://models.example/v1/embeddings")


def status_error(cls: type[openai.APIStatusError], status: int) -> openai.APIStatusError:
    # The body echoes what was sent: it must never reach the message.
    response = httpx.Response(status, request=REQUEST, json={"error": "secret passage text"})
    return cls("secret passage text", response=response, body=None)


class FakeEmbeddings(Embeddings):
    def __init__(self, vectors: list[list[float]] | None = None, error: Exception | None = None):
        self.vectors = vectors or [[1.0, 0.0]]
        self.error = error
        self.seen: list[str] = []
        self.delay = 0.0

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        raise NotImplementedError

    def embed_query(self, text: str) -> list[float]:
        raise NotImplementedError

    async def aembed_documents(self, texts: list[str]) -> list[list[float]]:
        self.seen.extend(texts)
        if self.error:
            raise self.error
        return self.vectors[: len(texts)]

    async def aembed_query(self, text: str) -> list[float]:
        self.seen.append(text)
        await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return self.vectors[0]


def embedder(fake: FakeEmbeddings, **settings: object) -> ProviderEmbedder:
    values: dict[str, object] = {"embedding_model": "test-model", **settings}
    return ProviderEmbedder(make_settings(**values), fake)


def test_no_model_means_no_embedder() -> None:
    assert create_embedder(make_settings()) is None
    assert create_embedder(make_settings(embedding_model="  ")) is None


def test_queries_carry_the_configured_prefix_and_passages_do_not() -> None:
    fake = FakeEmbeddings([[1.0, 0.0], [0.0, 1.0]])
    model = embedder(fake, embedding_query_prefix="task: search result | query: ")

    asyncio.run(model.embed_query("vpn"))
    asyncio.run(model.embed_passages(["a", "b"]))

    assert fake.seen == ["task: search result | query: vpn", "a", "b"]


def test_the_model_id_names_the_vector_size_when_one_is_asked_for() -> None:
    assert embedder(FakeEmbeddings()).model_id == "test-model"
    assert embedder(FakeEmbeddings(), embedding_dimensions=768).model_id == "test-model@768"


@pytest.mark.parametrize(
    ("error", "transient"),
    [
        (status_error(openai.AuthenticationError, 401), False),
        (status_error(openai.PermissionDeniedError, 403), False),
        (status_error(openai.BadRequestError, 400), False),
        (status_error(openai.NotFoundError, 404), False),
        (status_error(openai.RateLimitError, 429), True),
        (status_error(openai.InternalServerError, 500), True),
        (openai.APIConnectionError(request=REQUEST), True),
    ],
)
def test_provider_errors_are_classified_and_never_echoed(error: Exception, transient: bool) -> None:
    model = embedder(FakeEmbeddings(error=error))

    with pytest.raises(EmbeddingError) as raised:
        asyncio.run(model.embed_passages(["text"]))

    assert raised.value.transient is transient
    assert "secret" not in str(raised.value)


def test_a_slow_query_gives_up_as_transient() -> None:
    fake = FakeEmbeddings()
    fake.delay = 1.0
    model = embedder(fake, embedding_query_timeout_seconds=0.01)

    with pytest.raises(EmbeddingError, match="too long") as raised:
        asyncio.run(model.embed_query("vpn"))
    assert raised.value.transient


@pytest.mark.parametrize(
    "vectors",
    [
        [[1.0, 0.0]],  # one vector for two passages
        [[1.0, 0.0], [1.0]],  # sizes differ
        [[], []],  # empty
    ],
)
def test_unusable_vectors_are_refused(vectors: list[list[float]]) -> None:
    model = embedder(FakeEmbeddings(vectors))

    with pytest.raises(EmbeddingError, match="unusable") as raised:
        asyncio.run(model.embed_passages(["a", "b"]))
    assert not raised.value.transient


def test_no_passages_need_no_call() -> None:
    fake = FakeEmbeddings(error=RuntimeError("should not be called"))

    assert asyncio.run(embedder(fake).embed_passages([])) == []
