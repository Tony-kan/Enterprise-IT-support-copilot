import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.core.errors import Problem
from app.db.session import SessionDep
from app.modules.identity.dependencies import CurrentUserDep, require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.tickets import service
from app.modules.tickets.indexing import TicketIndexQueue, index_later
from app.modules.tickets.models import TicketStatus
from app.modules.tickets.schemas import (
    Escalation,
    NewComment,
    NewTicket,
    TicketDetail,
    TicketList,
    TicketOptionsOut,
    TicketUpdate,
)

router = APIRouter(prefix="/tickets", tags=["tickets"])

# Raising tickets and reading your own is the employee role (overview §5.1).
Requester = Annotated[CurrentUser, Depends(require_any_role(Role.EMPLOYEE))]
# The queue and triage are IT's (overview §5.2, §5.3).
ItStaff = Annotated[CurrentUser, Depends(require_any_role(*service.IT_ROLES))]

Limit = Annotated[int, Query(ge=1, le=200)]
Offset = Annotated[int, Query(ge=0)]

ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": Problem, "description": "No valid access token"},
    403: {"model": Problem, "description": "The caller's roles do not allow this"},
}
TICKET_ERRORS: dict[int | str, dict[str, Any]] = {
    **ERRORS,
    404: {"model": Problem, "description": "No such ticket, or not the caller's to see"},
}


def _now() -> datetime:
    return datetime.now(UTC)


def index_queue(request: Request) -> TicketIndexQueue | None:
    queue: TicketIndexQueue | None = request.app.state.processing_queue
    return queue


IndexQueueDep = Annotated[TicketIndexQueue | None, Depends(index_queue)]
RESOLVED = (TicketStatus.RESOLVED, TicketStatus.CLOSED)


async def _index_if_resolved(queue: TicketIndexQueue | None, view: service.TicketView) -> None:
    # A resolved ticket teaches the next investigation; embed it (ADR 0019).
    if TicketStatus(view.ticket.status) in RESOLVED and view.ticket.resolution:
        await index_later(queue, view.ticket.id)


@router.post("", status_code=status.HTTP_201_CREATED, responses=ERRORS)
async def raise_ticket(
    body: NewTicket, user: Requester, session: SessionDep, response: Response
) -> TicketDetail:
    """Raise a ticket. It starts logged, with a priority set by who is affected."""
    ref = await service.create_ticket(
        session,
        user,
        description=body.description,
        impact=body.impact,
        title=body.title,
        now=_now(),
    )
    response.headers["Location"] = f"{router.prefix}/{ref}"
    return TicketDetail.for_viewer(await service.get_ticket(session, user, ref), user)


@router.get("/mine", responses=ERRORS)
async def my_tickets(
    user: Requester,
    session: SessionDep,
    state: service.StateFilter = "all",
    limit: Limit = 50,
    offset: Offset = 0,
) -> TicketList:
    """The tickets the caller raised, most recently changed first."""
    return TicketList.of(
        await service.list_my_tickets(session, user, state=state, limit=limit, offset=offset)
    )


@router.get("/queue", responses=ERRORS)
async def queue(
    user: ItStaff,
    session: SessionDep,
    state: service.StateFilter = "open",
    assigned: service.AssignedFilter = "any",
    team_id: uuid.UUID | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> TicketList:
    """Every ticket, for IT. Most urgent first, then oldest first."""
    page = await service.list_queue(
        session, user, state=state, assigned=assigned, team_id=team_id, limit=limit, offset=offset
    )
    return TicketList.of(page)


@router.get("/options", responses=ERRORS)
async def options(user: ItStaff, session: SessionDep) -> TicketOptionsOut:
    """Teams, categories and technicians to choose from when triaging."""
    return TicketOptionsOut.of(await service.ticket_options(session, user))


@router.get("/{ref}", responses=TICKET_ERRORS)
async def read_ticket(ref: str, user: CurrentUserDep, session: SessionDep) -> TicketDetail:
    """One ticket with its history. Requesters do not see IT's internal notes."""
    return TicketDetail.for_viewer(await service.get_ticket(session, user, ref), user)


@router.post(
    "/{ref}/comments",
    status_code=status.HTTP_201_CREATED,
    responses={**TICKET_ERRORS, 409: {"model": Problem, "description": "The ticket is closed"}},
)
async def comment(
    ref: str, body: NewComment, user: CurrentUserDep, session: SessionDep
) -> TicketDetail:
    """Reply on a ticket, or (IT only) add an internal investigation note."""
    await service.add_comment(
        session, user, ref, body=body.body, internal=body.internal, now=_now()
    )
    return TicketDetail.for_viewer(await service.get_ticket(session, user, ref), user)


@router.post(
    "/{ref}/close",
    responses={
        **TICKET_ERRORS,
        409: {"model": Problem, "description": "The ticket is already closed"},
    },
)
async def close(
    ref: str, user: CurrentUserDep, session: SessionDep, queue: IndexQueueDep
) -> TicketDetail:
    """The requester says it is fixed ("It's fixed, close this")."""
    await service.close_by_requester(session, user, ref, now=_now())
    view = await service.get_ticket(session, user, ref)
    await _index_if_resolved(queue, view)
    return TicketDetail.for_viewer(view, user)


@router.patch(
    "/{ref}",
    responses={
        **TICKET_ERRORS,
        409: {
            "model": Problem,
            "description": "The ticket is closed, or the status change is not allowed",
        },
        422: {
            "model": Problem,
            "description": "Missing resolution, or an unknown team, category or assignee",
        },
    },
)
async def update(
    ref: str, body: TicketUpdate, user: ItStaff, session: SessionDep, queue: IndexQueueDep
) -> TicketDetail:
    """Triage and progress a ticket (IT only). Every change is kept in its history."""
    changes = service.TicketChanges(fields=frozenset(body.model_fields_set), **body.model_dump())
    await service.update_ticket(session, user, ref, changes, now=_now())
    view = await service.get_ticket(session, user, ref)
    if {"status", "resolution"} & body.model_fields_set:
        await _index_if_resolved(queue, view)
    return TicketDetail.for_viewer(view, user)


@router.post(
    "/{ref}/escalate",
    responses={
        **TICKET_ERRORS,
        409: {"model": Problem, "description": "The ticket is not open"},
        422: {"model": Problem, "description": "An unknown team, or the ticket's own"},
    },
)
async def escalate(ref: str, body: Escalation, user: ItStaff, session: SessionDep) -> TicketDetail:
    """Pass an open ticket to another team with a note for them (IT only).

    It returns to that team's queue: unassigned and logged.
    """
    await service.escalate_ticket(
        session, user, ref, team_id=body.team_id, note=body.note, now=_now()
    )
    return TicketDetail.for_viewer(await service.get_ticket(session, user, ref), user)
