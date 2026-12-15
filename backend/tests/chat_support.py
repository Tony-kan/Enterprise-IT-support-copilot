"""Chat models for tests: scripted replies, and a record of every prompt."""

from collections.abc import Callable

from app.core.llm import ChatError, Completion, Speaker
from app.modules.agent.handover import CLASSIFY_PROMPT
from app.modules.agent.understanding import UNDERSTAND_PROMPT

Turns = list[tuple[Speaker, str]]
Script = Callable[[str], str] | str


def as_question(message: str) -> str:
    """Understanding that treats every message as a question, searched as written."""
    return f"KIND: info\nSEARCH: {message.removeprefix('Message: ')}"


def as_problem(message: str) -> str:
    """Understanding that treats every message as something to fix."""
    return f"KIND: fix\nSEARCH: {message.removeprefix('Message: ')}"


UNCLASSIFIED = "TITLE: NONE\nCATEGORY: NONE\nIMPACT: NONE\nSERVICE: NONE"


class ScriptedChat:
    """Replies with a script given the last user turn.

    `understand` answers the understanding call (understanding.py), recorded
    in `understand_calls`; `classify` answers a handover's classification
    (handover.py), recorded in `classify_calls`; `reply` answers everything
    else (answers and troubleshooting plans), recorded in `calls`.
    """

    def __init__(
        self,
        reply: Script = "Do this [1].",
        understand: Script = as_question,
        classify: Script = UNCLASSIFIED,
    ) -> None:
        self.model_id = "test-chat"
        self._reply = reply
        self._understand = understand
        self._classify = classify
        self.calls: list[tuple[str, Turns]] = []
        self.understand_calls: list[tuple[str, Turns]] = []
        self.classify_calls: list[tuple[str, Turns]] = []

    @property
    def prompts(self) -> list[str]:
        """Every turn of every answer or plan call, as one text, to check what the model saw."""
        return ["\n".join(text for _, text in turns) for _, turns in self.calls]

    async def complete(self, system: str, turns: Turns) -> Completion:
        if system == UNDERSTAND_PROMPT:
            record, script = self.understand_calls, self._understand
        elif system == CLASSIFY_PROMPT:
            record, script = self.classify_calls, self._classify
        else:
            record, script = self.calls, self._reply
        record.append((system, list(turns)))
        last = turns[-1][1]
        text = script(last) if callable(script) else script
        return Completion(
            text=text, model=self.model_id, input_tokens=120, output_tokens=30, latency_ms=5
        )


class DownChat:
    model_id = "test-chat"

    async def complete(self, system: str, turns: Turns) -> Completion:
        raise ChatError("The language model provider could not be reached.", transient=True)
