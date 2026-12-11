"""Tests against a real PostgreSQL with pgvector.

Skipped unless TEST_DATABASE_URL is set. Point it at a disposable database:
the tests run every migration up and back down.
"""

import os

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.main import create_app
from tests.conftest import make_settings

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not TEST_DATABASE_URL, reason="TEST_DATABASE_URL is not set"),
]


@pytest.fixture
def database_url() -> str:
    assert TEST_DATABASE_URL is not None
    return TEST_DATABASE_URL


@pytest.fixture
def alembic_config(database_url: str) -> Config:
    config = Config(toml_file="pyproject.toml", ini_section="alembic")
    config.set_main_option("sqlalchemy.url", database_url)
    return config


def vector_installed(database_url: str) -> bool:
    engine = create_engine(database_url)
    try:
        with engine.connect() as connection:
            row = connection.execute(
                text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
            ).first()
            return row is not None
    finally:
        engine.dispose()


def test_migrations_upgrade_and_downgrade(alembic_config: Config, database_url: str) -> None:
    command.upgrade(alembic_config, "head")
    assert vector_installed(database_url)

    command.downgrade(alembic_config, "base")
    assert not vector_installed(database_url)

    command.upgrade(alembic_config, "head")
    assert vector_installed(database_url)


def test_readiness_against_real_database(database_url: str) -> None:
    with TestClient(create_app(make_settings(database_url=database_url))) as client:
        response = client.get("/api/v1/health/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
