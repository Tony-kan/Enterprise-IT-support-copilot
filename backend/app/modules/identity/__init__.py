"""Identity and access (PROJECT_OVERVIEW.md §7.1, docs/adr/0011).

This API is an OIDC resource server: it validates access tokens issued by the
organization's identity provider and reads the caller's department and roles
from them. Every other module asks this one who the caller is and what they
may do (`CurrentUserDep`, `require_any_role`); none of them decides that for
itself.

Implemented: token validation, the local user and department record, role
checks with audited refusals, and `GET /identity/me`. Planned: user
administration (§7.9).
"""
