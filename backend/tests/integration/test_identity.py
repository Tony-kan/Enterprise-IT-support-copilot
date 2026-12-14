"""Identity against a real PostgreSQL: provisioning, updates and audited refusals.

Skipped unless TEST_DATABASE_URL is set (see test_database.py).
"""

import os
from collections.abc import Iterator
from typing import Annotated, Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import DBAPIError

from app.core.audit import AuditAction
from app.main import create_app
from app.modules.identity.dependencies import require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from tests.conftest import make_settings
from tests.identity_support import TokenIssuer, new_subject, trust_issuer

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
]

ME = "/api/v1/identity/me"
ADMIN_ONLY = "/test/admin-only"


@pytest.fixture(scope="module")
def engine() -> Iterator[Engine]:
    assert TEST_DATABASE_URL is not None
    config = Config(toml_file="pyproject.toml", ini_section="alembic")
    config.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    command.upgrade(config, "head")
    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture(autouse=True)
def empty_tables(engine: Engine) -> None:
    with engine.begin() as connection:
        # TRUNCATE is not blocked by the append-only trigger (see the migration).
        connection.execute(text("TRUNCATE audit_events, user_roles, users, departments"))


@pytest.fixture
def client(token_issuer: TokenIssuer) -> Iterator[TestClient]:
    assert TEST_DATABASE_URL is not None
    app = trust_issuer(create_app(make_settings(database_url=TEST_DATABASE_URL)), token_issuer)

    @app.get(ADMIN_ONLY)
    async def admin_only(
        user: Annotated[CurrentUser, Depends(require_any_role(Role.IT_ADMINISTRATOR))],
    ) -> dict[str, str]:
        return {"username": user.username}

    with TestClient(app) as test_client:
        yield test_client


def get(client: TestClient, path: str, token: str) -> Any:
    return client.get(path, headers={"Authorization": f"Bearer {token}"})


def audit_actions(engine: Engine) -> list[str]:
    with engine.connect() as connection:
        rows = connection.execute(text("SELECT action FROM audit_events ORDER BY occurred_at"))
        return [row.action for row in rows]


def audit_details(engine: Engine, action: str) -> list[dict[str, Any]]:
    with engine.connect() as connection:
        rows = connection.execute(
            text("SELECT details FROM audit_events WHERE action = :action ORDER BY occurred_at"),
            {"action": action},
        )
        return [row.details for row in rows]


def stored_roles(engine: Engine, username: str) -> set[str]:
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT r.role FROM user_roles r JOIN users u ON u.id = r.user_id "
                "WHERE u.username = :username"
            ),
            {"username": username},
        )
        return {row.role for row in rows}


def test_first_request_records_the_person_and_their_department(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    response = get(client, ME, token_issuer.issue(roles=["employee", "it_technician"]))

    assert response.status_code == 200
    body = response.json()
    assert body["username"] == "chikondi.banda"
    assert body["display_name"] == "Chikondi Banda"
    assert body["department"]["name"] == "Retail Operations"
    assert body["roles"] == ["employee", "it_technician"]
    assert stored_roles(engine, "chikondi.banda") == {"employee", "it_technician"}
    assert audit_actions(engine) == [
        AuditAction.DEPARTMENT_CREATED,
        AuditAction.USER_PROVISIONED,
    ]


def test_repeat_requests_write_nothing(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    token = token_issuer.issue()
    first = get(client, ME, token).json()

    second = get(client, ME, token).json()

    assert second == first
    assert len(audit_actions(engine)) == 2  # department created, user provisioned


def test_a_changed_token_updates_the_record_and_audits_the_change(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    get(client, ME, token_issuer.issue(roles=["employee"], department="Retail Operations"))

    response = get(
        client,
        ME,
        token_issuer.issue(
            roles=["employee", "it_technician"],
            department="Information Technology",
            name="Chikondi M. Banda",
        ),
    )

    body = response.json()
    assert body["display_name"] == "Chikondi M. Banda"
    assert body["department"]["name"] == "Information Technology"
    assert stored_roles(engine, "chikondi.banda") == {"employee", "it_technician"}
    [update] = audit_details(engine, AuditAction.USER_UPDATED)
    assert update["changed"] == ["display_name"]
    assert update["department"] == {"from": "Retail Operations", "to": "Information Technology"}
    assert update["roles"] == {"from": ["employee"], "to": ["employee", "it_technician"]}


def test_losing_every_role_is_recorded_too(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    get(client, ME, token_issuer.issue(roles=["employee", "it_administrator"]))

    response = get(client, ME, token_issuer.issue(roles=None))

    assert response.json()["roles"] == []
    assert stored_roles(engine, "chikondi.banda") == set()


def test_people_in_the_same_department_share_one_department(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    first = get(client, ME, token_issuer.issue(sub=new_subject())).json()
    second = get(
        client, ME, token_issuer.issue(sub=new_subject(), preferred_username="tamanda.chirwa")
    ).json()

    assert first["id"] != second["id"]
    assert first["department"] == second["department"]
    assert audit_actions(engine).count(AuditAction.DEPARTMENT_CREATED) == 1


def test_a_person_without_the_role_is_refused_and_the_refusal_audited(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    response = get(client, ADMIN_ONLY, token_issuer.issue(roles=["employee", "it_technician"]))

    assert response.status_code == 403
    assert response.json()["code"] == "forbidden"
    [denied] = audit_details(engine, AuditAction.ACCESS_DENIED)
    assert denied["path"] == ADMIN_ONLY
    assert denied["required_any_of"] == ["it_administrator"]
    assert denied["held"] == ["employee", "it_technician"]


def test_a_department_alone_grants_nothing(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    # Being in the IT department is an attribute, not a role.
    token = token_issuer.issue(roles=None, department="Information Technology")

    assert get(client, ADMIN_ONLY, token).status_code == 403


def test_a_person_with_the_role_is_admitted(client: TestClient, token_issuer: TokenIssuer) -> None:
    response = get(client, ADMIN_ONLY, token_issuer.issue(roles=["it_administrator"]))

    assert response.status_code == 200
    assert response.json() == {"username": "chikondi.banda"}


def test_audit_events_cannot_be_changed_or_deleted(
    client: TestClient, engine: Engine, token_issuer: TokenIssuer
) -> None:
    get(client, ME, token_issuer.issue())

    for statement in ("UPDATE audit_events SET action = 'tampered'", "DELETE FROM audit_events"):
        with pytest.raises(DBAPIError, match="append-only"), engine.begin() as connection:
            connection.execute(text(statement))
    assert "tampered" not in audit_actions(engine)
