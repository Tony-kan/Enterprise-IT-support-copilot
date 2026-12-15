import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.agent.models import Evidence, MessageKind, Speaker, StepResult
from app.modules.agent.service import (
    ConversationView,
    HandoverChoices,
    HandoverDraftView,
    MessageView,
    SourceView,
    StepView,
    TicketLinkView,
)
from app.modules.retrieval.service import Semantic
from app.modules.tickets.models import Impact, TicketStatus


class Question(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


class StepReport(BaseModel):
    """How the waiting step went."""

    step: int = Field(ge=1)
    result: Literal["fixed", "not_fixed"]

    @property
    def outcome(self) -> StepResult:
        return StepResult(self.result)


class StepOut(BaseModel):
    """Where a message sits in a troubleshooting procedure."""

    procedure_id: uuid.UUID
    # The step this message shows, reports on, or ended the procedure on.
    number: int
    total: int
    # What the problem most likely is, with citations; on step 1 only.
    intro: str | None
    # This step is waiting for the employee to say whether it worked.
    awaiting: bool

    @classmethod
    def of(cls, step: StepView) -> "StepOut":
        return cls(
            procedure_id=step.procedure_id,
            number=step.number,
            total=step.total,
            intro=step.intro,
            awaiting=step.awaiting,
        )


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


class TicketLinkOut(BaseModel):
    """The ticket a handover raised or updated, as it stands now."""

    ref: str
    title: str
    status: TicketStatus
    team: str | None

    @classmethod
    def of(cls, link: TicketLinkView) -> "TicketLinkOut":
        return cls(ref=link.ref, title=link.title, status=TicketStatus(link.status), team=link.team)


class MessageOut(BaseModel):
    id: uuid.UUID
    speaker: Speaker
    # user: question or step_result. assistant: answer, clarify, step,
    # resolved or unresolved (ADR 0017), handed_over or ticket_updated (ADR 0018).
    kind: MessageKind
    # The question; an answer or a step with [n] citations; or a clarifying
    # question. Null for an answer without one (word it from `evidence`) and
    # for resolved and unresolved (word them from `kind`).
    text: str | None
    # Assistant messages only (§18.7).
    evidence: Evidence | None
    # Assistant messages only: whether search by meaning took part.
    semantic: Semantic | None
    created_at: datetime
    sources: list[SourceOut]
    # For steps, step results and how a procedure ended.
    step: StepOut | None
    # For handed_over and ticket_updated.
    ticket: TicketLinkOut | None

    @classmethod
    def of(cls, message: MessageView, *, today: date) -> "MessageOut":
        return cls(
            id=message.id,
            speaker=Speaker(message.speaker),
            kind=MessageKind(message.kind),
            text=message.text,
            evidence=Evidence(message.evidence) if message.evidence else None,
            semantic=Semantic(message.semantic) if message.semantic else None,
            created_at=message.created_at,
            sources=[SourceOut.of(s, today=today) for s in message.sources],
            step=StepOut.of(message.step) if message.step else None,
            ticket=TicketLinkOut.of(message.ticket) if message.ticket else None,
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


class HandoverStepOut(BaseModel):
    text: str
    # Null for a step of the guide that was not tried.
    result: Literal["fixed", "not_fixed"] | None


class HandoverSourceOut(BaseModel):
    document_id: uuid.UUID
    title: str
    heading: str | None


class HandoverDraft(BaseModel):
    """Exactly what would be sent to IT. Nothing is sent until it is confirmed."""

    id: uuid.UUID
    # The open ticket this adds to; null when it raises a new one.
    update: TicketLinkOut | None
    # Copilot's suggestions, for a new ticket; the ticket's own values for an update.
    title: str
    impact: Impact
    affected_service: str | None
    # One of the organization's categories, and the team it goes to.
    category: str | None
    team: str | None
    # False when Copilot could not suggest a title, category or impact.
    classified: bool
    # The employee's messages, quoted as the ticket's description.
    said: list[str]
    steps: list[HandoverStepOut]
    next_step: str
    # The documents Copilot used that the employee may read; each person on
    # the ticket sees only those they may read too.
    sources: list[HandoverSourceOut]

    @classmethod
    def of(cls, view: HandoverDraftView) -> "HandoverDraft":
        return cls(
            id=view.id,
            update=TicketLinkOut.of(view.update) if view.update else None,
            title=view.title,
            impact=view.impact,
            affected_service=view.affected_service,
            category=view.category,
            team=view.team,
            classified=view.classified,
            said=view.said,
            steps=[
                HandoverStepOut(text=s.text, result=s.result.value if s.result else None)
                for s in view.steps
            ],
            next_step=view.next_step,
            sources=[
                HandoverSourceOut(document_id=s.document_id, title=s.title, heading=s.heading)
                for s in view.sources
            ],
        )


class HandoverConfirmation(BaseModel):
    """The employee's go-ahead, with what they changed. Only `details` applies to an update."""

    title: str | None = Field(default=None, max_length=120)
    impact: Impact
    affected_service: str | None = Field(default=None, max_length=200)
    details: str | None = Field(default=None, max_length=2000)

    def choices(self) -> HandoverChoices:
        return HandoverChoices(
            title=self.title,
            impact=self.impact,
            affected_service=self.affected_service,
            details=self.details,
        )
