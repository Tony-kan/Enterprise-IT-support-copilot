from collections.abc import Callable

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.identity_support import TEST_AUDIENCE, TEST_ISSUER, TokenIssuer

FRONTEND_ORIGIN = "http://localhost:3000"
# Unit tests never open a connection; the URL only has to be well formed.
FAKE_DATABASE_URL = "postgresql+psycopg://test:test@localhost:5432/test"


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "cors_origins": [FRONTEND_ORIGIN],
        "database_url": FAKE_DATABASE_URL,
        "oidc_issuer": TEST_ISSUER,
        "oidc_audience": TEST_AUDIENCE,
        **overrides,
    }
    return Settings(_env_file=None, **values)  # type: ignore[arg-type]


@pytest.fixture
def app_factory() -> Callable[..., FastAPI]:
    def factory(**overrides: object) -> FastAPI:
        return create_app(make_settings(**overrides))

    return factory


@pytest.fixture
def client(app_factory: Callable[..., FastAPI]) -> TestClient:
    return TestClient(app_factory())


@pytest.fixture(scope="session")
def token_issuer() -> TokenIssuer:
    # Session-scoped: generating an RSA key per test would slow the suite.
    return TokenIssuer()
