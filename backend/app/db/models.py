"""Imports every module's models so they register on `Base.metadata`.

Alembic imports this file, so autogenerate sees all tables. When a module gains
a `models.py`, import it here.
"""

import app.core.audit
import app.modules.identity.models  # noqa: F401
