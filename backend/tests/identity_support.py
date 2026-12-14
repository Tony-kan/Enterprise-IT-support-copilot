"""Test tokens signed with a throwaway key, so no identity provider is needed."""

import time
import uuid
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI

from app.core.config import Settings
from app.modules.identity.tokens import InvalidTokenError, TokenVerifier

TEST_ISSUER = "https://idp.test/realms/relay"
TEST_AUDIENCE = "relay-api"


class TokenIssuer:
    """Signs access tokens the way the identity provider would."""

    def __init__(self, kid: str = "test-key") -> None:
        self.kid = kid
        self.private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def jwk(self) -> dict[str, Any]:
        public = jwt.algorithms.RSAAlgorithm.to_jwk(self.private_key.public_key(), as_dict=True)
        return {**public, "kid": self.kid, "use": "sig", "alg": "RS256"}

    def claims(self, **overrides: Any) -> dict[str, Any]:
        now = int(time.time())
        claims: dict[str, Any] = {
            "iss": TEST_ISSUER,
            "aud": TEST_AUDIENCE,
            "sub": "subject-chikondi",
            "iat": now,
            "exp": now + 300,
            "preferred_username": "chikondi.banda",
            "name": "Chikondi Banda",
            "email": "chikondi.banda@crdg.example",
            "department": "Retail Operations",
            "roles": ["employee"],
        }
        claims.update(overrides)
        return {key: value for key, value in claims.items() if value is not None}

    def issue(self, *, headers: dict[str, Any] | None = None, **overrides: Any) -> str:
        return jwt.encode(
            self.claims(**overrides),
            self.private_key,
            algorithm="RS256",
            headers={"kid": self.kid, **(headers or {})},
        )


class StaticSigningKeys:
    """A fixed key set in place of the provider's JWKS endpoint."""

    def __init__(self, *jwks: dict[str, Any]) -> None:
        self._keys = {jwk["kid"]: jwt.PyJWK.from_dict(jwk) for jwk in jwks}

    async def key_for(self, kid: str | None) -> jwt.PyJWK:
        key = self._keys.get(kid) if kid is not None else None
        if key is None:
            raise InvalidTokenError(f"no signing key matches kid {kid!r}")
        return key


def trust_issuer(app: FastAPI, issuer: TokenIssuer) -> FastAPI:
    """Make `app` accept tokens from `issuer` instead of fetching remote keys."""
    settings: Settings = app.state.settings
    app.state.token_verifier = TokenVerifier(settings, StaticSigningKeys(issuer.jwk()))
    return app


def new_subject() -> str:
    return f"subject-{uuid.uuid4()}"
