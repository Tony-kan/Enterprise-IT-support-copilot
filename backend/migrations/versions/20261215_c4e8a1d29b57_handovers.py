"""Handing conversations to IT: handovers, the ticket a message links to (ADR 0018).

Revision ID: c4e8a1d29b57
Revises: 7a203d8a2077
Create Date: 2026-12-15 15:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c4e8a1d29b57"
down_revision: str | Sequence[str] | None = "7a203d8a2077"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MESSAGE_KINDS = "'question', 'step_result', 'answer', 'clarify', 'step', 'resolved', 'unresolved'"
EVENT_KINDS = (
    "'created', 'comment', 'note', 'status', 'assignment', 'priority',"
    " 'team', 'category', 'service', 'resolution'"
)


def _replace_check(name: str, table: str, condition: str) -> None:
    op.drop_constraint(op.f(name), table, type_="check")
    op.create_check_constraint(op.f(name), table, condition)


def upgrade() -> None:
    op.create_table(
        "handovers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("conversation_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("through_seq", sa.BigInteger(), nullable=False),
        sa.Column("update_ticket_id", sa.Uuid(), nullable=True),
        sa.Column("suggested_title", sa.Text(), nullable=False),
        sa.Column("suggested_impact", sa.Text(), nullable=False),
        sa.Column("suggested_service", sa.Text(), nullable=True),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column("failure", sa.Text(), nullable=True),
        sa.Column("model", sa.Text(), nullable=True),
        sa.Column("input_tokens", sa.Integer(), nullable=True),
        sa.Column("output_tokens", sa.Integer(), nullable=True),
        sa.Column("latency_ms", sa.Integer(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_impact", sa.Text(), nullable=True),
        sa.Column("ticket_id", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "suggested_impact IN ('me', 'team', 'customers')",
            name=op.f("ck_handovers_known_impact"),
        ),
        sa.CheckConstraint(
            "sent_impact IS NULL OR sent_impact IN ('me', 'team', 'customers')",
            name=op.f("ck_handovers_known_sent_impact"),
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name=op.f("fk_handovers_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["update_ticket_id"], ["tickets.id"], name=op.f("fk_handovers_update_ticket_id_tickets")
        ),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["ticket_categories.id"],
            name=op.f("fk_handovers_category_id_ticket_categories"),
        ),
        sa.ForeignKeyConstraint(
            ["ticket_id"], ["tickets.id"], name=op.f("fk_handovers_ticket_id_tickets")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_handovers")),
    )
    op.create_index(
        op.f("ix_handovers_conversation_id"), "handovers", ["conversation_id"], unique=False
    )

    op.add_column("conversation_messages", sa.Column("ticket_id", sa.Uuid(), nullable=True))
    op.create_index(
        op.f("ix_conversation_messages_ticket_id"),
        "conversation_messages",
        ["ticket_id"],
        unique=False,
    )
    op.create_foreign_key(
        op.f("fk_conversation_messages_ticket_id_tickets"),
        "conversation_messages",
        "tickets",
        ["ticket_id"],
        ["id"],
    )
    _replace_check(
        "ck_conversation_messages_known_kind",
        "conversation_messages",
        f"kind IN ({MESSAGE_KINDS}, 'handed_over', 'ticket_updated')",
    )
    _replace_check(
        "ck_ticket_events_known_kind", "ticket_events", f"kind IN ({EVENT_KINDS}, 'handover')"
    )


def downgrade() -> None:
    # Handovers written since would break the narrower checks: remove them first.
    op.execute("DELETE FROM ticket_events WHERE kind = 'handover'")
    op.execute("DELETE FROM conversation_messages WHERE kind IN ('handed_over', 'ticket_updated')")
    _replace_check("ck_ticket_events_known_kind", "ticket_events", f"kind IN ({EVENT_KINDS})")
    _replace_check(
        "ck_conversation_messages_known_kind", "conversation_messages", f"kind IN ({MESSAGE_KINDS})"
    )
    op.drop_constraint(
        op.f("fk_conversation_messages_ticket_id_tickets"),
        "conversation_messages",
        type_="foreignkey",
    )
    op.drop_index(op.f("ix_conversation_messages_ticket_id"), table_name="conversation_messages")
    op.drop_column("conversation_messages", "ticket_id")
    op.drop_index(op.f("ix_handovers_conversation_id"), table_name="handovers")
    op.drop_table("handovers")
