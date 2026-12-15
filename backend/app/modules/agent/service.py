"""Conversations and grounded answers (PROJECT_OVERVIEW.md §7.4, §18.5, §18.7; ADR 0016).

For each question:

1. The question is stored, so it is not lost if anything after fails.
2. Retrieval finds passages the asker may read (the same search and
   permission rule as /search). Passages the previous answer cited are read
   again through the same rule, so a follow-up keeps its context.
3. The application decides the evidence state, not the model:
   - nothing found: `not_found`, the same whether documents are missing or
     restricted, unless search by meaning could not run, in which case the
     knowledge was not fully checked: `search_unavailable`;
   - passages found but no model, or the model failed: `answer_unavailable`,
     and the passages are still offered;
   - otherwise the model writes an answer, which must cite the passages
     (answering.read_reply), or it is `not_found` after all.
4. The answer is stored with every passage the model saw and which it cited.

A conversation is its owner's alone: anyone else is told it does not exist.
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.core.errors import NotFoundError
from app.core.llm import ChatError, ChatModel, Speaker
from app.modules.agent.answering import (
    HISTORY_EXCHANGES,
    SYSTEM_PROMPT,
    question_message,
    read_reply,
)
from app.modules.agent.models import (
    Conversation,
    ConversationMessage,
    Evidence,
    MessageSource,
)
from app.modules.agent.models import Speaker as MessageSpeaker
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import Document
from app.modules.knowledge.permissions import readable_by
from app.modules.retrieval.service import (
    Passage,
    Semantic,
    find_passages,
    passages_by_id,
)

logger = logging.getLogger(__name__)

TITLE_LENGTH = 80
# Passages retrieved for the question, and at most how many the model sees in
# all, with those the previous answer cited.
RETRIEVED_PASSAGES = 6
CONTEXT_PASSAGES = 8
NO_CHAT_MODEL = "No chat model is configured (LLM_CHAT_MODEL is not set)."
UNEXPECTED_FAILURE = "Writing the answer failed unexpectedly."


class ConversationNotFoundError(NotFoundError):
    code = "conversation_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such conversation, or it is not yours.")


# ---- Reading --------------------------------------------------------------------------


@dataclass(frozen=True)
class SourceView:
    number: int
    document_id: uuid.UUID
    title: str
    version: int
    heading: str | None
    page: int | None
    last_reviewed_on: date | None
    next_review_on: date | None
    cited: bool
    # The asker may open the document now. Decided on every read.
    available: bool


@dataclass(frozen=True)
class MessageView:
    id: uuid.UUID
    speaker: str
    text: str | None
    evidence: str | None
    semantic: str | None
    created_at: datetime
    sources: list[SourceView]


@dataclass(frozen=True)
class ConversationView:
    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[MessageView]


async def _owned(
    session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID
) -> Conversation:
    conversation = await session.get(Conversation, conversation_id)
    if conversation is None or conversation.owner_id != user.id:
        raise ConversationNotFoundError()
    return conversation


async def list_conversations(
    session: AsyncSession, user: CurrentUser, *, limit: int
) -> list[Conversation]:
    rows = await session.scalars(
        select(Conversation)
        .where(Conversation.owner_id == user.id)
        .order_by(Conversation.updated_at.desc(), Conversation.id)
        .limit(limit)
    )
    return list(rows)


async def get_conversation(
    session: AsyncSession, user: CurrentUser, conversation_id: uuid.UUID
) -> ConversationView:
    conversation = await _owned(session, user, conversation_id)
    messages = list(
        await session.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conversation.id)
            .order_by(ConversationMessage.seq)
        )
    )
    sources = list(
        await session.scalars(
            select(MessageSource)
            .where(MessageSource.message_id.in_([m.id for m in messages]))
            .order_by(MessageSource.message_id, MessageSource.number)
        )
    )
    readable = set(
        await session.scalars(
            select(Document.id).where(
                Document.id.in_({s.document_id for s in sources}), readable_by(user)
            )
        )
    )
    by_message: dict[uuid.UUID, list[SourceView]] = {}
    for source in sources:
        by_message.setdefault(source.message_id, []).append(
            SourceView(
                number=source.number,
                document_id=source.document_id,
                title=source.title,
                version=source.version,
                heading=source.heading,
                page=source.page,
                last_reviewed_on=source.last_reviewed_on,
                next_review_on=source.next_review_on,
                cited=source.cited,
                available=source.document_id in readable,
            )
        )
    return ConversationView(
        id=conversation.id,
        title=conversation.title,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        messages=[
            MessageView(
                id=m.id,
                speaker=m.speaker,
                text=m.text,
                evidence=m.evidence,
                semantic=m.semantic,
                created_at=m.created_at,
                sources=by_message.get(m.id, []),
            )
            for m in messages
        ],
    )


# ---- Asking ---------------------------------------------------------------------------


@dataclass(frozen=True)
class _Context:
    """What was said before, and what the previous answer cited."""

    turns: list[tuple[Speaker, str]]
    carried: list[uuid.UUID]


async def _context(session: AsyncSession, conversation_id: uuid.UUID) -> _Context:
    recent = list(
        await session.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conversation_id)
            .order_by(ConversationMessage.seq.desc())
            .limit(HISTORY_EXCHANGES * 2)
        )
    )[::-1]
    turns: list[tuple[Speaker, str]] = []
    for message in recent:
        if message.speaker == MessageSpeaker.USER:
            turns.append(("user", message.text or ""))
        else:
            turns.append(("assistant", message.text or "(No answer was given.)"))
    # The model expects turns to alternate, starting with the user.
    while turns and turns[0][0] != "user":
        turns.pop(0)

    last_answer = next((m for m in reversed(recent) if m.speaker == MessageSpeaker.ASSISTANT), None)
    carried: list[uuid.UUID] = []
    if last_answer is not None:
        carried = list(
            await session.scalars(
                select(MessageSource.chunk_id)
                .where(MessageSource.message_id == last_answer.id, MessageSource.cited)
                .order_by(MessageSource.number)
            )
        )
    return _Context(turns=turns, carried=carried)


@dataclass(frozen=True)
class _Outcome:
    evidence: Evidence
    text: str | None = None
    cited: frozenset[int] = frozenset()
    failure: str | None = None
    model: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    latency_ms: int | None = None


async def _write(
    chat: ChatModel | None,
    turns: list[tuple[Speaker, str]],
    question: str,
    passages: list[Passage],
) -> _Outcome:
    if chat is None:
        return _Outcome(Evidence.ANSWER_UNAVAILABLE, failure=NO_CHAT_MODEL)
    try:
        completion = await chat.complete(
            SYSTEM_PROMPT, [*turns, ("user", question_message(question, passages))]
        )
    except ChatError as exc:
        logger.warning("No answer written: %s", exc)
        return _Outcome(Evidence.ANSWER_UNAVAILABLE, failure=str(exc), model=chat.model_id)
    except Exception:
        logger.exception("Unexpected failure writing an answer")
        return _Outcome(
            Evidence.ANSWER_UNAVAILABLE, failure=UNEXPECTED_FAILURE, model=chat.model_id
        )
    reply = read_reply(completion.text, len(passages))
    return _Outcome(
        # A reply that is NO_ANSWER, or cites nothing, is not an answer (§18.7).
        Evidence.ANSWERED if reply.text is not None else Evidence.NOT_FOUND,
        text=reply.text,
        cited=reply.cited,
        model=completion.model,
        input_tokens=completion.input_tokens,
        output_tokens=completion.output_tokens,
        latency_ms=completion.latency_ms,
    )


async def _answer(
    session: AsyncSession,
    user: CurrentUser,
    conversation: Conversation,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> None:
    conversation_id = conversation.id
    context = await _context(session, conversation_id)
    session.add(
        ConversationMessage(
            conversation_id=conversation_id,
            speaker=MessageSpeaker.USER.value,
            text=question,
            created_at=now,
        )
    )
    conversation.updated_at = now
    await session.commit()

    found = await find_passages(
        session, user, question, limit=RETRIEVED_PASSAGES, embedder=embedder
    )
    carried = await passages_by_id(session, user, context.carried)
    passages: list[Passage] = []
    for passage in [*found.passages, *carried]:
        if passage.chunk_id not in {p.chunk_id for p in passages}:
            passages.append(passage)
    passages = passages[:CONTEXT_PASSAGES]
    # End the read transaction: the model may take a while.
    await session.commit()

    if not passages:
        outcome = _Outcome(
            Evidence.SEARCH_UNAVAILABLE
            if found.semantic == Semantic.UNAVAILABLE
            else Evidence.NOT_FOUND
        )
    else:
        outcome = await _write(chat, context.turns, question, passages)

    answer = ConversationMessage(
        conversation_id=conversation_id,
        speaker=MessageSpeaker.ASSISTANT.value,
        text=outcome.text,
        evidence=outcome.evidence.value,
        semantic=found.semantic.value,
        failure=outcome.failure,
        model=outcome.model,
        input_tokens=outcome.input_tokens,
        output_tokens=outcome.output_tokens,
        latency_ms=outcome.latency_ms,
        created_at=now,
    )
    session.add(answer)
    await session.flush()
    session.add_all(
        MessageSource(
            message_id=answer.id,
            number=number,
            chunk_id=passage.chunk_id,
            document_id=passage.document_id,
            version=passage.version,
            title=passage.title,
            heading=passage.heading,
            page=passage.page,
            last_reviewed_on=passage.last_reviewed_on,
            next_review_on=passage.next_review_on,
            cited=number in outcome.cited,
        )
        for number, passage in enumerate(passages, start=1)
    )
    await session.commit()


async def start_conversation(
    session: AsyncSession,
    user: CurrentUser,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> uuid.UUID:
    title = question if len(question) <= TITLE_LENGTH else question[: TITLE_LENGTH - 1] + "…"
    conversation = Conversation(owner_id=user.id, title=title, created_at=now, updated_at=now)
    session.add(conversation)
    await session.flush()
    conversation_id = conversation.id
    await _answer(session, user, conversation, question, embedder=embedder, chat=chat, now=now)
    return conversation_id


async def ask(
    session: AsyncSession,
    user: CurrentUser,
    conversation_id: uuid.UUID,
    question: str,
    *,
    embedder: Embedder | None,
    chat: ChatModel | None,
    now: datetime,
) -> None:
    conversation = await _owned(session, user, conversation_id)
    await _answer(session, user, conversation, question, embedder=embedder, chat=chat, now=now)
