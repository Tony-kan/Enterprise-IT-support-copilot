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
    ["http://idp.crdg.example/realms/crdg", "ftp://localhost/realms/crdg"],
)
def test_identity_provider_must_use_https_except_on_localhost(issuer: str) -> None:
    with pytest.raises(ValidationError, match="OIDC_ISSUER must use https"):
        make_settings(oidc_issuer=issuer)


def test_local_keycloak_over_http_is_allowed() -> None:
    settings = make_settings(oidc_issuer="http://localhost:8180/realms/crdg")

    assert settings.oidc_issuer == "http://localhost:8180/realms/crdg"


def test_embeddings_use_the_llm_endpoint_unless_given_their_own() -> None:
    shared = make_settings(llm_base_url="https://models.example/v1", llm_api_key="k1")
    own = make_settings(
        llm_base_url="https://models.example/v1",
        llm_api_key="k1",
        embedding_base_url="https://embed.example/v1",
        embedding_api_key="k2",
    )

    assert shared.effective_embedding_base_url == "https://models.example/v1"
    assert shared.effective_embedding_api_key is not None
    assert shared.effective_embedding_api_key.get_secret_value() == "k1"
    assert own.effective_embedding_base_url == "https://embed.example/v1"
    assert own.effective_embedding_api_key is not None
    assert own.effective_embedding_api_key.get_secret_value() == "k2"
    assert "k1" not in repr(shared)


def test_a_blank_embedding_model_switches_embeddings_off() -> None:
    assert make_settings(embedding_model="").embedding_model_id is None


@pytest.mark.parametrize("name", ["llm_base_url", "embedding_base_url"])
def test_model_endpoints_must_use_https_except_on_localhost(name: str) -> None:
    with pytest.raises(ValidationError, match="must use https"):
        make_settings(**{name: "http://models.example/v1"})
    make_settings(**{name: "http://localhost:11434/v1"})


def test_blank_model_prices_mean_no_cost_is_shown() -> None:
    settings = make_settings(llm_input_price_per_million="", llm_output_price_per_million=" ")

    assert settings.llm_input_price_per_million is None
    assert settings.llm_output_price_per_million is None


@pytest.mark.parametrize("currency", ["usd", "EURO", ""])
def test_price_currency_is_a_three_letter_code(currency: str) -> None:
    with pytest.raises(ValidationError, match="llm_price_currency"):
        make_settings(llm_price_currency=currency)
