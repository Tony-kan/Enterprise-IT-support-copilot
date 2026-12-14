// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { REFRESH_MARGIN_MS, accessTokenFor, type AccessTokenDeps } from "./access-token";
import { memoryStore } from "./memory-store.test-helper";
import { IdentityProviderUnavailableError, SessionEndedError, type TokenResult } from "./oidc";
import { createSession, readSession } from "./session-store";

const NOW = 1_000_000;

const refreshed: TokenResult = {
  accessToken: "new-access",
  expiresIn: 300,
  refreshToken: "new-refresh",
  idToken: undefined,
  refreshExpiresIn: 1800,
};

async function setup(expiresInMs: number, refresh: AccessTokenDeps["refresh"] = vi.fn()) {
  const { store, ttls } = memoryStore();
  const id = await createSession(
    store,
    {
      accessToken: "old-access",
      accessTokenExpiresAt: NOW + expiresInMs,
      refreshToken: "old-refresh",
      idToken: "id-token",
      createdAt: NOW - 60_000,
    },
    1800,
  );
  const deps: AccessTokenDeps = { store, refresh, now: () => NOW };
  return { id, store, ttls, deps, refresh };
}

describe("accessTokenFor", () => {
  it("returns the stored token while it is comfortably valid", async () => {
    const { id, deps, refresh } = await setup(REFRESH_MARGIN_MS + 60_000);

    expect(await accessTokenFor(id, deps)).toBe("old-access");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes a token about to expire and stores the new one", async () => {
    const refresh = vi.fn().mockResolvedValue(refreshed);
    const { id, store, deps } = await setup(REFRESH_MARGIN_MS - 1, refresh);

    expect(await accessTokenFor(id, deps)).toBe("new-access");
    expect(refresh).toHaveBeenCalledWith("old-refresh");
    const stored = await readSession(store, id);
    expect(stored?.refreshToken).toBe("new-refresh");
    expect(stored?.accessTokenExpiresAt).toBe(NOW + 300_000);
    // The provider sent no new ID token, so the old one is kept for sign-out.
    expect(stored?.idToken).toBe("id-token");
  });

  it("shares one refresh between parallel requests", async () => {
    let release: (tokens: TokenResult) => void = () => {};
    const refresh = vi.fn(() => new Promise<TokenResult>((resolve) => (release = resolve)));
    const { id, deps } = await setup(0, refresh);

    const calls = Promise.all([accessTokenFor(id, deps), accessTokenFor(id, deps), accessTokenFor(id, deps)]);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    release(refreshed);

    expect(await calls).toEqual(["new-access", "new-access", "new-access"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("ends the session when the provider refuses the refresh token", async () => {
    const refresh = vi.fn().mockRejectedValue(new SessionEndedError("invalid_grant"));
    const { id, store, deps } = await setup(0, refresh);

    expect(await accessTokenFor(id, deps)).toBeNull();
    expect(await readSession(store, id)).toBeNull();
  });

  it("keeps the session and reports an outage when the provider is down", async () => {
    const refresh = vi.fn().mockRejectedValue(new IdentityProviderUnavailableError("timeout"));
    const { id, store, deps } = await setup(0, refresh);

    await expect(accessTokenFor(id, deps)).rejects.toBeInstanceOf(IdentityProviderUnavailableError);
    expect(await readSession(store, id)).not.toBeNull();
  });

  it("treats an unexpected refresh failure as an outage, not a sign-out", async () => {
    const refresh = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const { id, deps } = await setup(0, refresh);

    await expect(accessTokenFor(id, deps)).rejects.toBeInstanceOf(IdentityProviderUnavailableError);
  });

  it("returns null for an unknown session", async () => {
    const { deps } = await setup(60_000);

    expect(await accessTokenFor("unknown", deps)).toBeNull();
  });
});
