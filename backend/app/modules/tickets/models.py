"""Tickets, their history, and the support teams and categories they are sorted into.

Support teams and categories are organisation data (PROJECT_OVERVIEW.md §3,
§13): a deployment loads its own with `python -m app.seed`, and nothing in the
code names a team or a category.

A resolved ticket is searchable, so a technician investigating a new one
finds how similar ones were fixed (§5.2; ADR 0019): by keyword through a
generated text-search column, and by meaning through a vector the worker
writes once the ticket is resolved or closed.
"""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Sequence,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.modules.ingestion.models import SEARCH_CONFIG


class TicketStatus(StrEnum):
    """Where a ticket is. `closed` is final; `resolved` can be reopened."""

    LOGGED = "logged"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CLOSED = "closed"


OPEN_STATUSES = frozenset({TicketStatus.LOGGED, TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS})


class Impact(StrEnum):
    """Who the requester says is affected. Sets the starting priority."""

    ME = "me"
    TEAM = "team"
    CUSTOMERS = "customers"


class Priority(StrEnum):
    P1 = "P1"
    P2 = "P2"
    P3 = "P3"
    P4 = "P4"


class EventKind(StrEnum):
    """One line of a ticket's history."""

    CREATED = "created"
    COMMENT = "comment"  # a reply anyone on the ticket can read
    NOTE = "note"  # an investigation note, IT only
    STATUS = "status"
    ASSIGNMENT = "assignment"
    PRIORITY = "priority"
    TEAM = "team"
    CATEGORY = "category"
    SERVICE = "service"
    RESOLUTION = "resolution"
    # What Copilot passed on from a conversation: what was tried, how it went
    # and the documents used (PROJECT_OVERVIEW.md §7.8; ADR 0018).
    HANDOVER = "handover"
    # Passed to another team by a technician, with a note for them (IT only).
    ESCALATION = "escalation"


def _check(column: str, values: type[StrEnum]) -> str:
    return f"{column} IN ({', '.join(repr(value.value) for value in values)})"


# Ticket numbers are shown as INC-1001, INC-1002, ...
ticket_number_seq = Sequence("ticket_number_seq", start=1001)


class SupportTeam(Base):
    __tablename__ = "support_teams"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(Text, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Set when an administrator retires the team: it keeps its tickets and its
    # name on them, but nothing new can be sent to it.
    retired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TicketCategory(Base):
    __tablename__ = "ticket_categories"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(Text, unique=True)
    # The team a ticket goes to when this category is chosen and no team is set.
    default_team_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("support_teams.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Set when an administrator retires the category; see SupportTeam.retired_at.
    retired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (
        CheckConstraint(_check("status", TicketStatus), name="known_status"),
        CheckConstraint(_check("impact", Impact), name="known_impact"),
        CheckConstraint(_check("priority", Priority), name="known_priority"),
        CheckConstraint(
            "status NOT IN ('resolved', 'closed') OR resolution IS NOT NULL OR closed_by_requester",
            name="resolution_when_resolved",
        ),
        Index("ix_tickets_search_vector", "search_vector", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    number: Mapped[int] = mapped_column(
        Integer, ticket_number_seq, server_default=ticket_number_seq.next_value(), unique=True
    )
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, index=True)
    impact: Mapped[str] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(Text)
    requester_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    # The requester's department when they raised it, kept even if they move.
    requester_department_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("departments.id"))
    team_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("support_teams.id"), index=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("ticket_categories.id"))
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    affected_service: Mapped[str | None] = mapped_column(Text)
    resolution: Mapped[str | None] = mapped_column(Text)
    # True when the requester closed it themselves ("It's fixed, close this").
    closed_by_requester: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # For finding similar past tickets: the problem weighs more than the fix.
    search_vector: Mapped[str] = mapped_column(
        TSVECTOR,
        Computed(
            f"setweight(to_tsvector('{SEARCH_CONFIG}', title), 'A')"
            f" || setweight(to_tsvector('{SEARCH_CONFIG}', coalesce(affected_service, '')), 'A')"
            f" || setweight(to_tsvector('{SEARCH_CONFIG}', description), 'B')"
            f" || setweight(to_tsvector('{SEARCH_CONFIG}', coalesce(resolution, '')), 'C')",
            persisted=True,
        ),
    )
    # The resolved ticket's meaning, and the model (and size) that made it.
    # Written by the worker; NULL until then, and for open tickets.
    embedding: Mapped[list[float] | None] = mapped_column(Vector(), deferred=True)
    embedding_model: Mapped[str | None] = mapped_column(Text)


class TicketEvent(Base):
    __tablename__ = "ticket_events"
    __table_args__ = (CheckConstraint(_check("kind", EventKind), name="known_kind"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # Insertion order. Several events written in one request share a timestamp,
    # so history is ordered by this, not by `occurred_at`.
    seq: Mapped[int] = mapped_column(BigInteger, Identity(always=True), unique=True)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tickets.id", ondelete="CASCADE"), index=True
    )
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Null when the system acted on its own.
    author_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(Text)
    # Internal events (investigation notes) are never shown to the requester.
    internal: Mapped[bool] = mapped_column(Boolean, server_default="false")
    body: Mapped[str | None] = mapped_column(Text)
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default="{}")
