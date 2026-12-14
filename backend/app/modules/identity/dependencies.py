"""FastAPI dependencies that answer "who is calling, and may they?".

Every route except health depends on `CurrentUserDep`, directly or through
`require_any_role`. Routes never read identity from a request parameter.
"""

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.audit import AuditAction, record_audit_event
from app.core.config import Settings
from app.core.errors import ForbiddenError, UnauthenticatedError
from app.db.session import SessionDep
from app.modules.identity.principal import Principal, Role, principal_from_claims
from app.modules.identity.service import CurrentUser, sync_user
from app.modules.identity.tokens import InvalidTokenError, TokenVerifier

logger = logging.getLogger(__name__)

# auto_error=False: a missing token gets our problem response and challenge,
# not FastAPI's default. Declaring the scheme still documents it in OpenAPI.
bearer_scheme = HTTPBearer(
    auto_error=False,
    description="Access token issued by the organization's identity provider.",
)


async def get_principal(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(bearer_scheme)],
) -> Principal:
    if credentials is None:
        raise UnauthenticatedError()
    verifier: TokenVerifier = request.app.state.token_verifier
    try:
        claims = await verifier.verify(credentials.credentials)
    except InvalidTokenError as exc:
        # The reason helps operators; the client only learns the token is invalid.
        logger.info("Rejected access token: %s", exc.reason)
        raise UnauthenticatedError(invalid_token=True) from exc
    settings: Settings = request.app.state.settings
    return principal_from_claims(
        claims,
        department_claim=settings.oidc_department_claim,
        roles_claim=settings.oidc_roles_claim,
    )


async def get_current_user(
    principal: Annotated[Principal, Depends(get_principal)], session: SessionDep
) -> CurrentUser:
    return await sync_user(session, principal, now=datetime.now(UTC))


CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]


def require_any_role(*roles: Role) -> Callable[..., Awaitable[CurrentUser]]:
    """A dependency that admits holders of any of `roles` and audits everyone else.

    Use it as `user: Annotated[CurrentUser, Depends(require_any_role(Role.X))]`.
    """
    if not roles:
        raise ValueError("require_any_role needs at least one role")
    required = sorted(role.value for role in roles)

    async def dependency(
        request: Request, user: CurrentUserDep, session: SessionDep
    ) -> CurrentUser:
        if user.has_any_role(*roles):
            return user
        record_audit_event(
            session,
            action=AuditAction.ACCESS_DENIED,
            actor_user_id=user.id,
            occurred_at=datetime.now(UTC),
            details={
                "method": request.method,
                "path": request.url.path,
                "required_any_of": required,
                "held": sorted(role.value for role in user.roles),
            },
        )
        await session.commit()
        raise ForbiddenError()

    return dependency
