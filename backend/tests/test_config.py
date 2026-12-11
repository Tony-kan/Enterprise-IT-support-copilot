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
