"""The background worker: `celery -A app.worker worker --loglevel=INFO`.

It processes uploaded document versions for search (docs/adr/0014). It uses
the same settings as the API (backend/.env), and needs the database, document
storage and the broker.
"""

import asyncio
import uuid
from datetime import UTC, datetime
from typing import Any

from app.core.config import get_settings
from app.core.storage import StorageUnavailableError, create_object_store
from app.db.session import create_engine, create_session_factory
from app.modules.ingestion.queue import TASK_NAME, celery_app
from app.modules.ingestion.service import mark_failed, process_version

settings = get_settings()
app = celery_app(settings)

STORAGE_FAILURE = "Document storage could not be reached. Use Reprocess to try again."


async def _with_session(work: Any) -> Any:
    # One engine per task: each task runs in its own event loop.
    engine = create_engine(settings)
    try:
        async with create_session_factory(engine)() as session:
            return await work(session)
    finally:
        await engine.dispose()


@app.task(name=TASK_NAME, bind=True, max_retries=3, default_retry_delay=20)
def process_version_task(self: Any, version_id: str) -> str | None:
    store = create_object_store(settings)
    target = uuid.UUID(version_id)
    if store is None:
        asyncio.run(
            _with_session(
                lambda s: mark_failed(
                    s, target, "Document storage is not configured.", now=datetime.now(UTC)
                )
            )
        )
        return "failed"
    try:
        status = asyncio.run(
            _with_session(lambda s: process_version(s, store, target, now=datetime.now(UTC)))
        )
    except StorageUnavailableError as exc:
        if self.request.retries >= self.max_retries:
            asyncio.run(
                _with_session(
                    lambda s: mark_failed(s, target, STORAGE_FAILURE, now=datetime.now(UTC))
                )
            )
            return "failed"
        raise self.retry(exc=exc) from exc
    return status.value if status else None
