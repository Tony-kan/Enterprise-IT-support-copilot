import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.core.errors import Problem
from app.core.llm import ChatModel
from app.core.web_search import WebSearch
from app.db.session import SessionDep
from app.modules.agent import investigating, service
from app.modules.agent.schemas import (
    ConversationDetail,
    ConversationList,
    ConversationSummary,
    HandoverConfirmation,
    HandoverDraft,
    InvestigationList,
    InvestigationOut,
    InvestigationRequest,
    Question,
    StepReport,
    VerdictIn,
)
from app.modules.agent.workflow import WebAccess
from app.modules.identity.dependencies import require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.retrieval.router import EmbedderDep
from app.modules.tickets.service import IT_ROLES

router = APIRouter(prefix="/agent", tags=["agent"])

# Chat is for employees (PROJECT_OVERVIEW.md §5.1); IT staff hold that role too.
Asker = Annotated[CurrentUser, Depends(require_any_role(Role.EMPLOYEE))]
# Investigating tickets is IT's (§5.2), as the queue is.
Investigator = Annotated[CurrentUser, Depends(require_any_role(*IT_ROLES))]

ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": Problem, "description": "No valid access token"},
    403: {"model": Problem, "description": "The caller does not hold the employee role"},
}
CONVERSATION_ERRORS: dict[int | str, dict[str, Any]] = {
    **ERRORS,
    404: {"model": Problem, "description": "No such conversation, or not the caller's"},
}
STEP_ERRORS: dict[int | str, dict[str, Any]] = {
    **CONVERSATION_ERRORS,
    409: {"model": Problem, "description": "That step is not waiting for a result"},
}


DRAFT_ERRORS: dict[int | str, dict[str, Any]] = {
    **CONVERSATION_ERRORS,
    409: {"model": Problem, "description": "Nothing new since the conversation was last sent"},
}
SEND_ERRORS: dict[int | str, dict[str, Any]] = {
    **ERRORS,
    404: {"model": Problem, "description": "No such conversation or handover"},
    409: {
        "model": Problem,
        "description": "Already sent, out of date, or the ticket to add to has closed",
    },
}


def chat_model(request: Request) -> ChatModel | None:
    model: ChatModel | None = request.app.state.chat_model
    return model


ChatDep = Annotated[ChatModel | None, Depends(chat_model)]


def web_access(request: Request) -> WebAccess | None:
    """Public web search and its policy, or None when it is off (ADR 0021)."""
    search: WebSearch | None = getattr(request.app.state, "web_search", None)
    if search is None:
        return None
    settings = request.app.state.settings
    return WebAccess(
        search=search,
        blocked_terms=tuple(settings.web_search_blocked_term_list),
        max_age_days=settings.web_search_max_age_days,
    )


WebDep = Annotated[WebAccess | None, Depends(web_access)]


def _now() -> datetime:
    return datetime.now(UTC)


async def _detail(
    session: SessionDep, user: CurrentUser, conversation_id: uuid.UUID
) -> ConversationDetail:
    view = await service.get_conversation(session, user, conversation_id)
    return ConversationDetail.of(view, today=_now().date())


@router.get("/conversations", responses=ERRORS)
async def list_conversations(
    user: Asker, session: SessionDep, limit: Annotated[int, Query(ge=1, le=100)] = 30
) -> ConversationList:
    """The caller's conversations, most recent first."""
    rows = await service.list_conversations(session, user, limit=limit)
    return ConversationList(
        conversations=[
            ConversationSummary(id=c.id, title=c.title, updated_at=c.updated_at) for c in rows
        ]
    )


@router.post("/conversations", status_code=status.HTTP_201_CREATED, responses=ERRORS)
async def start_conversation(
    body: Question,
    user: Asker,
    session: SessionDep,
    embedder: EmbedderDep,
    chat: ChatDep,
    web: WebDep,
    response: Response,
) -> ConversationDetail:
    """Ask a first question. The reply is grounded in documents the caller may read,
    or for a general or current technical question, public web pages when web
    search is on."""
    conversation_id = await service.start_conversation(
        session, user, body.question.strip(), embedder=embedder, chat=chat, web=web, now=_now()
    )
    response.headers["Location"] = f"{router.prefix}/conversations/{conversation_id}"
    return await _detail(session, user, conversation_id)


@router.get("/conversations/{conversation_id}", responses=CONVERSATION_ERRORS)
async def get_conversation(
    conversation_id: uuid.UUID, user: Asker, session: SessionDep
) -> ConversationDetail:
    return await _detail(session, user, conversation_id)


@router.post("/conversations/{conversation_id}/messages", responses=CONVERSATION_ERRORS)
async def ask(
    conversation_id: uuid.UUID,
    body: Question,
    user: Asker,
    session: SessionDep,
    embedder: EmbedderDep,
    chat: ChatDep,
    web: WebDep,
) -> ConversationDetail:
    """Ask a follow-up question in one of the caller's conversations."""
    await service.ask(
        session,
        user,
        conversation_id,
        body.question.strip(),
        embedder=embedder,
        chat=chat,
        web=web,
        now=_now(),
    )
    return await _detail(session, user, conversation_id)


@router.post("/conversations/{conversation_id}/step-results", responses=STEP_ERRORS)
async def report_step(
    conversation_id: uuid.UUID, body: StepReport, user: Asker, session: SessionDep
) -> ConversationDetail:
    """Say whether the waiting troubleshooting step fixed the problem. No model is called."""
    await service.report_step(session, user, conversation_id, body.step, body.outcome, now=_now())
    return await _detail(session, user, conversation_id)


@router.post(
    "/conversations/{conversation_id}/handovers",
    status_code=status.HTTP_201_CREATED,
    responses=DRAFT_ERRORS,
)
async def draft_handover(
    conversation_id: uuid.UUID, user: Asker, session: SessionDep, chat: ChatDep
) -> HandoverDraft:
    """Prepare what would be sent to IT, for the caller to check. Writes no ticket."""
    view = await service.draft_handover(session, user, conversation_id, chat=chat, now=_now())
    return HandoverDraft.of(view)


@router.post("/conversations/{conversation_id}/handovers/{handover_id}/send", responses=SEND_ERRORS)
async def send_handover(
    conversation_id: uuid.UUID,
    handover_id: uuid.UUID,
    body: HandoverConfirmation,
    user: Asker,
    session: SessionDep,
) -> ConversationDetail:
    """Send a prepared handover: raise the ticket, or add to the open one."""
    await service.send_handover(
        session, user, conversation_id, handover_id, body.choices(), now=_now()
    )
    return await _detail(session, user, conversation_id)


# ---- Investigations (ADR 0019) -------------------------------------------------------

INVESTIGATION_ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": Problem, "description": "No valid access token"},
    403: {"model": Problem, "description": "The caller is not IT staff"},
    404: {"model": Problem, "description": "No such ticket, or no such investigation of yours"},
}


@router.post(
    "/tickets/{ref}/investigations",
    status_code=status.HTTP_201_CREATED,
    responses=INVESTIGATION_ERRORS,
)
async def investigate(
    ref: str,
    body: InvestigationRequest,
    user: Investigator,
    session: SessionDep,
    chat: ChatDep,
    embedder: EmbedderDep,
) -> InvestigationOut:
    """Ask Copilot to look into a ticket. Changes nothing on the ticket."""
    view = await investigating.investigate(
        session, user, ref, focus=body.focus, chat=chat, embedder=embedder, now=_now()
    )
    return InvestigationOut.of(view, today=_now().date())


@router.get("/tickets/{ref}/investigations", responses=INVESTIGATION_ERRORS)
async def investigations(ref: str, user: Investigator, session: SessionDep) -> InvestigationList:
    """The caller's latest investigations of a ticket, newest first."""
    views = await investigating.list_investigations(session, user, ref)
    today = _now().date()
    return InvestigationList(investigations=[InvestigationOut.of(v, today=today) for v in views])


@router.put(
    "/tickets/{ref}/investigations/{investigation_id}/verdict", responses=INVESTIGATION_ERRORS
)
async def verdict(
    ref: str, investigation_id: uuid.UUID, body: VerdictIn, user: Investigator, session: SessionDep
) -> InvestigationOut:
    """Say whether an investigation was accurate. Feeds evaluation (§15)."""
    view = await investigating.record_verdict(
        session, user, ref, investigation_id, body.verdict, now=_now()
    )
    return InvestigationOut.of(view, today=_now().date())
