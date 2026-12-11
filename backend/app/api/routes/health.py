import logging
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.errors import Problem, ServiceUnavailableError
from app.db.session import SessionDep

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: Literal["ok"]


class ReadinessResponse(BaseModel):
    status: Literal["ok"]
    database: Literal["ok"]


@router.get("/health")
def health() -> HealthResponse:
    """Liveness check. Reports that the process is serving requests, nothing more."""
    return HealthResponse(status="ok")


@router.get(
    "/health/ready",
    responses={503: {"model": Problem, "description": "A dependency is unreachable"}},
)
async def readiness(session: SessionDep) -> ReadinessResponse:
    """Readiness check. Succeeds only when the database answers a query."""
    try:
        await session.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError) as exc:
        logger.warning("Readiness check failed: database unreachable", exc_info=exc)
        raise ServiceUnavailableError("The database is not reachable.") from exc
    return ReadinessResponse(status="ok", database="ok")
