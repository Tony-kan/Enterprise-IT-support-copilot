"""Access-token validation against the identity provider's signing keys (ADR 0011).

Two failures are kept apart, because they call for different responses:

- `InvalidTokenError`: the token is bad (expired, forged, meant for another
  API). The caller must sign in again: 401.
- `IdentityProviderUnavailableError`: the keys could not be fetched, so no
  token can be checked. Nobody is let in, but the caller is told the service is
  unavailable, not that they are signed out: 503.
"""

import asyncio
import logging
import time
from collections.abc import Callable, Sequence
from typing import Any, Protocol

import httpx2
import jwt

from app.core.config import Settings
from app.core.errors import ServiceUnavailableError

logger = logging.getLogger(__name__)

# Claims every access token must carry. `sub` identifies the person, `iss` and
# `aud` that the token came from our provider and was issued for this API.
REQUIRED_CLAIMS = ["exp", "iat", "iss", "aud", "sub"]


class InvalidTokenError(Exception):
    """The token cannot be accepted. `reason` is for logs only, never for clients."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class IdentityProviderUnavailableError(ServiceUnavailableError):
    code = "identity_provider_unavailable"

    def __init__(self) -> None:
        super().__init__("Sign-in cannot be checked right now. Try again shortly.")


class SigningKeys(Protocol):
    async def key_for(self, kid: str | None) -> jwt.PyJWK:
        """The key that signed a token, by its `kid` header. Raises InvalidTokenError."""
        ...


def _select(keys: Sequence[jwt.PyJWK], kid: str | None) -> jwt.PyJWK | None:
    if kid is not None:
        return next((key for key in keys if key.key_id == kid), None)
    # A token without `kid` is accepted only when there is no choice to make.
    return keys[0] if len(keys) == 1 else None


def parse_key_set(document: Any) -> list[jwt.PyJWK]:
    """Signing keys from a JWKS document. Encryption keys are left out."""
    if not isinstance(document, dict) or not isinstance(document.get("keys"), list):
        raise ValueError("not a JWKS document")
    signing = {**document, "keys": [k for k in document["keys"] if k.get("use", "sig") == "sig"]}
    return list(jwt.PyJWKSet.from_dict(signing).keys)


class RemoteSigningKeys:
    """Fetches and caches the provider's JWKS.

    Keys are refetched after `cache_seconds`, or sooner when a token names a key
    we do not have (the provider has rotated). Any fetch, successful or not,
    starts a cooldown of `retry_cooldown_seconds`, so neither a stream of tokens
    with made-up `kid`s nor an outage at the provider turns into a stream of
    requests to it. If a refetch fails while keys are cached, the cached keys
    keep working.
    """

    def __init__(
        self,
        *,
        issuer: str,
        jwks_url: str | None,
        http: httpx2.AsyncClient,
        cache_seconds: float = 900,
        retry_cooldown_seconds: float = 30,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._issuer = issuer
        self._jwks_url = jwks_url
        self._http = http
        self._cache_seconds = cache_seconds
        self._cooldown = retry_cooldown_seconds
        self._clock = clock
        self._keys: list[jwt.PyJWK] = []
        self._fetched_at: float | None = None  # last successful fetch
        self._attempted_at: float | None = None  # last fetch, successful or not
        self._lock = asyncio.Lock()

    async def key_for(self, kid: str | None) -> jwt.PyJWK:
        if self._is_stale():
            await self._refresh(unknown_kid=False)
        key = _select(self._keys, kid)
        if key is None and not self._cooling_down():
            await self._refresh(unknown_kid=True)
            key = _select(self._keys, kid)
        if key is None:
            raise InvalidTokenError(f"no signing key matches kid {kid!r}")
        return key

    def _is_stale(self) -> bool:
        return self._fetched_at is None or self._clock() - self._fetched_at >= self._cache_seconds

    def _cooling_down(self) -> bool:
        return (
            self._attempted_at is not None and self._clock() - self._attempted_at < self._cooldown
        )

    async def _refresh(self, *, unknown_kid: bool) -> None:
        async with self._lock:
            # Another request may have fetched while this one waited.
            if (not unknown_kid and not self._is_stale()) or self._cooling_down():
                if not self._keys:
                    raise IdentityProviderUnavailableError()
                return
            self._attempted_at = self._clock()
            try:
                keys = parse_key_set(await self._get_json(await self._key_set_url()))
            except (httpx2.HTTPError, ValueError, jwt.PyJWKSetError) as exc:
                if self._keys:
                    logger.warning(
                        "Could not refresh signing keys; using cached keys", exc_info=exc
                    )
                    return
                logger.error("Could not fetch the identity provider's signing keys", exc_info=exc)
                raise IdentityProviderUnavailableError() from exc
            self._keys = keys
            self._fetched_at = self._clock()

    async def _key_set_url(self) -> str:
        if self._jwks_url is not None:
            return self._jwks_url
        discovery = await self._get_json(
            f"{self._issuer.rstrip('/')}/.well-known/openid-configuration"
        )
        if not isinstance(discovery, dict):
            raise ValueError("discovery document is not an object")
        # The document must describe the issuer we trust, or its keys mean nothing.
        if discovery.get("issuer") != self._issuer:
            raise ValueError(f"discovery document names issuer {discovery.get('issuer')!r}")
        jwks_uri = discovery.get("jwks_uri")
        if not isinstance(jwks_uri, str):
            raise ValueError("discovery document has no jwks_uri")
        self._jwks_url = jwks_uri
        return jwks_uri

    async def _get_json(self, url: str) -> Any:
        response = await self._http.get(url, headers={"Accept": "application/json"})
        response.raise_for_status()
        return response.json()


class TokenVerifier:
    def __init__(self, settings: Settings, keys: SigningKeys) -> None:
        self._issuer = settings.oidc_issuer
        self._audience = settings.oidc_audience
        self._algorithms = list(settings.oidc_algorithms)
        self._leeway = settings.oidc_leeway_seconds
        self._keys = keys

    async def verify(self, token: str) -> dict[str, Any]:
        """The token's claims once its signature, issuer, audience and lifetime check out."""
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as exc:
            raise InvalidTokenError(f"malformed token: {exc}") from exc
        algorithm = header.get("alg")
        if algorithm not in self._algorithms:
            raise InvalidTokenError(f"algorithm {algorithm!r} is not accepted")
        kid = header.get("kid")
        key = await self._keys.key_for(kid if isinstance(kid, str) else None)
        try:
            return jwt.decode(
                token,
                key=key,
                algorithms=self._algorithms,
                audience=self._audience,
                issuer=self._issuer,
                leeway=self._leeway,
                options={"require": REQUIRED_CLAIMS},
            )
        except jwt.PyJWTError as exc:
            raise InvalidTokenError(str(exc)) from exc
