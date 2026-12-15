"""The organisation as administrators see it (PROJECT_OVERVIEW.md §5.3, §5.4; docs/adr/0020).

People, their departments and roles come from the identity provider: they are
shown here, not edited, because the provider would overwrite any change at the
person's next sign-in (ADR 0011). Support teams and ticket categories belong to
this application, and IT administrators create, rename, re-route and retire
them here.

A team or category is retired rather than deleted: tickets keep pointing at it
and keep its name in their history, but nothing new is sent to it.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditAction, record_audit_event
from app.core.errors import ConflictError, NotFoundError
from app.modules.identity.models import Department, User, UserRole
from app.modules.identity.service import CurrentUser
from app.modules.tickets.models import OPEN_STATUSES, SupportTeam, Ticket, TicketCategory
from app.modules.tickets.service import Named, UnknownReferenceError

# ---- Errors -------------------------------------------------------------------


class NameTakenError(ConflictError):
    code = "name_taken"

    def __init__(self, noun: str) -> None:
        super().__init__(f"There is already a {noun} with that name, perhaps a retired one.")


class TeamNotFoundError(NotFoundError):
    code = "team_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such support team.")


class CategoryNotFoundError(NotFoundError):
    code = "category_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such ticket category.")


class TeamInUseError(ConflictError):
    code = "team_in_use"

    def __init__(self, categories: list[str]) -> None:
        names = ", ".join(categories)
        super().__init__(
            f"Tickets in {names} go to this team. Send them to another team before retiring it."
        )


# ---- People and departments ---------------------------------------------------


@dataclass(frozen=True)
class Person:
    id: uuid.UUID
    display_name: str
    username: str
    email: str | None
    department: str | None
    roles: list[str]
    last_seen_at: datetime


@dataclass(frozen=True)
class PeoplePage:
    people: list[Person]
    total: int


async def list_people(
    session: AsyncSession, *, query: str | None, role: str | None, limit: int, offset: int
) -> PeoplePage:
    """Everyone who has signed in, by name. Roles are as of their last sign-in."""
    roles = (
        select(func.array_agg(UserRole.role)).where(UserRole.user_id == User.id).scalar_subquery()
    )
    filters: list[Any] = []
    if query:
        pattern = f"%{_escape_like(query.strip())}%"
        filters.append(
            or_(
                User.display_name.ilike(pattern, escape="\\"),
                User.username.ilike(pattern, escape="\\"),
                User.email.ilike(pattern, escape="\\"),
            )
        )
    if role:
        filters.append(
            select(UserRole.user_id)
            .where(UserRole.user_id == User.id, UserRole.role == role)
            .exists()
        )
    total = await session.scalar(select(func.count()).select_from(User).where(*filters))
    rows = await session.execute(
        select(User, Department.name, roles)
        .outerjoin(Department, Department.id == User.department_id)
        .where(*filters)
        .order_by(func.lower(User.display_name), User.id)
        .limit(limit)
        .offset(offset)
    )
    return PeoplePage(
        people=[
            Person(
                id=user.id,
                display_name=user.display_name,
                username=user.username,
                email=user.email,
                department=department,
                roles=sorted(user_roles or []),
                last_seen_at=user.last_seen_at,
            )
            for user, department, user_roles in rows
        ],
        total=total or 0,
    )


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@dataclass(frozen=True)
class DepartmentRow:
    id: uuid.UUID
    name: str
    people: int


async def list_departments(session: AsyncSession) -> list[DepartmentRow]:
    """Departments as the identity provider names them, with how many people are in each."""
    people = func.count(User.id)
    rows = await session.execute(
        select(Department.id, Department.name, people)
        .outerjoin(User, User.department_id == Department.id)
        .group_by(Department.id)
        .order_by(func.lower(Department.name))
    )
    return [DepartmentRow(id_, name, count) for id_, name, count in rows]


# ---- Support teams --------------------------------------------------------------


@dataclass(frozen=True)
class TeamRow:
    id: uuid.UUID
    name: str
    retired_at: datetime | None
    open_tickets: int
    # The active categories whose tickets this team receives.
    categories: list[str]


async def _open_tickets(session: AsyncSession, column: Any) -> dict[uuid.UUID, int]:
    rows = await session.execute(
        select(column, func.count())
        .where(Ticket.status.in_([status.value for status in OPEN_STATUSES]), column.is_not(None))
        .group_by(column)
    )
    return {id_: count for id_, count in rows}


async def list_teams(session: AsyncSession) -> list[TeamRow]:
    """Every team, active ones first."""
    teams = list(
        await session.scalars(
            select(SupportTeam).order_by(
                SupportTeam.retired_at.is_not(None), func.lower(SupportTeam.name)
            )
        )
    )
    open_tickets = await _open_tickets(session, Ticket.team_id)
    routed: dict[uuid.UUID, list[str]] = {}
    for team_id, name in await session.execute(
        select(TicketCategory.default_team_id, TicketCategory.name)
        .where(TicketCategory.retired_at.is_(None), TicketCategory.default_team_id.is_not(None))
        .order_by(func.lower(TicketCategory.name))
    ):
        if team_id is not None:
            routed.setdefault(team_id, []).append(name)
    return [
        TeamRow(
            id=team.id,
            name=team.name,
            retired_at=team.retired_at,
            open_tickets=open_tickets.get(team.id, 0),
            categories=routed.get(team.id, []),
        )
        for team in teams
    ]


async def _name_taken(
    session: AsyncSession,
    model: type[SupportTeam] | type[TicketCategory],
    name: str,
    *,
    other_than: uuid.UUID | None = None,
) -> bool:
    # Names differing only in case would read as the same team to people.
    found = await session.scalar(
        select(model.id).where(
            func.lower(model.name) == name.lower(),
            *([model.id != other_than] if other_than else []),
        )
    )
    return found is not None


async def _commit(session: AsyncSession, noun: str) -> None:
    try:
        await session.commit()
    except IntegrityError as exc:
        # Another administrator took the name between the check and the write.
        await session.rollback()
        raise NameTakenError(noun) from exc


async def _team_row(session: AsyncSession, team_id: uuid.UUID) -> TeamRow:
    return next(row for row in await list_teams(session) if row.id == team_id)


async def create_team(
    session: AsyncSession, actor: CurrentUser, name: str, *, now: datetime
) -> TeamRow:
    if await _name_taken(session, SupportTeam, name):
        raise NameTakenError("team")
    team = SupportTeam(name=name, created_at=now)
    session.add(team)
    await session.flush()
    record_audit_event(
        session,
        action=AuditAction.TEAM_CREATED,
        actor_user_id=actor.id,
        occurred_at=now,
        target_type="support_team",
        target_id=str(team.id),
        details={"name": name},
    )
    await _commit(session, "team")
    return await _team_row(session, team.id)


async def update_team(
    session: AsyncSession,
    actor: CurrentUser,
    team_id: uuid.UUID,
    *,
    name: str | None,
    retired: bool | None,
    now: datetime,
) -> TeamRow:
    """Rename, retire or bring back a team. Changing nothing changes nothing."""
    team = await session.get(SupportTeam, team_id, with_for_update=True)
    if team is None:
        raise TeamNotFoundError()
    changes: dict[str, Any] = {}
    if name is not None and name != team.name:
        if await _name_taken(session, SupportTeam, name, other_than=team.id):
            raise NameTakenError("team")
        changes["name"] = {"from": team.name, "to": name}
        team.name = name
    if retired is not None and retired != (team.retired_at is not None):
        if retired:
            routed = list(
                await session.scalars(
                    select(TicketCategory.name)
                    .where(
                        TicketCategory.default_team_id == team.id,
                        TicketCategory.retired_at.is_(None),
                    )
                    .order_by(func.lower(TicketCategory.name))
                )
            )
            # Retiring it would leave those categories routing to nobody.
            if routed:
                raise TeamInUseError(routed)
        changes["retired"] = {"from": not retired, "to": retired}
        team.retired_at = now if retired else None
    if changes:
        record_audit_event(
            session,
            action=AuditAction.TEAM_UPDATED,
            actor_user_id=actor.id,
            occurred_at=now,
            target_type="support_team",
            target_id=str(team.id),
            details={"name": team.name, "changes": changes},
        )
        await _commit(session, "team")
    else:
        await session.rollback()
    return await _team_row(session, team_id)


# ---- Ticket categories ------------------------------------------------------------


@dataclass(frozen=True)
class CategoryRow:
    id: uuid.UUID
    name: str
    default_team: Named | None
    retired_at: datetime | None
    open_tickets: int


async def list_categories(session: AsyncSession) -> list[CategoryRow]:
    """Every ticket category with the team its tickets go to, active ones first."""
    rows = await session.execute(
        select(TicketCategory, SupportTeam.id, SupportTeam.name)
        .outerjoin(SupportTeam, SupportTeam.id == TicketCategory.default_team_id)
        .order_by(TicketCategory.retired_at.is_not(None), func.lower(TicketCategory.name))
    )
    open_tickets = await _open_tickets(session, Ticket.category_id)
    return [
        CategoryRow(
            id=category.id,
            name=category.name,
            default_team=Named(team_id, team_name) if team_id else None,
            retired_at=category.retired_at,
            open_tickets=open_tickets.get(category.id, 0),
        )
        for category, team_id, team_name in rows
    ]


async def _category_row(session: AsyncSession, category_id: uuid.UUID) -> CategoryRow:
    return next(row for row in await list_categories(session) if row.id == category_id)


async def _active_team(session: AsyncSession, team_id: uuid.UUID) -> SupportTeam:
    team = await session.get(SupportTeam, team_id)
    if team is None:
        raise UnknownReferenceError("That team does not exist.")
    if team.retired_at is not None:
        raise UnknownReferenceError("That team has been retired.")
    return team


async def create_category(
    session: AsyncSession,
    actor: CurrentUser,
    name: str,
    default_team_id: uuid.UUID | None,
    *,
    now: datetime,
) -> CategoryRow:
    if await _name_taken(session, TicketCategory, name):
        raise NameTakenError("category")
    team = await _active_team(session, default_team_id) if default_team_id else None
    category = TicketCategory(name=name, default_team_id=team.id if team else None, created_at=now)
    session.add(category)
    await session.flush()
    record_audit_event(
        session,
        action=AuditAction.CATEGORY_CREATED,
        actor_user_id=actor.id,
        occurred_at=now,
        target_type="ticket_category",
        target_id=str(category.id),
        details={"name": name, "team": team.name if team else None},
    )
    await _commit(session, "category")
    return await _category_row(session, category.id)


async def update_category(
    session: AsyncSession,
    actor: CurrentUser,
    category_id: uuid.UUID,
    *,
    fields: set[str],
    name: str | None,
    default_team_id: uuid.UUID | None,
    retired: bool | None,
    now: datetime,
) -> CategoryRow:
    """Rename, re-route, retire or bring back a category.

    `fields` says which were sent, so that sending `default_team_id: null`
    (route to no team) differs from not sending it. Re-routing affects new
    tickets only; tickets already raised stay with their team.
    """
    category = await session.get(TicketCategory, category_id, with_for_update=True)
    if category is None:
        raise CategoryNotFoundError()
    changes: dict[str, Any] = {}
    if name is not None and name != category.name:
        if await _name_taken(session, TicketCategory, name, other_than=category.id):
            raise NameTakenError("category")
        changes["name"] = {"from": category.name, "to": name}
        category.name = name
    if "default_team_id" in fields and default_team_id != category.default_team_id:
        current = (
            await session.get(SupportTeam, category.default_team_id)
            if category.default_team_id
            else None
        )
        team = await _active_team(session, default_team_id) if default_team_id else None
        changes["team"] = {
            "from": current.name if current else None,
            "to": team.name if team else None,
        }
        category.default_team_id = team.id if team else None
    if retired is not None and retired != (category.retired_at is not None):
        if not retired and category.default_team_id is not None:
            # Brought back, it must not route to a team retired meanwhile.
            await _active_team(session, category.default_team_id)
        changes["retired"] = {"from": not retired, "to": retired}
        category.retired_at = now if retired else None
    if changes:
        record_audit_event(
            session,
            action=AuditAction.CATEGORY_UPDATED,
            actor_user_id=actor.id,
            occurred_at=now,
            target_type="ticket_category",
            target_id=str(category.id),
            details={"name": category.name, "changes": changes},
        )
        await _commit(session, "category")
    else:
        await session.rollback()
    return await _category_row(session, category_id)
