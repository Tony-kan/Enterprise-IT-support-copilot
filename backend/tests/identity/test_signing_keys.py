import asyncio
from collections.abc import Callable
from typing import Any

import httpx2
import pytest

from app.modules.identity.tokens import (
    IdentityProviderUnavailableError,
    InvalidTokenError,
    RemoteSigningKeys,
)
from tests.identity_support import TEST_ISSUER, TokenIssuer

DISCOVERY_URL = f"{TEST_ISSUER}/.well-known/openid-configuration"
JWKS_URL = f"{TEST_ISSUER}/protocol/openid-connect/certs"


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


class FakeProvider:
    """Serves discovery and JWKS documents and counts the requests it gets."""

    def __init__(self, *jwks: dict[str, Any], issuer: str = TEST_ISSUER) -> None:
        self.jwks = list(jwks)
        self.issuer = issuer
        self.down = False
        self.requests: list[str] = []

    def handler(self, request: httpx2.Request) -> httpx2.Response:
        url = str(request.url)
        self.requests.append(url)
        if self.down:
            return httpx2.Response(503)
        if url == DISCOVERY_URL:
            return httpx2.Response(200, json={"issuer": self.issuer, "jwks_uri": JWKS_URL})
        if url == JWKS_URL:
            return httpx2.Response(200, json={"keys": self.jwks})
        return httpx2.Response(404)

    @property
    def key_set_fetches(self) -> int:
        return self.requests.count(JWKS_URL)


def remote_keys(provider: FakeProvider, clock: FakeClock) -> RemoteSigningKeys:
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(provider.handler))
    return RemoteSigningKeys(
        issuer=TEST_ISSUER,
        jwks_url=None,
        http=http,
        cache_seconds=900,
        retry_cooldown_seconds=30,
        clock=clock,
    )


def run(call: Callable[[], Any]) -> Any:
    return asyncio.run(call())


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


def test_discovers_the_key_set_and_caches_it(token_issuer: TokenIssuer, clock: FakeClock) -> None:
    provider = FakeProvider(token_issuer.jwk())
    keys = remote_keys(provider, clock)

    first = run(lambda: keys.key_for(token_issuer.kid))
    second = run(lambda: keys.key_for(token_issuer.kid))

    assert first.key_id == second.key_id == token_issuer.kid
    assert provider.requests == [DISCOVERY_URL, JWKS_URL]


def test_refetches_once_the_cache_expires(token_issuer: TokenIssuer, clock: FakeClock) -> None:
    provider = FakeProvider(token_issuer.jwk())
    keys = remote_keys(provider, clock)
    run(lambda: keys.key_for(token_issuer.kid))

    clock.now += 901
    run(lambda: keys.key_for(token_issuer.kid))

    assert provider.key_set_fetches == 2


def test_refuses_a_discovery_document_for_another_issuer(
    token_issuer: TokenIssuer, clock: FakeClock
) -> None:
    provider = FakeProvider(token_issuer.jwk(), issuer="https://attacker.test/realms/relay")
    keys = remote_keys(provider, clock)

    with pytest.raises(IdentityProviderUnavailableError):
        run(lambda: keys.key_for(token_issuer.kid))
    assert provider.key_set_fetches == 0


def test_picks_up_a_rotated_key_after_the_cooldown(clock: FakeClock) -> None:
    old, new = TokenIssuer(kid="old"), TokenIssuer(kid="new")
    provider = FakeProvider(old.jwk())
    keys = remote_keys(provider, clock)
    run(lambda: keys.key_for("old"))

    provider.jwks = [new.jwk()]
    clock.now += 31
    found = run(lambda: keys.key_for("new"))

    assert found.key_id == "new"
    assert provider.key_set_fetches == 2


def test_unknown_kids_do_not_hammer_the_provider(
    token_issuer: TokenIssuer, clock: FakeClock
) -> None:
    provider = FakeProvider(token_issuer.jwk())
    keys = remote_keys(provider, clock)
    run(lambda: keys.key_for(token_issuer.kid))

    clock.now += 31
    for kid in ["made-up-1", "made-up-2", "made-up-3"]:
        with pytest.raises(InvalidTokenError):
            asyncio.run(keys.key_for(kid))

    # One refetch for the first unknown kid, then the cooldown holds.
    assert provider.key_set_fetches == 2


def test_provider_down_at_first_use_is_unavailable_not_unauthenticated(
    token_issuer: TokenIssuer, clock: FakeClock
) -> None:
    provider = FakeProvider(token_issuer.jwk())
    provider.down = True
    keys = remote_keys(provider, clock)

    with pytest.raises(IdentityProviderUnavailableError):
        run(lambda: keys.key_for(token_issuer.kid))
    # Within the cooldown the provider is not asked again.
    with pytest.raises(IdentityProviderUnavailableError):
        run(lambda: keys.key_for(token_issuer.kid))
    assert len(provider.requests) == 1

    provider.down = False
    clock.now += 31
    assert run(lambda: keys.key_for(token_issuer.kid)).key_id == token_issuer.kid


def test_keeps_cached_keys_when_a_refresh_fails(
    token_issuer: TokenIssuer, clock: FakeClock
) -> None:
    provider = FakeProvider(token_issuer.jwk())
    keys = remote_keys(provider, clock)
    run(lambda: keys.key_for(token_issuer.kid))

    provider.down = True
    clock.now += 901

    assert run(lambda: keys.key_for(token_issuer.kid)).key_id == token_issuer.kid


def test_ignores_encryption_keys(token_issuer: TokenIssuer, clock: FakeClock) -> None:
    encryption_key = {**TokenIssuer(kid="enc").jwk(), "use": "enc", "alg": "RSA-OAEP"}
    provider = FakeProvider(token_issuer.jwk(), encryption_key)
    keys = remote_keys(provider, clock)

    assert run(lambda: keys.key_for(token_issuer.kid)).key_id == token_issuer.kid
    with pytest.raises(InvalidTokenError):
        run(lambda: keys.key_for("enc"))


def test_a_token_without_kid_needs_a_single_key(clock: FakeClock) -> None:
    provider = FakeProvider(TokenIssuer(kid="a").jwk(), TokenIssuer(kid="b").jwk())
    keys = remote_keys(provider, clock)

    with pytest.raises(InvalidTokenError):
        run(lambda: keys.key_for(None))
