"""Reading the audit log (PROJECT_OVERVIEW.md §5.3, §10; docs/adr/0020).

Newest first, a page at a time. Pages follow a cursor rather than an offset:
the log only grows, and new events would shift an offset under the reader,
repeating rows on the next page.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditEvent
from app.core.errors import UnprocessableError
from app.modules.identity.models import User

# Each action name starts with the area that writes it (app/core/audit.py).
AREAS = ("identity", "knowledge", "agent", "admin")


class InvalidCursorError(UnprocessableError):
    code = "invalid_cursor"

    def __init__(self) -> None:
        super().__init__("That page of the audit log cannot be found. Start from the newest.")


@dataclass(frozen=True)
class Actor:
    id: uuid.UUID
    name: str


@dataclass(frozen=True)
class Entry:
    id: uuid.UUID
    occurred_at: datetime
    # None when the application acted on its own behalf.
    actor: Actor | None
    action: str
    target_type: str | None
    target_id: str | None
    details: dict[str, Any]


@dataclass(frozen=True)
class AuditPage:
    entries: list[Entry]
    # Pass it back as `before` for the next, older page; None on the last.
    next_cursor: str | None


def encode_cursor(entry: Entry) -> str:
    return f"{entry.occurred_at.isoformat()}|{entry.id}"


def decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        when, _, id_ = cursor.partition("|")
        return datetime.fromisoformat(when), uuid.UUID(id_)
    except ValueError as exc:
        raise InvalidCursorError() from exc


async def list_entries(
    session: AsyncSession,
    *,
    area: str | None,
    actor_id: uuid.UUID | None,
    before: str | None,
    limit: int,
) -> AuditPage:
    query = (
        select(AuditEvent, User.id, User.display_name)
        .outerjoin(User, User.id == AuditEvent.actor_user_id)
        .order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc())
        .limit(limit + 1)
    )
    if area:
        query = query.where(AuditEvent.action.startswith(f"{area}.", autoescape=True))
    if actor_id:
        query = query.where(AuditEvent.actor_user_id == actor_id)
    if before:
        query = query.where(
            tuple_(AuditEvent.occurred_at, AuditEvent.id) < tuple_(*decode_cursor(before))
        )
    rows = list(await session.execute(query))
    entries = [
        Entry(
            id=event.id,
            occurred_at=event.occurred_at,
            actor=Actor(user_id, name) if user_id else None,
            action=event.action,
            target_type=event.target_type,
            target_id=event.target_id,
            details=event.details,
        )
        for event, user_id, name in rows[:limit]
    ]
    more = len(rows) > limit
    return AuditPage(entries, encode_cursor(entries[-1]) if more and entries else None)
