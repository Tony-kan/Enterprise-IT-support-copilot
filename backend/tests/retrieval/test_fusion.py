import uuid

from app.modules.retrieval.service import RRF_K, Candidate, best_per_document, fuse


def candidates(document: uuid.UUID, count: int) -> list[Candidate]:
    return [Candidate(uuid.uuid4(), document) for _ in range(count)]


def test_agreement_beats_a_single_first_place() -> None:
    doc = uuid.uuid4()
    first_by_keyword, both, first_by_meaning = candidates(doc, 3)

    fused = fuse([[first_by_keyword, both], [first_by_meaning, both]])

    assert fused[0] == (both, 2 / (RRF_K + 2))
    assert {c for c, _ in fused[1:]} == {first_by_keyword, first_by_meaning}


def test_one_ranking_keeps_its_order() -> None:
    ranking = candidates(uuid.uuid4(), 4)

    assert [c for c, _ in fuse([ranking])] == ranking


def test_no_rankings_fuse_to_nothing() -> None:
    assert fuse([]) == []
    assert fuse([[], []]) == []


def test_each_document_contributes_at_most_its_share() -> None:
    a, b = uuid.uuid4(), uuid.uuid4()
    fused = fuse([candidates(a, 4) + candidates(b, 2)])

    chosen = best_per_document(fused, per_document=2, limit=10)

    assert [c.document_id for c, _ in chosen] == [a, a, b, b]
    assert len(best_per_document(fused, per_document=2, limit=3)) == 3
