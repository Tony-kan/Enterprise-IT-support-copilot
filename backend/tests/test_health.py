from collections.abc import AsyncIterator, Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.db.session import get_session


class FakeSession:
    def __init__(self, error: Exception | None = None) -> None:
        self.error = error

    async def execute(self, _statement: object) -> None:
        if self.error is not None:
            raise self.error


def with_session(app: FastAPI, session: FakeSession) -> TestClient:
    async def override() -> AsyncIterator[FakeSession]:
        yield session

    app.dependency_overrides[get_session] = override
    return TestClient(app)


def test_health_reports_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readiness_ok_when_database_answers(app_factory: Callable[..., FastAPI]) -> None:
    response = with_session(app_factory(), FakeSession()).get("/api/v1/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_readiness_reports_unreachable_database(app_factory: Callable[..., FastAPI]) -> None:
    failure = OperationalError("SELECT 1", {}, Exception("password authentication failed"))

    response = with_session(app_factory(), FakeSession(failure)).get("/api/v1/health/ready")

    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    body = response.json()
    assert body["code"] == "service_unavailable"
    assert body["detail"] == "The database is not reachable."
    # The driver's message stays in the server log, not the response.
    assert "password" not in response.text
