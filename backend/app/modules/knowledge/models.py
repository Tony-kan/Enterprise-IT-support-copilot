"""Knowledge documents, their versions and who may read them (PROJECT_OVERVIEW.md §4.2, §7.2).

Access rules are stored as data from the start, because retrieval (roadmap
steps 4-6) must filter by them before any text reaches a model (ADR 0003).
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.modules.identity.models import ROLE_VALUES


class Visibility(StrEnum):
    """Who may read a document."""

    # Everyone holding a product role.
    EVERYONE = "everyone"
    # Only people in one of the listed departments or holding one of the listed roles.
    RESTRICTED = "restricted"


class DocumentStatus(StrEnum):
    ACTIVE = "active"
    # Withdrawn: kept for the record and past citations, never used for answers.
    ARCHIVED = "archived"


class KnowledgeCategory(Base):
    """A knowledge category (§4.1). Organisation data, loaded with `python -m app.seed`."""

    __tablename__ = "knowledge_categories"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(Text, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint("visibility IN ('everyone', 'restricted')", name="known_visibility"),
        CheckConstraint("status IN ('active', 'archived')", name="known_status"),
        CheckConstraint(
            "next_review_on IS NULL OR last_reviewed_on IS NULL"
            " OR next_review_on >= last_reviewed_on",
            name="review_order",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(Text)
    summary: Mapped[str | None] = mapped_column(Text)
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("knowledge_categories.id"))
    # Who answers for the document's accuracy and reviews (§18.7).
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    visibility: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, index=True)
    last_reviewed_on: Mapped[date | None] = mapped_column(Date)
    next_review_on: Mapped[date | None] = mapped_column(Date)
    # The version answers come from. Set when the first version is stored.
    current_version: Mapped[int] = mapped_column(Integer)
    created_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ProcessingStatus(StrEnum):
    """Where a version is in processing for search (PROJECT_OVERVIEW.md §7.3)."""

    QUEUED = "queued"
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class DocumentVersion(Base):
    __tablename__ = "document_versions"
    __table_args__ = (
        UniqueConstraint("document_id", "number"),
        CheckConstraint(
            "processing_status IN ('queued', 'processing', 'ready', 'failed')",
            name="known_processing_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True
    )
    number: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(Text, unique=True)
    filename: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(Text)
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    sha256: Mapped[str] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    processing_status: Mapped[str] = mapped_column(Text, server_default="queued", index=True)
    # Why processing failed, written for the administrator who can fix it.
    processing_error: Mapped[str | None] = mapped_column(Text)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    chunk_count: Mapped[int | None] = mapped_column(Integer)
    # Search by meaning (docs/adr/0015): the model the passages were embedded
    # with, or why they were not. A ready version without embeddings is still
    # found by keyword.
    embedding_model: Mapped[str | None] = mapped_column(Text)
    embedding_error: Mapped[str | None] = mapped_column(Text)


class DocumentDepartment(Base):
    """A department whose members may read a restricted document."""

    __tablename__ = "document_departments"

    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True
    )
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id"), primary_key=True)


class DocumentRole(Base):
    """A role whose holders may read a restricted document."""

    __tablename__ = "document_roles"
    __table_args__ = (CheckConstraint(f"role IN ({ROLE_VALUES})", name="known_role"),)

    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[str] = mapped_column(Text, primary_key=True)
