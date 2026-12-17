"""Administration and analytics against a real PostgreSQL (roadmap step 10, ADR 0020).

Administrators read people, departments, teams, categories and the audit log;
only IT administrators change teams and categories, and only they see
analytics. A retired team or category keeps its tickets but takes no new
ones. Analytics counts what the application recorded, and lists unanswered
questions without who asked them.
"""

import asyncio
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.ext.asyncio import create_async_engine

from app.db.session import create_session_factory
from app.seed import CategorySeed, SeedFile, load
from tests.chat_support import DownChat, ScriptedChat
from tests.embedding_support import TopicEmbedder
from tests.identity_support import TokenIssuer
from tests.integration.library import TEST_DATABASE_URL, InlineQueue, person, upload
from tests.integration.people import Person
from tests.storage_support import MemoryObjectStore

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
    pytest.mark.usefixtures("clean_database"),
]

ADMIN = "/api/v1/admin"
TICKETS = "/api/v1/tickets"
CONVERSATIONS = "/api/v1/agent/conversations"
VPN_NOTE = b"# VPN\nOpen GlobalConnect and sign in with your work account from home."


@pytest.fixture
def chat() -> ScriptedChat:
    return ScriptedChat(reply="Open GlobalConnect and sign in [1].")


@pytest.fixture
def client(db_app: FastAPI, chat: ScriptedChat) -> Iterator[TestClient]:
    queue = InlineQueue(MemoryObjectStore())
    embedder = TopicEmbedder()
    queue.embedder = embedder
    db_app.state.object_store = queue.store
    db_app.state.processing_queue = queue
    db_app.state.embedder = embedder
    db_app.state.chat_model = chat
    with TestClient(db_app) as test_client:
        yield test_client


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
def mphatso(client: TestClient, token_issuer: TokenIssuer) -> Person:
    """An organisation administrator: reads administration, changes nothing in it."""
    return person(client, token_issuer, "mphatso.zulu", "Executive Office", ["org_administrator"])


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


def created(response: Any) -> dict[str, Any]:
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def ok(response: Any) -> Any:
    assert response.status_code == 200, response.text
    return response.json()


def problem(response: Any, status: int, code: str) -> None:
    assert response.status_code == status, response.text
    assert response.json()["code"] == code


# ---- Who may do what ---------------------------------------------------------------


@pytest.mark.parametrize(
    "path", ["/people", "/departments", "/teams", "/categories", "/audit", "/system", "/analytics"]
)
def test_employees_and_technicians_reach_no_administration(
    path: str, chikondi: Person, kondwani: Person
) -> None:
    for caller in (chikondi, kondwani):
        problem(caller.get(f"{ADMIN}{path}"), 403, "forbidden")


def test_organisation_administrators_read_but_do_not_change_teams_or_see_analytics(
    mphatso: Person, thoko: Person
) -> None:
    team = created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))

    assert [t["name"] for t in ok(mphatso.get(f"{ADMIN}/teams"))] == ["Service Desk"]
    ok(mphatso.get(f"{ADMIN}/audit"))
    problem(mphatso.post(f"{ADMIN}/teams", {"name": "Network"}), 403, "forbidden")
    problem(mphatso.patch(f"{ADMIN}/teams/{team['id']}", {"retired": True}), 403, "forbidden")
    problem(mphatso.post(f"{ADMIN}/categories", {"name": "VPN"}), 403, "forbidden")
    problem(mphatso.get(f"{ADMIN}/analytics"), 403, "forbidden")


# ---- People and departments ------------------------------------------------------------


def test_people_are_listed_with_department_and_roles_and_can_be_filtered(
    thoko: Person, kondwani: Person, chikondi: Person
) -> None:
    everyone = ok(thoko.get(f"{ADMIN}/people"))
    assert everyone["total"] == 3
    names = [p["username"] for p in everyone["people"]]
    assert names == ["chikondi.banda", "kondwani.phiri", "thoko.mwale"]
    kondwani_row = everyone["people"][1]
    assert kondwani_row["department"] == "Information Technology"
    assert kondwani_row["roles"] == ["employee", "it_technician"]

    technicians = ok(thoko.get(f"{ADMIN}/people", role="it_technician"))
    assert [p["username"] for p in technicians["people"]] == ["kondwani.phiri"]
    # Test tokens share one email address, so search on a name it does not contain.
    found = ok(thoko.get(f"{ADMIN}/people", q="KONDWANI"))
    assert [p["username"] for p in found["people"]] == ["kondwani.phiri"]
    # A pattern character is matched literally, not as a wildcard.
    assert ok(thoko.get(f"{ADMIN}/people", q="%"))["total"] == 0
    page = ok(thoko.get(f"{ADMIN}/people", limit=1, offset=1))
    assert page["total"] == 3
    assert [p["username"] for p in page["people"]] == ["kondwani.phiri"]


def test_departments_count_their_people(thoko: Person, kondwani: Person, chikondi: Person) -> None:
    departments = {d["name"]: d["people"] for d in ok(thoko.get(f"{ADMIN}/departments"))}

    assert departments == {"Information Technology": 2, "Retail Operations": 1}


# ---- Teams and categories --------------------------------------------------------------


def test_team_names_are_unique_regardless_of_case(thoko: Person) -> None:
    created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))
    other = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))

    problem(thoko.post(f"{ADMIN}/teams", {"name": "service desk"}), 409, "name_taken")
    problem(
        thoko.patch(f"{ADMIN}/teams/{other['id']}", {"name": " SERVICE DESK "}),
        409,
        "name_taken",
    )
    problem(thoko.post(f"{ADMIN}/teams", {"name": " x "}), 422, "validation_failed")


def test_a_team_receiving_a_category_cannot_be_retired_until_it_is_rerouted(
    thoko: Person, kondwani: Person
) -> None:
    desk = created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))
    network = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))
    vpn = created(
        thoko.post(f"{ADMIN}/categories", {"name": "VPN", "default_team_id": network["id"]})
    )
    assert vpn["default_team"]["name"] == "Network"
    assert ok(thoko.get(f"{ADMIN}/teams"))[0]["categories"] == ["VPN"]

    problem(thoko.patch(f"{ADMIN}/teams/{network['id']}", {"retired": True}), 409, "team_in_use")

    moved = ok(thoko.patch(f"{ADMIN}/categories/{vpn['id']}", {"default_team_id": desk["id"]}))
    assert moved["default_team"]["name"] == "Service Desk"
    retired = ok(thoko.patch(f"{ADMIN}/teams/{network['id']}", {"retired": True}))
    assert retired["retired_at"] is not None

    # Retired teams are listed last and offered to no one.
    assert [t["name"] for t in ok(thoko.get(f"{ADMIN}/teams"))] == ["Service Desk", "Network"]
    options = ok(kondwani.get(f"{TICKETS}/options"))
    assert [t["name"] for t in options["teams"]] == ["Service Desk"]
    # Nor can a category be routed to it.
    problem(
        thoko.patch(f"{ADMIN}/categories/{vpn['id']}", {"default_team_id": network["id"]}),
        422,
        "unknown_reference",
    )

    restored = ok(thoko.patch(f"{ADMIN}/teams/{network['id']}", {"retired": False}))
    assert restored["retired_at"] is None


def test_a_retired_team_keeps_its_tickets_but_takes_no_new_ones(
    thoko: Person, kondwani: Person, chikondi: Person
) -> None:
    desk = created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))
    network = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))
    kept = chikondi.raise_ticket("The Wi-Fi in store 4 drops every hour")
    ok(kondwani.patch(f"{TICKETS}/{kept}", {"team_id": network["id"]}))
    ok(thoko.patch(f"{ADMIN}/teams/{network['id']}", {"retired": True}))

    assert ok(kondwani.get(f"{TICKETS}/{kept}"))["team"]["name"] == "Network"
    assert (
        next(t for t in ok(thoko.get(f"{ADMIN}/teams")) if t["name"] == "Network")["open_tickets"]
        == 1
    )
    other = chikondi.raise_ticket("The printer at the back office jams on every label")
    problem(
        kondwani.patch(f"{TICKETS}/{other}", {"team_id": network["id"]}), 422, "unknown_reference"
    )
    ok(kondwani.patch(f"{TICKETS}/{other}", {"team_id": desk["id"]}))
    problem(
        kondwani.post(
            f"{TICKETS}/{other}/escalate",
            {"team_id": network["id"], "note": "Looks like the store network."},
        ),
        422,
        "unknown_reference",
    )


def test_a_retired_category_is_not_offered_and_cannot_return_to_a_retired_team(
    thoko: Person, kondwani: Person
) -> None:
    network = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))
    desk = created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))
    wifi = created(
        thoko.post(f"{ADMIN}/categories", {"name": "Wi-Fi", "default_team_id": network["id"]})
    )
    ok(thoko.patch(f"{ADMIN}/categories/{wifi['id']}", {"retired": True}))
    assert ok(kondwani.get(f"{TICKETS}/options"))["categories"] == []

    ok(thoko.patch(f"{ADMIN}/teams/{network['id']}", {"retired": True}))
    problem(
        thoko.patch(f"{ADMIN}/categories/{wifi['id']}", {"retired": False}),
        422,
        "unknown_reference",
    )
    back = ok(
        thoko.patch(
            f"{ADMIN}/categories/{wifi['id']}", {"retired": False, "default_team_id": desk["id"]}
        )
    )
    assert back["retired_at"] is None
    assert back["default_team"]["name"] == "Service Desk"
    # Null routes it to no team; leaving the field out changes nothing.
    assert (
        ok(thoko.patch(f"{ADMIN}/categories/{wifi['id']}", {"name": "Wi-Fi and LAN"}))[
            "default_team"
        ]["name"]
        == "Service Desk"
    )
    unrouted = ok(thoko.patch(f"{ADMIN}/categories/{wifi['id']}", {"default_team_id": None}))
    assert unrouted["default_team"] is None


def test_unknown_teams_and_categories_are_not_found(thoko: Person) -> None:
    missing = "00000000-0000-0000-0000-000000000000"

    problem(thoko.patch(f"{ADMIN}/teams/{missing}", {"name": "Network"}), 404, "team_not_found")
    problem(
        thoko.patch(f"{ADMIN}/categories/{missing}", {"name": "VPN"}), 404, "category_not_found"
    )
    problem(
        thoko.post(f"{ADMIN}/categories", {"name": "VPN", "default_team_id": missing}),
        422,
        "unknown_reference",
    )


# ---- Audit log ---------------------------------------------------------------------------


def test_changes_are_audited_and_the_log_pages_newest_first(thoko: Person) -> None:
    team = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))
    ok(thoko.patch(f"{ADMIN}/teams/{team['id']}", {"name": "Network Operations"}))
    # Changing nothing records nothing.
    ok(thoko.patch(f"{ADMIN}/teams/{team['id']}", {"name": "Network Operations"}))
    created(thoko.post(f"{ADMIN}/categories", {"name": "VPN", "default_team_id": team["id"]}))

    admin = ok(thoko.get(f"{ADMIN}/audit", area="admin"))["entries"]
    assert [e["action"] for e in admin] == [
        "admin.category.created",
        "admin.team.updated",
        "admin.team.created",
    ]
    assert admin[1]["details"]["changes"] == {
        "name": {"from": "Network", "to": "Network Operations"}
    }
    assert admin[1]["actor"]["name"] == "Thoko.Mwale"
    assert admin[0]["details"]["team"] == "Network Operations"

    everything = [e["id"] for e in ok(thoko.get(f"{ADMIN}/audit"))["entries"]]
    seen: list[str] = []
    cursor = None
    while True:
        page = ok(thoko.get(f"{ADMIN}/audit", limit=2, **({"before": cursor} if cursor else {})))
        seen += [e["id"] for e in page["entries"]]
        cursor = page["next_cursor"]
        if cursor is None:
            break
    assert seen == everything

    problem(thoko.get(f"{ADMIN}/audit", before="yesterday"), 422, "invalid_cursor")


def test_refusals_are_in_the_audit_log(thoko: Person, chikondi: Person) -> None:
    chikondi.get(f"{ADMIN}/teams")

    denied = ok(thoko.get(f"{ADMIN}/audit", area="identity"))["entries"]
    refusal = next(e for e in denied if e["action"] == "identity.access.denied")
    assert refusal["details"]["path"] == f"{ADMIN}/teams"
    assert refusal["actor"]["name"] == "Chikondi.Banda"


# ---- Configuration ---------------------------------------------------------------------------


def test_system_settings_name_models_and_never_a_secret(
    db_app: FastAPI, client: TestClient, thoko: Person
) -> None:
    db_app.state.settings = db_app.state.settings.model_copy(
        update={
            "llm_chat_model": "chat-model-x",
            "llm_base_url": "https://models.example/v1/openai/",
            "llm_api_key": "secret-key-value",
            "tavily_enabled": True,
            "tavily_api_key": "tvly-secret-value",
            "tavily_include_domains": "learn.example.com",
            "web_search_blocked_terms": "CRDG, Chuma Retail",
        }
    )
    db_app.state.web_search = SimpleNamespace(provider="tavily")

    response = thoko.get(f"{ADMIN}/system")

    assert ok(response) == {
        "chat_model": "chat-model-x",
        "embedding_model": None,
        "model_endpoint_host": "models.example",
        "model_prices_configured": False,
        "document_storage": True,
        "background_processing": True,
        "web_search": {
            "provider": "tavily",
            "depth": "basic",
            "max_results": 5,
            "include_domains": ["learn.example.com"],
            "exclude_domains": [],
            "blocked_terms": ["CRDG", "Chuma Retail"],
            "max_age_days": 365,
        },
    }
    assert "secret-key-value" not in response.text
    assert "tvly-secret-value" not in response.text


# ---- Analytics ----------------------------------------------------------------------------------


def shift(engine: Engine, table: str, column: str, days: int, where: str = "TRUE") -> None:
    """Move rows back in time, as if they happened `days` days ago."""
    with engine.begin() as connection:
        connection.execute(
            text(
                f"UPDATE {table} SET {column} = {column} - make_interval(days => :days) "  # noqa: S608
                f"WHERE {where}"
            ),
            {"days": days},
        )


def test_analytics_counts_tickets_against_the_window_before(
    engine: Engine, thoko: Person, kondwani: Person, chikondi: Person
) -> None:
    network = created(thoko.post(f"{ADMIN}/teams", {"name": "Network"}))
    desk = created(thoko.post(f"{ADMIN}/teams", {"name": "Service Desk"}))
    vpn = created(
        thoko.post(f"{ADMIN}/categories", {"name": "VPN", "default_team_id": network["id"]})
    )
    old = chikondi.raise_ticket("Last month the VPN would not connect")
    shift(engine, "tickets", "created_at", 10)

    first = chikondi.raise_ticket("The VPN drops every few minutes at home")
    second = chikondi.raise_ticket("Card reader not found on till 3")
    ok(kondwani.patch(f"{TICKETS}/{first}", {"category_id": vpn["id"]}))
    ok(kondwani.patch(f"{TICKETS}/{first}", {"status": "resolved", "resolution": "Reinstalled."}))
    ok(
        kondwani.post(
            f"{TICKETS}/{second}/escalate",
            {"team_id": desk["id"], "note": "Hardware, not the network."},
        )
    )
    del old

    figures = ok(thoko.get(f"{ADMIN}/analytics", days=7))
    tickets = figures["support"]
    assert tickets["raised"] == {"current": 2, "previous": 1}
    assert tickets["resolved"] == {"current": 1, "previous": 0}
    assert tickets["open_now"] == 2
    assert tickets["escalated"] == 1
    assert tickets["awaiting_response"] == 0
    assert tickets["median_first_response_minutes"] is not None
    assert tickets["median_resolution_hours"] is not None
    assert {c["name"]: (c["raised"], c["resolved"]) for c in tickets["by_category"]} == {
        "VPN": (1, 1),
        None: (1, 0),
    }

    month = ok(thoko.get(f"{ADMIN}/analytics", days=30))["support"]
    assert month["raised"] == {"current": 3, "previous": 0}
    assert month["awaiting_response"] == 1
    problem(thoko.get(f"{ADMIN}/analytics", days=14), 422, "invalid_window")


def test_analytics_counts_copilot_use_and_lists_gaps_without_who_asked(
    db_app: FastAPI, thoko: Person, chikondi: Person, chat: ScriptedChat
) -> None:
    upload(thoko, "vpn.md", VPN_NOTE, title="VPN from home")
    created(chikondi.post(CONVERSATIONS, {"question": "How do I use GlobalConnect from home?"}))
    created(chikondi.post(CONVERSATIONS, {"question": "Which payroll code is for overtime?"}))
    db_app.state.settings = db_app.state.settings.model_copy(
        update={
            "llm_input_price_per_million": Decimal("2.00"),
            "llm_output_price_per_million": Decimal("10.00"),
            "llm_price_currency": "EUR",
        }
    )

    response = thoko.get(f"{ADMIN}/analytics")
    figures = ok(response)

    copilot = figures["copilot"]
    assert copilot["conversations"] == {"current": 2, "previous": 0}
    assert copilot["questions"] == 2
    assert copilot["replies"] == {
        "answered": 1,
        "not_found": 1,
        "search_unavailable": 0,
        "answer_unavailable": 0,
    }
    knowledge = figures["knowledge"]
    assert knowledge["gaps"] == 1
    assert [g["question"] for g in knowledge["recent_gaps"]] == [
        "Which payroll code is for overtime?"
    ]
    assert "chikondi" not in response.text.lower()
    assert [(d["title"], d["citations"]) for d in knowledge["most_cited"]] == [("VPN from home", 1)]
    assert knowledge["processed"] == {"ready": 1, "failed": 0}

    chat_use = next(f for f in figures["ai"]["features"] if f["feature"] == "chat")
    # Two replies: each understood the question (one call), and one was answered
    # (another). The scripted model reports 120 tokens in and 30 out per call.
    assert chat_use["requests"] == 2
    assert chat_use["failures"] == 0
    assert (chat_use["input_tokens"], chat_use["output_tokens"]) == (360, 90)
    # 360 tokens at 2.00 and 90 at 10.00, per million tokens.
    assert figures["ai"]["cost"] == {"currency": "EUR", "amount": "0.0016"}


def test_a_guided_fix_is_one_reply_however_many_steps_it_walks(
    db_app: FastAPI, thoko: Person, chikondi: Person
) -> None:
    upload(thoko, "vpn.md", VPN_NOTE, title="VPN from home")

    def understand(message: str) -> str:
        if "broken" in message:
            return "KIND: clarify\nSEARCH: printer\nASK: Which printer is it?"
        return f"KIND: fix\nSEARCH: {message.removeprefix('Message: ')}"

    db_app.state.chat_model = ScriptedChat(
        "1. Open GlobalConnect [1]\n2. Sign in again [1]\n3. Restart the laptop [1]",
        understand=understand,
    )
    conversation = created(chikondi.post(CONVERSATIONS, {"question": "The VPN won't connect"}))
    path = f"{CONVERSATIONS}/{conversation['id']}/step-results"
    for step in (1, 2):
        ok(chikondi.post(path, {"step": step, "result": "not_fixed"}))
    created(chikondi.post(CONVERSATIONS, {"question": "it's broken"}))

    copilot = ok(thoko.get(f"{ADMIN}/analytics"))["copilot"]

    # Three steps were shown, each stored as answered; the question got one reply.
    assert copilot["questions"] == 2
    assert copilot["replies"]["answered"] == 1
    assert copilot["clarified"] == 1


def test_analytics_names_model_failures_and_shows_recorded_evaluations(
    engine: Engine, db_app: FastAPI, thoko: Person, chikondi: Person
) -> None:
    upload(thoko, "vpn.md", VPN_NOTE, title="VPN from home")
    db_app.state.chat_model = DownChat()
    created(chikondi.post(CONVERSATIONS, {"question": "How do I use GlobalConnect from home?"}))
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO evaluation_runs (id, kind, ran_at, model, questions, k, metrics)"
                " VALUES (gen_random_uuid(), 'retrieval', now(), 'embed-x', 35, 5,"
                ' \'{"recall": 0.9, "mrr": 0.8, "leaked": 0}\')'
            )
        )
        connection.execute(
            text(
                "INSERT INTO evaluation_runs (id, kind, ran_at, model, questions, k, metrics)"
                " VALUES (gen_random_uuid(), 'answers', now(), 'chat-x', 46, NULL,"
                ' \'{"questions": 46, "generation": {"answered": 0.95}}\')'
            )
        )

    figures = ok(thoko.get(f"{ADMIN}/analytics"))

    assert (
        figures["copilot"]["replies"]["search_unavailable"]
        + figures["copilot"]["replies"]["answer_unavailable"]
        == 1
    )
    failures = figures["ai"]["failures"]
    assert len(failures) == 1
    assert failures[0]["feature"] == "chat"
    assert failures[0]["count"] == 1
    assert figures["ai"]["cost"] is None
    evaluations = figures["quality"]["evaluations"]
    assert [(e["model"], e["questions"], e["metrics"]["mrr"]) for e in evaluations] == [
        ("embed-x", 35, 0.8)
    ]
    answers = figures["quality"]["answer_evaluations"]
    assert [(e["model"], e["k"], e["metrics"]["generation"]) for e in answers] == [
        ("chat-x", None, {"answered": 0.95})
    ]


def test_analytics_flags_processing_failures_and_overdue_reviews(
    engine: Engine, thoko: Person
) -> None:
    upload(thoko, "vpn.md", VPN_NOTE, title="VPN from home")
    upload(thoko, "scanner.md", b"# Scanner\nHold the trigger.", title="Scanner guide")
    yesterday = (datetime.now(UTC) - timedelta(days=1)).date()
    with engine.begin() as connection:
        connection.execute(
            text(
                "UPDATE document_versions SET processing_status = 'failed',"
                " processing_error = 'The file has no readable text.'"
                " WHERE document_id = (SELECT id FROM documents WHERE title = 'Scanner guide')"
            )
        )
        connection.execute(
            text("UPDATE documents SET next_review_on = :day WHERE title = 'VPN from home'"),
            {"day": yesterday},
        )

    knowledge = ok(thoko.get(f"{ADMIN}/analytics"))["knowledge"]

    assert knowledge["processed"] == {"ready": 1, "failed": 1}
    assert [(f["title"], f["error"]) for f in knowledge["failures"]] == [
        ("Scanner guide", "The file has no readable text.")
    ]
    assert knowledge["overdue_reviews"] == 1
    assert [d["title"] for d in knowledge["overdue"]] == ["VPN from home"]


def test_analytics_counts_how_technicians_rated_investigations(
    engine: Engine, thoko: Person, kondwani: Person, chikondi: Person
) -> None:
    ref = chikondi.raise_ticket("The VPN drops every few minutes at home")
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO investigations"
                " (id, ticket_id, requested_by, created_at, query, evidence, semantic, verdict)"
                " SELECT gen_random_uuid(), t.id, u.id, now(), 'vpn', 'answered', 'used', v"
                " FROM tickets t, users u, unnest(ARRAY['accurate', 'needs_correction', NULL]) v"
                " WHERE t.number = :number AND u.username = 'kondwani.phiri'"
            ),
            {"number": int(ref.removeprefix("INC-"))},
        )

    quality = ok(thoko.get(f"{ADMIN}/analytics"))["quality"]

    assert (quality["investigations"], quality["accurate"], quality["needs_correction"]) == (
        3,
        1,
        1,
    )


def seed(data: SeedFile) -> None:
    async def run() -> None:
        assert TEST_DATABASE_URL is not None
        engine = create_async_engine(TEST_DATABASE_URL)
        try:
            async with create_session_factory(engine)() as session:
                await load(session, data)
        finally:
            await engine.dispose()

    asyncio.run(run())


def test_loading_the_seed_again_keeps_what_administrators_changed(thoko: Person) -> None:
    data = SeedFile(
        support_teams=["Network", "Service Desk"],
        ticket_categories=[CategorySeed(name="VPN", default_team="Network")],
    )
    seed(data)
    desk = next(t for t in ok(thoko.get(f"{ADMIN}/teams")) if t["name"] == "Service Desk")
    vpn = ok(thoko.get(f"{ADMIN}/categories"))[0]
    ok(thoko.patch(f"{ADMIN}/categories/{vpn['id']}", {"default_team_id": desk["id"]}))

    seed(data)

    assert ok(thoko.get(f"{ADMIN}/categories"))[0]["default_team"]["name"] == "Service Desk"
