"""Tickets against a real PostgreSQL: visibility, triage and the ticket lifecycle.

Skipped unless TEST_DATABASE_URL is set (see test_database.py).
"""

import os
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.audit import AuditAction
from tests.identity_support import TokenIssuer

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
    pytest.mark.usefixtures("clean_database"),
]

TICKETS = "/api/v1/tickets"


class Person:
    """A signed-in caller: a token with fixed claims and helpers to call the API."""

    def __init__(
        self, client: TestClient, issuer: TokenIssuer, username: str, **claims: Any
    ) -> None:
        self.client = client
        self.username = username
        self.token = issuer.issue(sub=f"subject-{username}", preferred_username=username, **claims)

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}

    def get(self, path: str, **params: Any) -> Any:
        return self.client.get(path, params=params, headers=self._headers())

    def post(self, path: str, body: dict[str, Any] | None = None) -> Any:
        return self.client.post(path, json=body or {}, headers=self._headers())

    def patch(self, path: str, body: dict[str, Any]) -> Any:
        return self.client.patch(path, json=body, headers=self._headers())

    def me(self) -> dict[str, Any]:
        response = self.get("/api/v1/identity/me")
        assert response.status_code == 200
        body: dict[str, Any] = response.json()
        return body

    def raise_ticket(
        self, description: str = "Till 3 says card reader not found", impact: str = "me"
    ) -> str:
        response = self.post(TICKETS, {"description": description, "impact": impact})
        assert response.status_code == 201, response.text
        ref: str = response.json()["ref"]
        return ref


@pytest.fixture
def client(db_app: FastAPI) -> Iterator[TestClient]:
    with TestClient(db_app) as test_client:
        yield test_client


@pytest.fixture
def chikondi(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return Person(
        client,
        token_issuer,
        "chikondi.banda",
        name="Chikondi Banda",
        department="Retail Operations",
        roles=["employee"],
    )


@pytest.fixture
def tamanda(client: TestClient, token_issuer: TokenIssuer) -> Person:
    return Person(
        client,
        token_issuer,
        "tamanda.chirwa",
        name="Tamanda Chirwa",
        department="Finance and Accounting",
        roles=["employee"],
    )


@pytest.fixture
def kondwani(client: TestClient, token_issuer: TokenIssuer) -> Person:
    person = Person(
        client,
        token_issuer,
        "kondwani.phiri",
        name="Kondwani Phiri",
        department="Information Technology",
        roles=["employee", "it_technician"],
    )
    person.me()  # a technician is assignable once they have signed in
    return person


@pytest.fixture
def teams(engine: Engine) -> dict[str, str]:
    """Two support teams and a category that defaults to one of them."""
    with engine.begin() as connection:
        rows = connection.execute(
            text(
                "INSERT INTO support_teams (id, name) VALUES"
                " (gen_random_uuid(), 'Store Systems'), (gen_random_uuid(), 'Workplace Support')"
                " RETURNING name, id"
            )
        ).all()
        ids = {name: str(team_id) for name, team_id in rows}
        category = connection.execute(
            text(
                "INSERT INTO ticket_categories (id, name, default_team_id)"
                " VALUES (gen_random_uuid(), 'Retail and warehouse technology', :team) RETURNING id"
            ),
            {"team": ids["Store Systems"]},
        ).scalar_one()
    return {**ids, "category": str(category)}


def event_kinds(detail: dict[str, Any]) -> list[str]:
    return [event["kind"] for event in detail["events"]]


# ---- Raising and reading your own -----------------------------------------


def test_raising_a_ticket_sets_title_priority_and_department(chikondi: Person) -> None:
    response = chikondi.post(
        TICKETS,
        {
            "description": "Till 3 says card reader not found\nTried the spare reader too.",
            "impact": "customers",
        },
    )

    assert response.status_code == 201
    ticket = response.json()
    assert ticket["ref"].startswith("INC-")
    assert response.headers["location"] == f"/tickets/{ticket['ref']}"
    assert ticket["title"] == "Till 3 says card reader not found"
    assert ticket["status"] == "logged"
    assert ticket["priority"] == "P2"  # customers are waiting
    assert ticket["requester"]["name"] == "Chikondi Banda"
    assert ticket["requester_department"]["name"] == "Retail Operations"
    assert ticket["actions"] == {"comment": True, "add_note": False, "close": True, "manage": False}
    assert event_kinds(ticket) == ["created"]


def test_a_long_first_line_becomes_a_short_title(chikondi: Person) -> None:
    description = (
        "The shared drive for the Central Region sales team"
        " will not map on any laptop since this morning"
    )

    ref = chikondi.raise_ticket(description)

    title = chikondi.get(f"{TICKETS}/{ref}").json()["title"]
    assert len(title) <= 80
    assert title.endswith("…")


def test_my_tickets_lists_only_my_own(chikondi: Person, tamanda: Person) -> None:
    mine = chikondi.raise_ticket()
    tamanda.raise_ticket("Finance report will not export")

    listed = chikondi.get(f"{TICKETS}/mine").json()

    assert [item["ref"] for item in listed["items"]] == [mine]
    assert listed["total"] == 1


def test_someone_elses_ticket_reads_as_not_found(chikondi: Person, tamanda: Person) -> None:
    ref = chikondi.raise_ticket()

    for response in (
        tamanda.get(f"{TICKETS}/{ref}"),
        tamanda.post(f"{TICKETS}/{ref}/comments", {"body": "Me too"}),
        tamanda.post(f"{TICKETS}/{ref}/close"),
    ):
        assert response.status_code == 404
        assert response.json()["code"] == "ticket_not_found"
    # Exactly the reply a missing ticket gets, so existence is not disclosed.
    assert tamanda.get(f"{TICKETS}/INC-999999").json() == tamanda.get(f"{TICKETS}/{ref}").json()


@pytest.mark.parametrize("ref", ["garbage", "INC-", "REQ-1001", "INC-1;DROP"])
def test_a_malformed_reference_is_not_found(chikondi: Person, ref: str) -> None:
    assert chikondi.get(f"{TICKETS}/{ref}").status_code == 404


def test_without_the_employee_role_no_ticket_can_be_raised(
    client: TestClient, token_issuer: TokenIssuer
) -> None:
    # A department is an attribute, not a role.
    nobody = Person(client, token_issuer, "grace.nyirenda", department="Procurement", roles=None)

    assert nobody.post(TICKETS, {"description": "Printer", "impact": "me"}).status_code == 403
    assert nobody.get(f"{TICKETS}/mine").status_code == 403


# ---- IT only ----------------------------------------------------------------


def test_employees_cannot_reach_the_queue_options_or_triage(
    chikondi: Person, engine: Engine
) -> None:
    ref = chikondi.raise_ticket()

    assert chikondi.get(f"{TICKETS}/queue").status_code == 403
    assert chikondi.get(f"{TICKETS}/options").status_code == 403
    assert chikondi.patch(f"{TICKETS}/{ref}", {"priority": "P1"}).status_code == 403
    with engine.connect() as connection:
        denied = connection.execute(
            text("SELECT count(*) FROM audit_events WHERE action = :action"),
            {"action": AuditAction.ACCESS_DENIED},
        ).scalar_one()
    assert denied == 3


def test_requesters_cannot_add_internal_notes(chikondi: Person) -> None:
    ref = chikondi.raise_ticket()

    response = chikondi.post(f"{TICKETS}/{ref}/comments", {"body": "secret", "internal": True})

    assert response.status_code == 403


def test_the_queue_shows_everyone_s_tickets_most_urgent_first(
    chikondi: Person, tamanda: Person, kondwani: Person
) -> None:
    low = chikondi.raise_ticket("Mouse is slow", impact="me")
    urgent = tamanda.raise_ticket("Payments down", impact="customers")

    queue = kondwani.get(f"{TICKETS}/queue").json()

    assert [item["ref"] for item in queue["items"]] == [urgent, low]


def test_queue_filters_by_assignment(chikondi: Person, kondwani: Person) -> None:
    taken = chikondi.raise_ticket("One")
    waiting = chikondi.raise_ticket("Two")
    me = kondwani.me()["id"]
    kondwani.patch(f"{TICKETS}/{taken}", {"assignee_id": me})

    mine = kondwani.get(f"{TICKETS}/queue", assigned="me").json()["items"]
    unassigned = kondwani.get(f"{TICKETS}/queue", assigned="unassigned").json()["items"]

    assert [item["ref"] for item in mine] == [taken]
    assert [item["ref"] for item in unassigned] == [waiting]


# ---- Triage and the lifecycle -------------------------------------------------


def test_assigning_moves_a_logged_ticket_to_assigned(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()

    ticket = kondwani.patch(f"{TICKETS}/{ref}", {"assignee_id": kondwani.me()["id"]}).json()

    assert ticket["status"] == "assigned"
    assert ticket["assignee"]["name"] == "Kondwani Phiri"
    assert event_kinds(ticket)[-2:] == ["assignment", "status"]


def test_only_a_technician_can_be_assigned(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()

    response = kondwani.patch(f"{TICKETS}/{ref}", {"assignee_id": chikondi.me()["id"]})

    assert response.status_code == 422
    assert response.json()["code"] == "unknown_reference"


def test_a_category_brings_its_default_team(
    chikondi: Person, kondwani: Person, teams: dict[str, str]
) -> None:
    ref = chikondi.raise_ticket()

    ticket = kondwani.patch(f"{TICKETS}/{ref}", {"category_id": teams["category"]}).json()

    assert ticket["category"]["name"] == "Retail and warehouse technology"
    assert ticket["team"]["name"] == "Store Systems"


def test_starting_work_on_an_unassigned_ticket_takes_it(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()

    ticket = kondwani.patch(f"{TICKETS}/{ref}", {"status": "in_progress"}).json()

    assert ticket["status"] == "in_progress"
    assert ticket["assignee"]["name"] == "Kondwani Phiri"


def test_resolving_needs_a_written_resolution(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()

    refused = kondwani.patch(f"{TICKETS}/{ref}", {"status": "resolved"})
    resolved = kondwani.patch(
        f"{TICKETS}/{ref}", {"status": "resolved", "resolution": "Rolled back the PIN pad update"}
    )

    assert refused.status_code == 422
    assert refused.json()["code"] == "resolution_required"
    assert resolved.status_code == 200
    ticket = resolved.json()
    assert ticket["status"] == "resolved"
    assert ticket["is_open"] is False
    assert ticket["resolution"] == "Rolled back the PIN pad update"
    assert ticket["resolved_at"] is not None
    # The requester reads how it was fixed.
    seen = chikondi.get(f"{TICKETS}/{ref}").json()
    assert "Rolled back the PIN pad update" in [event["body"] for event in seen["events"]]


def test_a_resolved_ticket_can_be_reopened_but_a_closed_one_cannot(
    chikondi: Person, kondwani: Person
) -> None:
    ref = chikondi.raise_ticket()
    kondwani.patch(
        f"{TICKETS}/{ref}", {"status": "resolved", "resolution": "Restarted the service"}
    )

    reopened = kondwani.patch(f"{TICKETS}/{ref}", {"status": "in_progress"}).json()
    kondwani.patch(f"{TICKETS}/{ref}", {"status": "closed"})

    assert reopened["status"] == "in_progress"
    assert reopened["resolved_at"] is None
    for response in (
        kondwani.patch(f"{TICKETS}/{ref}", {"status": "in_progress"}),
        chikondi.post(f"{TICKETS}/{ref}/comments", {"body": "Still broken"}),
    ):
        assert response.status_code == 409
        assert response.json()["code"] == "ticket_closed"


def test_internal_notes_never_reach_the_requester(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()
    kondwani.post(
        f"{TICKETS}/{ref}/comments", {"body": "Same fault as last night's update", "internal": True}
    )
    kondwani.post(f"{TICKETS}/{ref}/comments", {"body": "Looking at it now"})

    requester_view = chikondi.get(f"{TICKETS}/{ref}").json()
    it_view = kondwani.get(f"{TICKETS}/{ref}").json()

    requester_bodies = [event["body"] for event in requester_view["events"]]
    assert "Looking at it now" in requester_bodies
    assert "Same fault as last night's update" not in requester_bodies
    assert "Same fault as last night's update" in [event["body"] for event in it_view["events"]]


def test_the_requester_can_close_their_own_ticket(chikondi: Person, kondwani: Person) -> None:
    ref = chikondi.raise_ticket()

    assert (
        kondwani.post(f"{TICKETS}/{ref}/close").status_code == 403
    )  # not theirs to close this way
    closed = chikondi.post(f"{TICKETS}/{ref}/close").json()

    assert closed["status"] == "closed"
    assert closed["closed_at"] is not None
    assert closed["actions"] == {
        "comment": False,
        "add_note": False,
        "close": False,
        "manage": False,
    }
    assert chikondi.post(f"{TICKETS}/{ref}/close").status_code == 409


def test_every_change_is_kept_in_the_history(
    chikondi: Person, kondwani: Person, teams: dict[str, str]
) -> None:
    ref = chikondi.raise_ticket()

    ticket = kondwani.patch(
        f"{TICKETS}/{ref}",
        {"priority": "P1", "team_id": teams["Workplace Support"], "affected_service": "Payments"},
    ).json()

    changes = {event["kind"]: event["data"] for event in ticket["events"]}
    assert changes["priority"] == {"from": "P4", "to": "P1"}
    assert changes["team"] == {"from": None, "to": "Workplace Support"}
    assert changes["service"] == {"from": None, "to": "Payments"}
    assert all(event["author"]["name"] == "Kondwani Phiri" for event in ticket["events"][1:])
