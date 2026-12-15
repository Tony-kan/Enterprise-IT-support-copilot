"""Chat models for tests: scripted replies, and a record of every prompt."""

from collections.abc import Callable

from app.core.llm import ChatError, Completion, Speaker

Turns = list[tuple[Speaker, str]]


class ScriptedChat:
    """Replies with `reply(prompt)`, where prompt is the last user turn."""

    def __init__(self, reply: Callable[[str], str] | str = "Do this [1].") -> None:
        self.model_id = "test-chat"
        self._reply = reply
        self.calls: list[tuple[str, Turns]] = []

    @property
    def prompts(self) -> list[str]:
        """Every turn of every call, as one text, to check what the model saw."""
        return ["\n".join(text for _, text in turns) for _, turns in self.calls]

    async def complete(self, system: str, turns: Turns) -> Completion:
        self.calls.append((system, list(turns)))
        last = turns[-1][1]
        text = self._reply(last) if callable(self._reply) else self._reply
        return Completion(
            text=text, model=self.model_id, input_tokens=120, output_tokens=30, latency_ms=5
        )


class DownChat:
    model_id = "test-chat"

    async def complete(self, system: str, turns: Turns) -> Completion:
        raise ChatError("The language model provider could not be reached.", transient=True)
