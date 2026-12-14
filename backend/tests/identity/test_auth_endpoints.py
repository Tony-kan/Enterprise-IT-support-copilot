"""Authentication failures. These are decided before the database is touched."""

from collections.abc import Callable

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.modules.identity.tokens import IdentityProviderUnavailableError, TokenVerifier
from tests.identity_support import TokenIssuer, trust_issuer

ME = "/api/v1/identity/me"


@pytest.fixture
def client(app_factory: Callable[..., FastAPI], token_issuer: TokenIssuer) -> TestClient:
    return TestClient(trust_issuer(app_factory(), token_issuer))


def test_no_token_is_401_with_a_bearer_challenge(client: TestClient) -> None:
    response = client.get(ME)

    assert response.status_code == 401
    assert response.headers["content-type"] == "application/problem+json"
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["code"] == "unauthenticated"


def test_another_auth_scheme_is_treated_as_no_token(client: TestClient) -> None:
    response = client.get(ME, headers={"Authorization": "Basic Y2hpa29uZGk6cGFzcw=="})

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_an_invalid_token_is_401_invalid_token(
    client: TestClient, token_issuer: TokenIssuer
) -> None:
    expired = token_issuer.issue(exp=1)

    response = client.get(ME, headers={"Authorization": f"Bearer {expired}"})

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == 'Bearer error="invalid_token"'
    # The reason stays in the server log.
    assert "expired" not in response.text.lower()


class UnavailableKeys:
    async def key_for(self, kid: str | None) -> jwt.PyJWK:
        raise IdentityProviderUnavailableError()


def test_provider_outage_is_503_not_401(
    app_factory: Callable[..., FastAPI], token_issuer: TokenIssuer
) -> None:
    app = app_factory()
    app.state.token_verifier = TokenVerifier(app.state.settings, UnavailableKeys())

    response = TestClient(app).get(ME, headers={"Authorization": f"Bearer {token_issuer.issue()}"})

    assert response.status_code == 503
    assert response.json()["code"] == "identity_provider_unavailable"
    assert "www-authenticate" not in response.headers


def test_health_stays_public(client: TestClient) -> None:
    assert client.get("/api/v1/health").status_code == 200
