import asyncio
import base64
import hashlib
import hmac
import json
import time
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives import serialization

from app.modules.identity.tokens import InvalidTokenError, TokenVerifier
from tests.conftest import make_settings
from tests.identity_support import StaticSigningKeys, TokenIssuer


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def sign_hs256(header: dict[str, Any], claims: dict[str, Any], secret: bytes) -> str:
    signing_input = f"{_b64(json.dumps(header).encode())}.{_b64(json.dumps(claims).encode())}"
    signature = hmac.new(secret, signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64(signature)}"


@pytest.fixture
def verifier(token_issuer: TokenIssuer) -> TokenVerifier:
    return TokenVerifier(make_settings(), StaticSigningKeys(token_issuer.jwk()))


def verify(verifier: TokenVerifier, token: str) -> dict[str, Any]:
    return asyncio.run(verifier.verify(token))


def test_accepts_a_valid_token(verifier: TokenVerifier, token_issuer: TokenIssuer) -> None:
    claims = verify(verifier, token_issuer.issue())

    assert claims["sub"] == "subject-chikondi"
    assert claims["roles"] == ["employee"]


@pytest.mark.parametrize(
    "overrides",
    [
        pytest.param({"exp": int(time.time()) - 120}, id="expired"),
        pytest.param({"nbf": int(time.time()) + 600}, id="not yet valid"),
        pytest.param({"aud": "some-other-api"}, id="issued for another API"),
        pytest.param({"iss": "https://elsewhere.test/realms/relay"}, id="another issuer"),
        pytest.param({"sub": None}, id="no subject"),
        pytest.param({"exp": None}, id="no expiry"),
    ],
)
def test_rejects_a_token_whose_claims_do_not_check_out(
    verifier: TokenVerifier, token_issuer: TokenIssuer, overrides: dict[str, Any]
) -> None:
    with pytest.raises(InvalidTokenError):
        verify(verifier, token_issuer.issue(**overrides))


def test_rejects_a_token_signed_by_another_key_under_the_same_kid(
    verifier: TokenVerifier, token_issuer: TokenIssuer
) -> None:
    impostor = TokenIssuer(kid=token_issuer.kid)

    with pytest.raises(InvalidTokenError):
        verify(verifier, impostor.issue())


def test_rejects_a_token_naming_an_unknown_key(verifier: TokenVerifier) -> None:
    with pytest.raises(InvalidTokenError):
        verify(verifier, TokenIssuer(kid="unknown").issue())


def test_rejects_an_unsigned_token(verifier: TokenVerifier, token_issuer: TokenIssuer) -> None:
    unsigned = jwt.encode(token_issuer.claims(), key="", algorithm="none")

    with pytest.raises(InvalidTokenError):
        verify(verifier, unsigned)


def test_rejects_a_token_signed_with_the_public_key_as_a_shared_secret(
    verifier: TokenVerifier, token_issuer: TokenIssuer
) -> None:
    # Algorithm confusion: anyone can read the public key, so an HS256 token
    # keyed with it must never pass as RS256-signed.
    public_pem = token_issuer.private_key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    # PyJWT refuses to sign this itself, so the token is assembled by hand.
    forged = sign_hs256(
        {"alg": "HS256", "typ": "JWT", "kid": token_issuer.kid}, token_issuer.claims(), public_pem
    )

    with pytest.raises(InvalidTokenError):
        verify(verifier, forged)


@pytest.mark.parametrize("token", ["", "not-a-jwt", "a.b.c"])
def test_rejects_malformed_tokens(verifier: TokenVerifier, token: str) -> None:
    with pytest.raises(InvalidTokenError):
        verify(verifier, token)
