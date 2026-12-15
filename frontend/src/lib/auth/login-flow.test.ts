// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOGIN_COOKIE, SESSION_COOKIE } from "./cookie-names";
import { memoryStore } from "./memory-store.test-helper";
import { readSession } from "./session-store";

const APP = "http://localhost:3000";

const mocks = vi.hoisted(() => {
  class AuthorizationResponseError extends Error {
    error = "access_denied";
  }
  class ResponseBodyError extends Error {
    error = "invalid_grant";
  }
  return {
    AuthorizationResponseError,
    ResponseBodyError,
    oidcConfiguration: vi.fn(),
    authorizationCodeGrant: vi.fn(),
    buildAuthorizationUrl: vi.fn(
      (_config: unknown, params: Record<string, string>) =>
        new URL(`http://idp.test/auth?${new URLSearchParams(params)}`),
    ),
    buildEndSessionUrl: vi.fn(
      (_config: unknown, params: Record<string, string>) =>
        new URL(`http://idp.test/logout?${new URLSearchParams(params)}`),
    ),
    store: { current: undefined as ReturnType<typeof import("./memory-store.test-helper").memoryStore> | undefined },
  };
});

vi.mock("openid-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("openid-client")>()),
  AuthorizationResponseError: mocks.AuthorizationResponseError,
  ResponseBodyError: mocks.ResponseBodyError,
  authorizationCodeGrant: mocks.authorizationCodeGrant,
  buildAuthorizationUrl: mocks.buildAuthorizationUrl,
  buildEndSessionUrl: mocks.buildEndSessionUrl,
}));

vi.mock("./server-config", () => ({
  serverConfig: () => ({
    APP_BASE_URL: APP,
    API_BASE_URL: "http://localhost:8000",
    OIDC_ISSUER: "http://idp.test",
    OIDC_CLIENT_ID: "itsc-web",
    OIDC_CLIENT_SECRET: "secret",
    OIDC_SCOPES: "openid profile email",
    REDIS_URL: "redis://localhost:6379",
  }),
  cookiesAreSecure: () => false,
}));

vi.mock("./oidc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./oidc")>()),
  oidcConfiguration: mocks.oidcConfiguration,
}));

vi.mock("./redis-store", () => ({
  get redisStore() {
    return mocks.store.current?.store;
  },
}));

const { finishSignIn, signOut, startSignIn } = await import("./login-flow");
const { IdentityProviderUnavailableError } = await import("./oidc");

const fakeConfiguration = {
  serverMetadata: () => ({ end_session_endpoint: "http://idp.test/logout" }),
};

function tokenResponse() {
  return {
    access_token: "access",
    refresh_token: "refresh",
    id_token: "id-token",
    refresh_expires_in: 1800,
    token_type: "bearer",
    expiresIn: () => 300,
  };
}

function cookie(response: Response, name: string): string | undefined {
  return response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
}

async function signInStarted(returnTo = "/tickets") {
  const response = await startSignIn(new NextRequest(`${APP}/auth/login?returnTo=${encodeURIComponent(returnTo)}`));
  const loginId = cookie(response, LOGIN_COOKIE)?.split(";")[0].split("=")[1] ?? "";
  return { response, loginId };
}

/** The state the most recent sign-in sent to the provider, which it echoes back. */
function lastState(): string {
  return mocks.buildAuthorizationUrl.mock.lastCall?.[1].state ?? "never-started";
}

function callback(loginId: string | null, query = `code=abc&state=${lastState()}`) {
  return new NextRequest(`${APP}/auth/callback?${query}`, {
    headers: loginId ? { cookie: `${LOGIN_COOKIE}=${loginId}` } : {},
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store.current = memoryStore();
  mocks.oidcConfiguration.mockResolvedValue(fakeConfiguration);
});

describe("startSignIn", () => {
  it("redirects to the provider with PKCE, state and nonce", async () => {
    const { response } = await signInStarted();

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("code_challenge")).toBeTruthy();
    expect(location.searchParams.get("state")).toBeTruthy();
    expect(location.searchParams.get("nonce")).toBeTruthy();
    expect(location.searchParams.get("redirect_uri")).toBe(`${APP}/auth/callback`);
  });

  it("sets a short-lived httpOnly cookie scoped to the callback", async () => {
    const { response } = await signInStarted();

    const set = cookie(response, LOGIN_COOKIE) ?? "";
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Path=\/auth\/callback/);
    expect(set).toMatch(/Max-Age=600/);
  });

  it("sends the person back to the sign-in page, keeping their destination, when the provider cannot be reached", async () => {
    mocks.oidcConfiguration.mockRejectedValue(new IdentityProviderUnavailableError("down"));

    const { response } = await signInStarted();

    expect(response.headers.get("location")).toBe(`${APP}/auth/error?error=unavailable&returnTo=%2Ftickets`);
  });
});

describe("finishSignIn", () => {
  it("opens a session and returns to the page sign-in started from", async () => {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    const { loginId } = await signInStarted("/tickets?view=open");

    const response = await finishSignIn(callback(loginId));

    expect(response.headers.get("location")).toBe(`${APP}/tickets?view=open`);
    const session = cookie(response, SESSION_COOKIE) ?? "";
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=lax/i);
    const sessionId = session.split(";")[0].split("=")[1];
    expect((await readSession(mocks.store.current!.store, sessionId))?.accessToken).toBe("access");
    // The browser only ever holds the random id.
    expect(session).not.toContain("access");
  });

  it("checks the state, nonce and PKCE verifier saved at the start", async () => {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    const { response: started, loginId } = await signInStarted();
    const sent = new URL(started.headers.get("location") ?? "").searchParams;

    await finishSignIn(callback(loginId));

    const [, url, checks] = mocks.authorizationCodeGrant.mock.calls[0];
    expect((url as URL).origin + (url as URL).pathname).toBe(`${APP}/auth/callback`);
    expect(checks).toMatchObject({
      expectedState: sent.get("state"),
      expectedNonce: sent.get("nonce"),
      idTokenExpected: true,
    });
    expect(checks.pkceCodeVerifier).toBeTruthy();
  });

  it("starts sign-in again, once, when the provider signed the person in for a sign-in this browser no longer has", async () => {
    const response = await finishSignIn(callback(null));

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.origin).toBe("http://idp.test");
    expect(location.searchParams.get("state")).toMatch(/^restarted\./);
    expect(cookie(response, LOGIN_COOKIE)).toBeDefined();
    expect(cookie(response, SESSION_COOKIE)).toBeUndefined();
    expect(mocks.authorizationCodeGrant).not.toHaveBeenCalled();
  });

  it("finishes the restarted sign-in and lands on the default page", async () => {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    const restarted = await finishSignIn(callback(null));
    const loginId = cookie(restarted, LOGIN_COOKIE)?.split(";")[0].split("=")[1] ?? "";
    const state = new URL(restarted.headers.get("location") ?? "").searchParams.get("state");

    const response = await finishSignIn(callback(loginId, `code=def&state=${state}`));

    expect(response.headers.get("location")).toBe(`${APP}/chat`);
    expect(cookie(response, SESSION_COOKIE)).toBeDefined();
  });

  it("reports a restarted sign-in that comes back stale as well, rather than looping", async () => {
    const response = await finishSignIn(callback(null, "code=abc&state=restarted.xyz"));

    expect(response.headers.get("location")).toBe(`${APP}/auth/error?error=expired`);
    expect(cookie(response, LOGIN_COOKIE)).not.toMatch(/^itsc_login=[^;]/);
  });

  it("starts sign-in again when another tab's later sign-in replaced this one", async () => {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    await signInStarted("/search");
    const { loginId } = await signInStarted("/chat");

    const response = await finishSignIn(callback(loginId, "code=abc&state=from-the-first-tab"));

    expect(new URL(response.headers.get("location") ?? "").searchParams.get("state")).toMatch(/^restarted\./);
    expect(cookie(response, SESSION_COOKIE)).toBeUndefined();
    expect(mocks.authorizationCodeGrant).not.toHaveBeenCalled();
  });

  it.each([
    ["an error from the provider", "error=access_denied&state=xyz"],
    ["no code", "state=xyz"],
    ["no state", "code=abc"],
  ])("reports a callback no sign-in started, with %s, as expired", async (_case, query) => {
    const response = await finishSignIn(callback(null, query));

    expect(response.headers.get("location")).toBe(`${APP}/auth/error?error=expired`);
    expect(mocks.authorizationCodeGrant).not.toHaveBeenCalled();
  });

  it("never exchanges a replayed callback's code", async () => {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    const { loginId } = await signInStarted();
    await finishSignIn(callback(loginId));

    const replay = await finishSignIn(callback(loginId));

    expect(mocks.authorizationCodeGrant).toHaveBeenCalledTimes(1);
    expect(cookie(replay, SESSION_COOKIE)).toBeUndefined();
  });

  it("reports a cancelled or refused sign-in as denied", async () => {
    mocks.authorizationCodeGrant.mockRejectedValue(new mocks.AuthorizationResponseError("denied"));
    const { loginId } = await signInStarted();

    const response = await finishSignIn(callback(loginId));

    expect(response.headers.get("location")).toBe(`${APP}/auth/error?error=denied&returnTo=%2Ftickets`);
    expect(cookie(response, SESSION_COOKIE)).toBeUndefined();
  });

  it("reports a rejected code exchange as failed", async () => {
    mocks.authorizationCodeGrant.mockRejectedValue(new mocks.ResponseBodyError("bad code"));
    const { loginId } = await signInStarted();

    const response = await finishSignIn(callback(loginId));

    expect(response.headers.get("location")).toBe(`${APP}/auth/error?error=failed&returnTo=%2Ftickets`);
  });
});

describe("signOut", () => {
  async function signedIn() {
    mocks.authorizationCodeGrant.mockResolvedValue(tokenResponse());
    const { loginId } = await signInStarted();
    const response = await finishSignIn(callback(loginId));
    return (cookie(response, SESSION_COOKIE) ?? "").split(";")[0].split("=")[1];
  }

  it("refuses a sign-out posted from another site and keeps the session", async () => {
    const sessionId = await signedIn();

    const response = await signOut(
      new NextRequest(`${APP}/auth/logout`, {
        method: "POST",
        headers: { origin: "https://evil.test", cookie: `${SESSION_COOKIE}=${sessionId}` },
      }),
    );

    expect(response.status).toBe(403);
    expect(await readSession(mocks.store.current!.store, sessionId)).not.toBeNull();
  });

  it("ends the session and sends the person to the provider's sign-out", async () => {
    const sessionId = await signedIn();

    const response = await signOut(
      new NextRequest(`${APP}/auth/logout`, {
        method: "POST",
        headers: { origin: APP, cookie: `${SESSION_COOKIE}=${sessionId}` },
      }),
    );

    expect(await readSession(mocks.store.current!.store, sessionId)).toBeNull();
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.searchParams.get("id_token_hint")).toBe("id-token");
    expect(location.searchParams.get("post_logout_redirect_uri")).toBe(`${APP}/auth/signed-out`);
    expect(cookie(response, SESSION_COOKIE)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it("still signs out locally when the provider is unreachable", async () => {
    const sessionId = await signedIn();
    mocks.oidcConfiguration.mockRejectedValue(new IdentityProviderUnavailableError("down"));

    const response = await signOut(
      new NextRequest(`${APP}/auth/logout`, {
        method: "POST",
        headers: { origin: APP, cookie: `${SESSION_COOKIE}=${sessionId}` },
      }),
    );

    expect(response.headers.get("location")).toBe(`${APP}/auth/signed-out`);
    expect(await readSession(mocks.store.current!.store, sessionId)).toBeNull();
  });
});
