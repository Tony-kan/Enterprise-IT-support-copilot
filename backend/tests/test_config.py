import pytest
from pydantic import ValidationError

from tests.conftest import make_settings


def test_database_url_requires_psycopg_driver() -> None:
    with pytest.raises(ValidationError, match="postgresql\\+psycopg://"):
        make_settings(database_url="postgresql://user:pw@localhost/db")


def test_database_url_is_required() -> None:
    from app.core.config import Settings

    with pytest.raises(ValidationError, match="database_url"):
        Settings(_env_file=None)


def test_database_password_is_not_in_repr() -> None:
    settings = make_settings(database_url="postgresql+psycopg://u:hunter2@localhost/db")

    assert "hunter2" not in repr(settings)


@pytest.mark.parametrize("algorithms", [["HS256"], ["none"], ["RS256", "HS512"], []])
def test_only_asymmetric_token_algorithms_are_accepted(algorithms: list[str]) -> None:
    with pytest.raises(ValidationError, match="OIDC_ALGORITHMS"):
        make_settings(oidc_algorithms=algorithms)


@pytest.mark.parametrize(
    "issuer",
    ["http://idp.crdg.example/realms/relay", "ftp://localhost/realms/relay"],
)
def test_identity_provider_must_use_https_except_on_localhost(issuer: str) -> None:
    with pytest.raises(ValidationError, match="OIDC_ISSUER must use https"):
        make_settings(oidc_issuer=issuer)


def test_local_keycloak_over_http_is_allowed() -> None:
    settings = make_settings(oidc_issuer="http://localhost:8180/realms/relay")

    assert settings.oidc_issuer == "http://localhost:8180/realms/relay"
