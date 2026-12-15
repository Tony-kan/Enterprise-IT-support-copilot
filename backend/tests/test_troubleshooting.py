"""Reading the model's understanding and its procedures: checked, never trusted."""

from app.modules.agent.troubleshooting import MAX_STEPS, plan_message, read_plan, uncited
from app.modules.agent.understanding import Kind, Understanding, read_understanding

MESSAGE = "my till won't take cards"


def test_reads_kind_and_search() -> None:
    reply = "KIND: fix\nSEARCH: card reader offline till\n"
    assert read_understanding(reply, MESSAGE, may_clarify=True) == Understanding(
        Kind.FIX, "card reader offline till"
    )


def test_reads_lines_in_any_case_and_order() -> None:
    reply = "search: VPN client sign-in\nKind: Info"
    assert read_understanding(reply, MESSAGE, may_clarify=True) == Understanding(
        Kind.INFO, "VPN client sign-in"
    )


def test_unreadable_reply_answers_the_message_as_a_question() -> None:
    for reply in ["", "Sure! Here is how to fix it.", "KIND: escalate\nSEARCH: x"]:
        assert read_understanding(reply, MESSAGE, may_clarify=True) == Understanding(
            Kind.INFO, MESSAGE
        )


def test_missing_search_uses_the_message() -> None:
    assert read_understanding("KIND: fix", MESSAGE, may_clarify=True).search == MESSAGE


def test_clarifies_with_one_question() -> None:
    reply = (
        "KIND: clarify\nSEARCH: printer not working\n"
        "ASK: Which printer is it, and what does its screen show?"
    )
    understanding = read_understanding(reply, "printer broken", may_clarify=True)
    assert understanding.kind is Kind.CLARIFY
    assert understanding.ask == "Which printer is it, and what does its screen show?"


def test_never_asks_for_a_secret() -> None:
    for ask in [
        "What is your password?",
        "Can you tell me the PIN?",
        "Read me the verification code you received.",
        "What does the one-time code say?",
    ]:
        reply = f"KIND: clarify\nSEARCH: sign-in problem\nASK: {ask}"
        understanding = read_understanding(reply, "can't sign in", may_clarify=True)
        assert understanding == Understanding(Kind.FIX, "sign-in problem"), ask


def test_a_pin_pad_is_a_device_not_a_secret() -> None:
    reply = "KIND: clarify\nSEARCH: card payments\nASK: Is the PIN pad screen blank?"
    assert read_understanding(reply, MESSAGE, may_clarify=True).kind is Kind.CLARIFY


def test_does_not_clarify_past_the_limit_or_without_a_question() -> None:
    asking = "KIND: clarify\nSEARCH: printer\nASK: Which printer?"
    assert read_understanding(asking, MESSAGE, may_clarify=False).kind is Kind.FIX
    assert (
        read_understanding("KIND: clarify\nSEARCH: printer", MESSAGE, may_clarify=True).kind
        is Kind.FIX
    )


def test_reads_a_cited_procedure() -> None:
    reply = (
        "The terminal has lost the card reader [1].\n\n"
        "1. Check the cable [1]\n"
        "2) Unplug the reader for ten seconds,\n   then plug it in again [1][2]\n"
        "3. If E-42 remains, use another till [2]."
    )
    plan = read_plan(reply, source_count=2)
    assert plan is not None
    assert plan.intro == "The terminal has lost the card reader [1]."
    assert [s.text for s in plan.steps] == [
        "Check the cable [1]",
        "Unplug the reader for ten seconds, then plug it in again [1][2]",
        "If E-42 remains, use another till [2].",
    ]
    assert plan.steps[1].cited == {1, 2}


def test_drops_uncited_steps_and_an_uncited_intro() -> None:
    reply = (
        "It is probably the cable.\n1. Check the cable [1]\n2. Reinstall the drivers\n"
        "3. Restart [9]"
    )
    plan = read_plan(reply, source_count=1)
    assert plan is not None
    assert plan.intro is None
    assert [s.text for s in plan.steps] == ["Check the cable [1]"]


def test_no_cited_step_is_no_procedure() -> None:
    assert read_plan("NO_ANSWER", 2) is None
    assert read_plan("1. Restart it\n2. Call IT", 2) is None
    assert read_plan("Restart the till [1].", 2) is None


def test_keeps_at_most_the_step_limit() -> None:
    reply = "\n".join(f"{n}. PlannedStep {n} [1]" for n in range(1, MAX_STEPS + 4))
    plan = read_plan(reply, 1)
    assert plan is not None
    assert len(plan.steps) == MAX_STEPS


def test_tells_the_model_what_was_tried() -> None:
    message = plan_message("till won't take cards", [], ["Check the cable"])
    assert "Already tried, without fixing it:\n- Check the cable" in message
    assert plan_message("x", [], []).count("Nothing yet.") == 1


def test_uncited_strips_citations() -> None:
    assert uncited("Check the cable [1][2].") == "Check the cable."
