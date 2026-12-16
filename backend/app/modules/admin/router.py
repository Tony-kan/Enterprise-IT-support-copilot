"""Administration and analytics (PROJECT_OVERVIEW.md §5.3, §5.4, §7.9; docs/adr/0020).

IT and organisation administrators read the organisation, its configuration
and the audit log. Only IT administrators change support teams and ticket
categories, and only they see analytics, which counts Copilot's use and
failures across everyone's conversations.
"""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Any, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Query, Request, status

from app.core.config import Settings
from app.core.errors import Problem
from app.db.session import SessionDep
from app.modules.admin import analytics, audit_log, organisation
from app.modules.admin.schemas import (
    CategoryChange,
    NewCategory,
    NewTeam,
    SystemOut,
    TeamChange,
    WebSearchOut,
)
from app.modules.identity.dependencies import require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser

router = APIRouter(prefix="/admin", tags=["admin"])

# Reading the organisation and the audit log (overview §5.3, §5.4).
Administrator = Annotated[
    CurrentUser, Depends(require_any_role(Role.IT_ADMINISTRATOR, Role.ORG_ADMINISTRATOR))
]
# Support teams, categories and analytics are IT administration (§5.3).
ItAdministrator = Annotated[CurrentUser, Depends(require_any_role(Role.IT_ADMINISTRATOR))]


def app_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


SettingsDep = Annotated[Settings, Depends(app_settings)]

ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": Problem, "description": "No valid access token"},
    403: {"model": Problem, "description": "The caller's roles do not allow this"},
}
WRITE_ERRORS: dict[int | str, dict[str, Any]] = {
    **ERRORS,
    409: {"model": Problem, "description": "The name is taken, or the team still receives tickets"},
    422: {"model": Problem, "description": "Invalid fields, or a team that is retired or unknown"},
}


def _now() -> datetime:
    return datetime.now(UTC)


# ---- People and departments ---------------------------------------------------------


@router.get("/people", responses=ERRORS)
async def people(
    _: Administrator,
    session: SessionDep,
    q: Annotated[str | None, Query(max_length=100)] = None,
    role: Role | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> organisation.PeoplePage:
    """Everyone who has signed in, by name, with department and roles as of their last sign-in.

    The identity provider manages people and roles; they are not edited here.
    """
    return await organisation.list_people(
        session, query=q, role=role.value if role else None, limit=limit, offset=offset
    )


@router.get("/departments", responses=ERRORS)
async def departments(_: Administrator, session: SessionDep) -> list[organisation.DepartmentRow]:
    """Departments as the identity provider names them, with how many people are in each."""
    return await organisation.list_departments(session)


# ---- Support teams and categories ----------------------------------------------------


@router.get("/teams", responses=ERRORS)
async def teams(_: Administrator, session: SessionDep) -> list[organisation.TeamRow]:
    """Every support team, active first, with its open tickets and the categories routed to it."""
    return await organisation.list_teams(session)


@router.post("/teams", status_code=status.HTTP_201_CREATED, responses=WRITE_ERRORS)
async def create_team(
    body: NewTeam, user: ItAdministrator, session: SessionDep
) -> organisation.TeamRow:
    return await organisation.create_team(session, user, body.name, now=_now())


@router.patch(
    "/teams/{team_id}",
    responses={**WRITE_ERRORS, 404: {"model": Problem, "description": "No such team"}},
)
async def update_team(
    team_id: uuid.UUID, body: TeamChange, user: ItAdministrator, session: SessionDep
) -> organisation.TeamRow:
    """Rename, retire or bring back a team.

    A team that still receives an active category's tickets cannot be retired
    (409 `team_in_use`): send that category elsewhere first.
    """
    return await organisation.update_team(
        session, user, team_id, name=body.name, retired=body.retired, now=_now()
    )


@router.get("/categories", responses=ERRORS)
async def categories(_: Administrator, session: SessionDep) -> list[organisation.CategoryRow]:
    """Every ticket category, active first, with the team its tickets go to."""
    return await organisation.list_categories(session)


@router.post("/categories", status_code=status.HTTP_201_CREATED, responses=WRITE_ERRORS)
async def create_category(
    body: NewCategory, user: ItAdministrator, session: SessionDep
) -> organisation.CategoryRow:
    return await organisation.create_category(
        session, user, body.name, body.default_team_id, now=_now()
    )


@router.patch(
    "/categories/{category_id}",
    responses={**WRITE_ERRORS, 404: {"model": Problem, "description": "No such category"}},
)
async def update_category(
    category_id: uuid.UUID, body: CategoryChange, user: ItAdministrator, session: SessionDep
) -> organisation.CategoryRow:
    """Rename, re-route, retire or bring back a category. Re-routing affects new tickets only."""
    return await organisation.update_category(
        session,
        user,
        category_id,
        fields=body.model_fields_set,
        name=body.name,
        default_team_id=body.default_team_id,
        retired=body.retired,
        now=_now(),
    )


# ---- Audit log and configuration ------------------------------------------------------


@router.get("/audit", responses={**ERRORS, 422: {"model": Problem, "description": "Bad cursor"}})
async def audit(
    _: Administrator,
    session: SessionDep,
    area: Literal["identity", "knowledge", "agent", "admin"] | None = None,
    actor_id: uuid.UUID | None = None,
    before: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> audit_log.AuditPage:
    """The audit log, newest first. Pass `next_cursor` back as `before` for older entries."""
    return await audit_log.list_entries(
        session, area=area, actor_id=actor_id, before=before, limit=limit
    )


@router.get("/system", responses=ERRORS)
async def system(_: Administrator, request: Request, settings: SettingsDep) -> SystemOut:
    """Which models and services this deployment uses. Secrets are never included."""
    return SystemOut(
        chat_model=settings.llm_chat_model,
        embedding_model=settings.embedding_model,
        model_endpoint_host=urlsplit(settings.llm_base_url).hostname
        if settings.llm_base_url
        else None,
        model_prices_configured=settings.llm_input_price_per_million is not None
        and settings.llm_output_price_per_million is not None,
        document_storage=request.app.state.object_store is not None,
        background_processing=request.app.state.processing_queue is not None,
        web_search=WebSearchOut(
            provider=search.provider if (search := request.app.state.web_search) else None,
            depth=settings.tavily_search_depth,
            max_results=settings.tavily_max_results,
            include_domains=settings.tavily_include_domain_list,
            exclude_domains=settings.tavily_exclude_domain_list,
            blocked_terms=settings.web_search_blocked_term_list,
            max_age_days=settings.web_search_max_age_days,
        ),
    )


# ---- Analytics ----------------------------------------------------------------------------


@router.get("/analytics", responses=ERRORS)
async def overview(
    _: ItAdministrator,
    request: Request,
    session: SessionDep,
    settings: SettingsDep,
    days: Annotated[int, Query(description="7, 30 or 90")] = 7,
) -> analytics.Overview:
    """Support, Copilot, knowledge, AI use and quality over the last `days` days."""
    if days not in analytics.WINDOWS:
        raise analytics.InvalidWindowError()
    search = request.app.state.web_search
    return await analytics.overview(
        session, settings, days=days, now=_now(), web_provider=search.provider if search else None
    )
