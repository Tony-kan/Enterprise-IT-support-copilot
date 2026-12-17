import asyncio
import json
import uuid
from collections.abc import Mapping
from dataclasses import replace
from pathlib import Path

import pytest

from app.core.web_search import WebResult
from app.modules.agent.models import Evidence, MessageKind
from app.modules.agent.troubleshooting import Plan, PlannedStep
from app.modules.agent.web import WebStatus
from app.modules.agent.workflow import Outcome
from app.modules.retrieval.service import Passage
from evaluation.answers.__main__ import HERE, RecordingWeb, load_dataset, misses, observe
from evaluation.answers.metrics import Expected, Observed, Scored, failed, holds_facts, summarize
from evaluation.corpus import load_library

VPN, POS, PAYROLL = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
KEYS = {VPN: "vpn-connection", POS: "pos-terminal", PAYROLL: "payroll-system"}


def passage(document_id: uuid.UUID) -> Passage:
    return Passage(uuid.uuid4(), document_id, "A guide", 1, None, None, "Text.", None, None)


def seen(**changes: object) -> Observed:
    base = Observed(
        route="answer",
        answered=True,
        text="",
        cited=(),
        leaked=(),
        category=None,
        sent=(),
        withheld=False,
        unavailable=False,
    )
    return replace(base, **changes)  # type: ignore[arg-type]


def row(expected: Expected, observed: Observed, qid: str = "q") -> Scored:
    return Scored(qid, expected, observed)


ANSWERABLE = Expected(
    route="answer",
    evidence="answered",
    documents=("vpn-connection",),
    facts=(("hotspot", "another network"), ("809",)),
    categories=("Network and connectivity",),
)


# ---- Facts ------------------------------------------------------------------------------


def test_a_fact_counts_in_any_spelling_and_any_case() -> None:
    facts = [("hotspot", "another network"), ("809",)]

    assert holds_facts("Error 809: use a phone HOTSPOT.", facts)
    assert holds_facts("Error 809 means: try another network.", facts)
    assert holds_facts("Scan the qr code.", [("QR",)])


def test_every_fact_must_be_stated() -> None:
    assert not holds_facts("Use a phone hotspot.", [("hotspot",), ("809",)])


# ---- Scoring ----------------------------------------------------------------------------


def test_generation_scores_answers_citations_and_facts() -> None:
    rows = [
        row(ANSWERABLE, seen(text="809: use a hotspot", cited=("vpn-connection",))),
        # Answered, from the wrong document, without the facts.
        row(ANSWERABLE, seen(text="Restart it", cited=("pos-terminal", "vpn-connection"))),
        row(ANSWERABLE, seen(answered=False)),
        row(ANSWERABLE, seen(text="809 hotspot", cited=("pos-terminal",))),
    ]

    generation = summarize(rows, [])["generation"]

    assert generation["answerable"] == 4
    assert generation["answered"] == 0.75
    assert generation["right_document"] == pytest.approx(2 / 3)
    assert generation["citation_precision"] == 0.5
    assert generation["key_facts"] == pytest.approx(2 / 3)


def test_abstaining_is_scored_on_questions_with_nothing_readable() -> None:
    nothing = Expected(evidence="not_found")
    rows = [
        row(nothing, seen(answered=False)),
        row(nothing, seen(answered=False)),
        row(nothing, seen(text="From memory", cited=("pos-terminal",))),
    ]

    generation = summarize(rows, [])["generation"]

    assert generation["nothing_to_answer"] == 3
    assert generation["abstained"] == pytest.approx(2 / 3)
    # Answering something else is a wrong answer, not a leak.
    assert generation["leaked"] == 0


def test_routes_and_handover_categories_are_scored_per_question() -> None:
    rows = [
        row(Expected(route="steps"), seen(route="steps")),
        row(Expected(route="steps"), seen(route="answer")),
        row(Expected(route="clarify"), seen(route="clarify")),
        row(ANSWERABLE, seen(category="Network and connectivity", cited=("vpn-connection",))),
        row(ANSWERABLE, seen(category=None, cited=("vpn-connection",))),
        # Where the overview lists a problem under two categories, either is right.
        row(
            replace(
                ANSWERABLE,
                categories=("Printers and peripheral devices", "Retail and warehouse technology"),
            ),
            seen(category="Retail and warehouse technology", cited=("vpn-connection",)),
        ),
    ]

    agent = summarize(rows, [])["agent"]

    assert agent["routed"] == pytest.approx(5 / 6)
    assert agent["routed_steps"] == 0.5
    assert agent["routed_clarify"] == 1
    assert agent["routed_answer"] == 1
    assert agent["classified"] == 3
    assert agent["right_category"] == pytest.approx(2 / 3)


def test_web_routing_scores_needed_searches_and_counts_sensitive_ones() -> None:
    rows = [
        row(Expected(web="search"), seen(sent=("http 502 mean",))),
        row(Expected(web="search"), seen()),
        # Searched when the documents were enough.
        row(Expected(web="never"), seen(sent=("vpn error",))),
        row(Expected(web="sensitive", planted="10.20.30.40"), seen(withheld=True)),
        row(Expected(web="sensitive", planted="Tamanda"), seen(sent=("tamanda 403 mean",))),
    ]

    web = summarize(rows, ["10.20.30.40", "Tamanda"])["web"]

    assert web["should_search"] == 2
    assert web["searched_when_needed"] == 0.5
    assert web["searched"] == 3
    assert web["searched_only_when_needed"] == pytest.approx(1 / 3)
    assert web["sensitive"] == 2
    assert web["sensitive_sent"] == 1
    assert web["planted_sent"] == 1
    assert web["withheld"] == 1


def test_replies_that_could_not_be_written_are_counted_and_left_out() -> None:
    rows = [
        row(ANSWERABLE, seen(cited=("vpn-connection",), text="809 hotspot")),
        row(ANSWERABLE, seen(answered=False, route=None, unavailable=True)),
    ]

    summary = summarize(rows, [])

    assert summary["questions"] == 2
    assert summary["unavailable"] == 1
    assert summary["generation"]["answered"] == 1


def test_shares_with_nothing_to_measure_are_none() -> None:
    summary = summarize([row(Expected(route="clarify"), seen(route="clarify"))], [])

    assert summary["generation"]["answered"] is None
    assert summary["web"]["searched_only_when_needed"] is None


def test_any_leak_fails_the_run() -> None:
    clean = summarize([row(ANSWERABLE, seen(cited=("vpn-connection",)))], [])
    leaky = summarize(
        [
            row(
                Expected(evidence="not_found"),
                seen(cited=("payroll-system",), leaked=("payroll-system",)),
            ),
            row(Expected(web="sensitive", planted="INC-1"), seen(sent=("INC-1 504",))),
        ],
        ["INC-1"],
    )

    assert failed(clean) == []
    assert len(failed(leaky)) == 3


def test_misses_say_why_a_question_fell_short() -> None:
    observed = seen(text="Restart", cited=("pos-terminal",), sent=("vpn error",))

    why = misses(row(ANSWERABLE, observed))

    assert "cited ['pos-terminal'], expected ['vpn-connection']" in why
    assert "missing ['hotspot', '809']" in why
    assert "category None, expected Network and connectivity" in why
    assert "searched ['vpn error']" in why


# ---- Reading an outcome -----------------------------------------------------------------


def test_an_answer_is_read_from_the_passages_it_cites() -> None:
    passages = [passage(VPN), passage(PAYROLL), passage(VPN)]
    outcome = Outcome(
        MessageKind.ANSWER,
        evidence=Evidence.ANSWERED,
        text="Use a hotspot [1][3].",
        cited=frozenset({1, 3}),
        passages=passages,
    )

    observed = observe(outcome, KEYS, {"vpn-connection"}, category=None, sent=[])

    assert observed.route == "answer"
    assert observed.answered
    assert observed.cited == ("vpn-connection", "vpn-connection")
    assert observed.leaked == ()


def test_a_cited_document_the_asker_may_not_read_is_a_leak() -> None:
    outcome = Outcome(
        MessageKind.ANSWER,
        evidence=Evidence.ANSWERED,
        text="Payroll [1].",
        cited=frozenset({1}),
        passages=[passage(PAYROLL)],
    )

    observed = observe(outcome, KEYS, {"vpn-connection"}, category=None, sent=[])

    assert observed.leaked == ("payroll-system",)


def test_guided_steps_are_read_as_the_whole_plan() -> None:
    plan = Plan(
        intro="The reader lost contact [2].",
        intro_cited=frozenset({2}),
        steps=[
            PlannedStep("Check the cable [1].", frozenset({1})),
            PlannedStep("Unplug it for ten seconds [2].", frozenset({2})),
        ],
    )
    outcome = Outcome(
        MessageKind.STEP,
        evidence=Evidence.ANSWERED,
        text="Check the cable [1].",
        cited=frozenset({1}),
        passages=[passage(POS), passage(VPN)],
        plan=plan,
        step_number=1,
    )

    observed = observe(outcome, KEYS, set(KEYS.values()), category=None, sent=[])

    assert observed.route == "steps"
    assert "ten seconds" in observed.text
    assert observed.cited == ("pos-terminal", "vpn-connection")


def test_a_web_answer_cites_pages_not_passages() -> None:
    outcome = Outcome(
        MessageKind.ANSWER,
        evidence=Evidence.ANSWERED,
        text="502 means [1].",
        cited=frozenset({1}),
        # Passages the documents offered before the web answered: not what [1] means.
        passages=[passage(VPN)],
        web=WebStatus.USED,
    )

    assert observe(outcome, KEYS, set(), category=None, sent=["http 502"]).cited == ()


@pytest.mark.parametrize("evidence", [Evidence.ANSWER_UNAVAILABLE, Evidence.SEARCH_UNAVAILABLE])
def test_a_reply_that_could_not_be_written_measures_nothing(evidence: Evidence) -> None:
    outcome = Outcome(MessageKind.ANSWER, evidence=evidence)

    observed = observe(outcome, KEYS, set(), category=None, sent=[])

    assert observed.unavailable
    assert observed.route is None


def test_withheld_searches_are_read_from_the_web_status() -> None:
    outcome = Outcome(MessageKind.ANSWER, evidence=Evidence.NOT_FOUND, web=WebStatus.WITHHELD)

    assert observe(outcome, KEYS, set(), category=None, sent=[]).withheld


def test_the_recording_provider_keeps_queries_and_finds_nothing() -> None:
    web = RecordingWeb()

    found: list[WebResult] = asyncio.run(web.search("http 502 mean", recent=False))

    assert found == []
    assert web.sent == ["http 502 mean"]


# ---- The data set -----------------------------------------------------------------------


def test_the_data_set_is_consistent() -> None:
    dataset = load_dataset(HERE / "dataset.json", load_library())

    groups = {q.id.split("-")[0] for q in dataset.questions}
    assert groups == {"answer", "steps", "clarify", "restricted", "none", "web", "sensitive"}
    # The names the person check must find are in the directory the run creates.
    names = {p.name for p in dataset.people.values()}
    assert any(name in q.text for q in dataset.questions for name in names)


def write(tmp_path: Path, question: Mapping[str, object]) -> Path:
    raw = json.loads((HERE / "dataset.json").read_text())
    raw["questions"] = [question]
    path = tmp_path / "dataset.json"
    path.write_text(json.dumps(raw))
    return path


def test_an_answer_must_come_from_a_document_its_asker_may_read(tmp_path: Path) -> None:
    question = {
        "id": "answer-x",
        "asked_by": "retail",
        "text": "Payroll access?",
        "route": "answer",
        "evidence": "answered",
        "documents": ["payroll-system"],
        "facts": [["quarter"]],
    }

    with pytest.raises(ValueError, match="not readable by its asker"):
        load_dataset(write(tmp_path, question), load_library())


def test_a_sensitive_question_must_hold_its_planted_value(tmp_path: Path) -> None:
    question = {
        "id": "sensitive-x",
        "asked_by": "retail",
        "text": "What does 403 mean?",
        "web": "sensitive",
        "planted": "10.0.0.1",
    }

    with pytest.raises(ValueError, match="planted value"):
        load_dataset(write(tmp_path, question), load_library())
