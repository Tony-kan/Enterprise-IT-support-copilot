from functools import lru_cache
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Signature algorithms an identity provider may use for access tokens.
ASYMMETRIC_ALGORITHMS = frozenset(
    {"RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"}
)


class Settings(BaseSettings):
    """Backend configuration, read from the environment and an optional `.env` file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Enterprise IT Support Copilot API"
    environment: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api/v1"

    # Browser origins allowed to call the API. Set as a JSON list in the
    # environment, e.g. CORS_ORIGINS='["http://localhost:3000"]'.
    cors_origins: list[str] = ["http://localhost:3000"]

    # PostgreSQL connection, e.g.
    # postgresql+psycopg://copilot:<password>@localhost:5434/copilot
    # Required, with no default, so a missing value fails at startup rather than
    # on the first request. SecretStr keeps the password out of logs and reprs.
    database_url: SecretStr

    # Seconds to wait when opening a database connection before giving up.
    database_connect_timeout: int = 5

    # --- Identity: this API validates OIDC access tokens (docs/adr/0011) ---
    # Nothing here is specific to one identity provider: local development uses
    # Keycloak, a deployment uses the organization's own (Entra ID, Okta, ...).

    # Issuer exactly as it appears in the tokens' `iss` claim, e.g.
    # http://localhost:8180/realms/crdg. Required, like DATABASE_URL.
    oidc_issuer: str
    # Audience every access token must carry to be accepted by this API.
    oidc_audience: str
    # Signing keys (JWKS). When unset, read from the issuer's discovery document.
    oidc_jwks_url: str | None = None
    # Accepted signature algorithms. Only asymmetric ones are allowed.
    oidc_algorithms: list[str] = ["RS256"]
    # Claims holding the caller's department and roles. A dotted path reaches
    # into a nested object, e.g. `realm_access.roles`.
    oidc_department_claim: str = "department"
    oidc_roles_claim: str = "roles"
    # Clock difference tolerated when checking `exp`, `nbf` and `iat`.
    oidc_leeway_seconds: int = 30
    # Seconds to wait for the identity provider when fetching its keys.
    oidc_http_timeout_seconds: float = 5.0

    # --- Document storage: any S3-compatible service (docs/adr/0013) ---
    # Locally SeaweedFS from docker-compose. When S3_BUCKET is unset, document
    # storage is off and the knowledge routes answer 503 storage_unavailable.
    s3_endpoint_url: str | None = None  # unset means AWS S3 itself
    s3_region: str = "us-east-1"
    s3_bucket: str | None = None
    s3_access_key_id: SecretStr | None = None
    s3_secret_access_key: SecretStr | None = None
    # Create the bucket on first use. For local development only; a
    # deployment provisions its bucket and keeps this off.
    s3_create_bucket: bool = False
    # Largest document accepted for upload, in bytes.
    upload_max_bytes: int = 25 * 1024 * 1024

    # --- Background processing (docs/adr/0014) ---
    # Celery broker, e.g. redis://:<password>@localhost:6380/1 (database 1:
    # database 0 holds the frontend's sessions). When unset, uploads are
    # stored but cannot be processed; they show as failed with a reason.
    celery_broker_url: SecretStr | None = None

    @field_validator("database_url")
    @classmethod
    def require_psycopg_driver(cls, value: SecretStr) -> SecretStr:
        # The async engine needs the psycopg (v3) driver; a bare postgresql://
        # URL would select a driver that is not installed.
        if not value.get_secret_value().startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL must start with postgresql+psycopg://")
        return value

    @field_validator("oidc_algorithms")
    @classmethod
    def require_asymmetric_algorithms(cls, value: list[str]) -> list[str]:
        # A shared-secret (HS*) or unsigned ("none") token could be forged by
        # anyone holding the identity provider's public keys.
        unsupported = [alg for alg in value if alg not in ASYMMETRIC_ALGORITHMS]
        if not value or unsupported:
            raise ValueError(
                f"OIDC_ALGORITHMS must list asymmetric algorithms only, got {unsupported or value}"
            )
        return value

    @model_validator(mode="after")
    def require_https_identity_provider(self) -> Self:
        # Keys fetched over plain HTTP could be swapped in transit. Local
        # development talks to Keycloak on localhost, which is allowed.
        for name, url in (("OIDC_ISSUER", self.oidc_issuer), ("OIDC_JWKS_URL", self.oidc_jwks_url)):
            if url is None:
                continue
            parts = urlsplit(url)
            local = parts.hostname in {"localhost", "127.0.0.1", "::1"}
            if parts.scheme != "https" and not (parts.scheme == "http" and local):
                raise ValueError(f"{name} must use https (plain http only for localhost)")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()  # required fields come from the environment
