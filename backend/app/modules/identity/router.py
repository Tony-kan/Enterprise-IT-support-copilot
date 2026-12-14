from fastapi import APIRouter

from app.core.errors import Problem
from app.modules.identity.dependencies import CurrentUserDep
from app.modules.identity.schemas import CurrentUserResponse

router = APIRouter(prefix="/identity", tags=["identity"])


@router.get(
    "/me",
    responses={
        401: {"model": Problem, "description": "No valid access token"},
        503: {"model": Problem, "description": "The identity provider's keys are unavailable"},
    },
)
async def read_current_user(user: CurrentUserDep) -> CurrentUserResponse:
    """The signed-in person: name, department and product roles.

    The first call for a person records them locally; later calls keep that
    record in step with their token.
    """
    return CurrentUserResponse.from_user(user)
