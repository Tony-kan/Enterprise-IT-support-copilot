"""Enable the pgvector extension.

The local Docker Compose database already enables it at initialisation
(infrastructure/postgres/init). This migration makes every other database,
including CI and future deployments, reach the same state. Creating an
extension needs a role with the CREATE privilege on the database.

Revision ID: 2af031e5a361
Revises:
Create Date: 2026-12-11 08:56:38.075055
"""

from collections.abc import Sequence

from alembic import op

revision: str = "2af031e5a361"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS vector")
