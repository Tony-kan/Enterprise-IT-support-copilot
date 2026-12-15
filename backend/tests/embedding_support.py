"""Embedders for tests: deterministic, offline, and able to fail on demand."""

import re

from app.core.embeddings import EmbeddingError

# Each topic is one dimension. Words of a topic land on the same dimension, so
# "working from home" and "GlobalConnect" are close in meaning while sharing
# no word: what search by meaning adds over keywords.
TOPICS = (
    {"vpn", "globalconnect", "securelink", "remote", "home", "tunnel"},
    {"printer", "printers", "label", "labels", "jam", "tray", "print"},
    {"password", "passwords", "locked", "reset", "account", "mfa"},
    {"payroll", "invoice", "invoices", "ledger", "reporting", "share", "finance"},
    {"router", "wifi", "network", "switch"},
)


class TopicEmbedder:
    """Vectors counting topic words, plus a constant so none is all zeros."""

    def __init__(
        self, model_id: str = "test-embedding", min_similarity: float | None = 0.5
    ) -> None:
        self.model_id = model_id
        self.min_similarity = min_similarity
        self.passages: list[str] = []
        self.queries: list[str] = []

    @staticmethod
    def vector(text: str) -> list[float]:
        words = re.findall(r"[a-z]+", text.lower())
        return [float(sum(word in topic for word in words)) for topic in TOPICS] + [0.1]

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        self.passages.extend(texts)
        return [self.vector(text) for text in texts]

    async def embed_query(self, text: str) -> list[float]:
        self.queries.append(text)
        return self.vector(text)


class DownEmbedder:
    """A provider that cannot be reached."""

    model_id: str = "test-embedding"
    min_similarity: float | None = None

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        raise EmbeddingError("The embedding provider could not be reached.", transient=True)

    async def embed_query(self, text: str) -> list[float]:
        raise EmbeddingError("The embedding provider could not be reached.", transient=True)
