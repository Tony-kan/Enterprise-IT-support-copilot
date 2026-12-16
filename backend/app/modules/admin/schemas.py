import uuid
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]


class NewTeam(BaseModel):
    name: Name


class TeamChange(BaseModel):
    """Send only what changes."""

    name: Name | None = None
    retired: bool | None = Field(
        default=None,
        description="True retires the team: it keeps its tickets, but none can be sent to it.",
    )


class NewCategory(BaseModel):
    name: Name
    default_team_id: uuid.UUID | None = Field(
        default=None, description="The team its tickets go to. Null: IT routes each one."
    )


class CategoryChange(BaseModel):
    """Send only what changes; `default_team_id: null` routes the category to no team."""

    name: Name | None = None
    default_team_id: uuid.UUID | None = None
    retired: bool | None = None


class SystemOut(BaseModel):
    """How this deployment is configured, without any secret."""

    chat_model: str | None
    embedding_model: str | None
    # The host of the model endpoint, never its key.
    model_endpoint_host: str | None
    model_prices_configured: bool
    document_storage: bool
    background_processing: bool
    web_search: "WebSearchOut"


class WebSearchOut(BaseModel):
    """Public web search (ADR 0021). The provider's key is never included."""

    # None when it is off: chat answers from the organization's documents only.
    provider: str | None
    depth: str
    max_results: int
    # Only these sites are searched; empty means the whole web.
    include_domains: list[str]
    exclude_domains: list[str]
    # Words that stop a search, besides what is detected by rule.
    blocked_terms: list[str]
    max_age_days: int
