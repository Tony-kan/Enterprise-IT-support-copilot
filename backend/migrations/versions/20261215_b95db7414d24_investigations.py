"""The technician workspace: investigations, searchable past tickets, escalation (ADR 0019).

Revision ID: b95db7414d24
Revises: c4e8a1d29b57
Create Date: 2026-12-15 16:40:00.000000
"""

from collections.abc import Sequence

import pgvector.sqlalchemy
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b95db7414d24"
down_revision: str | Sequence[str] | None = "c4e8a1d29b57"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EVENT_KINDS = (
    "'created', 'comment', 'note', 'status', 'assignment', 'priority',"
    " 'team', 'category', 'service', 'resolution', 'handover'"
)


def _replace_check(name: str, table: str, condition: str) -> None:
    op.drop_constraint(op.f(name), table, type_="check")
    op.create_check_constraint(op.f(name), table, condition)


def upgrade() -> None:
    op.create_table(
        "investigations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("requested_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("focus", sa.Text(), nullable=True),
        sa.Column("query", sa.Text(), nullable=False),
        sa.Column("evidence", sa.Text(), nullable=False),
        sa.Column("semantic", sa.Text(), nullable=False),
        sa.Column("cause", sa.Text(), nullable=True),
        sa.Column("failure", sa.Text(), nullable=True),
        sa.Column("model", sa.Text(), nullable=True),
        sa.Column("input_tokens", sa.Integer(), nullable=True),
        sa.Column("output_tokens", sa.Integer(), nullable=True),
        sa.Column("latency_ms", sa.Integer(), nullable=True),
        sa.Column("verdict", sa.Text(), nullable=True),
        sa.Column("verdict_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "evidence IN ('answered', 'not_found', 'search_unavailable', 'answer_unavailable')",
            name=op.f("ck_investigations_known_evidence"),
        ),
        sa.CheckConstraint(
            "verdict IS NULL OR verdict IN ('accurate', 'needs_correction')",
            name=op.f("ck_investigations_known_verdict"),
        ),
        sa.ForeignKeyConstraint(
            ["requested_by"], ["users.id"], name=op.f("fk_investigations_requested_by_users")
        ),
        sa.ForeignKeyConstraint(
            ["ticket_id"],
            ["tickets.id"],
            name=op.f("fk_investigations_ticket_id_tickets"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_investigations")),
    )
    op.create_index(
        "ix_investigations_ticket_requester",
        "investigations",
        ["ticket_id", "requested_by", "created_at"],
        unique=False,
    )
    op.create_table(
        "investigation_sources",
        sa.Column("investigation_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("chunk_id", sa.Uuid(), nullable=True),
        sa.Column("document_id", sa.Uuid(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=True),
        sa.Column("heading", sa.Text(), nullable=True),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column("last_reviewed_on", sa.Date(), nullable=True),
        sa.Column("next_review_on", sa.Date(), nullable=True),
        sa.Column("ticket_id", sa.Uuid(), nullable=True),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("cited", sa.Boolean(), nullable=False),
        sa.CheckConstraint(
            "(kind = 'document' AND document_id IS NOT NULL AND ticket_id IS NULL)"
            " OR (kind = 'ticket' AND ticket_id IS NOT NULL AND document_id IS NULL)",
            name=op.f("ck_investigation_sources_one_target"),
        ),
        sa.CheckConstraint(
            "kind IN ('document', 'ticket')", name=op.f("ck_investigation_sources_known_kind")
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_investigation_sources_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["investigation_id"],
            ["investigations.id"],
            name=op.f("fk_investigation_sources_investigation_id_investigations"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["ticket_id"],
            ["tickets.id"],
            name=op.f("fk_investigation_sources_ticket_id_tickets"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "investigation_id", "number", name=op.f("pk_investigation_sources")
        ),
    )
    op.create_index(
        op.f("ix_investigation_sources_document_id"),
        "investigation_sources",
        ["document_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_investigation_sources_ticket_id"),
        "investigation_sources",
        ["ticket_id"],
        unique=False,
    )
    op.create_table(
        "investigation_steps",
        sa.Column("investigation_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["investigation_id"],
            ["investigations.id"],
            name=op.f("fk_investigation_steps_investigation_id_investigations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("investigation_id", "number", name=op.f("pk_investigation_steps")),
    )
    op.add_column(
        "tickets",
        sa.Column(
            "search_vector",
            postgresql.TSVECTOR(),
            sa.Computed(
                "setweight(to_tsvector('english', title), 'A')"
                " || setweight(to_tsvector('english', coalesce(affected_service, '')), 'A')"
                " || setweight(to_tsvector('english', description), 'B')"
                " || setweight(to_tsvector('english', coalesce(resolution, '')), 'C')",
                persisted=True,
            ),
            nullable=False,
        ),
    )
    op.add_column("tickets", sa.Column("embedding", pgvector.sqlalchemy.Vector(), nullable=True))
    op.add_column("tickets", sa.Column("embedding_model", sa.Text(), nullable=True))
    op.create_index(
        "ix_tickets_search_vector",
        "tickets",
        ["search_vector"],
        unique=False,
        postgresql_using="gin",
    )
    _replace_check(
        "ck_ticket_events_known_kind", "ticket_events", f"kind IN ({EVENT_KINDS}, 'escalation')"
    )


def downgrade() -> None:
    # Escalation notes have no kind to fall back to.
    op.execute("DELETE FROM ticket_events WHERE kind = 'escalation'")
    _replace_check("ck_ticket_events_known_kind", "ticket_events", f"kind IN ({EVENT_KINDS})")
    op.drop_index("ix_tickets_search_vector", table_name="tickets", postgresql_using="gin")
    op.drop_column("tickets", "embedding_model")
    op.drop_column("tickets", "embedding")
    op.drop_column("tickets", "search_vector")
    op.drop_table("investigation_steps")
    op.drop_index(op.f("ix_investigation_sources_ticket_id"), table_name="investigation_sources")
    op.drop_index(op.f("ix_investigation_sources_document_id"), table_name="investigation_sources")
    op.drop_table("investigation_sources")
    op.drop_index("ix_investigations_ticket_requester", table_name="investigations")
    op.drop_table("investigations")
