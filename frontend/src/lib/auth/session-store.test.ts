// @vitest-environment node
import { describe, expect, it } from "vitest";

import { memoryStore } from "./memory-store.test-helper";
import {
  MAX_SESSION_SECONDS,
  createSession,
  deleteSession,
  readSession,
  saveLoginState,
  sessionTtlSeconds,
  takeLoginState,
} from "./session-store";

const session = {
  accessToken: "access",
  accessTokenExpiresAt: 1_000,
  refreshToken: "refresh",
  idToken: "id",
  createdAt: 0,
};

describe("sessions", () => {
  it("stores a session under a hash of its id, never the id itself", async () => {
    const { store, values } = memoryStore();

    const id = await createSession(store, session, 1800);

    expect(id.length).toBeGreaterThanOrEqual(43); // 32 random bytes
    expect([...values.keys()].some((key) => key.includes(id))).toBe(false);
    expect(await readSession(store, id)).toEqual(session);
  });

  it("finds nothing for an unknown id or after deletion", async () => {
    const { store } = memoryStore();
    const id = await createSession(store, session, 1800);

    expect(await readSession(store, "not-a-session")).toBeNull();
    await deleteSession(store, id);
    expect(await readSession(store, id)).toBeNull();
  });

  it("treats a malformed entry as no session", async () => {
    const { store, values } = memoryStore();
    const id = await createSession(store, session, 1800);
    const [key] = values.keys();
    values.set(key, '{"accessToken": 42}');

    expect(await readSession(store, id)).toBeNull();
  });
});

describe("login state", () => {
  it("can be taken once only", async () => {
    const { store } = memoryStore();
    const login = { codeVerifier: "v", state: "s", nonce: "n", returnTo: "/tickets" };
    const id = await saveLoginState(store, login);

    expect(await takeLoginState(store, id)).toEqual(login);
    expect(await takeLoginState(store, id)).toBeNull();
  });
});

describe("sessionTtlSeconds", () => {
  it("lasts as long as the refresh token when the provider says how long", () => {
    expect(sessionTtlSeconds({ expiresIn: 300, refreshToken: "r", refreshExpiresIn: 1800 })).toBe(1800);
  });

  it("falls back to the cap when the refresh lifetime is not stated", () => {
    expect(sessionTtlSeconds({ expiresIn: 300, refreshToken: "r", refreshExpiresIn: undefined })).toBe(
      MAX_SESSION_SECONDS,
    );
  });

  it("lasts only as long as the access token without a refresh token", () => {
    expect(sessionTtlSeconds({ expiresIn: 300, refreshToken: undefined, refreshExpiresIn: 1800 })).toBe(300);
  });

  it("never exceeds the cap", () => {
    expect(sessionTtlSeconds({ expiresIn: 300, refreshToken: "r", refreshExpiresIn: 10 ** 9 })).toBe(
      MAX_SESSION_SECONDS,
    );
  });
});
