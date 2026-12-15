import "server-only";

import * as client from "openid-client";
import { NextResponse, type NextRequest } from "next/server";

import { LOGIN_COOKIE, SESSION_COOKIE } from "./cookie-names";
import {
  IdentityProviderUnavailableError,
  callbackUrl,
  oidcConfiguration,
  signedOutUrl,
  tokenResult,
} from "./oidc";
import { redisStore } from "./redis-store";
import { DEFAULT_RETURN_TO, safeReturnTo, signInErrorHref } from "./return-to";
import { cookiesAreSecure, serverConfig } from "./server-config";
import {
  LOGIN_STATE_TTL_SECONDS,
  createSession,
  deleteSession,
  readSession,
  saveLoginState,
  sessionTtlSeconds,
  takeLoginState,
} from "./session-store";

/** Why sign-in failed, explained on /auth/error (sign-in-failures.ts). */
export type SignInFailure = "expired" | "denied" | "unavailable" | "failed";

function appUrl(path: string): URL {
  return new URL(path, serverConfig().APP_BASE_URL);
}

/** To the page that explains the failure, keeping where to return to when it is known. */
function failed(reason: SignInFailure, returnTo?: string): NextResponse {
  const response = NextResponse.redirect(appUrl(signInErrorHref({ error: reason, returnTo })), 303);
  response.cookies.delete({ name: LOGIN_COOKIE, path: "/auth/callback" });
  return response;
}

/**
 * Marks the state of a sign-in that was started again by the callback (see
 * `finishSignIn`), so a callback can start one only once and never loop.
 */
const RESTARTED_STATE_PREFIX = "restarted.";

/** GET /auth/login: start the authorization-code flow with PKCE. */
export function startSignIn(request: NextRequest): Promise<NextResponse> {
  return beginSignIn(safeReturnTo(request.nextUrl.searchParams.get("returnTo")));
}

async function beginSignIn(returnTo: string, { restarted = false } = {}): Promise<NextResponse> {
  let configuration: client.Configuration;
  try {
    configuration = await oidcConfiguration();
  } catch (error) {
    console.error("Sign-in could not start: identity provider unavailable", error);
    return failed("unavailable", returnTo);
  }
  const codeVerifier = client.randomPKCECodeVerifier();
  const state = `${restarted ? RESTARTED_STATE_PREFIX : ""}${client.randomState()}`;
  const nonce = client.randomNonce();
  const loginId = await saveLoginState(redisStore, { codeVerifier, state, nonce, returnTo });

  const authorizationUrl = client.buildAuthorizationUrl(configuration, {
    redirect_uri: callbackUrl().href,
    scope: serverConfig().OIDC_SCOPES,
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  const response = NextResponse.redirect(authorizationUrl, 303);
  response.cookies.set(LOGIN_COOKIE, loginId, {
    httpOnly: true,
    secure: cookiesAreSecure(serverConfig()),
    // Lax lets the cookie ride along on the provider's top-level redirect back.
    sameSite: "lax",
    path: "/auth/callback",
    maxAge: LOGIN_STATE_TTL_SECONDS,
  });
  return response;
}

/**
 * True when the provider signed the person in, but for a sign-in this browser
 * no longer has: one left open past its ten minutes, or replaced by a later
 * one (two tabs sent to sign-in at once share the one login cookie), or
 * already finished.
 */
function isStaleSuccess(request: NextRequest): boolean {
  const params = request.nextUrl.searchParams;
  const state = params.get("state");
  return params.has("code") && !!state && !state.startsWith(RESTARTED_STATE_PREFIX);
}

/** GET /auth/callback: finish sign-in and open a server-side session. */
export async function finishSignIn(request: NextRequest): Promise<NextResponse> {
  const loginId = request.cookies.get(LOGIN_COOKIE)?.value;
  // Single use: a replayed or second callback finds nothing.
  const pending = loginId ? await takeLoginState(redisStore, loginId) : null;
  // A different state means the cookie now belongs to a later sign-in, started
  // in another tab, and this one was replaced.
  const login = pending?.state === request.nextUrl.searchParams.get("state") ? pending : null;
  if (!login) {
    // The code is discarded; it belongs to no sign-in this browser still has.
    // Starting a new one is safe: whoever completes it signs in as themselves.
    // The provider now has a session, so it usually comes straight back
    // without asking again. A restarted sign-in that also fails is reported.
    if (isStaleSuccess(request)) return beginSignIn(DEFAULT_RETURN_TO, { restarted: true });
    return failed("expired");
  }

  let configuration: client.Configuration;
  try {
    configuration = await oidcConfiguration();
  } catch (error) {
    console.error("Sign-in could not finish: identity provider unavailable", error);
    return failed("unavailable", login.returnTo);
  }

  // Rebuilt on APP_BASE_URL so it matches the registered redirect URI even
  // behind a proxy that changes the host this server sees.
  const currentUrl = callbackUrl();
  currentUrl.search = request.nextUrl.search;
  let tokens;
  try {
    tokens = tokenResult(
      await client.authorizationCodeGrant(configuration, currentUrl, {
        pkceCodeVerifier: login.codeVerifier,
        expectedState: login.state,
        expectedNonce: login.nonce,
        idTokenExpected: true,
      }),
    );
  } catch (error) {
    if (error instanceof client.AuthorizationResponseError) {
      // The person cancelled, or the provider refused them.
      console.info("Sign-in refused by the identity provider:", error.error);
      return failed("denied", login.returnTo);
    }
    if (error instanceof client.ResponseBodyError) {
      console.warn("Sign-in code exchange rejected:", error.error);
      return failed("failed", login.returnTo);
    }
    console.error("Sign-in failed", error);
    return failed(
      error instanceof IdentityProviderUnavailableError ? "unavailable" : "failed",
      login.returnTo,
    );
  }

  const ttl = sessionTtlSeconds(tokens);
  const now = Date.now();
  const sessionId = await createSession(
    redisStore,
    {
      accessToken: tokens.accessToken,
      accessTokenExpiresAt: now + (tokens.expiresIn ?? 300) * 1000,
      refreshToken: tokens.refreshToken,
      idToken: tokens.idToken,
      createdAt: now,
    },
    ttl,
  );
  const response = NextResponse.redirect(appUrl(login.returnTo), 303);
  response.cookies.delete({ name: LOGIN_COOKIE, path: "/auth/callback" });
  // No maxAge: the cookie ends with the browser session, and the server-side
  // entry expires on its own after `ttl`.
  response.cookies.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: cookiesAreSecure(serverConfig()),
    sameSite: "lax",
    path: "/",
  });
  return response;
}

/** POST /auth/logout: end the local session, then the provider's. */
export async function signOut(request: NextRequest): Promise<NextResponse> {
  if (request.headers.get("origin") !== new URL(serverConfig().APP_BASE_URL).origin) {
    // A page on another site cannot sign the user out.
    return new NextResponse(null, { status: 403 });
  }
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value;
  const session = sessionId ? await readSession(redisStore, sessionId) : null;
  if (sessionId) await deleteSession(redisStore, sessionId);

  let destination = signedOutUrl();
  try {
    const configuration = await oidcConfiguration();
    if (configuration.serverMetadata().end_session_endpoint) {
      destination = client.buildEndSessionUrl(configuration, {
        post_logout_redirect_uri: signedOutUrl().href,
        ...(session?.idToken ? { id_token_hint: session.idToken } : {}),
      });
    }
  } catch (error) {
    // Copilot's session is gone either way; the provider's ends when it expires.
    console.warn("Signed out locally; the identity provider could not be reached", error);
  }
  const response = NextResponse.redirect(destination, 303);
  response.cookies.delete({ name: SESSION_COOKIE, path: "/" });
  return response;
}
