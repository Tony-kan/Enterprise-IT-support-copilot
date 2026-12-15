"""Handing work to the background worker (docs/adr/0014).

Document versions to process, and resolved tickets to embed (ADR 0019).

The API process only publishes a task to the broker; `app/worker.py` runs it.
If the broker cannot be reached the upload still succeeds, and the version is
marked failed with a reason, so the administrator sees it and can reprocess.
"""

import asyncio
import logging
import uuid
from datetime import datetime
from typing import Protocol

from celery import Celery
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.modules.ingestion.service import mark_failed

logger = logging.getLogger(__name__)

TASK_NAME = "ingestion.process_version"
# Named here rather than imported, so this module does not depend on tickets.
TICKET_TASK_NAME = "tickets.embed_ticket"
NOT_CONFIGURED = "Processing is not set up on this server (CELERY_BROKER_URL is not set)."
NOT_STARTED = "Processing could not be started. Use Reprocess to try again."


class ProcessingQueue(Protocol):
    def enqueue(self, version_id: uuid.UUID) -> None: ...


def celery_app(settings: Settings) -> Celery:
    """The Celery app, configured the same way for the API and the worker."""
    if settings.celery_broker_url is None:
        raise ValueError("CELERY_BROKER_URL is not set")
    app = Celery("itsc")
    app.conf.update(
        broker_url=settings.celery_broker_url.get_secret_value(),
        task_serializer="json",
        accept_content=["json"],
        # A task is acknowledged only once done, so a crashed worker's task runs again.
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        worker_prefetch_multiplier=1,
        broker_connection_retry_on_startup=True,
        broker_connection_timeout=3,
    )
    return app


class CeleryQueue:
    def __init__(self, settings: Settings) -> None:
        self._app = celery_app(settings)

    def enqueue(self, version_id: uuid.UUID) -> None:
        # retry=False: fail at once when the broker is down, rather than hold the request.
        self._app.send_task(TASK_NAME, args=[str(version_id)], retry=False)

    def enqueue_ticket(self, ticket_id: uuid.UUID) -> None:
        self._app.send_task(TICKET_TASK_NAME, args=[str(ticket_id)], retry=False)


def create_queue(settings: Settings) -> CeleryQueue | None:
    return CeleryQueue(settings) if settings.celery_broker_url else None


async def start_processing(
    session: AsyncSession, queue: ProcessingQueue | None, version_id: uuid.UUID, *, now: datetime
) -> None:
    """Queue a version for processing, or record why it could not be queued."""
    if queue is None:
        await mark_failed(session, version_id, NOT_CONFIGURED, now=now)
        return
    try:
        await asyncio.to_thread(queue.enqueue, version_id)
    except Exception:
        logger.exception("Could not queue %s for processing", version_id)
        await mark_failed(session, version_id, NOT_STARTED, now=now)
