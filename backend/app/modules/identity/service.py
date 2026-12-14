"""Keeps the local record of a person in step with their access token."""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditAction, record_audit_event
from app.modules.identity.models import Department, User, UserRole
from app.modules.identity.principal import Principal, Role

# `last_seen_at` is a coarse activity signal. Updating it at most this often
# keeps ordinary requests from writing to the database.
LAST_SEEN_RESOLUTION = timedelta(minutes=5)


@dataclass(frozen=True)
class DepartmentRef:
    id: uuid.UUID
    name: str


@dataclass(frozen=True)
class CurrentUser:
    """The signed-in person for this request. `roles` come from the token."""

    id: uuid.UUID
    username: str
    display_name: str
    email: str | None
    department: DepartmentRef | None
    roles: frozenset[Role]

    def has_any_role(self, *roles: Role) -> bool:
        return not self.roles.isdisjoint(roles)


async def _ensure_department(
    session: AsyncSession, name: str, now: datetime
) -> tuple[DepartmentRef, bool]:
    """The department called `name`, and whether this call created it."""
    department_id = await session.scalar(select(Department.id).where(Department.name == name))
    if department_id is not None:
        return DepartmentRef(id=department_id, name=name), False
    # Two first requests can race; the loser reads the winner's row.
    inserted_id = await session.scalar(
        insert(Department)
        .values(id=uuid.uuid4(), name=name)
        .on_conflict_do_nothing(index_elements=[Department.name])
        .returning(Department.id)
    )
    if inserted_id is None:
        existing_id = await session.scalar(select(Department.id).where(Department.name == name))
        assert existing_id is not None  # noqa: S101  (the conflict means it exists)
        return DepartmentRef(id=existing_id, name=name), False
    record_audit_event(
        session,
        action=AuditAction.DEPARTMENT_CREATED,
        actor_user_id=None,
        occurred_at=now,
        target_type="department",
        target_id=str(inserted_id),
        details={"name": name},
    )
    return DepartmentRef(id=inserted_id, name=name), True


def _current_user(
    user_id: uuid.UUID, principal: Principal, department: DepartmentRef | None
) -> CurrentUser:
    return CurrentUser(
        id=user_id,
        username=principal.username,
        display_name=principal.display_name,
        email=principal.email,
        department=department,
        roles=principal.roles,
    )


def _sorted(roles: set[str] | frozenset[Role]) -> list[str]:
    return sorted(str(role) for role in roles)


async def _provision(
    session: AsyncSession, principal: Principal, department: DepartmentRef | None, now: datetime
) -> uuid.UUID | None:
    """Insert a new user. Returns None when another request inserted them first."""
    user_id: uuid.UUID | None = await session.scalar(
        insert(User)
        .values(
            id=uuid.uuid4(),
            issuer=principal.issuer,
            subject=principal.subject,
            username=principal.username,
            display_name=principal.display_name,
            email=principal.email,
            department_id=department.id if department else None,
            created_at=now,
            updated_at=now,
            last_seen_at=now,
        )
        .on_conflict_do_nothing(index_elements=[User.issuer, User.subject])
        .returning(User.id)
    )
    if user_id is None:
        return None
    session.add_all(UserRole(user_id=user_id, role=role.value) for role in principal.roles)
    record_audit_event(
        session,
        action=AuditAction.USER_PROVISIONED,
        actor_user_id=user_id,
        occurred_at=now,
        target_type="user",
        target_id=str(user_id),
        details={
            "username": principal.username,
            "department": department.name if department else None,
            "roles": _sorted(principal.roles),
        },
    )
    return user_id


@dataclass(frozen=True)
class _Changes:
    fields: dict[str, str | None]
    department: DepartmentRef | None
    department_changed: bool
    stored_roles: set[str]
    token_roles: set[str]

    @property
    def roles_changed(self) -> bool:
        return self.stored_roles != self.token_roles

    @property
    def any(self) -> bool:
        return bool(self.fields) or self.department_changed or self.roles_changed


async def _changes(
    session: AsyncSession, user: User, principal: Principal, department: DepartmentRef | None
) -> _Changes:
    """How the stored record differs from the token. Reads only."""
    profile = {
        "username": principal.username,
        "display_name": principal.display_name,
        "email": principal.email,
    }
    stored_roles = set(
        await session.scalars(select(UserRole.role).where(UserRole.user_id == user.id))
    )
    return _Changes(
        fields={name: value for name, value in profile.items() if getattr(user, name) != value},
        department=department,
        department_changed=user.department_id != (department.id if department else None),
        stored_roles=stored_roles,
        token_roles={role.value for role in principal.roles},
    )


async def _apply(session: AsyncSession, user: User, changes: _Changes, now: datetime) -> None:
    details: dict[str, object] = {"changed": sorted(changes.fields)}
    for name, value in changes.fields.items():
        setattr(user, name, value)
    if changes.department_changed:
        previous = await session.scalar(
            select(Department.name).where(Department.id == user.department_id)
        )
        new = changes.department
        details["department"] = {"from": previous, "to": new.name if new else None}
        user.department_id = new.id if new else None
    if changes.roles_changed:
        details["roles"] = {
            "from": _sorted(changes.stored_roles),
            "to": _sorted(changes.token_roles),
        }
        await session.execute(
            delete(UserRole).where(
                UserRole.user_id == user.id,
                UserRole.role.in_(changes.stored_roles - changes.token_roles),
            )
        )
        session.add_all(
            UserRole(user_id=user.id, role=role)
            for role in changes.token_roles - changes.stored_roles
        )
    user.updated_at = now
    record_audit_event(
        session,
        action=AuditAction.USER_UPDATED,
        actor_user_id=user.id,
        occurred_at=now,
        target_type="user",
        target_id=str(user.id),
        details=details,
    )


async def sync_user(session: AsyncSession, principal: Principal, *, now: datetime) -> CurrentUser:
    """Create or update the local record for `principal` and return the current user.

    Commits only when something was written, so most requests stay read-only.
    """
    wrote = False
    department: DepartmentRef | None = None
    if principal.department:
        department, created = await _ensure_department(session, principal.department, now)
        wrote = wrote or created

    by_identity = select(User).where(
        User.issuer == principal.issuer, User.subject == principal.subject
    )
    user = await session.scalar(by_identity)
    if user is None:
        user_id = await _provision(session, principal, department, now)
        if user_id is not None:
            await session.commit()
            return _current_user(user_id, principal, department)
        user = await session.scalar(by_identity)
        assert user is not None  # noqa: S101  (another request just inserted it)

    if (await _changes(session, user, principal, department)).any:
        # Re-read under a row lock before writing, so two requests carrying the
        # same change do not both apply and audit it.
        user = await session.scalar(
            by_identity.with_for_update().execution_options(populate_existing=True)
        )
        assert user is not None  # noqa: S101  (users are never deleted)
        changes = await _changes(session, user, principal, department)
        if changes.any:
            await _apply(session, user, changes, now)
            wrote = True
    if now - user.last_seen_at >= LAST_SEEN_RESOLUTION:
        user.last_seen_at = now
        wrote = True
    if wrote:
        await session.commit()
    return _current_user(user.id, principal, department)
