"""The Tavily adapter: what it sends, what it reads back, and failures made safe (ADR 0021)."""

import asyncio
import json
from datetime import date
from typing import Any

import httpx2 as httpx
import pytest
from pydantic import ValidationError

from app.core.web_search import TAVILY_URL, TavilySearch, WebSearchError, create_web_search
from tests.conftest import make_settings

KEY = "tvly-test-not-a-real-key"


def tavily(handler: Any, **settings: Any) -> TavilySearch:
    values = {"tavily_enabled": True, "tavily_api_key": KEY, **settings}
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return TavilySearch(make_settings(**values), http)


def search(client: TavilySearch, query: str = "http 502", *, recent: bool = False) -> Any:
    return asyncio.run(client.search(query, recent=recent))


def test_web_search_is_off_unless_switched_on_with_a_key() -> None:
    http = httpx.AsyncClient()
    assert create_web_search(make_settings(), http) is None
    assert create_web_search(make_settings(tavily_api_key=KEY), http) is None
    assert create_web_search(make_settings(tavily_enabled=True, tavily_api_key=KEY), http)


def test_switching_it_on_without_a_key_is_a_configuration_error() -> None:
    with pytest.raises(ValidationError, match="TAVILY_API_KEY"):
        make_settings(tavily_enabled=True, tavily_api_key=" ")


def test_the_query_and_settings_are_sent_and_the_key_only_in_the_header() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"results": []})

    client = tavily(
        handler,
        tavily_search_depth="advanced",
        tavily_max_results=3,
        tavily_include_domains="learn.example.com, docs.example.org",
        tavily_exclude_domains="forum.example.net",
    )
    search(client, "latest client release", recent=True)

    [request] = seen
    assert str(request.url) == TAVILY_URL
    assert request.headers["Authorization"] == f"Bearer {KEY}"
    body = json.loads(request.content)
    assert KEY not in request.content.decode()
    assert body == {
        "query": "latest client release",
        "search_depth": "advanced",
        "max_results": 3,
        "topic": "general",
        "include_answer": False,
        "include_raw_content": False,
        "include_images": False,
        "include_published_date": True,
        "time_range": "year",
        "include_domains": ["learn.example.com", "docs.example.org"],
        "exclude_domains": ["forum.example.net"],
    }


def test_results_are_read_with_their_dates_and_unreadable_ones_dropped() -> None:
    results = [
        {
            "title": "502 Bad Gateway",
            "url": "https://docs.example.org/502",
            "content": "A 502 means a bad gateway.",
            "score": 0.81,
            "published_date": "Tue, 11 Mar 2025 17:00:00 GMT",
        },
        {"title": "", "url": "https://docs.example.org/x", "content": "x" * 5000, "score": 0.5},
        {"title": "No address", "content": "text"},
        "not an object",
    ]
    client = tavily(lambda _: httpx.Response(200, json={"results": results}))

    first, second = search(client)

    assert (first.title, first.site, first.published_on, first.score) == (
        "502 Bad Gateway",
        "docs.example.org",
        date(2025, 3, 11),
        0.81,
    )
    # An untitled page is named by its address; long text is cut.
    assert (second.title, second.published_on, len(second.content)) == (
        "https://docs.example.org/x",
        None,
        2000,
    )


@pytest.mark.parametrize(
    ("status", "transient", "reason"),
    [
        (401, False, "refused the API key"),
        (429, True, "rate limiting"),
        (432, False, "plan limit"),
        (433, False, "pay-as-you-go limit"),
        (500, True, "HTTP 500"),
    ],
)
def test_provider_errors_are_failures_never_empty_results(
    status: int, transient: bool, reason: str
) -> None:
    client = tavily(lambda _: httpx.Response(status, json={"detail": {"error": "x"}}))

    with pytest.raises(WebSearchError, match=reason) as raised:
        search(client)

    assert raised.value.transient is transient


def test_a_timeout_or_unreadable_reply_is_a_failure() -> None:
    def late(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(WebSearchError, match="in time"):
        search(tavily(late))
    with pytest.raises(WebSearchError, match="could not be read"):
        search(tavily(lambda _: httpx.Response(200, content=b"<html>")))
    with pytest.raises(WebSearchError, match="could not be read"):
        search(tavily(lambda _: httpx.Response(200, json={"results": "none"})))
