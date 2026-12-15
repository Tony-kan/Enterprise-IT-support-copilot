"""The chat model adapter: messages in order, usage read, provider errors made safe."""

import asyncio
from typing import Any

import httpx2 as httpx
import openai
import pytest
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, BaseMessage
from pydantic import Field

from app.core.llm import ChatError, ProviderChatModel, create_chat_model
from tests.conftest import make_settings

REQUEST = httpx.Request("POST", "https://models.example/v1/chat/completions")


class Recording(GenericFakeChatModel):
    seen: list[list[BaseMessage]] = Field(default_factory=list)

    async def ainvoke(self, input: Any, *args: Any, **kwargs: Any) -> AIMessage:
        self.seen.append(list(input))
        return AIMessage(
            "Do this [1].",
            usage_metadata={"input_tokens": 40, "output_tokens": 8, "total_tokens": 48},
        )


class Failing(GenericFakeChatModel):
    error: Exception

    async def ainvoke(self, input: Any, *args: Any, **kwargs: Any) -> AIMessage:
        raise self.error


def model(fake: GenericFakeChatModel) -> ProviderChatModel:
    return ProviderChatModel(make_settings(llm_chat_model="test-chat"), fake)


def test_no_chat_model_means_answers_are_off() -> None:
    assert create_chat_model(make_settings()) is None
    assert create_chat_model(make_settings(llm_chat_model=" ")) is None


def test_the_system_prompt_comes_first_and_turns_keep_their_speakers() -> None:
    fake = Recording(messages=iter([]))

    done = asyncio.run(
        model(fake).complete("Rules", [("user", "Q1"), ("assistant", "A1"), ("user", "Q2")])
    )

    [messages] = fake.seen
    assert [(m.type, m.content) for m in messages] == [
        ("system", "Rules"),
        ("human", "Q1"),
        ("ai", "A1"),
        ("human", "Q2"),
    ]
    assert (done.text, done.model, done.input_tokens, done.output_tokens) == (
        "Do this [1].",
        "test-chat",
        40,
        8,
    )


@pytest.mark.parametrize(
    ("error", "transient"),
    [
        (
            openai.BadRequestError(
                "secret prompt",
                response=httpx.Response(400, request=REQUEST, json={"e": "secret prompt"}),
                body=None,
            ),
            False,
        ),
        (
            openai.RateLimitError(
                "secret prompt",
                response=httpx.Response(429, request=REQUEST, json={"e": "secret prompt"}),
                body=None,
            ),
            True,
        ),
        (openai.APIConnectionError(request=REQUEST), True),
    ],
)
def test_provider_errors_are_safe_and_classified(error: Exception, transient: bool) -> None:
    fake = Failing(messages=iter([]), error=error)

    with pytest.raises(ChatError) as raised:
        asyncio.run(model(fake).complete("Rules", [("user", "Q")]))

    assert raised.value.transient is transient
    assert "secret" not in str(raised.value)
    assert "language model provider" in str(raised.value)
