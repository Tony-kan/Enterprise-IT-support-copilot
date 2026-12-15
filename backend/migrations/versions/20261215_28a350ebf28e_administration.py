"""Administration: retiring teams and categories, recorded evaluation runs (ADR 0020).

Revision ID: 28a350ebf28e
Revises: b95db7414d24
Create Date: 2026-12-15 14:43:03.471985
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "28a350ebf28e"
down_revision: str | Sequence[str] | None = "b95db7414d24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "evaluation_runs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("ran_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("model", sa.Text(), nullable=False),
        sa.Column("questions", sa.Integer(), nullable=False),
        sa.Column("k", sa.Integer(), nullable=False),
        sa.Column("metrics", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint("kind IN ('retrieval')", name=op.f("ck_evaluation_runs_known_kind")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_evaluation_runs")),
    )
    op.create_index(op.f("ix_evaluation_runs_ran_at"), "evaluation_runs", ["ran_at"], unique=False)
    op.add_column(
        "support_teams", sa.Column("retired_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "ticket_categories", sa.Column("retired_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("ticket_categories", "retired_at")
    op.drop_column("support_teams", "retired_at")
    op.drop_index(op.f("ix_evaluation_runs_ran_at"), table_name="evaluation_runs")
    op.drop_table("evaluation_runs")
