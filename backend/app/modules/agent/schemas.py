import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.agent.investigating import InvestigationView
from app.modules.agent.models import Evidence, MessageKind, Speaker, StepResult, Verdict
from app.modules.agent.service import (
    ConversationView,
    HandoverChoices,
    HandoverDraftView,
    MessageView,
    SourceView,
    StepView,
    TicketLinkView,
    WebSourceView,
)
from app.modules.agent.web import WebStatus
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


class WebSourceOut(BaseModel):
    """A public web page an answer was written from (ADR 0021). Not company policy."""

    # The [n] the answer cites it by.
    number: int
    # Always http or https.
    url: str
    title: str
    # The page's host, without "www.".
    site: str
    published_on: date | None
    cited: bool

    @classmethod
    def of(cls, source: WebSourceView) -> "WebSourceOut":
        return cls(
            number=source.number,
            url=source.url,
            title=source.title,
            site=source.site,
            published_on=source.published_on,
            cited=source.cited,
        )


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
    # Assistant messages only: how a public web search went, when one was
    # considered (§18.7): used (the answer cites `web_sources`, not
    # `sources`), no_result, unavailable or withheld (not searched: the
    # question holds details that stay inside the organization).
    web: WebStatus | None
    web_sources: list[WebSourceOut]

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
            web=WebStatus(message.web) if message.web else None,
            web_sources=[WebSourceOut.of(s) for s in message.web_sources],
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


class HandoverWebPageOut(BaseModel):
    title: str
    url: str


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
    # Public web pages Copilot's latest answer came from, listed in the note
    # IT receives (ADR 0021).
    web_pages: list[HandoverWebPageOut]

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
            web_pages=[HandoverWebPageOut(title=t, url=u) for t, u in view.web_pages],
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


# ---- Investigations (ADR 0019) -------------------------------------------------------


class InvestigationRequest(BaseModel):
    focus: str | None = Field(
        default=None,
        max_length=500,
        description="What the technician wants looked into. Optional.",
    )


class VerdictIn(BaseModel):
    verdict: Verdict


class DocumentSourceOut(BaseModel):
    # The [n] the investigation cites it by.
    number: int
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    last_reviewed_on: date | None
    review_due: bool
    cited: bool
    # The technician may open the document now.
    available: bool


class TicketSourceOut(BaseModel):
    """A past ticket Copilot was given, as it stands now."""

    number: int
    ref: str
    title: str
    status: TicketStatus
    resolution: str | None
    cited: bool


class InvestigationOut(BaseModel):
    id: uuid.UUID
    ticket_ref: str
    created_at: datetime
    focus: str | None
    evidence: Evidence
    semantic: Semantic
    # The most likely cause, citing sources as [n]; null when none was cited.
    cause: str | None
    # Next steps for the technician, each citing sources as [n]. Empty unless answered.
    steps: list[str]
    # Numbered together: documents first, then past tickets.
    documents: list[DocumentSourceOut]
    tickets: list[TicketSourceOut]
    verdict: Verdict | None

    @classmethod
    def of(cls, view: InvestigationView, *, today: date) -> "InvestigationOut":
        return cls(
            id=view.id,
            ticket_ref=view.ticket_ref,
            created_at=view.created_at,
            focus=view.focus,
            evidence=view.evidence,
            semantic=view.semantic,
            cause=view.cause,
            steps=view.steps,
            documents=[
                DocumentSourceOut(
                    number=d.number,
                    document_id=d.document_id,
                    title=d.title,
                    version=d.version,
                    heading=d.heading,
                    page=d.page,
                    last_reviewed_on=d.last_reviewed_on,
                    review_due=d.next_review_on is not None and d.next_review_on <= today,
                    cited=d.cited,
                    available=d.available,
                )
                for d in view.documents
            ],
            tickets=[
                TicketSourceOut(
                    number=t.number,
                    ref=t.ref,
                    title=t.title,
                    status=TicketStatus(t.status),
                    resolution=t.resolution,
                    cited=t.cited,
                )
                for t in view.tickets
            ],
            verdict=view.verdict,
        )


class InvestigationList(BaseModel):
    investigations: list[InvestigationOut]
