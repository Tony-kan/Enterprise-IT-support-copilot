"""Vectors for search by meaning (docs/adr/0015).

Passages gain an embedding and the id of the model that made it; versions
record that model, or why embedding failed. Existing passages have none until
their document is reprocessed (`python -m app.embed_missing` queues them all).
No vector index: the column has no fixed size, and search scans exactly.

Revision ID: 4e7b1c2a9d30
Revises: 9c4009be3eaa
Create Date: 2026-12-15 09:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector

revision: str = "4e7b1c2a9d30"
down_revision: str | Sequence[str] | None = "9c4009be3eaa"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("document_chunks", sa.Column("embedding", Vector(), nullable=True))
    op.add_column("document_chunks", sa.Column("embedding_model", sa.Text(), nullable=True))
    op.add_column("document_versions", sa.Column("embedding_model", sa.Text(), nullable=True))
    op.add_column("document_versions", sa.Column("embedding_error", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("document_versions", "embedding_error")
    op.drop_column("document_versions", "embedding_model")
    op.drop_column("document_chunks", "embedding_model")
    op.drop_column("document_chunks", "embedding")
