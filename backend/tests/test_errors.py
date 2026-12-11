from collections.abc import Callable

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.errors import NotFoundError

PROBLEM_JSON = "application/problem+json"


class Payload(BaseModel):
    name: str
    count: int


@pytest.fixture
def app(app_factory: Callable[..., FastAPI]) -> FastAPI:
    app = app_factory()

    @app.post("/test/validate")
    def validate(payload: Payload) -> Payload:
        return payload

    @app.get("/test/missing")
    def missing() -> None:
        raise NotFoundError("That ticket does not exist.")

    @app.get("/test/crash")
    def crash() -> None:
        raise RuntimeError("secret connection string leaked here")

    return app


def test_unknown_route_returns_problem(client: TestClient) -> None:
    response = client.get("/api/v1/does-not-exist")

    assert response.status_code == 404
    assert response.headers["content-type"] == PROBLEM_JSON
    assert response.json() == {
        "type": "about:blank",
        "title": "Not Found",
        "status": 404,
        "code": "not_found",
    }


def test_wrong_method_keeps_allow_header(client: TestClient) -> None:
    response = client.post("/api/v1/health")

    assert response.status_code == 405
    assert response.json()["code"] == "method_not_allowed"
    assert response.headers["allow"] == "GET"


def test_app_error_carries_its_detail(app: FastAPI) -> None:
    response = TestClient(app).get("/test/missing")

    assert response.status_code == 404
    assert response.json()["detail"] == "That ticket does not exist."


def test_validation_error_lists_fields_without_echoing_input(app: FastAPI) -> None:
    # The invalid value itself is the sensitive one, so echoing input would leak it.
    response = TestClient(app).post("/test/validate", json={"name": "ok", "count": "hunter2"})

    assert response.status_code == 422
    body = response.json()
    assert body["title"] == "Unprocessable Content"
    assert body["code"] == "validation_failed"
    assert [error["location"] for error in body["errors"]] == [["body", "count"]]
    assert "hunter2" not in response.text


def test_unexpected_error_hides_internal_detail(app: FastAPI) -> None:
    response = TestClient(app, raise_server_exceptions=False).get("/test/crash")

    assert response.status_code == 500
    assert response.headers["content-type"] == PROBLEM_JSON
    assert response.json()["code"] == "internal_error"
    assert "secret" not in response.text
