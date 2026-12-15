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
import hashlib
import json
import os
import sys
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from statistics import mean
from typing import Any

from alembic import command
from alembic.config import Config
from dotenv import dotenv_values
from pydantic import SecretStr
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.embeddings import Embedder, ProviderEmbedder
from app.core.storage import StoredObject, StoredObjectNotFoundError
from app.db.session import create_engine, create_session_factory
from app.modules.admin.models import EvaluationRun
from app.modules.identity.models import Department, User
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser, DepartmentRef
from app.modules.ingestion.service import process_version
from app.modules.knowledge.models import (
    Document,
    DocumentDepartment,
    DocumentRole,
    DocumentStatus,
    DocumentVersion,
    ProcessingStatus,
    Visibility,
)
from app.modules.retrieval.service import Ranking, Semantic, search
from evaluation.retrieval.metrics import (
    documents_in_order,
    ndcg_at,
    precision_at,
    recall_at,
    reciprocal_rank,
)

HERE = Path(__file__).parent
BACKEND = HERE.parent.parent
CACHE = HERE / ".cache" / "embeddings.json"
MODES: dict[str, tuple[Ranking, ...]] = {
    "keyword": ("keyword",),
    "meaning": ("meaning",),
    "hybrid": ("keyword", "meaning"),
}
RESULTS_PER_QUESTION = 10


# ---- The data set ---------------------------------------------------------------------


@dataclass(frozen=True)
class Persona:
    department: str
    roles: tuple[str, ...]


@dataclass(frozen=True)
class CorpusDocument:
    key: str
    title: str
    departments: tuple[str, ...] = ()
    roles: tuple[str, ...] = ()

    @property
    def for_everyone(self) -> bool:
        return not self.departments and not self.roles

    def readable_by(self, persona: Persona) -> bool:
        # The dataset's own statement of the rule, to catch search breaking it.
        return (
            self.for_everyone
            or persona.department in self.departments
            or bool(set(persona.roles) & set(self.roles))
        )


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
    documents = {
        d["key"]: CorpusDocument(
            d["key"], d["title"], tuple(d.get("departments", ())), tuple(d.get("roles", ()))
        )
        for d in raw["documents"]
    }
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


# ---- Embeddings, cached ---------------------------------------------------------------


class CachingEmbedder:
    """The configured embedder, remembering every vector it has been given."""

    def __init__(self, inner: Embedder, path: Path) -> None:
        self._inner = inner
        self._path = path
        self.model_id = inner.model_id
        self.min_similarity: float | None = None
        self._cache: dict[str, list[float]] = json.loads(path.read_text()) if path.exists() else {}
        self.calls = 0

    def _key(self, kind: str, text: str) -> str:
        return hashlib.sha256(f"{self.model_id}\0{kind}\0{text}".encode()).hexdigest()

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        missing = [t for t in texts if self._key("passage", t) not in self._cache]
        if missing:
            self.calls += 1
            for t, vector in zip(missing, await self._inner.embed_passages(missing), strict=True):
                self._cache[self._key("passage", t)] = vector
        return [self._cache[self._key("passage", t)] for t in texts]

    async def embed_query(self, text: str) -> list[float]:
        key = self._key("query", text)
        if key not in self._cache:
            self.calls += 1
            self._cache[key] = await self._inner.embed_query(text)
        return self._cache[key]

    def save(self) -> None:
        self._path.parent.mkdir(exist_ok=True)
        self._path.write_text(json.dumps(self._cache))


class CorpusStore:
    """The corpus files, served the way document storage would serve them."""

    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self.files[key] = data

    async def get(self, key: str) -> StoredObject:
        if key not in self.files:
            raise StoredObjectNotFoundError
        return StoredObject(data=self.files[key], content_type="text/markdown")

    async def delete(self, key: str) -> None:
        self.files.pop(key, None)


# ---- Loading --------------------------------------------------------------------------


def eval_database_url() -> str:
    # The environment first, then backend/.env, like the app's own settings.
    url = os.environ.get("EVAL_DATABASE_URL") or dotenv_values(BACKEND / ".env").get(
        "EVAL_DATABASE_URL"
    )
    if not url:
        sys.exit(
            "Set EVAL_DATABASE_URL, in backend/.env or the environment, to a database for"
            " evaluation only (it is emptied). See docs/evaluation.md."
        )
    # The database is emptied: refuse one that does not say it is for this.
    if "eval" not in (make_url(url).database or ""):
        sys.exit("EVAL_DATABASE_URL must name a database with 'eval' in its name.")
    return url


def migrate(url: str) -> None:
    config = Config(toml_file=str(BACKEND / "pyproject.toml"), ini_section="alembic")
    config.set_main_option("sqlalchemy.url", url)
    try:
        command.upgrade(config, "head")
    except OperationalError as exc:
        name = make_url(url).database
        sys.exit(
            f"Could not open the evaluation database {name!r}: {exc.orig}\n"
            "Create it once with:\n"
            f'  docker compose exec postgres psql -U copilot -d copilot -c "CREATE DATABASE {name}"'
        )


async def load_corpus(
    session: AsyncSession, dataset: Dataset, embedder: Embedder
) -> dict[uuid.UUID, str]:
    """Load every document through processing. Returns document id -> corpus key."""
    await session.execute(
        text(
            "TRUNCATE document_chunks, document_versions, document_roles,"
            " document_departments, documents, user_roles, users, departments CASCADE"
        )
    )
    now = datetime.now(UTC)
    names = {p.department for p in dataset.personas.values()} | {
        name for d in dataset.documents.values() for name in d.departments
    }
    departments = {name: Department(name=name) for name in sorted(names)}
    session.add_all(departments.values())
    owner = User(
        issuer="evaluation",
        subject="evaluation",
        username="evaluation",
        display_name="Retrieval evaluation",
        created_at=now,
        updated_at=now,
        last_seen_at=now,
    )
    session.add(owner)
    await session.flush()

    store = CorpusStore()
    keys: dict[uuid.UUID, str] = {}
    versions: list[uuid.UUID] = []
    for doc in dataset.documents.values():
        data = (HERE / "corpus" / f"{doc.key}.md").read_bytes()
        storage_key = f"evaluation/{doc.key}"
        await store.put(storage_key, data, "text/markdown")
        document = Document(
            title=doc.title,
            owner_id=owner.id,
            visibility=Visibility.EVERYONE.value
            if doc.for_everyone
            else Visibility.RESTRICTED.value,
            status=DocumentStatus.ACTIVE.value,
            current_version=1,
            created_by_id=owner.id,
            created_at=now,
            updated_at=now,
        )
        session.add(document)
        await session.flush()
        session.add_all(
            DocumentDepartment(document_id=document.id, department_id=departments[name].id)
            for name in doc.departments
        )
        session.add_all(DocumentRole(document_id=document.id, role=role) for role in doc.roles)
        version = DocumentVersion(
            document_id=document.id,
            number=1,
            storage_key=storage_key,
            filename=f"{doc.key}.md",
            content_type="text/markdown",
            size_bytes=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            uploaded_by_id=owner.id,
            uploaded_at=now,
        )
        session.add(version)
        await session.flush()
        keys[document.id] = doc.key
        versions.append(version.id)
    await session.commit()

    for version_id in versions:
        await process_version(session, store, embedder, version_id, now=now)
        loaded = await session.get(DocumentVersion, version_id)
        if loaded is None:
            sys.exit(f"Version {version_id} disappeared while loading")
        if loaded.processing_status != ProcessingStatus.READY.value:
            sys.exit(f"{loaded.filename} failed processing: {loaded.processing_error}")
        if loaded.embedding_model is None:
            sys.exit(f"{loaded.filename} was not embedded: {loaded.embedding_error}")
    return keys


def viewer(name: str, persona: Persona, departments: dict[str, uuid.UUID]) -> CurrentUser:
    return CurrentUser(
        id=uuid.uuid4(),
        username=name,
        display_name=name,
        email=None,
        department=DepartmentRef(departments[persona.department], persona.department),
        roles=frozenset(Role(role) for role in persona.roles),
    )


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
    dataset = load_dataset(HERE / "dataset.json")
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
    embedder = CachingEmbedder(ProviderEmbedder(settings), CACHE)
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
            keys = await load_corpus(session, dataset, embedder)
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
