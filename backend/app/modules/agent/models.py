"""Conversations with Copilot (PROJECT_OVERVIEW.md §7.4, §7.5; ADR 0016).

A conversation belongs to the person who started it; nobody else reads it
through the API. Each assistant message records what it was based on: every
passage given to the model (`message_sources`), which of them it cited, the
evidence state the application decided, and the model, tokens and time it
took, for usage tracking (§11) and, later, the handover to IT (§7.8).

Sources keep the title and section they had when the answer was written, so
an old answer still reads as it did. Whether a source may be opened is
decided again on every read.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Speaker(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


class Evidence(StrEnum):
    """What an answer could be based on (§18.7). Decided by the application, not the model."""

    # A grounded answer, every statement cited.
    ANSWERED = "answered"
    # No permitted evidence answers it. A restricted document reads the same.
    NOT_FOUND = "not_found"
    # The knowledge could not be fully checked: never worded as "nothing found".
    SEARCH_UNAVAILABLE = "search_unavailable"
    # Evidence was found, but no answer could be written from it just now.
    ANSWER_UNAVAILABLE = "answer_unavailable"


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (Index("ix_conversations_owner_updated", "owner_id", "updated_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    # The first question, shortened.
    title: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ConversationMessage(Base):
    __tablename__ = "conversation_messages"
    __table_args__ = (
        CheckConstraint("speaker IN ('user', 'assistant')", name="known_speaker"),
        CheckConstraint(
            "evidence IS NULL OR evidence IN"
            " ('answered', 'not_found', 'search_unavailable', 'answer_unavailable')",
            name="known_evidence",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    # Order within the conversation, even for messages written in the same instant.
    seq: Mapped[int] = mapped_column(BigInteger, Identity(always=True), unique=True)
    speaker: Mapped[str] = mapped_column(Text)
    # The question, or the answer. Null for an assistant message without an
    # answer: the client words those from `evidence`.
    text: Mapped[str | None] = mapped_column(Text)
    evidence: Mapped[str | None] = mapped_column(Text)
    # Whether search by meaning took part (retrieval.Semantic).
    semantic: Mapped[str | None] = mapped_column(Text)
    # Why no answer was written, for administrators; never shown to the asker.
    failure: Mapped[str | None] = mapped_column(Text)
    model: Mapped[str | None] = mapped_column(Text)
    input_tokens: Mapped[int | None] = mapped_column(Integer)
    output_tokens: Mapped[int | None] = mapped_column(Integer)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MessageSource(Base):
    """A passage given to the model for an answer, numbered as the model saw it."""

    __tablename__ = "message_sources"

    message_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversation_messages.id", ondelete="CASCADE"), primary_key=True
    )
    # The [n] the answer cites it by.
    number: Mapped[int] = mapped_column(Integer, primary_key=True)
    # No foreign key: reprocessing replaces passages, and the record stays.
    chunk_id: Mapped[uuid.UUID] = mapped_column()
    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True
    )
    version: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(Text)
    heading: Mapped[str | None] = mapped_column(Text)
    page: Mapped[int | None] = mapped_column(Integer)
    last_reviewed_on: Mapped[date | None] = mapped_column(Date)
    next_review_on: Mapped[date | None] = mapped_column(Date)
    cited: Mapped[bool] = mapped_column(Boolean)
