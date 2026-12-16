"""Shared fixtures for tests against a real PostgreSQL (TEST_DATABASE_URL)."""

import os
from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from sqlalchemy import Engine, create_engine, text

from app.main import create_app
from tests.conftest import make_settings
from tests.identity_support import TokenIssuer, trust_issuer

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

# Every application table, emptied before each test. TRUNCATE is not blocked
# by the audit log's append-only trigger (see its migration).
TABLES = (
    "investigation_sources, investigation_steps, investigations,"
    " handovers, message_sources, web_sources, conversation_messages, procedure_steps, procedures,"
    " conversations,"
    " document_chunks, document_versions, document_roles, document_departments, documents,"
    " knowledge_categories,"
    " ticket_events, tickets, ticket_categories, support_teams,"
    " evaluation_runs, audit_events, user_roles, users, departments"
)


@pytest.fixture(scope="module")
def engine() -> Iterator[Engine]:
    """The test database, migrated to head."""
    assert TEST_DATABASE_URL is not None
    config = Config(toml_file="pyproject.toml", ini_section="alembic")
    config.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    command.upgrade(config, "head")
    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture
def clean_database(engine: Engine) -> None:
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {TABLES}"))


@pytest.fixture
def db_app(token_issuer: TokenIssuer) -> FastAPI:
    """The app on the test database, trusting the test token issuer."""
    assert TEST_DATABASE_URL is not None
    return trust_issuer(create_app(make_settings(database_url=TEST_DATABASE_URL)), token_issuer)
