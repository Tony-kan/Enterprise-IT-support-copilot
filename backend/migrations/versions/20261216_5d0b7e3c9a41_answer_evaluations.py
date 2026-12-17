"""Answer evaluations recorded beside retrieval ones (ADR 0022).

Revision ID: 5d0b7e3c9a41
Revises: 96a6db761a67
Create Date: 2026-12-16 09:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5d0b7e3c9a41"
down_revision: str | Sequence[str] | None = "96a6db761a67"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(op.f("ck_evaluation_runs_known_kind"), "evaluation_runs", type_="check")
    op.create_check_constraint("known_kind", "evaluation_runs", "kind IN ('retrieval', 'answers')")
    # Only retrieval has a cut-off.
    op.alter_column("evaluation_runs", "k", existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    op.execute("DELETE FROM evaluation_runs WHERE kind <> 'retrieval'")
    op.alter_column("evaluation_runs", "k", existing_type=sa.Integer(), nullable=False)
    op.drop_constraint(op.f("ck_evaluation_runs_known_kind"), "evaluation_runs", type_="check")
    op.create_check_constraint("known_kind", "evaluation_runs", "kind IN ('retrieval')")
