"""Guided troubleshooting: procedures, their steps, and the kind of each message (ADR 0017).

Revision ID: 7a203d8a2077
Revises: f1bc57c21109
Create Date: 2026-12-15 11:56:54.917823
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "7a203d8a2077"
down_revision: str | Sequence[str] | None = "f1bc57c21109"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "procedures",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("conversation_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("issue", sa.Text(), nullable=False),
        sa.Column("intro", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('active', 'resolved', 'unresolved', 'stopped')",
            name=op.f("ck_procedures_known_status"),
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name=op.f("fk_procedures_conversation_id_conversations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_procedures")),
    )
    op.create_index(
        op.f("ix_procedures_conversation_id"), "procedures", ["conversation_id"], unique=False
    )
    op.create_index(
        "uq_procedures_one_active",
        "procedures",
        ["conversation_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.create_table(
        "procedure_steps",
        sa.Column("procedure_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("cites", sa.ARRAY(sa.Integer()), nullable=False),
        sa.Column("result", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "result IS NULL OR result IN ('fixed', 'not_fixed')",
            name=op.f("ck_procedure_steps_known_result"),
        ),
        sa.ForeignKeyConstraint(
            ["procedure_id"],
            ["procedures.id"],
            name=op.f("fk_procedure_steps_procedure_id_procedures"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("procedure_id", "number", name=op.f("pk_procedure_steps")),
    )

    # Messages written before this revision are questions and answers.
    op.add_column("conversation_messages", sa.Column("kind", sa.Text(), nullable=True))
    op.execute(
        "UPDATE conversation_messages"
        " SET kind = CASE WHEN speaker = 'user' THEN 'question' ELSE 'answer' END"
    )
    op.alter_column("conversation_messages", "kind", nullable=False)
    op.create_check_constraint(
        op.f("ck_conversation_messages_known_kind"),
        "conversation_messages",
        "kind IN ('question', 'step_result', 'answer', 'clarify', 'step',"
        " 'resolved', 'unresolved')",
    )
    op.add_column("conversation_messages", sa.Column("procedure_id", sa.Uuid(), nullable=True))
    op.add_column("conversation_messages", sa.Column("step_number", sa.Integer(), nullable=True))
    op.create_index(
        op.f("ix_conversation_messages_procedure_id"),
        "conversation_messages",
        ["procedure_id"],
        unique=False,
    )
    op.create_foreign_key(
        op.f("fk_conversation_messages_procedure_id_procedures"),
        "conversation_messages",
        "procedures",
        ["procedure_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("fk_conversation_messages_procedure_id_procedures"),
        "conversation_messages",
        type_="foreignkey",
    )
    op.drop_index(op.f("ix_conversation_messages_procedure_id"), table_name="conversation_messages")
    op.drop_column("conversation_messages", "step_number")
    op.drop_column("conversation_messages", "procedure_id")
    op.drop_constraint(
        op.f("ck_conversation_messages_known_kind"), "conversation_messages", type_="check"
    )
    op.drop_column("conversation_messages", "kind")
    op.drop_table("procedure_steps")
    op.drop_index(
        "uq_procedures_one_active",
        table_name="procedures",
        postgresql_where=sa.text("status = 'active'"),
    )
    op.drop_index(op.f("ix_procedures_conversation_id"), table_name="procedures")
    op.drop_table("procedures")
