"""Ticket rules (PROJECT_OVERVIEW.md §7.7): who sees what, and how a ticket moves.

Visibility is decided here, in the query, never by the caller:

- A requester sees the tickets they raised, and on them only what is not
  internal (investigation notes stay with IT).
- IT technicians and IT administrators see every ticket, notes included.
- A ticket someone may not see is reported as not found, exactly like one
  that does not exist, so its existence is not disclosed.
- A handover from Copilot lists the documents used; each viewer sees only
  those they may read themselves, so a ticket never discloses a document's
  title to someone it is restricted from.
"""

import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnprocessableError
from app.modules.identity.models import Department, User, UserRole
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import Document
from app.modules.knowledge.permissions import readable_by
from app.modules.tickets.models import (
    OPEN_STATUSES,
    EventKind,
    Impact,
    Priority,
    SupportTeam,
    Ticket,
    TicketCategory,
    TicketEvent,
    TicketStatus,
)

IT_ROLES = (Role.IT_TECHNICIAN, Role.IT_ADMINISTRATOR)

# A select over a ticket row with its joined names.
TicketSelect = Select[*tuple[Any, ...]]

# Who is affected sets where a ticket starts; a technician can change it.
STARTING_PRIORITY = {
    Impact.CUSTOMERS: Priority.P2,
    Impact.TEAM: Priority.P3,
    Impact.ME: Priority.P4,
}

TITLE_LENGTH = 80
REFERENCE = re.compile(r"^INC-(\d{1,9})$")


class TicketNotFoundError(NotFoundError):
    code = "ticket_not_found"

    def __init__(self) -> None:
        super().__init__("There is no ticket with that number, or it is not yours to see.")


class TicketClosedError(ConflictError):
    code = "ticket_closed"

    def __init__(self) -> None:
        super().__init__("This ticket is closed. Raise a new one if the problem is back.")


class InvalidTransitionError(ConflictError):
    code = "invalid_status_change"


class ResolutionRequiredError(UnprocessableError):
    code = "resolution_required"

    def __init__(self) -> None:
        super().__init__("Say how it was resolved before resolving or closing the ticket.")


class NotOpenError(ConflictError):
    code = "ticket_not_open"

    def __init__(self) -> None:
        super().__init__("Only an open ticket can be escalated. Reopen it first.")


class SameTeamError(UnprocessableError):
    code = "same_team"

    def __init__(self) -> None:
        super().__init__("The ticket is already with that team.")


class UnknownReferenceError(UnprocessableError):
    """A team, category or assignee that does not exist or cannot take tickets."""

    code = "unknown_reference"


def is_it(user: CurrentUser) -> bool:
    return user.has_any_role(*IT_ROLES)


def reference(number: int) -> str:
    return f"INC-{number}"


def parse_reference(value: str) -> int:
    match = REFERENCE.match(value.strip().upper())
    if match is None:
        raise TicketNotFoundError()
    return int(match.group(1))


def title_from(description: str) -> str:
    """A short title from the first line of the description, cut at a word."""
    first_line = description.strip().splitlines()[0].strip()
    if len(first_line) <= TITLE_LENGTH:
        return first_line
    cut = first_line[: TITLE_LENGTH - 1].rsplit(" ", 1)[0].rstrip(" ,.;:")
    return f"{cut}…"


# ---- Reading ----------------------------------------------------------------


@dataclass(frozen=True)
class Named:
    id: uuid.UUID
    name: str


@dataclass(frozen=True)
class EventView:
    id: uuid.UUID
    kind: str
    occurred_at: datetime
    author: Named | None
    internal: bool
    body: str | None
    data: dict[str, Any]


@dataclass(frozen=True)
class TicketView:
    ticket: Ticket
    requester: Named
    requester_department: Named | None
    assignee: Named | None
    team: Named | None
    category: Named | None
    events: list[EventView] = field(default_factory=list)


_requester = aliased(User, name="requester")
_assignee = aliased(User, name="assignee")


def _ticket_query() -> TicketSelect:
    return (
        select(
            Ticket,
            _requester.id,
            _requester.display_name,
            Department.id,
            Department.name,
            _assignee.id,
            _assignee.display_name,
            SupportTeam.id,
            SupportTeam.name,
            TicketCategory.id,
            TicketCategory.name,
        )
        .join(_requester, _requester.id == Ticket.requester_id)
        .outerjoin(Department, Department.id == Ticket.requester_department_id)
        .outerjoin(_assignee, _assignee.id == Ticket.assignee_id)
        .outerjoin(SupportTeam, SupportTeam.id == Ticket.team_id)
        .outerjoin(TicketCategory, TicketCategory.id == Ticket.category_id)
    )


def _named(id_: uuid.UUID | None, name: str | None) -> Named | None:
    return Named(id_, name) if id_ is not None and name is not None else None


def _view(row: Any) -> TicketView:
    (
        ticket,
        req_id,
        req_name,
        dep_id,
        dep_name,
        asg_id,
        asg_name,
        team_id,
        team_name,
        cat_id,
        cat_name,
    ) = row
    return TicketView(
        ticket=ticket,
        requester=Named(req_id, req_name),
        requester_department=_named(dep_id, dep_name),
        assignee=_named(asg_id, asg_name),
        team=_named(team_id, team_name),
        category=_named(cat_id, cat_name),
    )


def visible_to(query: TicketSelect, viewer: CurrentUser) -> TicketSelect:
    # The rule from the module docstring, applied in SQL.
    return query if is_it(viewer) else query.where(Ticket.requester_id == viewer.id)


async def _load(
    session: AsyncSession, viewer: CurrentUser, ref: str, *, lock: bool = False
) -> TicketView:
    query = visible_to(_ticket_query().where(Ticket.number == parse_reference(ref)), viewer)
    if lock:
        query = query.with_for_update(of=Ticket)
    row = (await session.execute(query)).first()
    if row is None:
        raise TicketNotFoundError()
    return _view(row)


async def load_ticket(session: AsyncSession, viewer: CurrentUser, ref: str) -> TicketView:
    """A ticket the viewer may see, without its history."""
    return await _load(session, viewer, ref)


async def get_ticket(session: AsyncSession, viewer: CurrentUser, ref: str) -> TicketView:
    view = await _load(session, viewer, ref)
    events = select(TicketEvent, User.id, User.display_name).outerjoin(
        User, User.id == TicketEvent.author_id
    )
    events = events.where(TicketEvent.ticket_id == view.ticket.id)
    if not is_it(viewer):
        events = events.where(TicketEvent.internal.is_(False))
    rows = list(await session.execute(events.order_by(TicketEvent.seq)))
    readable = await _readable_sources(session, viewer, [event for event, _, _ in rows])
    view.events.extend(
        EventView(
            id=event.id,
            kind=event.kind,
            occurred_at=event.occurred_at,
            author=_named(author_id, author_name),
            internal=event.internal,
            body=event.body,
            data=_shown_data(event, readable),
        )
        for event, author_id, author_name in rows
    )
    return view


def _handover_sources(event: TicketEvent) -> list[dict[str, Any]]:
    sources = event.data.get("sources") if event.kind == EventKind.HANDOVER else None
    return [s for s in sources if isinstance(s, dict)] if isinstance(sources, list) else []


async def _readable_sources(
    session: AsyncSession, viewer: CurrentUser, events: list[TicketEvent]
) -> set[str]:
    """Ids of the documents named in handovers that the viewer may read now."""
    ids: set[uuid.UUID] = set()
    for event in events:
        for source in _handover_sources(event):
            try:
                ids.add(uuid.UUID(str(source.get("document_id"))))
            except ValueError:
                continue
    if not ids:
        return set()
    readable = await session.scalars(
        select(Document.id).where(Document.id.in_(ids), readable_by(viewer))
    )
    return {str(id_) for id_ in readable}


def _shown_data(event: TicketEvent, readable: set[str]) -> dict[str, Any]:
    if event.kind != EventKind.HANDOVER:
        return event.data
    # A document the viewer may not read is left out, exactly as if it had not been used.
    shown = [s for s in _handover_sources(event) if str(s.get("document_id")) in readable]
    return {**event.data, "sources": shown}


StateFilter = Literal["open", "closed", "all"]
AssignedFilter = Literal["me", "unassigned", "any"]


@dataclass(frozen=True)
class TicketPage:
    items: list[TicketView]
    total: int


def _state(query: TicketSelect, state: StateFilter) -> TicketSelect:
    if state == "open":
        return query.where(Ticket.status.in_(OPEN_STATUSES))
    if state == "closed":
        return query.where(Ticket.status.not_in(OPEN_STATUSES))
    return query


async def _page(session: AsyncSession, query: TicketSelect, limit: int, offset: int) -> TicketPage:
    total = await session.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = await session.execute(query.limit(limit).offset(offset))
    return TicketPage(items=[_view(row) for row in rows], total=total or 0)


async def list_my_tickets(
    session: AsyncSession, viewer: CurrentUser, *, state: StateFilter, limit: int, offset: int
) -> TicketPage:
    """Tickets the viewer raised, most recently changed first."""
    query = _ticket_query().where(Ticket.requester_id == viewer.id)
    query = _state(query, state).order_by(Ticket.updated_at.desc(), Ticket.number.desc())
    return await _page(session, query, limit, offset)


async def list_queue(
    session: AsyncSession,
    viewer: CurrentUser,
    *,
    state: StateFilter,
    assigned: AssignedFilter,
    team_id: uuid.UUID | None,
    limit: int,
    offset: int,
) -> TicketPage:
    """Every ticket, for IT: most urgent first, then oldest first."""
    if not is_it(viewer):
        raise ForbiddenError()
    query = _state(_ticket_query(), state)
    if assigned == "me":
        query = query.where(Ticket.assignee_id == viewer.id)
    elif assigned == "unassigned":
        query = query.where(Ticket.assignee_id.is_(None))
    if team_id is not None:
        query = query.where(Ticket.team_id == team_id)
    query = query.order_by(Ticket.priority, Ticket.created_at, Ticket.number)
    return await _page(session, query, limit, offset)


# ---- Writing ----------------------------------------------------------------


def _record(
    session: AsyncSession,
    ticket: Ticket,
    *,
    kind: EventKind,
    author: CurrentUser | None,
    now: datetime,
    body: str | None = None,
    internal: bool = False,
    data: dict[str, Any] | None = None,
) -> None:
    session.add(
        TicketEvent(
            ticket_id=ticket.id,
            occurred_at=now,
            author_id=author.id if author else None,
            kind=kind.value,
            internal=internal,
            body=body,
            data=data or {},
        )
    )
    ticket.updated_at = now


@dataclass(frozen=True)
class HandoverSource:
    document_id: uuid.UUID
    title: str
    heading: str | None


@dataclass(frozen=True)
class Handover:
    """What Copilot passes on from a conversation (PROJECT_OVERVIEW.md §7.8; ADR 0018).

    `body` is plain text written by the application: what was tried, how it
    went and the suggested next step. Sources are stored with the title they
    had and filtered for each viewer when the ticket is read.
    """

    conversation_id: uuid.UUID
    body: str
    sources: list[HandoverSource]

    def data(self) -> dict[str, Any]:
        return {
            "conversation_id": str(self.conversation_id),
            "sources": [
                {"document_id": str(s.document_id), "title": s.title, "heading": s.heading}
                for s in self.sources
            ],
        }


def _record_handover(
    session: AsyncSession, ticket: Ticket, handover: Handover, *, now: datetime
) -> None:
    # No author: Copilot wrote it, on the requester's confirmation.
    _record(
        session,
        ticket,
        kind=EventKind.HANDOVER,
        author=None,
        now=now,
        body=handover.body,
        data=handover.data(),
    )


async def raise_ticket(
    session: AsyncSession,
    requester: CurrentUser,
    *,
    description: str,
    impact: Impact,
    title: str | None,
    now: datetime,
    category: TicketCategory | None = None,
    affected_service: str | None = None,
    handover: Handover | None = None,
) -> Ticket:
    """Add a new ticket to the session, without committing.

    A category sends the ticket to that category's default team. The ticket
    still starts as logged: routing it is not assigning it to anyone.
    """
    ticket = Ticket(
        title=(title or "").strip() or title_from(description),
        description=description.strip(),
        status=TicketStatus.LOGGED.value,
        impact=impact.value,
        priority=STARTING_PRIORITY[impact].value,
        requester_id=requester.id,
        requester_department_id=requester.department.id if requester.department else None,
        category_id=category.id if category else None,
        team_id=category.default_team_id if category else None,
        affected_service=(affected_service or "").strip() or None,
        created_at=now,
        updated_at=now,
    )
    session.add(ticket)
    await session.flush()  # assigns the id and number
    data: dict[str, Any] = {"impact": impact.value, "priority": ticket.priority}
    if handover is not None:
        data["via"] = "copilot"
    if category is not None:
        data["category"] = category.name
        if category.default_team_id is not None:
            team = await session.get(SupportTeam, category.default_team_id)
            data["team"] = team.name if team else None
    _record(session, ticket, kind=EventKind.CREATED, author=requester, now=now, data=data)
    if handover is not None:
        _record_handover(session, ticket, handover, now=now)
    return ticket


async def create_ticket(
    session: AsyncSession,
    requester: CurrentUser,
    *,
    description: str,
    impact: Impact,
    title: str | None,
    now: datetime,
) -> str:
    """Raise a ticket. Returns its reference, e.g. INC-1001."""
    ticket = await raise_ticket(
        session, requester, description=description, impact=impact, title=title, now=now
    )
    await session.commit()
    return reference(ticket.number)


async def add_handover(
    session: AsyncSession, requester: CurrentUser, ref: str, handover: Handover, *, now: datetime
) -> Ticket:
    """Add what was tried since to the requester's own open ticket, without committing."""
    view = await _load(session, requester, ref, lock=True)
    ticket = view.ticket
    if ticket.requester_id != requester.id:
        raise TicketNotFoundError()
    if ticket.status not in OPEN_STATUSES:
        raise TicketClosedError()
    _record_handover(session, ticket, handover, now=now)
    return ticket


async def add_comment(
    session: AsyncSession,
    viewer: CurrentUser,
    ref: str,
    *,
    body: str,
    internal: bool,
    now: datetime,
) -> None:
    """A reply on the ticket, or (IT only) an internal investigation note."""
    if internal and not is_it(viewer):
        raise ForbiddenError("Only IT can add internal notes.")
    view = await _load(session, viewer, ref, lock=True)
    if view.ticket.status == TicketStatus.CLOSED:
        raise TicketClosedError()
    _record(
        session,
        view.ticket,
        kind=EventKind.NOTE if internal else EventKind.COMMENT,
        author=viewer,
        now=now,
        body=body.strip(),
        internal=internal,
    )
    await session.commit()


async def close_by_requester(
    session: AsyncSession, viewer: CurrentUser, ref: str, *, now: datetime
) -> None:
    """The requester says it is fixed. Only they can close their ticket this way."""
    view = await _load(session, viewer, ref, lock=True)
    ticket = view.ticket
    if ticket.requester_id != viewer.id:
        raise ForbiddenError("Only the person who raised this ticket can close it this way.")
    if ticket.status == TicketStatus.CLOSED:
        raise TicketClosedError()
    _record(
        session,
        ticket,
        kind=EventKind.STATUS,
        author=viewer,
        now=now,
        data={"from": ticket.status, "to": TicketStatus.CLOSED.value, "by_requester": True},
    )
    ticket.status = TicketStatus.CLOSED.value
    ticket.closed_by_requester = True
    ticket.closed_at = now
    await session.commit()


@dataclass(frozen=True)
class TicketChanges:
    """What a technician asked to change. Only the fields in `fields` were sent."""

    fields: frozenset[str]
    status: TicketStatus | None = None
    priority: Priority | None = None
    assignee_id: uuid.UUID | None = None
    team_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    affected_service: str | None = None
    resolution: str | None = None


# Where a technician may move a ticket from each status.
ALLOWED_TRANSITIONS: dict[TicketStatus, frozenset[TicketStatus]] = {
    TicketStatus.LOGGED: frozenset(
        {TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ),
    TicketStatus.ASSIGNED: frozenset(
        {TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ),
    TicketStatus.IN_PROGRESS: frozenset({TicketStatus.RESOLVED, TicketStatus.CLOSED}),
    TicketStatus.RESOLVED: frozenset({TicketStatus.IN_PROGRESS, TicketStatus.CLOSED}),
    TicketStatus.CLOSED: frozenset(),
}


async def _technician(session: AsyncSession, user_id: uuid.UUID) -> Named:
    row = (
        await session.execute(
            select(User.id, User.display_name)
            .join(UserRole, UserRole.user_id == User.id)
            .where(User.id == user_id, UserRole.role == Role.IT_TECHNICIAN.value)
        )
    ).first()
    if row is None:
        raise UnknownReferenceError("Tickets can only be assigned to an IT technician.")
    return Named(row[0], row[1])


async def _named_row(
    session: AsyncSession, model: type[SupportTeam] | type[TicketCategory], id_: uuid.UUID
) -> Any:
    row: SupportTeam | TicketCategory | None = await session.get(model, id_)
    noun = "team" if model is SupportTeam else "category"
    if row is None:
        raise UnknownReferenceError(f"That {noun} does not exist.")
    # A retired team or category keeps the tickets it has; nothing new goes to it.
    if row.retired_at is not None:
        raise UnknownReferenceError(f"That {noun} has been retired.")
    return row


def _name(named: Named | None) -> str | None:
    return named.name if named else None


async def update_ticket(
    session: AsyncSession, viewer: CurrentUser, ref: str, changes: TicketChanges, *, now: datetime
) -> None:
    """Triage and progress a ticket (IT only). Every change becomes a history line."""
    if not is_it(viewer):
        raise ForbiddenError()
    view = await _load(session, viewer, ref, lock=True)
    ticket = view.ticket
    if ticket.status == TicketStatus.CLOSED:
        raise TicketClosedError()

    def record(kind: EventKind, data: dict[str, Any], body: str | None = None) -> None:
        _record(session, ticket, kind=kind, author=viewer, now=now, body=body, data=data)

    if (
        "priority" in changes.fields
        and changes.priority
        and changes.priority.value != ticket.priority
    ):
        record(EventKind.PRIORITY, {"from": ticket.priority, "to": changes.priority.value})
        ticket.priority = changes.priority.value

    team = view.team
    if "category_id" in changes.fields and changes.category_id != (
        view.category.id if view.category else None
    ):
        category = (
            await _named_row(session, TicketCategory, changes.category_id)
            if changes.category_id
            else None
        )
        record(
            EventKind.CATEGORY,
            {"from": _name(view.category), "to": category.name if category else None},
        )
        ticket.category_id = category.id if category else None
        # A category brings its default team when no team has been chosen.
        if (
            category
            and category.default_team_id
            and team is None
            and "team_id" not in changes.fields
        ):
            default = await _named_row(session, SupportTeam, category.default_team_id)
            record(EventKind.TEAM, {"from": None, "to": default.name})
            ticket.team_id = default.id
            team = Named(default.id, default.name)

    if "team_id" in changes.fields and changes.team_id != (team.id if team else None):
        new_team = (
            await _named_row(session, SupportTeam, changes.team_id) if changes.team_id else None
        )
        record(EventKind.TEAM, {"from": _name(team), "to": new_team.name if new_team else None})
        ticket.team_id = new_team.id if new_team else None

    if "affected_service" in changes.fields:
        service = (changes.affected_service or "").strip() or None
        if service != ticket.affected_service:
            record(EventKind.SERVICE, {"from": ticket.affected_service, "to": service})
            ticket.affected_service = service

    assignee = view.assignee
    if "assignee_id" in changes.fields and changes.assignee_id != (
        assignee.id if assignee else None
    ):
        new_assignee = (
            await _technician(session, changes.assignee_id) if changes.assignee_id else None
        )
        record(EventKind.ASSIGNMENT, {"from": _name(assignee), "to": _name(new_assignee)})
        ticket.assignee_id = new_assignee.id if new_assignee else None
        assignee = new_assignee
        # Assignment moves a new ticket on, and unassigning moves it back.
        if new_assignee and ticket.status == TicketStatus.LOGGED:
            record(EventKind.STATUS, {"from": ticket.status, "to": TicketStatus.ASSIGNED.value})
            ticket.status = TicketStatus.ASSIGNED.value
        elif new_assignee is None and ticket.status == TicketStatus.ASSIGNED:
            record(EventKind.STATUS, {"from": ticket.status, "to": TicketStatus.LOGGED.value})
            ticket.status = TicketStatus.LOGGED.value

    resolution = (
        (changes.resolution or "").strip() or None if "resolution" in changes.fields else None
    )
    target = changes.status if "status" in changes.fields else None
    if target is not None and target.value != ticket.status:
        current = TicketStatus(ticket.status)
        if target not in ALLOWED_TRANSITIONS[current]:
            raise InvalidTransitionError(
                f"A ticket that is {current.value.replace('_', ' ')} can't be moved to "
                f"{target.value.replace('_', ' ')}."
            )
        if target in (TicketStatus.RESOLVED, TicketStatus.CLOSED) and not (
            resolution or ticket.resolution
        ):
            raise ResolutionRequiredError()
        if target == TicketStatus.IN_PROGRESS and assignee is None:
            # Starting work on an unassigned ticket means taking it.
            me = await _technician(session, viewer.id)
            record(EventKind.ASSIGNMENT, {"from": None, "to": me.name})
            ticket.assignee_id = me.id
        record(EventKind.STATUS, {"from": ticket.status, "to": target.value})
        ticket.status = target.value
        if target == TicketStatus.RESOLVED:
            ticket.resolved_at = now
        elif target == TicketStatus.CLOSED:
            ticket.closed_at = now
        elif target == TicketStatus.IN_PROGRESS:
            ticket.resolved_at = None  # reopened
    if resolution and resolution != ticket.resolution:
        record(EventKind.RESOLUTION, {}, body=resolution)
        ticket.resolution = resolution

    await session.commit()


async def escalate_ticket(
    session: AsyncSession,
    viewer: CurrentUser,
    ref: str,
    *,
    team_id: uuid.UUID,
    note: str,
    now: datetime,
) -> None:
    """Pass an open ticket to another team, with a note for them (IT only).

    The ticket goes back to that team's queue: its assignee is cleared and it
    is logged again, so the receiving team picks it up as it would a new one.
    The note is internal; the requester sees that the team changed.
    """
    if not is_it(viewer):
        raise ForbiddenError()
    view = await _load(session, viewer, ref, lock=True)
    ticket = view.ticket
    if ticket.status == TicketStatus.CLOSED:
        raise TicketClosedError()
    if ticket.status not in OPEN_STATUSES:
        raise NotOpenError()
    if view.team is not None and view.team.id == team_id:
        raise SameTeamError()
    team = await _named_row(session, SupportTeam, team_id)

    def record(kind: EventKind, data: dict[str, Any], **extra: Any) -> None:
        _record(session, ticket, kind=kind, author=viewer, now=now, data=data, **extra)

    record(
        EventKind.ESCALATION,
        {"from": _name(view.team), "to": team.name},
        body=note.strip(),
        internal=True,
    )
    record(EventKind.TEAM, {"from": _name(view.team), "to": team.name})
    ticket.team_id = team.id
    if view.assignee is not None:
        record(EventKind.ASSIGNMENT, {"from": view.assignee.name, "to": None})
        ticket.assignee_id = None
    if ticket.status != TicketStatus.LOGGED:
        record(EventKind.STATUS, {"from": ticket.status, "to": TicketStatus.LOGGED.value})
        ticket.status = TicketStatus.LOGGED.value
    await session.commit()


# ---- Options for IT ---------------------------------------------------------


@dataclass(frozen=True)
class CategoryOption:
    id: uuid.UUID
    name: str
    default_team_id: uuid.UUID | None


@dataclass(frozen=True)
class TicketOptions:
    teams: list[Named]
    categories: list[CategoryOption]
    technicians: list[Named]


async def ticket_options(session: AsyncSession, viewer: CurrentUser) -> TicketOptions:
    """What a technician can choose from when triaging.

    Retired teams and categories are left out. Technicians are the people
    recorded with the it_technician role, so a technician appears here only
    after their first sign-in.
    """
    if not is_it(viewer):
        raise ForbiddenError()
    teams = await session.execute(
        select(SupportTeam.id, SupportTeam.name)
        .where(SupportTeam.retired_at.is_(None))
        .order_by(SupportTeam.name)
    )
    categories = await session.execute(
        select(TicketCategory.id, TicketCategory.name, TicketCategory.default_team_id)
        .where(TicketCategory.retired_at.is_(None))
        .order_by(TicketCategory.name)
    )
    technicians = await session.execute(
        select(User.id, User.display_name)
        .join(UserRole, UserRole.user_id == User.id)
        .where(UserRole.role == Role.IT_TECHNICIAN.value)
        .order_by(User.display_name)
    )
    return TicketOptions(
        teams=[Named(id_, name) for id_, name in teams],
        categories=[CategoryOption(id_, name, team_id) for id_, name, team_id in categories],
        technicians=[Named(id_, name) for id_, name in technicians],
    )
