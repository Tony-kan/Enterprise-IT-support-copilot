import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.modules.identity.service import CurrentUser
from app.modules.tickets.models import OPEN_STATUSES, Impact, Priority, TicketStatus
from app.modules.tickets.service import (
    EventView,
    Named,
    TicketOptions,
    TicketPage,
    TicketView,
    is_it,
    reference,
)


class NewTicket(BaseModel):
    description: str = Field(
        min_length=1, max_length=5000, description="What is happening, in the requester's words."
    )
    impact: Impact = Field(description="Who is affected. Sets the starting priority.")
    title: str | None = Field(
        default=None,
        max_length=120,
        description="Optional; taken from the description when left out.",
    )


class NewComment(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    internal: bool = Field(
        default=False, description="An investigation note only IT can read. IT only."
    )


class TicketUpdate(BaseModel):
    """Triage and progress, IT only. Send only what changes; null clears a field."""

    status: TicketStatus | None = None
    priority: Priority | None = None
    assignee_id: uuid.UUID | None = None
    team_id: uuid.UUID | None = None
    category_id: uuid.UUID | None = None
    affected_service: str | None = Field(default=None, max_length=200)
    resolution: str | None = Field(default=None, max_length=5000)


class Escalation(BaseModel):
    team_id: uuid.UUID = Field(description="The team to pass the ticket to.")
    note: str = Field(
        min_length=10,
        max_length=3000,
        description="For the receiving team: what was checked, what was found, what is left.",
    )


class NamedOut(BaseModel):
    id: uuid.UUID
    name: str

    @classmethod
    def of(cls, named: Named | None) -> "NamedOut | None":
        return cls(id=named.id, name=named.name) if named else None


class TicketSummary(BaseModel):
    ref: str
    title: str
    status: TicketStatus
    is_open: bool
    priority: Priority
    impact: Impact
    requester: NamedOut
    requester_department: NamedOut | None
    assignee: NamedOut | None
    team: NamedOut | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def of(cls, view: TicketView) -> "TicketSummary":
        ticket = view.ticket
        return cls(
            ref=reference(ticket.number),
            title=ticket.title,
            status=TicketStatus(ticket.status),
            is_open=TicketStatus(ticket.status) in OPEN_STATUSES,
            priority=Priority(ticket.priority),
            impact=Impact(ticket.impact),
            requester=NamedOut(id=view.requester.id, name=view.requester.name),
            requester_department=NamedOut.of(view.requester_department),
            assignee=NamedOut.of(view.assignee),
            team=NamedOut.of(view.team),
            created_at=ticket.created_at,
            updated_at=ticket.updated_at,
        )


class TicketEventOut(BaseModel):
    id: uuid.UUID
    kind: str
    occurred_at: datetime
    author: NamedOut | None
    internal: bool
    body: str | None
    data: dict[str, Any]

    @classmethod
    def of(cls, event: EventView) -> "TicketEventOut":
        return cls(
            id=event.id,
            kind=event.kind,
            occurred_at=event.occurred_at,
            author=NamedOut.of(event.author),
            internal=event.internal,
            body=event.body,
            data=event.data,
        )


class TicketActions(BaseModel):
    """What the viewer may do now.

    The API enforces the same rules on every call; this only spares the UI
    from guessing which actions to offer.
    """

    comment: bool
    add_note: bool
    close: bool
    manage: bool


class TicketDetail(TicketSummary):
    description: str
    category: NamedOut | None
    affected_service: str | None
    resolution: str | None
    resolved_at: datetime | None
    closed_at: datetime | None
    events: list[TicketEventOut]
    actions: TicketActions

    @classmethod
    def for_viewer(cls, view: TicketView, viewer: CurrentUser) -> "TicketDetail":
        ticket = view.ticket
        open_or_resolved = ticket.status != TicketStatus.CLOSED
        it = is_it(viewer)
        return cls(
            **TicketSummary.of(view).model_dump(),
            description=ticket.description,
            category=NamedOut.of(view.category),
            affected_service=ticket.affected_service,
            resolution=ticket.resolution,
            resolved_at=ticket.resolved_at,
            closed_at=ticket.closed_at,
            events=[TicketEventOut.of(event) for event in view.events],
            actions=TicketActions(
                comment=open_or_resolved,
                add_note=open_or_resolved and it,
                close=open_or_resolved and ticket.requester_id == viewer.id,
                manage=open_or_resolved and it,
            ),
        )


class TicketList(BaseModel):
    items: list[TicketSummary]
    total: int

    @classmethod
    def of(cls, page: TicketPage) -> "TicketList":
        return cls(items=[TicketSummary.of(item) for item in page.items], total=page.total)


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    default_team_id: uuid.UUID | None


class TicketOptionsOut(BaseModel):
    teams: list[NamedOut]
    categories: list[CategoryOut]
    technicians: list[NamedOut]

    @classmethod
    def of(cls, options: TicketOptions) -> "TicketOptionsOut":
        return cls(
            teams=[NamedOut(id=team.id, name=team.name) for team in options.teams],
            categories=[
                CategoryOut(id=c.id, name=c.name, default_team_id=c.default_team_id)
                for c in options.categories
            ],
            technicians=[NamedOut(id=t.id, name=t.name) for t in options.technicians],
        )
