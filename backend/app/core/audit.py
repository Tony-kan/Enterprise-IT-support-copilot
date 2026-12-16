"""Audit log (PROJECT_OVERVIEW.md §10): who did what, and when.

Records are append-only; a database trigger rejects UPDATE and DELETE on the
table (see the migration that creates it). Write an event in the same
transaction as the change it describes, so neither exists without the other.
`details` holds identifiers and names, never secrets, tokens or message text,
with one exception the overview requires (§18.4, "outbound audit trail"): a
public web search records the exact query sent, which has passed the
sensitivity check and is only the employee's own words. A search withheld
as sensitive records why, never the text.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AuditAction:
    """Stable action names. Analytics and audit screens filter on them."""

    USER_PROVISIONED = "identity.user.provisioned"
    USER_UPDATED = "identity.user.updated"
    DEPARTMENT_CREATED = "identity.department.created"
    ACCESS_DENIED = "identity.access.denied"
    DOCUMENT_CREATED = "knowledge.document.created"
    DOCUMENT_UPDATED = "knowledge.document.updated"
    DOCUMENT_VERSION_ADDED = "knowledge.document.version_added"
    DOCUMENT_ARCHIVED = "knowledge.document.archived"
    DOCUMENT_RESTORED = "knowledge.document.restored"
    # A level-2 action (PROJECT_OVERVIEW.md §9): Copilot wrote to a ticket on
    # the employee's confirmation.
    TICKET_RAISED_FROM_CONVERSATION = "agent.ticket.raised"
    TICKET_UPDATED_FROM_CONVERSATION = "agent.ticket.updated"
    # A query sent to the public web search provider, or withheld (docs/adr/0021).
    WEB_SEARCH = "agent.web_search.sent"
    WEB_SEARCH_WITHHELD = "agent.web_search.withheld"
    # Organisation data, changed by an IT administrator (docs/adr/0020).
    TEAM_CREATED = "admin.team.created"
    TEAM_UPDATED = "admin.team.updated"
    CATEGORY_CREATED = "admin.category.created"
    CATEGORY_UPDATED = "admin.category.updated"


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    # Null when the system acted on its own behalf.
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(Text, index=True)
    target_type: Mapped[str | None] = mapped_column(Text)
    target_id: Mapped[str | None] = mapped_column(Text)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default="{}")


def record_audit_event(
    session: AsyncSession,
    *,
    action: str,
    actor_user_id: uuid.UUID | None,
    occurred_at: datetime,
    target_type: str | None = None,
    target_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Add an event to the session. It is written when the caller commits."""
    session.add(
        AuditEvent(
            occurred_at=occurred_at,
            actor_user_id=actor_user_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details or {},
        )
    )
