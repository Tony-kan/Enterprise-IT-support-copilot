"""Conversations with Copilot (PROJECT_OVERVIEW.md §7.4, §7.5; ADR 0016).

A conversation belongs to the person who started it; nobody else reads it
through the API. Each assistant message records what it was based on: every
passage given to the model (`message_sources`), which of them it cited, the
evidence state the application decided, and the model, tokens and time it
took, for usage tracking (§11) and, later, the handover to IT (§7.8).

Guided troubleshooting (§7.5, §7.6; ADR 0017) keeps its state here too,
rather than in a LangGraph checkpointer: a `procedure` is the steps written
for one problem, and each step records whether it fixed things. One
procedure at most is active in a conversation.

Sources keep the title and section they had when the answer was written, so
an old answer still reads as it did. Whether a source may be opened is
decided again on every read.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    ARRAY,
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
    text,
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


class MessageKind(StrEnum):
    # From the employee: a typed message, or whether a step worked.
    QUESTION = "question"
    STEP_RESULT = "step_result"
    # From Copilot. Only `answer`, `clarify` and `step` carry model text.
    ANSWER = "answer"
    CLARIFY = "clarify"
    STEP = "step"
    RESOLVED = "resolved"
    UNRESOLVED = "unresolved"


class StepResult(StrEnum):
    FIXED = "fixed"
    NOT_FIXED = "not_fixed"


class ProcedureStatus(StrEnum):
    # Waiting for the employee to say how the current step went.
    ACTIVE = "active"
    # A step fixed it.
    RESOLVED = "resolved"
    # Every step was tried, or the guide became unavailable: it needs IT.
    UNRESOLVED = "unresolved"
    # The employee moved on to something else.
    STOPPED = "stopped"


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
        CheckConstraint(
            "kind IN ('question', 'step_result', 'answer', 'clarify', 'step',"
            " 'resolved', 'unresolved')",
            name="known_kind",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    # Order within the conversation, even for messages written in the same instant.
    seq: Mapped[int] = mapped_column(BigInteger, Identity(always=True), unique=True)
    speaker: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(Text)
    # The procedure a step, a step result or its ending belongs to, and which step.
    procedure_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("procedures.id", ondelete="CASCADE"), index=True
    )
    step_number: Mapped[int | None] = mapped_column(Integer)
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


class Procedure(Base):
    """Troubleshooting steps written for one problem, walked through one at a time."""

    __tablename__ = "procedures"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'resolved', 'unresolved', 'stopped')", name="known_status"
        ),
        # One procedure at most waits for the employee in a conversation.
        Index(
            "uq_procedures_one_active",
            "conversation_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(Text)
    # The employee's message that the steps answer.
    issue: Mapped[str] = mapped_column(Text)
    # What the problem most likely is, with citations; shown before step 1.
    intro: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ProcedureStep(Base):
    __tablename__ = "procedure_steps"
    __table_args__ = (
        CheckConstraint("result IS NULL OR result IN ('fixed', 'not_fixed')", name="known_result"),
    )

    procedure_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("procedures.id", ondelete="CASCADE"), primary_key=True
    )
    number: Mapped[int] = mapped_column(Integer, primary_key=True)
    # The step, citing the procedure's sources as [n].
    text: Mapped[str] = mapped_column(Text)
    # The source numbers it cites, numbered as on the procedure's first step message.
    cites: Mapped[list[int]] = mapped_column(ARRAY(Integer))
    # Null until the employee says how it went.
    result: Mapped[str | None] = mapped_column(Text)
