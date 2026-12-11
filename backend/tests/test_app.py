from collections.abc import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.conftest import FRONTEND_ORIGIN


def test_cors_allows_configured_origin(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": FRONTEND_ORIGIN})

    assert response.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN


def test_cors_rejects_unknown_origin(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": "http://attacker.example"})

    assert "access-control-allow-origin" not in response.headers


def test_docs_hidden_in_production(app_factory: Callable[..., FastAPI]) -> None:
    client = TestClient(app_factory(environment="production"))

    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_docs_served_in_development(app_factory: Callable[..., FastAPI]) -> None:
    client = TestClient(app_factory(environment="development"))

    assert client.get("/openapi.json").status_code == 200
