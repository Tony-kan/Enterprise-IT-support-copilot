import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.modules.agent.models import Evidence, Speaker
from app.modules.agent.service import ConversationView, MessageView, SourceView
from app.modules.retrieval.service import Semantic


class Question(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


class SourceOut(BaseModel):
    # The [n] the answer cites it by.
    number: int
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    last_reviewed_on: date | None
    # The document is past its review date: the answer may be out of date (§18.7).
    review_due: bool
    # The answer cites it. Uncited sources were given to the model but not used.
    cited: bool
    # The asker may open the document now (it may have been archived or
    # restricted since).
    available: bool

    @classmethod
    def of(cls, source: SourceView, *, today: date) -> "SourceOut":
        return cls(
            number=source.number,
            document_id=source.document_id,
            title=source.title,
            version=source.version,
            heading=source.heading,
            page=source.page,
            last_reviewed_on=source.last_reviewed_on,
            review_due=source.next_review_on is not None and source.next_review_on <= today,
            cited=source.cited,
            available=source.available,
        )


class MessageOut(BaseModel):
    id: uuid.UUID
    speaker: Speaker
    # The question, or the answer with [n] citations. Null for an assistant
    # message without an answer: word it from `evidence`.
    text: str | None
    # Assistant messages only (§18.7).
    evidence: Evidence | None
    # Assistant messages only: whether search by meaning took part.
    semantic: Semantic | None
    created_at: datetime
    sources: list[SourceOut]

    @classmethod
    def of(cls, message: MessageView, *, today: date) -> "MessageOut":
        return cls(
            id=message.id,
            speaker=Speaker(message.speaker),
            text=message.text,
            evidence=Evidence(message.evidence) if message.evidence else None,
            semantic=Semantic(message.semantic) if message.semantic else None,
            created_at=message.created_at,
            sources=[SourceOut.of(s, today=today) for s in message.sources],
        )


class ConversationDetail(BaseModel):
    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[MessageOut]

    @classmethod
    def of(cls, view: ConversationView, *, today: date) -> "ConversationDetail":
        return cls(
            id=view.id,
            title=view.title,
            created_at=view.created_at,
            updated_at=view.updated_at,
            messages=[MessageOut.of(m, today=today) for m in view.messages],
        )


class ConversationSummary(BaseModel):
    id: uuid.UUID
    title: str
    updated_at: datetime


class ConversationList(BaseModel):
    conversations: list[ConversationSummary]
