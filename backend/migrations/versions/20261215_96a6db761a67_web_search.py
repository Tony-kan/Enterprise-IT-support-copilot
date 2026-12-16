"""Public web search: how it went for each reply, and the pages answers came from (ADR 0021).

Revision ID: 96a6db761a67
Revises: 28a350ebf28e
Create Date: 2026-12-15 15:23:54.671553
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "96a6db761a67"
down_revision: str | Sequence[str] | None = "28a350ebf28e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "web_sources",
        sa.Column("message_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("url", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("site", sa.Text(), nullable=False),
        sa.Column("published_on", sa.Date(), nullable=True),
        sa.Column("provider", sa.Text(), nullable=False),
        sa.Column("cited", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["conversation_messages.id"],
            name=op.f("fk_web_sources_message_id_conversation_messages"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("message_id", "number", name=op.f("pk_web_sources")),
    )
    op.add_column("conversation_messages", sa.Column("web", sa.Text(), nullable=True))
    op.add_column("conversation_messages", sa.Column("web_failure", sa.Text(), nullable=True))
    op.create_check_constraint(
        op.f("ck_conversation_messages_known_web"),
        "conversation_messages",
        "web IS NULL OR web IN ('used', 'no_result', 'unavailable', 'withheld')",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_conversation_messages_known_web"), "conversation_messages", type_="check"
    )
    op.drop_column("conversation_messages", "web_failure")
    op.drop_column("conversation_messages", "web")
    op.drop_table("web_sources")
