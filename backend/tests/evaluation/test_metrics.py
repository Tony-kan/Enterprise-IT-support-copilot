import math

import pytest

from evaluation.retrieval.metrics import (
    documents_in_order,
    ndcg_at,
    precision_at,
    recall_at,
    reciprocal_rank,
)


def test_a_document_ranks_where_its_first_passage_did() -> None:
    assert documents_in_order(["a", "b", "a", "c", "b"]) == ["a", "b", "c"]


def test_recall_and_precision_count_only_the_top_k() -> None:
    ranked = ["x", "a", "y", "b"]

    assert recall_at(ranked, {"a", "b"}, 2) == 0.5
    assert recall_at(ranked, {"a", "b"}, 4) == 1.0
    assert precision_at(ranked, {"a", "b"}, 2) == 0.5
    assert precision_at(ranked, {"a"}, 5) == 0.2


def test_reciprocal_rank_is_the_first_relevant_place() -> None:
    assert reciprocal_rank(["x", "y", "a"], {"a"}) == pytest.approx(1 / 3)
    assert reciprocal_rank(["x"], {"a"}) == 0.0


def test_ndcg_rewards_relevant_documents_placed_early() -> None:
    assert ndcg_at(["a", "b"], {"a", "b"}, 5) == 1.0
    assert ndcg_at(["x", "a"], {"a"}, 5) == pytest.approx(1 / math.log2(3))
    assert ndcg_at(["x", "y", "a"], {"a"}, 2) == 0.0
