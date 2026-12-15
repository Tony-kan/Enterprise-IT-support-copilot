"""Ranking metrics for retrieval evaluation (PROJECT_OVERVIEW.md §15).

Relevance is binary and judged per document: search returns passages, and the
first passage of each document places that document in the ranking.
"""

import math
from collections.abc import Collection, Iterable, Sequence


def documents_in_order(document_keys: Iterable[str]) -> list[str]:
    """Each document once, where its first passage ranked."""
    return list(dict.fromkeys(document_keys))


def recall_at(ranked: Sequence[str], relevant: Collection[str], k: int) -> float:
    """Share of the relevant documents found in the top k."""
    return len(set(ranked[:k]) & set(relevant)) / len(relevant)


def precision_at(ranked: Sequence[str], relevant: Collection[str], k: int) -> float:
    """Share of the top k that is relevant. With one relevant document, at most 1/k."""
    return len(set(ranked[:k]) & set(relevant)) / k


def reciprocal_rank(ranked: Sequence[str], relevant: Collection[str]) -> float:
    """1 / the place of the first relevant document, or 0 if none was found."""
    for place, key in enumerate(ranked, start=1):
        if key in relevant:
            return 1.0 / place
    return 0.0


def ndcg_at(ranked: Sequence[str], relevant: Collection[str], k: int) -> float:
    """Discounted gain of the top k, against the best possible ordering."""
    gain = sum(
        1.0 / math.log2(place + 1) for place, key in enumerate(ranked[:k], 1) if key in relevant
    )
    ideal = sum(1.0 / math.log2(place + 1) for place in range(1, min(len(relevant), k) + 1))
    return gain / ideal
