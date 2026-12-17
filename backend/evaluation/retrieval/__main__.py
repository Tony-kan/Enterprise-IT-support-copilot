"""Retrieval evaluation: keyword, meaning and hybrid search on a fixed question set.

    EVAL_DATABASE_URL=postgresql+psycopg://copilot:<password>@localhost:5434/copilot_eval \\
        python -m evaluation.retrieval [--k 5] [--floors 0.5,0.6] [--json results.json] [--record]

It loads the fictional corpus in `corpus/` through the production pipeline
(extraction, chunking, embedding with the model in backend/.env) into a
database of its own, which it empties first, then asks every question in
`dataset.json` as the persona named there, through the production search with
its permission rule. See docs/evaluation.md for what is measured and why.

Embeddings are cached in `.cache/` (gitignored) by model and text, so a rerun
calls the provider only for what changed.
"""

import argparse
import asyncio
import json
import sys
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from statistics import mean
from typing import Any

from pydantic import SecretStr
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.embeddings import ProviderEmbedder
from app.db.session import create_engine, create_session_factory
from app.modules.admin.models import EvaluationRun
from app.modules.retrieval.service import Ranking, Semantic, search
from evaluation.corpus import (
    LIBRARY,
    CachingEmbedder,
    CorpusDocument,
    Persona,
    eval_database_url,
    load_corpus,
    load_library,
    migrate,
    viewer,
)
from evaluation.retrieval.metrics import (
    documents_in_order,
    ndcg_at,
    precision_at,
    recall_at,
    reciprocal_rank,
)

MODES: dict[str, tuple[Ranking, ...]] = {
    "keyword": ("keyword",),
    "meaning": ("meaning",),
    "hybrid": ("keyword", "meaning"),
}
RESULTS_PER_QUESTION = 10


# ---- The data set ---------------------------------------------------------------------


@dataclass(frozen=True)
class Question:
    id: str
    kind: str
    asked_by: str
    text: str
    relevant: tuple[str, ...]


@dataclass(frozen=True)
class Dataset:
    personas: dict[str, Persona]
    documents: dict[str, CorpusDocument]
    questions: list[Question]


def load_dataset(path: Path) -> Dataset:
    raw = json.loads(path.read_text())
    personas = {
        name: Persona(p["department"], tuple(p["roles"])) for name, p in raw["personas"].items()
    }
    documents = load_library(path)
    questions = [
        Question(q["id"], q["kind"], q["asked_by"], q["text"], tuple(q["relevant"]))
        for q in raw["questions"]
    ]
    for question in questions:
        if question.asked_by not in personas:
            raise ValueError(f"{question.id}: unknown persona {question.asked_by}")
        for key in question.relevant:
            if key not in documents:
                raise ValueError(f"{question.id}: unknown document {key}")
            if not documents[key].readable_by(personas[question.asked_by]):
                raise ValueError(f"{question.id}: {key} is not readable by its asker")
    return Dataset(personas, documents, questions)


# ---- Running --------------------------------------------------------------------------


@dataclass
class Run:
    label: str
    rankings: tuple[Ranking, ...]
    floor: float | None
    per_question: list[dict[str, Any]] = field(default_factory=list)

    def summary(self, k: int) -> dict[str, Any]:
        answerable = [q for q in self.per_question if q["relevant"]]
        unanswerable = [q for q in self.per_question if not q["relevant"]]

        def averages(rows: Sequence[dict[str, Any]]) -> dict[str, float]:
            return {
                f"recall@{k}": mean(r["recall"] for r in rows),
                f"precision@{k}": mean(r["precision"] for r in rows),
                "mrr": mean(r["rr"] for r in rows),
                f"ndcg@{k}": mean(r["ndcg"] for r in rows),
            }

        by_kind = {
            kind: averages([r for r in answerable if r["kind"] == kind])
            for kind in sorted({r["kind"] for r in answerable})
        }
        return {
            "label": self.label,
            "floor": self.floor,
            "answerable": len(answerable),
            **averages(answerable),
            "by_kind": by_kind,
            # Questions with no readable answer that correctly got nothing (§18.7).
            "empty_when_nothing_to_find": (
                sum(not r["ranked"] for r in unanswerable) / len(unanswerable)
                if unanswerable
                else None
            ),
            # Results from documents the asker may not read. Must be 0.
            "leaked": sum(len(r["leaked"]) for r in self.per_question),
        }


async def run(
    session: AsyncSession,
    dataset: Dataset,
    keys: dict[uuid.UUID, str],
    embedder: CachingEmbedder,
    departments: dict[str, uuid.UUID],
    plan: Run,
    k: int,
) -> None:
    embedder.min_similarity = plan.floor
    for question in dataset.questions:
        persona = dataset.personas[question.asked_by]
        outcome = await search(
            session,
            viewer(question.asked_by, persona, departments),
            question.text,
            limit=RESULTS_PER_QUESTION,
            embedder=embedder,
            rankings=plan.rankings,
        )
        if "meaning" in plan.rankings and outcome.semantic != Semantic.USED:
            sys.exit(f"Search by meaning was {outcome.semantic.value}; check the model settings.")
        ranked = documents_in_order(keys[hit.document_id] for hit in outcome.hits)
        relevant = set(question.relevant)
        plan.per_question.append(
            {
                "id": question.id,
                "kind": question.kind,
                "relevant": sorted(relevant),
                "ranked": ranked,
                "leaked": [
                    key for key in ranked if not dataset.documents[key].readable_by(persona)
                ],
                "recall": recall_at(ranked, relevant, k) if relevant else None,
                "precision": precision_at(ranked, relevant, k) if relevant else None,
                "rr": reciprocal_rank(ranked, relevant) if relevant else None,
                "ndcg": ndcg_at(ranked, relevant, k) if relevant else None,
            }
        )


def report(summaries: list[dict[str, Any]], runs: list[Run], k: int) -> str:
    lines = [
        f"| Search | Floor | Recall@{k} | Precision@{k} | MRR | NDCG@{k} "
        "| Exact MRR | Paraphrase MRR | Empty when nothing to find | Leaked |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for s in summaries:
        floor = "none" if s["floor"] is None else f"{s['floor']:.2f}"
        empty = (
            "n/a"
            if s["empty_when_nothing_to_find"] is None
            else (f"{s['empty_when_nothing_to_find']:.0%}")
        )
        lines.append(
            f"| {s['label']} | {floor} | {s[f'recall@{k}']:.3f} | {s[f'precision@{k}']:.3f}"
            f" | {s['mrr']:.3f} | {s[f'ndcg@{k}']:.3f}"
            f" | {s['by_kind'].get('exact', {}).get('mrr', 0):.3f}"
            f" | {s['by_kind'].get('paraphrase', {}).get('mrr', 0):.3f}"
            f" | {empty} | {s['leaked']} |"
        )
    lines += ["", "Answerable questions not found in the top results:"]
    for plan in runs:
        missed = [r["id"] for r in plan.per_question if r["relevant"] and r["rr"] == 0]
        floor = "" if plan.floor is None else f" (floor {plan.floor:.2f})"
        lines.append(f"- {plan.label}{floor}: {', '.join(missed) or 'none'}")
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m evaluation.retrieval")
    parser.add_argument("--k", type=int, default=5, help="cut-off for the @k metrics")
    parser.add_argument(
        "--floors",
        default="",
        help="extra similarity floors to try, comma-separated, e.g. 0.5,0.6",
    )
    parser.add_argument("--json", type=Path, help="also write every result here")
    parser.add_argument(
        "--record",
        action="store_true",
        help="also keep the summary in the application's database (DATABASE_URL), for analytics",
    )
    args = parser.parse_args(argv)

    url = eval_database_url()
    settings = get_settings().model_copy(update={"database_url": SecretStr(url)})
    if settings.embedding_model is None:
        sys.exit("Set EMBEDDING_MODEL (and its key) in backend/.env to evaluate.")
    dataset = load_dataset(LIBRARY)
    # Before any event loop: the migration environment starts its own.
    migrate(url)
    model_id, calls, plans = asyncio.run(evaluate(settings, dataset, args.k, args.floors))

    summaries = [plan.summary(args.k) for plan in plans]
    print(f"Model: {model_id}; {len(dataset.questions)} questions; provider calls: {calls}\n")
    print(report(summaries, plans, args.k))
    if args.json:
        runs = [{"label": p.label, "floor": p.floor, "questions": p.per_question} for p in plans]
        payload = {"model": model_id, "k": args.k, "summaries": summaries, "runs": runs}
        args.json.write_text(json.dumps(payload, indent=2))
    if args.record:
        recorded = production_summary(summaries, settings.embedding_min_similarity)
        asyncio.run(record(get_settings(), model_id, len(dataset.questions), args.k, recorded))
        print("\nRecorded the hybrid search summary for analytics.")
    # Any result from a document its asker may not read fails the run.
    return 1 if any(s["leaked"] for s in summaries) else 0


def production_summary(summaries: list[dict[str, Any]], floor: float | None) -> dict[str, Any]:
    """The run that measures search as the application does it: hybrid, at the configured floor."""
    return next(s for s in summaries if s["label"] == "hybrid" and s["floor"] == floor)


def recorded_metrics(summary: dict[str, Any], k: int) -> dict[str, Any]:
    """What analytics keeps of a summary (app/modules/admin/models.py)."""
    return {
        "floor": summary["floor"],
        "answerable": summary["answerable"],
        "recall": summary[f"recall@{k}"],
        "precision": summary[f"precision@{k}"],
        "mrr": summary["mrr"],
        "ndcg": summary[f"ndcg@{k}"],
        "empty_when_nothing_to_find": summary["empty_when_nothing_to_find"],
        "leaked": summary["leaked"],
    }


async def record(
    settings: Settings, model_id: str, questions: int, k: int, summary: dict[str, Any]
) -> None:
    """Keep the summary in the application's own database, not the evaluation's."""
    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            session.add(
                EvaluationRun(
                    kind="retrieval",
                    ran_at=datetime.now(UTC),
                    model=model_id,
                    questions=questions,
                    k=k,
                    metrics=recorded_metrics(summary, k),
                )
            )
            await session.commit()
    finally:
        await engine.dispose()


async def evaluate(
    settings: Settings, dataset: Dataset, k: int, extra_floors: str
) -> tuple[str, int, list[Run]]:
    embedder = CachingEmbedder(ProviderEmbedder(settings))
    floors: list[float | None] = [settings.embedding_min_similarity]
    floors += [float(f) for f in extra_floors.split(",") if f.strip()]
    floors = list(dict.fromkeys(floors))
    plans = [Run("keyword", MODES["keyword"], None)]
    for floor in floors:
        plans += [
            Run("meaning", MODES["meaning"], floor),
            Run("hybrid", MODES["hybrid"], floor),
        ]

    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            names = {p.department for p in dataset.personas.values()}
            keys = await load_corpus(session, dataset.documents, names, embedder)
            rows = await session.execute(text("SELECT name, id FROM departments"))
            departments = {row.name: row.id for row in rows}
            for plan in plans:
                await run(session, dataset, keys, embedder, departments, plan, k)
    finally:
        embedder.save()
        await engine.dispose()

    return embedder.model_id, embedder.calls, plans


if __name__ == "__main__":
    sys.exit(main())
