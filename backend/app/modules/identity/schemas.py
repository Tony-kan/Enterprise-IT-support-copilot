import uuid

from pydantic import BaseModel

from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser


class DepartmentSummary(BaseModel):
    id: uuid.UUID
    name: str


class CurrentUserResponse(BaseModel):
    """The signed-in person. `roles` are the product roles in their current token."""

    id: uuid.UUID
    username: str
    display_name: str
    email: str | None
    department: DepartmentSummary | None
    roles: list[Role]

    @classmethod
    def from_user(cls, user: CurrentUser) -> "CurrentUserResponse":
        return cls(
            id=user.id,
            username=user.username,
            display_name=user.display_name,
            email=user.email,
            department=(
                DepartmentSummary(id=user.department.id, name=user.department.name)
                if user.department
                else None
            ),
            roles=sorted(user.roles),
        )
