"""Imports every module's models so they register on `Base.metadata`.

Alembic imports this file, so autogenerate sees all tables. When a module gains
a `models.py`, import it here.
"""

import app.core.audit
import app.modules.admin.models
import app.modules.agent.models
import app.modules.identity.models
import app.modules.ingestion.models
import app.modules.knowledge.models
import app.modules.tickets.models  # noqa: F401
