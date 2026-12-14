"""The knowledge library against a real PostgreSQL, with an in-memory file store.

Who may read a document is the rule retrieval will reuse, so it is tested
here in both directions: who is let in, and who is told it does not exist.
"""

import os
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.audit import AuditAction
from tests.files_support import PDF, docx
from tests.identity_support import TokenIssuer
from tests.integration.people import Person
from tests.storage_support import BrokenObjectStore, MemoryObjectStore

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
    pytest.mark.usefixtures("clean_database"),
]

DOCS = "/api/v1/knowledge/documents"


@pytest.fixture
def store() -> MemoryObjectStore:
    return MemoryObjectStore()


@pytest.fixture
def client(db_app: FastAPI, store: MemoryObjectStore) -> Iterator[TestClient]:
    db_app.state.object_store = store
    with TestClient(db_app) as test_client:
        yield test_client


def person(
    client: TestClient, issuer: TokenIssuer, username: str, department: str, roles: list[str] | None
) -> Person:
    someone = Person(
        client,
        issuer,
        username,
        name=username.replace(".", " ").title(),
        department=department,
        roles=roles,
    )
    someone.me()  # recorded, with their department, as after a first sign-in
    return someone


@pytest.fixture
def thoko(client: TestClient, token_issuer: TokenIssuer) -> Person:
    """IT administrator: manages the library."""
    return person(
        client,
        token_issuer,
        "thoko.mwale",
        "Information Technology",
        ["employee", "it_technician", "it_administrator"],
    )


@pytest.fixture
def kondwani(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(
        client,
        token_issuer,
        "kondwani.phiri",
        "Information Technology",
        ["employee", "it_technician"],
    )


@pytest.fixture
def chikondi(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(client, token_issuer, "chikondi.banda", "Retail Operations", ["employee"])


@pytest.fixture
def tamanda(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return person(client, token_issuer, "tamanda.chirwa", "Finance and Accounting", ["employee"])


@pytest.fixture
def grace(client: TestClient, token_issuer: TokenIssuer) -> Person:
    """Signed in, with a department but no role."""
    return person(client, token_issuer, "grace.nyirenda", "Procurement", None)


def department_id(viewer: Person, name: str) -> str:
    departments = viewer.get("/api/v1/knowledge/options").json()["departments"]
    found: str = next(d["id"] for d in departments if d["name"] == name)
    return found


def upload(
    admin: Person, filename: str = "VPN guide.pdf", data: bytes = PDF, **fields: Any
) -> dict[str, Any]:
    response = admin.upload(DOCS, filename, data, **fields)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def audit_details(engine: Engine, action: str) -> list[dict[str, Any]]:
    with engine.connect() as connection:
        rows = connection.execute(
            text("SELECT details FROM audit_events WHERE action = :a ORDER BY occurred_at"),
            {"a": action},
        )
        return [row.details for row in rows]


# ---- Managing the library -------------------------------------------------------


def test_an_administrator_uploads_a_document_for_everyone(
    thoko: Person, store: MemoryObjectStore, engine: Engine
) -> None:
    document = upload(thoko, title="VPN connection guide", next_review_on="2027-06-30")

    assert document["title"] == "VPN connection guide"
    assert document["visibility"] == "everyone"
    assert document["owner"]["name"] == "Thoko Mwale"
    assert document["current_version"]["number"] == 1
    assert document["current_version"]["filename"] == "VPN guide.pdf"
    assert document["current_version"]["content_type"] == "application/pdf"
    assert [stored.data for stored in store.objects.values()] == [PDF]
    [created] = audit_details(engine, AuditAction.DOCUMENT_CREATED)
    assert created["audience"] == {"visibility": "everyone", "departments": [], "roles": []}


def test_only_administrators_manage_the_library(kondwani: Person, chikondi: Person) -> None:
    for caller in (kondwani, chikondi):
        assert caller.get(DOCS).status_code == 403
        assert caller.upload(DOCS, "guide.pdf", PDF).status_code == 403
        assert caller.get("/api/v1/knowledge/options").status_code == 403


def test_an_unsupported_or_disguised_file_is_refused_with_a_reason(
    thoko: Person, store: MemoryObjectStore
) -> None:
    unsupported = thoko.upload(DOCS, "setup.exe", b"MZ")
    disguised = thoko.upload(DOCS, "guide.pdf", b"MZ\x90 not a pdf")

    assert unsupported.status_code == 422
    assert unsupported.json()["code"] == "unsupported_file_type"
    assert disguised.json()["code"] == "file_content_mismatch"
    assert store.objects == {}


def test_review_dates_must_be_in_order(thoko: Person) -> None:
    response = thoko.upload(
        DOCS, "guide.pdf", PDF, last_reviewed_on="2026-12-01", next_review_on="2026-01-01"
    )

    assert response.status_code == 422


def test_an_owner_must_be_it_staff(thoko: Person, chikondi: Person) -> None:
    response = thoko.upload(DOCS, "guide.pdf", PDF, owner_id=chikondi.me()["id"])

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_document"


def test_a_storage_outage_stores_nothing(
    client: TestClient, db_app: FastAPI, thoko: Person
) -> None:
    db_app.state.object_store = BrokenObjectStore()

    response = thoko.upload(DOCS, "guide.pdf", PDF)

    assert response.status_code == 503
    assert response.json()["code"] == "storage_unavailable"
    assert thoko.get(DOCS).json()["items"] == []


def test_without_storage_configured_the_library_says_so(
    client: TestClient, db_app: FastAPI, thoko: Person
) -> None:
    db_app.state.object_store = None

    response = thoko.upload(DOCS, "guide.pdf", PDF)

    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


# ---- Who may read a document --------------------------------------------------------


def download(viewer: Person, document: dict[str, Any], **params: Any) -> Any:
    return viewer.get(f"{DOCS}/{document['id']}/file", **params)


def test_a_document_for_everyone_is_readable_by_anyone_with_a_role(
    thoko: Person, chikondi: Person, grace: Person
) -> None:
    document = upload(thoko)

    response = download(chikondi, document)

    assert response.status_code == 200
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith(
        'attachment; filename="VPN guide.pdf"'
    )
    assert response.headers["x-content-type-options"] == "nosniff"
    # A department alone grants nothing, not even documents for everyone.
    assert download(grace, document).status_code == 404


def test_a_department_restricted_document_is_hidden_from_other_departments(
    thoko: Person, tamanda: Person, chikondi: Person, kondwani: Person
) -> None:
    finance = department_id(thoko, "Finance and Accounting")
    document = upload(thoko, "Finance share.pdf", visibility="restricted", department_ids=[finance])

    assert download(tamanda, document).status_code == 200
    for outsider in (chikondi, kondwani):
        response = download(outsider, document)
        assert response.status_code == 404
        # The same reply as a document that does not exist.
        assert (
            response.json()
            == outsider.get(f"{DOCS}/00000000-0000-4000-8000-000000000000/file").json()
        )


def test_a_role_restricted_document_opens_for_that_role_only(
    thoko: Person, kondwani: Person, chikondi: Person
) -> None:
    document = upload(thoko, "Router runbook.pdf", visibility="restricted", roles=["it_technician"])

    assert download(kondwani, document).status_code == 200
    assert download(chikondi, document).status_code == 404


def test_a_restricted_document_with_no_audience_is_for_administrators_only(
    thoko: Person, kondwani: Person
) -> None:
    document = upload(thoko, "Draft.pdf", visibility="restricted")

    assert download(kondwani, document).status_code == 404
    assert download(thoko, document).status_code == 200


def test_an_archived_document_stops_being_readable_until_restored(
    thoko: Person, chikondi: Person, engine: Engine
) -> None:
    document = upload(thoko)

    archived = thoko.post(f"{DOCS}/{document['id']}/archive").json()
    blocked = download(chikondi, document)
    thoko.post(f"{DOCS}/{document['id']}/restore")

    assert archived["status"] == "archived"
    assert blocked.status_code == 404
    assert download(thoko, archived).status_code == 200  # administrators still can
    assert download(chikondi, document).status_code == 200
    assert len(audit_details(engine, AuditAction.DOCUMENT_ARCHIVED)) == 1
    assert len(audit_details(engine, AuditAction.DOCUMENT_RESTORED)) == 1


def test_narrowing_the_audience_takes_effect_and_is_audited(
    thoko: Person, chikondi: Person, engine: Engine
) -> None:
    document = upload(thoko)
    it_department = department_id(thoko, "Information Technology")

    updated = thoko.patch(
        f"{DOCS}/{document['id']}", {"visibility": "restricted", "department_ids": [it_department]}
    ).json()

    assert updated["visibility"] == "restricted"
    assert [d["name"] for d in updated["departments"]] == ["Information Technology"]
    assert download(chikondi, document).status_code == 404
    [change] = audit_details(engine, AuditAction.DOCUMENT_UPDATED)
    assert change["audience"] == {
        "from": {"visibility": "everyone", "departments": [], "roles": []},
        "to": {"visibility": "restricted", "departments": ["Information Technology"], "roles": []},
    }


# ---- Versions -----------------------------------------------------------------------


def test_a_new_version_replaces_what_readers_get_and_keeps_the_old_one(
    thoko: Person, chikondi: Person
) -> None:
    document = upload(thoko)
    newer = docx()

    response = thoko.upload(
        f"{DOCS}/{document['id']}/versions", "VPN guide v2.docx", newer, note="New VPN client"
    )

    assert response.status_code == 201
    detail = response.json()
    assert detail["current_version"]["number"] == 2
    assert [v["number"] for v in detail["versions"]] == [2, 1]
    assert detail["versions"][0]["note"] == "New VPN client"
    assert download(chikondi, document).content == newer
    # Older versions are for administrators only.
    assert download(chikondi, document, version=1).status_code == 404
    assert download(thoko, document, version=1).content == PDF


def test_documents_list_by_status(thoko: Person) -> None:
    kept = upload(thoko, "Kept.pdf")
    withdrawn = upload(thoko, "Old.pdf")
    thoko.post(f"{DOCS}/{withdrawn['id']}/archive")

    active = [item["id"] for item in thoko.get(DOCS).json()["items"]]
    archived = [item["id"] for item in thoko.get(DOCS, status="archived").json()["items"]]

    assert active == [kept["id"]]
    assert archived == [withdrawn["id"]]


def test_a_document_past_its_review_date_is_flagged(thoko: Person) -> None:
    due = upload(thoko, "Old guide.pdf", last_reviewed_on="2024-01-01", next_review_on="2025-01-01")
    fresh = upload(thoko, "New guide.pdf", next_review_on="2099-01-01")

    assert due["review_due"] is True
    assert fresh["review_due"] is False
