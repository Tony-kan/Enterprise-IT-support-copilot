"""Processing and keyword search against a real PostgreSQL (roadmap step 4).

The queue here runs the worker's processing inline, in the thread the API
hands it to, against the test database and the in-memory file store. Search
must return only what the caller may read, so it is tested in both directions.
"""

import asyncio
import os
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.ext.asyncio import create_async_engine

from app.db.session import create_session_factory
from app.modules.ingestion.queue import NOT_CONFIGURED, NOT_STARTED
from app.modules.ingestion.service import process_version
from app.modules.retrieval.service import HIGHLIGHT_END, HIGHLIGHT_START
from tests.files_support import docx, pdf_with_text
from tests.identity_support import TokenIssuer
from tests.integration.people import Person
from tests.storage_support import MemoryObjectStore

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
    pytest.mark.usefixtures("clean_database"),
]

DOCS = "/api/v1/knowledge/documents"
SEARCH = "/api/v1/retrieval/search"


class InlineQueue:
    """Processes a version at once, as the worker would."""

    def __init__(self, store: MemoryObjectStore) -> None:
        self.store = store
        self.queued: list[uuid.UUID] = []

    def enqueue(self, version_id: uuid.UUID) -> None:
        self.queued.append(version_id)
        asyncio.run(self._process(version_id))

    async def _process(self, version_id: uuid.UUID) -> None:
        assert TEST_DATABASE_URL is not None
        engine = create_async_engine(TEST_DATABASE_URL)
        try:
            async with create_session_factory(engine)() as session:
                await process_version(session, self.store, version_id, now=datetime.now(UTC))
        finally:
            await engine.dispose()


class DownQueue:
    def enqueue(self, version_id: uuid.UUID) -> None:
        raise ConnectionError("broker down")


@pytest.fixture
def store() -> MemoryObjectStore:
    return MemoryObjectStore()


@pytest.fixture
def queue(store: MemoryObjectStore) -> InlineQueue:
    return InlineQueue(store)


@pytest.fixture
def client(db_app: FastAPI, store: MemoryObjectStore, queue: InlineQueue) -> Iterator[TestClient]:
    db_app.state.object_store = store
    db_app.state.processing_queue = queue
    with TestClient(db_app) as test_client:
        yield test_client


def person(
    client: TestClient, issuer: TokenIssuer, username: str, department: str, roles: list[str] | None
) -> Person:
    someone = Person(
        client, issuer, username, name=username.title(), department=department, roles=roles
    )
    someone.me()
    return someone


@pytest.fixture
def thoko(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(
        client,
        token_issuer,
        "thoko.mwale",
        "Information Technology",
        ["employee", "it_administrator"],
    )


@pytest.fixture
def chikondi(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(client, token_issuer, "chikondi.banda", "Retail Operations", ["employee"])


@pytest.fixture
def tamanda(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(client, token_issuer, "tamanda.chirwa", "Finance and Accounting", ["employee"])


def upload(admin: Person, filename: str, data: bytes, **fields: Any) -> dict[str, Any]:
    response = admin.upload(DOCS, filename, data, **fields)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def search(viewer: Person, q: str) -> list[dict[str, Any]]:
    response = viewer.get(SEARCH, q=q)
    assert response.status_code == 200, response.text
    results: list[dict[str, Any]] = response.json()["results"]
    return results


VPN_GUIDE = (
    "# VPN guide\nInstall the client first.\n\n"
    "## Connecting\nOpen GlobalConnect and sign in with your work account.\n"
)


# ---- Processing ---------------------------------------------------------------------


def test_an_upload_is_processed_into_passages(thoko: Person, queue: InlineQueue) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())

    version = document["current_version"]
    assert len(queue.queued) == 1
    assert version["processing_status"] == "ready"
    assert version["chunk_count"] == 2
    assert version["processing_error"] is None


def test_a_scan_without_text_fails_with_a_reason(thoko: Person) -> None:
    document = upload(thoko, "scan.pdf", pdf_with_text(["", ""]))

    version = document["current_version"]
    assert version["processing_status"] == "failed"
    assert "OCR" in version["processing_error"]


def test_without_a_queue_the_upload_is_kept_and_marked_failed(
    db_app: FastAPI, thoko: Person
) -> None:
    db_app.state.processing_queue = None

    version = upload(thoko, "vpn.md", VPN_GUIDE.encode())["current_version"]

    assert version["processing_status"] == "failed"
    assert version["processing_error"] == NOT_CONFIGURED


def test_a_broker_outage_marks_it_failed_and_reprocess_recovers(
    db_app: FastAPI, thoko: Person, queue: InlineQueue
) -> None:
    db_app.state.processing_queue = DownQueue()
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())
    assert document["current_version"]["processing_error"] == NOT_STARTED

    db_app.state.processing_queue = queue
    again = thoko.post(f"{DOCS}/{document['id']}/reprocess").json()

    assert again["current_version"]["processing_status"] == "ready"


def test_only_administrators_can_reprocess(thoko: Person, chikondi: Person) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())

    assert chikondi.post(f"{DOCS}/{document['id']}/reprocess").status_code == 403


# ---- Search -------------------------------------------------------------------------


def test_search_finds_a_passage_and_marks_the_match(thoko: Person, chikondi: Person) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode(), title="VPN guide")

    [hit] = search(chikondi, "GlobalConnect")

    assert hit["document_id"] == document["id"]
    assert hit["title"] == "VPN guide"
    assert hit["heading"] == "Connecting"
    assert f"{HIGHLIGHT_START}GlobalConnect{HIGHLIGHT_END}" in hit["snippet"]
    assert "<" not in hit["snippet"]


def test_search_reads_pdf_and_word_and_reports_the_page(thoko: Person, chikondi: Person) -> None:
    upload(thoko, "printers.pdf", pdf_with_text(["Printer setup", "Clear a label jam in tray 2"]))
    upload(
        thoko,
        "email.docx",
        docx([("Heading1", "Shared mailboxes"), (None, "Ask for access to the store mailbox")]),
    )

    [printer] = search(chikondi, "label jam")
    [mailbox] = search(chikondi, "store mailbox")

    assert printer["page"] == 2
    assert mailbox["heading"] == f"Shared {HIGHLIGHT_START}mailboxes{HIGHLIGHT_END}"


def test_a_restricted_document_is_invisible_to_everyone_outside_its_audience(
    thoko: Person, chikondi: Person, tamanda: Person
) -> None:
    finance = next(
        d["id"]
        for d in thoko.get("/api/v1/knowledge/options").json()["departments"]
        if d["name"] == "Finance and Accounting"
    )
    upload(
        thoko,
        "share.md",
        b"Map the reporting share as drive R.",
        visibility="restricted",
        department_ids=[finance],
    )

    [found] = search(tamanda, "reporting share")
    assert HIGHLIGHT_START in found["snippet"]
    # Outside the audience it reads exactly like nothing was found (§18.7).
    assert search(chikondi, "reporting share") == []


def test_administrators_get_no_search_bypass(thoko: Person) -> None:
    upload(thoko, "draft.md", b"Unreleased firewall change notes.", visibility="restricted")

    # Thoko manages the library and can download it, but search answers
    # "what may I read", and the document names no audience at all.
    assert search(thoko, "firewall") == []


def test_archived_documents_are_not_searched(thoko: Person, chikondi: Person) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())
    thoko.post(f"{DOCS}/{document['id']}/archive")

    assert search(chikondi, "GlobalConnect") == []


def test_only_the_current_version_is_searched(thoko: Person, chikondi: Person) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())

    thoko.upload(
        f"{DOCS}/{document['id']}/versions", "vpn.md", b"# VPN guide\nUse SecureLink from now on.\n"
    )

    assert search(chikondi, "GlobalConnect") == []
    assert len(search(chikondi, "SecureLink")) == 1


def test_a_document_that_failed_processing_is_not_searched(
    db_app: FastAPI, thoko: Person, chikondi: Person
) -> None:
    db_app.state.processing_queue = None
    upload(thoko, "vpn.md", VPN_GUIDE.encode())

    assert search(chikondi, "GlobalConnect") == []


def test_search_needs_a_role_and_a_real_query(
    client: TestClient, token_issuer: TokenIssuer, chikondi: Person
) -> None:
    nobody = person(client, token_issuer, "grace.nyirenda", "Procurement", None)

    assert nobody.get(SEARCH, q="vpn").status_code == 403
    assert chikondi.get(SEARCH, q="v").status_code == 422
    # Only stop words: nothing to match, not an error.
    assert search(chikondi, "the and of") == []


def test_at_most_two_passages_per_document(thoko: Person, chikondi: Person) -> None:
    many = "\n\n".join(f"## Step {i}\nRestart the router, wait {i} minutes." for i in range(6))
    upload(thoko, "router.md", many.encode())

    assert len(search(chikondi, "router")) == 2


def test_a_document_whose_reprocessing_failed_stops_being_searched(
    db_app: FastAPI, thoko: Person, chikondi: Person
) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())
    assert len(search(chikondi, "GlobalConnect")) == 1

    db_app.state.processing_queue = DownQueue()
    thoko.post(f"{DOCS}/{document['id']}/reprocess")

    # Its earlier passages are still stored, but its status says failed: not searched.
    assert search(chikondi, "GlobalConnect") == []


def test_reprocessing_replaces_passages_rather_than_adding_to_them(
    thoko: Person, engine: Engine
) -> None:
    document = upload(thoko, "vpn.md", VPN_GUIDE.encode())

    again = thoko.post(f"{DOCS}/{document['id']}/reprocess").json()

    with engine.connect() as connection:
        stored = connection.execute(
            text("SELECT count(*) FROM document_chunks WHERE document_id = :id"),
            {"id": document["id"]},
        ).scalar_one()
    assert stored == again["current_version"]["chunk_count"] == 2
