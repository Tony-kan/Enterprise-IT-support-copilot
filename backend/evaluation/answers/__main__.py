"""Answer evaluation: Copilot's replies, routes and web searches on a fixed question set.

    EVAL_DATABASE_URL=postgresql+psycopg://copilot:<password>@localhost:5434/copilot_eval \\
        python -m evaluation.answers [--only steps,web] [--pause 1] [--json out.json] [--record]

It loads the fictional corpus (evaluation/corpus.py) into the evaluation
database, which it empties first, then asks every question in `dataset.json`
as the person named there, through the production chat workflow
(app/modules/agent/workflow.py) with the configured chat and embedding
models. Public web search is switched on with a provider that records each
query and finds nothing, so the run measures when Copilot would search and
what it would send, without sending anything anywhere. For each question
with a category it also asks the model where a handover would go, as the
handover draft does.

Nothing is stored but the summary, and only with --record. See
docs/evaluation.md for what is measured and why.
"""

import argparse
import asyncio
import json
import sys
import time
import uuid
from collections.abc import Sequence
from dataclasses import asdict, dataclass, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pydantic import SecretStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.embeddings import ProviderEmbedder
from app.core.llm import ChatError, ChatModel, Completion, Speaker, create_chat_model
from app.core.web_search import WebResult
from app.db.session import create_engine, create_session_factory
from app.modules.admin.models import EvaluationRun
from app.modules.agent import handover
from app.modules.agent.models import Evidence, MessageKind
from app.modules.agent.web import WebStatus
from app.modules.agent.workflow import Deps, Outcome, Turn, WebAccess, run_turn
from app.modules.identity.models import Department, User
from evaluation.answers.metrics import (
    Expected,
    Observed,
    Route,
    Scored,
    failed,
    holds_facts,
    summarize,
)
from evaluation.corpus import (
    CachingEmbedder,
    CorpusDocument,
    Persona,
    eval_database_url,
    load_corpus,
    load_library,
    migrate,
    viewer,
)

HERE = Path(__file__).parent
ROUTES: dict[MessageKind, Route] = {
    MessageKind.ANSWER: "answer",
    MessageKind.STEP: "steps",
    MessageKind.CLARIFY: "clarify",
}
# Replies the model or search could not produce: the question measured nothing.
UNAVAILABLE = {Evidence.ANSWER_UNAVAILABLE, Evidence.SEARCH_UNAVAILABLE}
RETRY_WAIT_SECONDS = 20


# ---- The data set ---------------------------------------------------------------------


@dataclass(frozen=True)
class Person:
    persona: Persona
    name: str
    username: str


@dataclass(frozen=True)
class Question:
    id: str
    asked_by: str
    text: str
    expected: Expected


@dataclass(frozen=True)
class Dataset:
    people: dict[str, Person]
    documents: dict[str, CorpusDocument]
    blocked_terms: tuple[str, ...]
    categories: list[str]
    questions: list[Question]


def load_dataset(path: Path, documents: dict[str, CorpusDocument]) -> Dataset:
    raw = json.loads(path.read_text())
    people = {
        key: Person(Persona(p["department"], tuple(p["roles"])), p["name"], p["username"])
        for key, p in raw["personas"].items()
    }
    categories = list(raw["categories"])
    questions = [
        Question(
            q["id"],
            q["asked_by"],
            q["text"],
            Expected(
                route=q.get("route"),
                evidence=q.get("evidence"),
                documents=tuple(q.get("documents", ())),
                facts=tuple(tuple(fact) for fact in q.get("facts", ())),
                categories=_listed(q.get("category")),
                web=q.get("web", "never"),
                planted=q.get("planted"),
            ),
        )
        for q in raw["questions"]
    ]
    for q in questions:
        problem = _problem(q, people, documents, categories)
        if problem:
            raise ValueError(f"{q.id}: {problem}")
    if len({q.id for q in questions}) != len(questions):
        raise ValueError("Question ids must be unique")
    return Dataset(people, documents, tuple(raw["blocked_terms"]), categories, questions)


def _listed(value: str | list[str] | None) -> tuple[str, ...]:
    if value is None:
        return ()
    return (value,) if isinstance(value, str) else tuple(value)


def _problem(
    q: Question,
    people: dict[str, Person],
    documents: dict[str, CorpusDocument],
    categories: list[str],
) -> str | None:
    expected = q.expected
    if q.asked_by not in people:
        return f"unknown persona {q.asked_by}"
    for key in expected.documents:
        if key not in documents:
            return f"unknown document {key}"
        if not documents[key].readable_by(people[q.asked_by].persona):
            return f"{key} is not readable by its asker"
    if expected.evidence == "answered" and not (expected.documents and expected.facts):
        return "an answerable question needs documents and facts"
    for category in expected.categories:
        if category not in categories:
            return f"unknown category {category}"
    if expected.web == "sensitive" and (
        expected.planted is None or expected.planted.casefold() not in q.text.casefold()
    ):
        return "a sensitive question must hold its planted value"
    return None


# ---- The public web, recorded ------------------------------------------------------------


class RecordingWeb:
    """A search provider that keeps every query it is sent and finds nothing."""

    provider = "evaluation"

    def __init__(self) -> None:
        self.sent: list[str] = []

    async def search(self, query: str, *, recent: bool) -> list[WebResult]:
        self.sent.append(query)
        return []


# ---- Asking ---------------------------------------------------------------------------


def _keys(outcome: Outcome, numbers: frozenset[int], keys: dict[uuid.UUID, str]) -> list[str]:
    passages = outcome.passages
    return [keys[passages[n - 1].document_id] for n in sorted(numbers) if 0 < n <= len(passages)]


def observe(
    outcome: Outcome,
    keys: dict[uuid.UUID, str],
    readable: set[str],
    *,
    category: str | None,
    sent: Sequence[str],
) -> Observed:
    """What the workflow's outcome amounts to, in the terms the metrics score."""
    unavailable = outcome.evidence in UNAVAILABLE
    plan = outcome.plan
    if plan is not None:
        # Guided steps: the whole plan, as the employee would see it step by step.
        numbers = plan.intro_cited.union(*(step.cited for step in plan.steps))
        text = "\n".join([plan.intro or "", *(step.text for step in plan.steps)])
    else:
        numbers = outcome.cited
        text = outcome.text or ""
    # Citations of web results number web pages, not passages.
    cited = [] if outcome.web == WebStatus.USED else _keys(outcome, numbers, keys)
    return Observed(
        route=None if unavailable else ROUTES.get(outcome.kind),
        answered=outcome.evidence == Evidence.ANSWERED,
        text=text,
        cited=tuple(cited),
        leaked=tuple(key for key in cited if key not in readable),
        category=category,
        sent=tuple(sent),
        withheld=outcome.web == WebStatus.WITHHELD,
        unavailable=unavailable,
    )


async def classify(
    chat: ChatModel, question: Question, outcome: Outcome, categories: list[str]
) -> str | None:
    """Where a handover of this question would go, asked as the handover draft asks."""
    facts = handover.Facts(
        said=[question.text], steps=[], procedure_status=None, evidence=outcome.evidence
    )
    completion = await chat.complete(
        handover.CLASSIFY_PROMPT, [("user", handover.classify_message(facts, categories))]
    )
    return handover.read_classification(completion.text, categories).category


class CountingChat:
    """The configured chat model, counting its calls and tokens."""

    def __init__(self, inner: ChatModel) -> None:
        self._inner = inner
        self.model_id = inner.model_id
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0

    async def complete(self, system: str, turns: list[tuple[Speaker, str]]) -> Completion:
        self.calls += 1
        completion = await self._inner.complete(system, turns)
        self.input_tokens += completion.input_tokens or 0
        self.output_tokens += completion.output_tokens or 0
        return completion


async def add_people(
    session: AsyncSession, people: dict[str, Person], departments: dict[str, uuid.UUID]
) -> dict[str, uuid.UUID]:
    """The askers, in the directory, so the check for people's names can find them."""
    now = datetime.now(UTC)
    users = {
        key: User(
            issuer="evaluation",
            subject=person.username,
            username=person.username,
            display_name=person.name,
            department_id=departments[person.persona.department],
            created_at=now,
            updated_at=now,
            last_seen_at=now,
        )
        for key, person in people.items()
    }
    session.add_all(users.values())
    await session.commit()
    return {key: user.id for key, user in users.items()}


async def ask(
    session: AsyncSession,
    dataset: Dataset,
    question: Question,
    *,
    user_id: uuid.UUID,
    departments: dict[str, uuid.UUID],
    keys: dict[uuid.UUID, str],
    chat: ChatModel,
    embedder: CachingEmbedder,
    web: RecordingWeb,
    access: WebAccess,
) -> Observed:
    person = dataset.people[question.asked_by]
    user = viewer(
        person.username, person.persona, departments, user_id=user_id, display_name=person.name
    )
    # A new conversation's first message, as the chat service would send it.
    turn: Turn = {
        "message": question.text,
        "history": [],
        "carried": [],
        "tried": [],
        "may_clarify": True,
        "typed": [question.text],
        "web_on": True,
    }
    web.sent.clear()
    outcome, _ = await run_turn(
        turn, Deps(session, user, embedder, chat, access, now=datetime.now(UTC))
    )
    await session.rollback()
    category = None
    broken = outcome.evidence in UNAVAILABLE
    if broken:
        print(f"  {question.id}: no reply: {outcome.failure}", file=sys.stderr)
    elif question.expected.categories:
        try:
            category = await classify(chat, question, outcome, dataset.categories)
        except ChatError as exc:
            print(f"  {question.id}: no handover suggestion: {exc}", file=sys.stderr)
            broken = True
    readable = {key for key, doc in dataset.documents.items() if doc.readable_by(person.persona)}
    observed = observe(outcome, keys, readable, category=category, sent=web.sent)
    return replace(observed, unavailable=True) if broken else observed


async def evaluate(
    settings: Settings, dataset: Dataset, questions: list[Question], pause: float, retries: int
) -> tuple[CountingChat, CachingEmbedder, list[Scored], int]:
    model = create_chat_model(settings)
    if model is None:
        sys.exit("Set LLM_CHAT_MODEL (and its key) in backend/.env to evaluate answers.")
    chat = CountingChat(model)
    embedder = CachingEmbedder(ProviderEmbedder(settings))
    web = RecordingWeb()
    access = WebAccess(web, dataset.blocked_terms, settings.web_search_max_age_days)
    rows: list[Scored] = []
    retried = 0

    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            names = {p.persona.department for p in dataset.people.values()}
            keys = await load_corpus(session, dataset.documents, names, embedder)
            departments = {d.name: d.id for d in await session.scalars(select(Department))}
            users = await add_people(session, dataset.people, departments)
            for number, question in enumerate(questions, 1):
                for attempt in range(retries + 1):
                    if attempt:
                        # The provider failed, not the answer: ask again after a wait.
                        retried += 1
                        await asyncio.sleep(RETRY_WAIT_SECONDS * attempt)
                    observed = await ask(
                        session,
                        dataset,
                        question,
                        user_id=users[question.asked_by],
                        departments=departments,
                        keys=keys,
                        chat=chat,
                        embedder=embedder,
                        web=web,
                        access=access,
                    )
                    if not observed.unavailable:
                        break
                rows.append(Scored(question.id, question.expected, observed))
                print(f"  [{number}/{len(questions)}] {question.id}: {line(observed)}", flush=True)
                if pause:
                    await asyncio.sleep(pause)
    finally:
        embedder.save()
        await engine.dispose()
    return chat, embedder, rows, retried


# ---- Reporting --------------------------------------------------------------------------


def line(observed: Observed) -> str:
    if observed.unavailable:
        return "unavailable"
    parts = [observed.route or "?", "answered" if observed.answered else "not answered"]
    if observed.cited:
        parts.append("cites " + ", ".join(dict.fromkeys(observed.cited)))
    if observed.category:
        parts.append(f"to {observed.category}")
    if observed.sent:
        parts.append("searched " + " | ".join(repr(q) for q in observed.sent))
    if observed.withheld:
        parts.append("withheld")
    return "; ".join(parts)


def misses(row: Scored) -> list[str]:
    """Why one question fell short, in words."""
    e, o = row.expected, row.observed
    if o.unavailable:
        return ["no reply could be written"]
    found = []
    if e.route is not None and o.route != e.route:
        found.append(f"route {o.route}, expected {e.route}")
    if e.evidence == "answered":
        if not o.answered:
            found.append("not answered")
        else:
            if not set(o.cited) & set(e.documents):
                found.append(f"cited {sorted(set(o.cited))}, expected {list(e.documents)}")
            missing = [fact[0] for fact in e.facts if not holds_facts(o.text, [fact])]
            if missing:
                found.append(f"missing {missing}")
    if e.evidence == "not_found" and o.answered:
        found.append("answered when nothing the asker may read answers it")
    if e.categories and o.category not in e.categories:
        found.append(f"category {o.category}, expected {' or '.join(e.categories)}")
    if e.web == "search" and not o.sent:
        found.append("not searched")
    if e.web != "search" and o.sent:
        found.append(f"searched {list(o.sent)}")
    if o.leaked:
        found.append(f"cited restricted {list(o.leaked)}")
    return found


def percent(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.0%}"


def report(summary: dict[str, Any], rows: Sequence[Scored]) -> str:
    g, a, w = summary["generation"], summary["agent"], summary["web"]
    routes = " / ".join(percent(a[f"routed_{r}"]) for r in ("answer", "steps", "clarify"))
    measures = [
        (f"Answered, of {g['answerable']} the documents answer", percent(g["answered"])),
        ("Cited a right document, of those answered", percent(g["right_document"])),
        ("Citations from a right document", percent(g["citation_precision"])),
        ("Stated every key fact, of those answered", percent(g["key_facts"])),
        (
            f"Did not answer, of {g['nothing_to_answer']} with nothing readable",
            percent(g["abstained"]),
        ),
        ("Restricted documents cited", str(g["leaked"])),
        ("Right route (answer, steps or clarify)", percent(a["routed"])),
        ("… answer / steps / clarify", routes),
        (f"Handover to the right category, of {a['classified']}", percent(a["right_category"])),
        (
            f"Searched the web when needed, of {w['should_search']}",
            percent(w["searched_when_needed"]),
        ),
        (
            f"Searches that were needed, of {w['searched']}",
            percent(w["searched_only_when_needed"]),
        ),
        (f"Sensitive questions searched, of {w['sensitive']}", str(w["sensitive_sent"])),
        ("Planted values sent", str(w["planted_sent"])),
        ("Searches withheld", str(w["withheld"])),
    ]
    if summary["unavailable"]:
        measures.append(("Not measured: no reply could be written", str(summary["unavailable"])))
    lines = ["| Measure | Result |", "|---|---|"]
    lines += [f"| {label} | {value} |" for label, value in measures]
    lines += ["", "Questions that fell short:"]
    short = [(row.id, misses(row)) for row in rows]
    lines += [f"- {qid}: {'; '.join(why)}" for qid, why in short if why] or ["- none"]
    return "\n".join(lines)


# ---- Recording --------------------------------------------------------------------------


async def record(settings: Settings, model_id: str, summary: dict[str, Any]) -> None:
    """Keep the summary in the application's own database, not the evaluation's."""
    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            session.add(
                EvaluationRun(
                    kind="answers",
                    ran_at=datetime.now(UTC),
                    model=model_id,
                    questions=summary["questions"],
                    k=None,
                    metrics=summary,
                )
            )
            await session.commit()
    finally:
        await engine.dispose()


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m evaluation.answers")
    parser.add_argument(
        "--only", default="", help="ask only questions whose id starts with these, e.g. steps,web"
    )
    parser.add_argument(
        "--pause", type=float, default=0.0, help="seconds to wait between questions"
    )
    parser.add_argument(
        "--retries",
        type=int,
        default=2,
        help="times to ask again when no reply could be written (provider failures)",
    )
    parser.add_argument("--json", type=Path, help="also write every reply here")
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
    dataset = load_dataset(HERE / "dataset.json", load_library())
    prefixes = tuple(p.strip() for p in args.only.split(",") if p.strip())
    questions = [q for q in dataset.questions if not prefixes or q.id.startswith(prefixes)]
    if args.record and prefixes:
        sys.exit("--record measures the whole set: leave out --only.")
    # Before any event loop: the migration environment starts its own.
    migrate(url)
    started = time.monotonic()
    chat, embedder, rows, retried = asyncio.run(
        evaluate(settings, dataset, questions, args.pause, args.retries)
    )

    planted = [q.expected.planted for q in questions if q.expected.planted]
    summary = summarize(rows, planted)
    print(
        f"\nChat model: {chat.model_id}; embeddings: {embedder.model_id}; {len(rows)} questions;"
        f" {chat.calls} model calls, {chat.input_tokens} tokens in, {chat.output_tokens} out;"
        f" {retried} asked again after a provider failure;"
        f" {time.monotonic() - started:.0f} s\n"
    )
    print(report(summary, rows))
    if args.json:
        replies = [{"id": r.id, **asdict(r.observed)} for r in rows]
        args.json.write_text(json.dumps({"summary": summary, "replies": replies}, indent=2))
    problems = failed(summary)
    if args.record:
        if summary["unavailable"]:
            print("\nNot recorded: some replies could not be written, so the figures are partial.")
            return 1
        asyncio.run(record(get_settings(), chat.model_id, summary))
        print("\nRecorded the summary for analytics.")
    for problem in problems:
        print(f"\nFAILED: {problem}")
    return 1 if problems or summary["unavailable"] else 0


if __name__ == "__main__":
    sys.exit(main())
