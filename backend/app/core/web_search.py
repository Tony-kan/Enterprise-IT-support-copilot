"""Public web search behind a provider interface (PROJECT_OVERVIEW.md §18.2; ADR 0007, ADR 0021).

The agent calls `WebSearch.search` and never a provider directly, so Brave
Search or Exa can be added beside Tavily without touching it. A search
returns structured, dated results with their URLs, or raises
`WebSearchError`: a failure is never reported as "no results" (§18.7).

What is searched for is decided before it gets here: this module sends the
query it is given. The query has already passed the sensitivity check
(app/modules/agent/web.py) and been written to the audit log.

Tavily is called over its HTTP API with httpx, which the backend already
uses, rather than through its SDK.
"""

from dataclasses import dataclass
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from typing import Any, Protocol
from urllib.parse import urlsplit

import httpx2 as httpx

from app.core.config import Settings

TAVILY_URL = "https://api.tavily.com/search"
# Longest text kept from one result: enough to answer from, not a whole page.
CONTENT_LENGTH = 2000


@dataclass(frozen=True)
class WebResult:
    title: str
    url: str
    # Relevant text from the page, not just its title (§18.2).
    content: str
    # When the page was published or last updated, if the provider knows.
    published_on: date | None
    # The provider's relevance, 0 to 1.
    score: float

    @property
    def site(self) -> str:
        return (urlsplit(self.url).hostname or "").removeprefix("www.")


class WebSearchError(Exception):
    """The search could not be done. `str()` is safe to store for administrators."""

    def __init__(self, reason: str, *, transient: bool) -> None:
        super().__init__(reason)
        # Worth trying again later: a timeout, rate limit or provider fault.
        self.transient = transient


class WebSearch(Protocol):
    # Recorded with every search, and shown to administrators.
    provider: str

    async def search(self, query: str, *, recent: bool) -> list[WebResult]:
        """Search the public web. `recent` asks for what is current (§18.7, freshness)."""
        ...


def _published(value: object) -> date | None:
    """Tavily's estimate of a publication date ("Tue, 11 Mar 2025 17:00:00 GMT"), if any."""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return parsedate_to_datetime(value).date()
    except (TypeError, ValueError):
        pass
    try:
        return datetime.fromisoformat(value.strip()).date()
    except ValueError:
        return None


def _result(raw: Any) -> WebResult | None:
    if not isinstance(raw, dict):
        return None
    url, title, content = raw.get("url"), raw.get("title"), raw.get("content")
    if not isinstance(url, str) or not isinstance(content, str):
        return None
    score = raw.get("score")
    return WebResult(
        title=title.strip() if isinstance(title, str) and title.strip() else url,
        url=url.strip(),
        content=content.strip()[:CONTENT_LENGTH],
        published_on=_published(raw.get("published_date")),
        score=float(score) if isinstance(score, int | float) else 0.0,
    )


LATE = "The search provider did not answer in time."
UNREACHABLE = "The search provider could not be reached."
UNREADABLE = "The search provider's reply could not be read."

# Tavily's own statuses: 432 and 433 are plan and pay-as-you-go limits.
_REASONS = {
    400: ("The search provider rejected the request.", False),
    401: ("The search provider refused the API key.", False),
    422: ("The search provider rejected the request.", False),
    429: ("The search provider is rate limiting requests.", True),
    432: ("The search provider's plan limit is reached.", False),
    433: ("The search provider's pay-as-you-go limit is reached.", False),
}


class TavilySearch:
    provider = "tavily"

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        if settings.tavily_api_key is None:
            raise ValueError("Tavily needs TAVILY_API_KEY")
        self._key = settings.tavily_api_key
        self._http = http
        self._depth = settings.tavily_search_depth
        self._max_results = settings.tavily_max_results
        self._include = settings.tavily_include_domain_list
        self._exclude = settings.tavily_exclude_domain_list
        self._timeout = settings.tavily_timeout_seconds

    async def search(self, query: str, *, recent: bool) -> list[WebResult]:
        body: dict[str, Any] = {
            "query": query,
            "search_depth": self._depth,
            "max_results": self._max_results,
            "topic": "general",
            "include_answer": False,
            "include_raw_content": False,
            "include_images": False,
            "include_published_date": True,
        }
        if recent:
            body["time_range"] = "year"
        if self._include:
            body["include_domains"] = self._include
        if self._exclude:
            body["exclude_domains"] = self._exclude
        try:
            response = await self._http.post(
                TAVILY_URL,
                json=body,
                headers={"Authorization": f"Bearer {self._key.get_secret_value()}"},
                timeout=self._timeout,
            )
        except httpx.TimeoutException as exc:
            raise WebSearchError(LATE, transient=True) from exc
        except httpx.HTTPError as exc:
            raise WebSearchError(UNREACHABLE, transient=True) from exc
        if response.status_code != 200:
            reason, transient = _REASONS.get(
                response.status_code,
                (f"The search provider failed (HTTP {response.status_code}).", True),
            )
            raise WebSearchError(reason, transient=transient)
        try:
            results = response.json().get("results")
        except (ValueError, AttributeError) as exc:
            raise WebSearchError(UNREADABLE, transient=True) from exc
        if not isinstance(results, list):
            raise WebSearchError(UNREADABLE, transient=True)
        return [result for raw in results if (result := _result(raw)) is not None]


def create_web_search(settings: Settings, http: httpx.AsyncClient) -> WebSearch | None:
    """The configured search provider, or None when public web search is off."""
    return TavilySearch(settings, http) if settings.web_search_on else None
