from decimal import Decimal
from functools import lru_cache
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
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
    # When boto3 adds integrity checksums to requests and checks them on
    # responses. "when_supported" is boto3's default. "when_required" sends
    # them only where the S3 API demands one, for services that refuse the
    # newer default checksums (Cloudflare R2 has, per its boto3 guide).
    s3_checksums: Literal["when_supported", "when_required"] = "when_supported"
    # Largest document accepted for upload, in bytes.
    upload_max_bytes: int = 25 * 1024 * 1024

    # --- Background processing (docs/adr/0014) ---
    # Celery broker, e.g. redis://:<password>@localhost:6380/1 (database 1:
    # database 0 holds the frontend's sessions). When unset, uploads are
    # stored but cannot be processed; they show as failed with a reason.
    celery_broker_url: SecretStr | None = None

    # --- Models (docs/adr/0015) ---
    # Any OpenAI-compatible endpoint: Gemini's own
    # (https://generativelanguage.googleapis.com/v1beta/openai/), OpenAI, or a
    # local server. Embeddings use these too unless EMBEDDING_* overrides them.
    llm_base_url: str | None = None
    llm_api_key: SecretStr | None = None
    # The model that writes answers (docs/adr/0016). When unset, chat still
    # searches and shows the documents it found, but writes no answer.
    llm_chat_model: str | None = None
    # Seconds to wait for an answer, and retries on rate limits and errors.
    llm_timeout_seconds: float = Field(default=60.0, gt=0)
    llm_max_retries: int = Field(default=2, ge=0, le=5)
    # What the chat model costs per million tokens, for the AI cost shown in
    # analytics (docs/adr/0020). Copy them from the provider's price list;
    # unset means analytics shows token counts and no cost.
    llm_input_price_per_million: Decimal | None = Field(default=None, ge=0)
    llm_output_price_per_million: Decimal | None = Field(default=None, ge=0)
    llm_price_currency: str = Field(default="USD", pattern=r"^[A-Z]{3}$")

    # Embeddings for search by meaning. When EMBEDDING_MODEL is unset, search
    # is keyword-only and says so.
    embedding_model: str | None = None
    embedding_base_url: str | None = None
    embedding_api_key: SecretStr | None = None
    # Ask the model for shorter vectors. Unset means the model's own size.
    embedding_dimensions: int | None = Field(default=None, ge=64, le=4096)
    # Put before every search query, for models that embed queries and
    # passages differently (gemini-embedding-2: "task: search result | query: ").
    embedding_query_prefix: str = ""
    # Passages less similar than this (cosine, -1 to 1) to a query are not
    # found by meaning; keywords may still find them. Model-specific: measure
    # it with the retrieval evaluation (docs/evaluation.md). Unset: no floor.
    embedding_min_similarity: float | None = Field(default=None, ge=-1, le=1)
    # Seconds a search waits for its query to be embedded before falling back
    # to keyword search.
    embedding_query_timeout_seconds: float = 8.0

    # --- Public web search (PROJECT_OVERVIEW.md §18; ADR 0007, ADR 0021) ---
    # The organization's switch: off unless TAVILY_ENABLED is true, and then
    # the key is required. Review Tavily's data-retention terms before
    # switching it on: every query sent is the employee's own words.
    tavily_enabled: bool = False
    tavily_api_key: SecretStr | None = None
    # basic costs one credit a search, advanced two.
    tavily_search_depth: Literal["basic", "advanced"] = "basic"
    tavily_max_results: int = Field(default=5, ge=1, le=10)
    # Comma-separated domains. Include: only these are searched (for example
    # vendors' documentation sites); empty means the whole web. Exclude:
    # never these.
    tavily_include_domains: str = ""
    tavily_exclude_domains: str = ""
    tavily_timeout_seconds: float = Field(default=10.0, gt=0, le=60)
    # Comma-separated words that never leave in a query, besides what is
    # detected by rule (addresses, names, secrets): the organization's name,
    # internal domains, internal system names.
    web_search_blocked_terms: str = ""
    # A question about what is latest or current is answered only from
    # results published within this many days, or undated.
    web_search_max_age_days: int = Field(default=365, ge=1, le=3650)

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

    @field_validator(
        "llm_base_url",
        "llm_api_key",
        "llm_chat_model",
        "llm_input_price_per_million",
        "llm_output_price_per_million",
        "embedding_model",
        "embedding_base_url",
        "embedding_api_key",
        "tavily_api_key",
        mode="before",
    )
    @classmethod
    def blank_is_unset(cls, value: object) -> object:
        # `EMBEDDING_MODEL=` in a .env file switches the feature off, not on.
        return None if isinstance(value, str) and not value.strip() else value

    @property
    def web_search_on(self) -> bool:
        return self.tavily_enabled and self.tavily_api_key is not None

    @staticmethod
    def _listed(value: str) -> list[str]:
        return [item.strip() for item in value.split(",") if item.strip()]

    @property
    def tavily_include_domain_list(self) -> list[str]:
        return self._listed(self.tavily_include_domains)

    @property
    def tavily_exclude_domain_list(self) -> list[str]:
        return self._listed(self.tavily_exclude_domains)

    @property
    def web_search_blocked_term_list(self) -> list[str]:
        return self._listed(self.web_search_blocked_terms)

    @model_validator(mode="after")
    def require_a_key_for_web_search(self) -> Self:
        # Switched on without a key would read as "no results" on every search.
        if self.tavily_enabled and self.tavily_api_key is None:
            raise ValueError("TAVILY_ENABLED is true but TAVILY_API_KEY is not set")
        return self

    @property
    def effective_embedding_base_url(self) -> str | None:
        return self.embedding_base_url or self.llm_base_url

    @property
    def effective_embedding_api_key(self) -> SecretStr | None:
        return self.embedding_api_key or self.llm_api_key

    @property
    def embedding_model_id(self) -> str | None:
        """The model named with its vector size, stored with every vector.

        Vectors from different models, or of different sizes, cannot be
        compared; search only compares those made with this id.
        """
        if self.embedding_model is None:
            return None
        if self.embedding_dimensions is None:
            return self.embedding_model
        return f"{self.embedding_model}@{self.embedding_dimensions}"

    @model_validator(mode="after")
    def require_https_identity_provider(self) -> Self:
        # Keys fetched over plain HTTP could be swapped in transit, and model
        # API keys read. Local servers on localhost are allowed plain http.
        for name, url in (
            ("OIDC_ISSUER", self.oidc_issuer),
            ("OIDC_JWKS_URL", self.oidc_jwks_url),
            ("LLM_BASE_URL", self.llm_base_url),
            ("EMBEDDING_BASE_URL", self.embedding_base_url),
        ):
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
