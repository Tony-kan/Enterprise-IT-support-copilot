"""Error responses in RFC 9457 Problem Details format (docs/adr/0009).

Every error the API returns has the same shape and the media type
`application/problem+json`, so the frontend handles failures in one place.
`detail` is written for the user; internal error text never reaches it.
"""

import logging
from collections.abc import Mapping
from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

PROBLEM_JSON = "application/problem+json"


class FieldError(BaseModel):
    """One invalid field in a request. The submitted value is never echoed back."""

    location: list[str | int]
    message: str
    type: str


class Problem(BaseModel):
    type: str = "about:blank"
    title: str
    status: int
    code: str
    detail: str | None = None
    errors: list[FieldError] | None = None


class AppError(Exception):
    """An expected failure whose `detail` is safe to show to the user.

    Subclass it per failure type rather than raising it with a bare status code.
    """

    status_code: int = HTTPStatus.BAD_REQUEST
    code: str = "bad_request"

    def __init__(
        self, detail: str | None = None, *, headers: Mapping[str, str] | None = None
    ) -> None:
        super().__init__(detail)
        self.detail = detail
        self.headers = headers


class UnauthenticatedError(AppError):
    """No valid access token. RFC 6750 asks for a `WWW-Authenticate` challenge."""

    status_code = HTTPStatus.UNAUTHORIZED
    code = "unauthenticated"

    def __init__(self, *, invalid_token: bool = False) -> None:
        # `invalid_token` tells the client to sign in again rather than retry.
        challenge = 'Bearer error="invalid_token"' if invalid_token else "Bearer"
        super().__init__("Sign in to continue.", headers={"WWW-Authenticate": challenge})


class ForbiddenError(AppError):
    status_code = HTTPStatus.FORBIDDEN
    code = "forbidden"

    def __init__(self, detail: str = "You do not have access to this.") -> None:
        super().__init__(detail)


class NotFoundError(AppError):
    status_code = HTTPStatus.NOT_FOUND
    code = "not_found"


class ConflictError(AppError):
    """The request is valid but the resource's current state does not allow it."""

    status_code = HTTPStatus.CONFLICT
    code = "conflict"


class UnprocessableError(AppError):
    """The request is well formed but breaks a business rule. Subclass with a `code`."""

    status_code = HTTPStatus.UNPROCESSABLE_ENTITY
    code = "invalid_request"


class ServiceUnavailableError(AppError):
    status_code = HTTPStatus.SERVICE_UNAVAILABLE
    code = "service_unavailable"


# Titles that differ between Python versions are pinned to their RFC 9110 names,
# so responses do not change with the interpreter.
_TITLE_OVERRIDES = {422: "Unprocessable Content"}


def _title_for(status: int) -> str:
    return _TITLE_OVERRIDES.get(status, HTTPStatus(status).phrase)


def _code_for(status: int) -> str:
    return _title_for(status).lower().replace(" ", "_").replace("-", "_")


def problem_response(
    status: int,
    *,
    code: str | None = None,
    detail: str | None = None,
    errors: list[FieldError] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    problem = Problem(
        title=_title_for(status),
        status=status,
        code=code or _code_for(status),
        detail=detail,
        errors=errors,
    )
    return JSONResponse(
        problem.model_dump(exclude_none=True),
        status_code=status,
        media_type=PROBLEM_JSON,
        headers=headers,
    )


def _field_errors(raw: list[Any]) -> list[FieldError]:
    return [
        FieldError(location=list(err["loc"]), message=err["msg"], type=err["type"]) for err in raw
    ]


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return problem_response(
            exc.status_code, code=exc.code, detail=exc.detail, headers=exc.headers
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        # Framework errors such as 404 and 405. Their default detail repeats the
        # status phrase, so it is dropped rather than shown twice.
        detail = exc.detail if exc.detail != HTTPStatus(exc.status_code).phrase else None
        return problem_response(exc.status_code, detail=detail, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return problem_response(
            422,
            code="validation_failed",
            detail="The request is not valid.",
            errors=_field_errors(list(exc.errors())),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        # Log the cause for operators; the client gets no internal detail.
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return problem_response(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            code="internal_error",
            detail="Something went wrong on our side.",
        )
