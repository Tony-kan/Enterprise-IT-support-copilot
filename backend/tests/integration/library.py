"""Shared helpers for tests that need documents processed against the test database."""

import asyncio
import os
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.embeddings import Embedder
from app.db.session import create_session_factory
from app.modules.ingestion.service import process_version
from app.modules.tickets.indexing import embed_ticket
from tests.identity_support import TokenIssuer
from tests.integration.people import Person
from tests.storage_support import MemoryObjectStore

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")
DOCS = "/api/v1/knowledge/documents"


class InlineQueue:
    """Processes a version at once, as the worker would."""

    def __init__(self, store: MemoryObjectStore) -> None:
        self.store = store
        self.embedder: Embedder | None = None
        self.queued: list[uuid.UUID] = []
        self.tickets: list[uuid.UUID] = []

    def enqueue(self, version_id: uuid.UUID) -> None:
        self.queued.append(version_id)
        asyncio.run(self._process(version_id))

    def enqueue_ticket(self, ticket_id: uuid.UUID) -> None:
        self.tickets.append(ticket_id)
        if self.embedder is not None:
            asyncio.run(self._embed_ticket(ticket_id))

    async def _embed_ticket(self, ticket_id: uuid.UUID) -> None:
        assert TEST_DATABASE_URL is not None and self.embedder is not None
        engine = create_async_engine(TEST_DATABASE_URL)
        try:
            async with create_session_factory(engine)() as session:
                await embed_ticket(session, self.embedder, ticket_id)
        finally:
            await engine.dispose()

    async def _process(self, version_id: uuid.UUID) -> None:
        assert TEST_DATABASE_URL is not None
        engine = create_async_engine(TEST_DATABASE_URL)
        try:
            async with create_session_factory(engine)() as session:
                await process_version(
                    session, self.store, self.embedder, version_id, now=datetime.now(UTC)
                )
        finally:
            await engine.dispose()


class DownQueue:
    def enqueue(self, version_id: uuid.UUID) -> None:
        raise ConnectionError("broker down")

    def enqueue_ticket(self, ticket_id: uuid.UUID) -> None:
        raise ConnectionError("broker down")


def person(
    client: TestClient, issuer: TokenIssuer, username: str, department: str, roles: list[str] | None
) -> Person:
    someone = Person(
        client, issuer, username, name=username.title(), department=department, roles=roles
    )
    someone.me()
    return someone


def upload(admin: Person, filename: str, data: bytes, **fields: Any) -> dict[str, Any]:
    response = admin.upload(DOCS, filename, data, **fields)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def finance_id(admin: Person) -> str:
    return str(
        next(
            d["id"]
            for d in admin.get("/api/v1/knowledge/options").json()["departments"]
            if d["name"] == "Finance and Accounting"
        )
    )


VPN_GUIDE = (
    "# VPN guide\nInstall the client first.\n\n"
    "## Connecting\nOpen GlobalConnect and sign in with your work account.\n"
)
