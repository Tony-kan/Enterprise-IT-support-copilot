from evaluation.retrieval.__main__ import production_summary, recorded_metrics


def summary(label: str, floor: float | None, mrr: float) -> dict[str, object]:
    return {
        "label": label,
        "floor": floor,
        "answerable": 28,
        "recall@5": 0.9,
        "precision@5": 0.2,
        "mrr": mrr,
        "ndcg@5": 0.85,
        "by_kind": {},
        "empty_when_nothing_to_find": 0.75,
        "leaked": 0,
    }


def test_the_recorded_run_is_hybrid_search_at_the_configured_floor() -> None:
    runs = [
        summary("keyword", None, 0.5),
        summary("meaning", 0.55, 0.6),
        summary("hybrid", 0.55, 0.7),
        summary("hybrid", 0.6, 0.8),
    ]

    assert production_summary(runs, 0.55)["mrr"] == 0.7
    assert production_summary(runs, 0.6)["mrr"] == 0.8


def test_recorded_metrics_drop_the_cut_off_from_their_names() -> None:
    assert recorded_metrics(summary("hybrid", 0.55, 0.7), 5) == {
        "floor": 0.55,
        "answerable": 28,
        "recall": 0.9,
        "precision": 0.2,
        "mrr": 0.7,
        "ndcg": 0.85,
        "empty_when_nothing_to_find": 0.75,
        "leaked": 0,
    }
