"""Searchable passages of documents (PROJECT_OVERVIEW.md §7.3, §7.4).

A chunk belongs to one version of one document. Who may read it is not copied
here: search joins each chunk to its document and applies the document's
audience at query time (knowledge/permissions.py), so a permission change
takes effect at once, without reprocessing (docs/adr/0014).

Each passage may also carry a vector for search by meaning (docs/adr/0015),
with the id of the model that made it: vectors are compared only with others
from the same model.
"""

import uuid

from pgvector.sqlalchemy import Vector
from sqlalchemy import Computed, ForeignKey, Index, Integer, Text
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

# The text-search configuration used to index and to query. Fixed in the
# generated column below, so the two always match.
SEARCH_CONFIG = "english"


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    __table_args__ = (
        Index("ix_document_chunks_document_version", "document_id", "version_number"),
        Index("ix_document_chunks_search_vector", "search_vector", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"))
    version_number: Mapped[int] = mapped_column(Integer)
    # Order within the version, from 0.
    position: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    # The nearest heading above the passage, and the PDF page it starts on.
    heading: Mapped[str | None] = mapped_column(Text)
    page: Mapped[int | None] = mapped_column(Integer)
    # Headings weigh more than body text.
    search_vector: Mapped[str] = mapped_column(
        TSVECTOR,
        Computed(
            f"setweight(to_tsvector('{SEARCH_CONFIG}', coalesce(heading, '')), 'A')"
            f" || setweight(to_tsvector('{SEARCH_CONFIG}', text), 'B')",
            persisted=True,
        ),
    )
    # The passage's meaning as a vector, and the model (and size) that made it.
    # NULL when the version could not be embedded: it is then found by keyword
    # only. No fixed size, so the model can change without a migration; search
    # scans exactly rather than through an index (docs/adr/0015).
    embedding: Mapped[list[float] | None] = mapped_column(Vector())
    embedding_model: Mapped[str | None] = mapped_column(Text)
