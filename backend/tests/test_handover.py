"""Reading the model's classification, and the parts of a handover written by rule (ADR 0018)."""

import pytest

from app.modules.agent.handover import (
    DESCRIPTION_LENGTH,
    NOTHING,
    TITLE_LENGTH,
    Facts,
    TriedStep,
    classify_message,
    description,
    fallback_title,
    handover_body,
    next_step,
    read_classification,
)
from app.modules.agent.models import Evidence, ProcedureStatus, StepResult
from app.modules.tickets.models import Impact

CATEGORIES = ["Network and connectivity", "Retail and warehouse technology"]


def facts(
    *steps: TriedStep,
    status: ProcedureStatus | None = None,
    evidence: Evidence | None = None,
    said: tuple[str, ...] = ("The till won't print",),
) -> Facts:
    return Facts(said=list(said), steps=list(steps), procedure_status=status, evidence=evidence)


FAILED = TriedStep("Restart the till", StepResult.NOT_FIXED)
UNTRIED = TriedStep("Replace the paper roll", None)


def test_a_full_classification_is_read() -> None:
    found = read_classification(
        "TITLE: Till printer not printing\n"
        "CATEGORY: Retail and warehouse technology\n"
        "IMPACT: CUSTOMERS\n"
        "SERVICE: Receipt printer, till 3",
        CATEGORIES,
    )

    assert found.title == "Till printer not printing"
    assert found.category == "Retail and warehouse technology"
    assert found.impact == Impact.CUSTOMERS
    assert found.service == "Receipt printer, till 3"


def test_a_category_is_matched_regardless_of_case_and_named_as_the_organization_has_it() -> None:
    found = read_classification("category: network AND connectivity.", CATEGORIES)

    assert found.category == "Network and connectivity"


@pytest.mark.parametrize(
    "category", ["Networking", "Network", "NONE", "", "Network and connectivity, maybe"]
)
def test_a_category_the_organization_does_not_have_is_dropped(category: str) -> None:
    assert read_classification(f"CATEGORY: {category}", CATEGORIES).category is None


@pytest.mark.parametrize(
    ("value", "impact"),
    [("ME", Impact.ME), ("team.", Impact.TEAM), ("Customers", Impact.CUSTOMERS)],
)
def test_impact_is_one_of_three_words(value: str, impact: Impact) -> None:
    assert read_classification(f"IMPACT: {value}", CATEGORIES).impact == impact


@pytest.mark.parametrize("value", ["P1", "everyone", "TEAM and customers", ""])
def test_any_other_impact_is_dropped(value: str) -> None:
    assert read_classification(f"IMPACT: {value}", CATEGORIES).impact is None


def test_unreadable_replies_suggest_nothing() -> None:
    assert read_classification("I would file this under networking.", CATEGORIES) == NOTHING
    assert read_classification("TITLE: NONE\nSERVICE: none.", CATEGORIES) == NOTHING


def test_a_long_title_and_service_are_shortened_at_a_word() -> None:
    found = read_classification(f"TITLE: {'word ' * 40}\nSERVICE: {'till ' * 30}", CATEGORIES)

    assert found.title is not None and len(found.title) <= TITLE_LENGTH
    assert found.title.endswith("word…")
    assert found.service is not None and found.service.endswith("till…")


def test_the_first_of_repeated_lines_counts() -> None:
    found = read_classification(
        "CATEGORY: Network and connectivity\nCATEGORY: Retail and warehouse technology", CATEGORIES
    )

    assert found.category == "Network and connectivity"


def test_the_model_sees_the_categories_what_was_said_and_what_was_tried() -> None:
    message = classify_message(facts(FAILED, UNTRIED), CATEGORIES)

    assert "- Network and connectivity\n- Retail and warehouse technology" in message
    assert "- The till won't print" in message
    assert "- Restart the till" in message
    # A step not tried is not presented as tried.
    assert "Replace the paper roll" not in message


def test_without_a_title_the_first_thing_said_is_used() -> None:
    assert fallback_title(facts()) == "The till won't print"
    assert fallback_title(facts(said=())) == "Help from IT"


@pytest.mark.parametrize(
    ("situation", "words"),
    [
        (facts(FAILED, status=ProcedureStatus.UNRESOLVED), "hands-on investigation"),
        (facts(FAILED, UNTRIED, status=ProcedureStatus.UNRESOLVED), "1 of its steps"),
        (facts(FAILED, UNTRIED, status=ProcedureStatus.STOPPED), "stopped with 1"),
        (facts(FAILED, UNTRIED, status=ProcedureStatus.ACTIVE), "stopped with 1"),
        (facts(TriedStep("x", StepResult.FIXED), status=ProcedureStatus.RESOLVED), "fixed it"),
        (facts(evidence=Evidence.NOT_FOUND), "knowledge article"),
        (facts(evidence=Evidence.SEARCH_UNAVAILABLE), "could not check"),
        (facts(evidence=Evidence.ANSWER_UNAVAILABLE), "could not check"),
        (facts(evidence=Evidence.ANSWERED), "still asked"),
    ],
)
def test_the_next_step_follows_from_what_happened(situation: Facts, words: str) -> None:
    assert words in next_step(situation)


def test_the_handover_lists_only_the_steps_tried_with_how_they_went() -> None:
    body = handover_body(
        facts(
            FAILED,
            TriedStep("Reseat the cable", StepResult.FIXED),
            UNTRIED,
            status=ProcedureStatus.RESOLVED,
        )
    )

    assert body.splitlines()[:3] == [
        "Tried in chat:",
        "1. Restart the till (did not fix it)",
        "2. Reseat the cable (fixed it)",
    ]
    assert "Replace the paper roll" not in body
    assert body.endswith(next_step(facts(status=ProcedureStatus.RESOLVED)))


def test_without_steps_the_handover_says_what_next() -> None:
    body = handover_body(facts(evidence=Evidence.NOT_FOUND))

    assert body.startswith("Suggested next step: No approved document")


def test_the_description_quotes_the_employee_and_what_they_added() -> None:
    assert description(facts(said=("One", "Two")), "Since Monday.") == (
        "One\n\nTwo\n\nAdded when handing over: Since Monday."
    )
    assert (
        description(facts(said=()), None) == "Raised from a conversation with IT Support Copilot."
    )


def test_a_long_description_is_cut_to_what_a_ticket_holds() -> None:
    text = description(facts(said=("x" * 3000, "y" * 3000)), None)

    assert len(text) == DESCRIPTION_LENGTH
    assert text.endswith("…")
