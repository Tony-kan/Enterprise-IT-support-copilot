"""Who may read a knowledge document: one rule, as an SQL condition.

The file download uses it now; permission-aware retrieval (roadmap steps 4-6)
will use the same condition, so a document's audience is decided in one place
and before any text could reach a model (ADR 0003).

A person may read a document when it is active and either
- it is for everyone and they hold at least one product role, or
- it is restricted and their department or one of their roles is listed.

A department alone never opens a document "for everyone", and holding no
role at all opens nothing.
"""

from sqlalchemy import ColumnElement, and_, exists, false, or_, select

from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.models import (
    Document,
    DocumentDepartment,
    DocumentRole,
    DocumentStatus,
    Visibility,
)

# Knowledge sources are managed by IT administrators (PROJECT_OVERVIEW.md §5.3).
MANAGER_ROLES = (Role.IT_ADMINISTRATOR,)


def is_manager(user: CurrentUser) -> bool:
    return user.has_any_role(*MANAGER_ROLES)


def readable_by(user: CurrentUser) -> ColumnElement[bool]:
    """SQL condition: the documents `user` may read."""
    if not user.roles:
        return false()
    audiences: list[ColumnElement[bool]] = [
        Document.visibility == Visibility.EVERYONE.value,
        exists(
            select(DocumentRole.role).where(
                DocumentRole.document_id == Document.id,
                DocumentRole.role.in_([role.value for role in user.roles]),
            )
        ),
    ]
    if user.department is not None:
        audiences.append(
            exists(
                select(DocumentDepartment.department_id).where(
                    DocumentDepartment.document_id == Document.id,
                    DocumentDepartment.department_id == user.department.id,
                )
            )
        )
    return and_(Document.status == DocumentStatus.ACTIVE.value, or_(*audiences))
