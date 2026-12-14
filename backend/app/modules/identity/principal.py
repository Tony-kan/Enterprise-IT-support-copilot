"""Who the caller is, read from a validated access token.

The token is the only source of the caller's identity, department and roles
(docs/api/README.md: never a request parameter). Claims the identity provider
sends in an unexpected shape are treated as absent, which grants less, never
more: no department, no roles.
"""

import logging
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any

logger = logging.getLogger(__name__)


class Role(StrEnum):
    """Product roles (PROJECT_OVERVIEW.md §5). The identity provider assigns them.

    They are additive: a technician who also uses Copilot for their own IT
    problems holds both `employee` and `it_technician`.
    """

    EMPLOYEE = "employee"
    IT_TECHNICIAN = "it_technician"
    IT_ADMINISTRATOR = "it_administrator"
    ORG_ADMINISTRATOR = "org_administrator"


@dataclass(frozen=True)
class Principal:
    issuer: str
    subject: str
    username: str
    display_name: str
    email: str | None
    department: str | None
    roles: frozenset[Role]


def claim_at(claims: Mapping[str, Any], path: str) -> Any:
    """The claim at a dotted path such as `realm_access.roles`, or None."""
    value: Any = claims
    for part in path.split("."):
        if not isinstance(value, Mapping):
            return None
        value = value.get(part)
    return value


def _text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _department(claims: Mapping[str, Any], claim: str) -> str | None:
    value = claim_at(claims, claim)
    if value is not None and _text(value) is None:
        logger.warning("Ignoring department claim %r: expected a non-empty string", claim)
    return _text(value)


def _roles(claims: Mapping[str, Any], claim: str) -> frozenset[Role]:
    value = claim_at(claims, claim)
    if value is None:
        return frozenset()
    if not isinstance(value, list):
        logger.warning("Ignoring roles claim %r: expected a list of strings", claim)
        return frozenset()
    known = {role.value for role in Role}
    # Identity providers add roles of their own (Keycloak's offline_access, for
    # example); only product roles mean anything here.
    return frozenset(Role(item) for item in value if isinstance(item, str) and item in known)


def principal_from_claims(
    claims: Mapping[str, Any], *, department_claim: str, roles_claim: str
) -> Principal:
    """Map validated claims to a Principal. `iss` and `sub` are already checked."""
    subject = str(claims["sub"])
    username = _text(claims.get("preferred_username")) or subject
    full_name = " ".join(
        part for part in (_text(claims.get("given_name")), _text(claims.get("family_name"))) if part
    )
    return Principal(
        issuer=str(claims["iss"]),
        subject=subject,
        username=username,
        display_name=_text(claims.get("name")) or full_name or username,
        email=_text(claims.get("email")),
        department=_department(claims, department_claim),
        roles=_roles(claims, roles_claim),
    )
