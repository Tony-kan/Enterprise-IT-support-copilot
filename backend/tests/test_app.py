from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

FRONTEND_ORIGIN = "http://localhost:3000"


def make_client(**overrides: object) -> TestClient:
    settings = Settings(_env_file=None, cors_origins=[FRONTEND_ORIGIN], **overrides)  # type: ignore[arg-type]
    return TestClient(create_app(settings))


def test_health_reports_ok() -> None:
    response = make_client().get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_allows_configured_origin() -> None:
    response = make_client().get("/api/v1/health", headers={"Origin": FRONTEND_ORIGIN})

    assert response.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN


def test_cors_rejects_unknown_origin() -> None:
    response = make_client().get("/api/v1/health", headers={"Origin": "http://attacker.example"})

    assert "access-control-allow-origin" not in response.headers


def test_docs_hidden_in_production() -> None:
    client = make_client(environment="production")

    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_docs_served_in_development() -> None:
    assert make_client(environment="development").get("/openapi.json").status_code == 200
