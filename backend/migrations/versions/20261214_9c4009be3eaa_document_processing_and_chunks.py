"""Processing status for document versions, and searchable passages.

Versions existing before this migration start as `queued`; reprocess them
from the library to make them searchable. Passages carry a generated
tsvector (English configuration) with a GIN index for keyword search.

Revision ID: 9c4009be3eaa
Revises: c04dd9e0d733
Create Date: 2026-12-14 20:36:21.367897
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "9c4009be3eaa"
down_revision: str | Sequence[str] | None = "c04dd9e0d733"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "document_chunks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("heading", sa.Text(), nullable=True),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column(
            "search_vector",
            postgresql.TSVECTOR(),
            sa.Computed(
                "setweight(to_tsvector('english', coalesce(heading, '')), 'A')"
                " || setweight(to_tsvector('english', text), 'B')",
                persisted=True,
            ),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_document_chunks_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_chunks")),
    )
    op.create_index(
        "ix_document_chunks_document_version",
        "document_chunks",
        ["document_id", "version_number"],
        unique=False,
    )
    op.create_index(
        "ix_document_chunks_search_vector",
        "document_chunks",
        ["search_vector"],
        unique=False,
        postgresql_using="gin",
    )
    op.add_column(
        "document_versions",
        sa.Column("processing_status", sa.Text(), server_default="queued", nullable=False),
    )
    op.add_column("document_versions", sa.Column("processing_error", sa.Text(), nullable=True))
    op.add_column(
        "document_versions", sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("document_versions", sa.Column("chunk_count", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_document_versions_known_processing_status"),
        "document_versions",
        "processing_status IN ('queued', 'processing', 'ready', 'failed')",
    )
    op.create_index(
        op.f("ix_document_versions_processing_status"),
        "document_versions",
        ["processing_status"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_document_versions_known_processing_status"), "document_versions", type_="check"
    )
    op.drop_index(op.f("ix_document_versions_processing_status"), table_name="document_versions")
    op.drop_column("document_versions", "chunk_count")
    op.drop_column("document_versions", "processed_at")
    op.drop_column("document_versions", "processing_error")
    op.drop_column("document_versions", "processing_status")
    op.drop_index(
        "ix_document_chunks_search_vector", table_name="document_chunks", postgresql_using="gin"
    )
    op.drop_index("ix_document_chunks_document_version", table_name="document_chunks")
    op.drop_table("document_chunks")
