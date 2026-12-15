"""The chat model that writes answers, through any OpenAI-compatible endpoint (ADR 0016).

Gemini, OpenAI and local servers all accept chat completions in the OpenAI
shape, so one LangChain client covers them; only settings differ. Answers are
plain text: providers differ in how they support structured output and tool
calling (PROJECT_OVERVIEW.md §11), and plain text with [n] citations works
the same everywhere.
"""

import time
from dataclasses import dataclass
from typing import Literal, Protocol

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

from app.core.config import Settings
from app.core.providers import ProviderError, guarded

Speaker = Literal["user", "assistant"]


class ChatError(ProviderError):
    """The model could not answer. `str(error)` is safe to show an administrator."""


@dataclass(frozen=True)
class Completion:
    text: str
    model: str
    input_tokens: int | None
    output_tokens: int | None
    latency_ms: int


class ChatModel(Protocol):
    model_id: str

    async def complete(self, system: str, turns: list[tuple[Speaker, str]]) -> Completion: ...


class ProviderChatModel:
    def __init__(self, settings: Settings, model: BaseChatModel | None = None) -> None:
        if settings.llm_chat_model is None:
            raise ValueError("LLM_CHAT_MODEL is not set")
        self.model_id = settings.llm_chat_model
        self._model = model or ChatOpenAI(
            model=settings.llm_chat_model,
            # A local server may need no key; the client insists on one.
            api_key=settings.llm_api_key or SecretStr("not-needed"),
            base_url=settings.llm_base_url,
            timeout=settings.llm_timeout_seconds,
            max_retries=settings.llm_max_retries,
        )

    async def complete(self, system: str, turns: list[tuple[Speaker, str]]) -> Completion:
        messages: list[BaseMessage] = [SystemMessage(system)]
        messages += [
            HumanMessage(text) if speaker == "user" else AIMessage(text) for speaker, text in turns
        ]
        started = time.monotonic()
        reply = await guarded(
            self._model.ainvoke(messages),
            ChatError,
            provider="language model provider",
            setting="LLM_CHAT_MODEL",
        )
        latency_ms = int((time.monotonic() - started) * 1000)
        if not isinstance(reply.content, str):
            raise ChatError("The language model returned an unusable reply.", transient=False)
        usage = reply.usage_metadata if isinstance(reply, AIMessage) else None
        return Completion(
            text=reply.content,
            model=self.model_id,
            input_tokens=usage["input_tokens"] if usage else None,
            output_tokens=usage["output_tokens"] if usage else None,
            latency_ms=latency_ms,
        )


def create_chat_model(settings: Settings) -> ChatModel | None:
    """The configured chat model, or None when answers are switched off."""
    return ProviderChatModel(settings) if settings.llm_chat_model else None
