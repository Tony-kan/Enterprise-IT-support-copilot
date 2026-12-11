from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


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

    @field_validator("database_url")
    @classmethod
    def require_psycopg_driver(cls, value: SecretStr) -> SecretStr:
        # The async engine needs the psycopg (v3) driver; a bare postgresql://
        # URL would select a driver that is not installed.
        if not value.get_secret_value().startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL must start with postgresql+psycopg://")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()  # required fields come from the environment
