"""A signed-in caller for integration tests."""

from typing import Any

from fastapi.testclient import TestClient

from tests.identity_support import TokenIssuer

TICKETS = "/api/v1/tickets"


class Person:
    """A signed-in caller: a token with fixed claims and helpers to call the API."""

    def __init__(
        self, client: TestClient, issuer: TokenIssuer, username: str, **claims: Any
    ) -> None:
        self.client = client
        self.username = username
        self.token = issuer.issue(sub=f"subject-{username}", preferred_username=username, **claims)

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}

    def get(self, path: str, **params: Any) -> Any:
        return self.client.get(path, params=params, headers=self._headers())

    def post(self, path: str, body: dict[str, Any] | None = None) -> Any:
        return self.client.post(path, json=body or {}, headers=self._headers())

    def put(self, path: str, body: dict[str, Any]) -> Any:
        return self.client.put(path, json=body, headers=self._headers())

    def patch(self, path: str, body: dict[str, Any]) -> Any:
        return self.client.patch(path, json=body, headers=self._headers())

    def me(self) -> dict[str, Any]:
        response = self.get("/api/v1/identity/me")
        assert response.status_code == 200
        body: dict[str, Any] = response.json()
        return body

    def raise_ticket(
        self, description: str = "Till 3 says card reader not found", impact: str = "me"
    ) -> str:
        response = self.post(TICKETS, {"description": description, "impact": impact})
        assert response.status_code == 201, response.text
        ref: str = response.json()["ref"]
        return ref

    def delete(self, path: str) -> Any:
        return self.client.delete(path, headers=self._headers())

    def upload(self, path: str, filename: str, data: bytes, **fields: Any) -> Any:
        return self.client.post(
            path, files={"file": (filename, data)}, data=fields, headers=self._headers()
        )
