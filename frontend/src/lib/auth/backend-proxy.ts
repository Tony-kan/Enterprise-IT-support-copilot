import "server-only";

import type { NextRequest } from "next/server";

import { accessTokenFor } from "./access-token";
import { SESSION_COOKIE } from "./cookie-names";
import { IdentityProviderUnavailableError } from "./oidc";
import { problemResponse } from "./problem";
import { serverConfig } from "./server-config";

export type ProxyDeps = {
  apiBaseUrl: string;
  appBaseUrl: string;
  accessTokenFor: (sessionId: string) => Promise<string | null>;
  fetch: typeof fetch;
};

function defaultDeps(): ProxyDeps {
  const config = serverConfig();
  return {
    apiBaseUrl: config.API_BASE_URL,
    appBaseUrl: config.APP_BASE_URL,
    accessTokenFor: (id) => accessTokenFor(id),
    fetch,
  };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/** The only request headers the API needs. Cookies never leave this server. */
const FORWARDED_REQUEST_HEADERS = ["accept", "accept-language", "content-type"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "www-authenticate", "retry-after"];
const API_PREFIX = "/api/v1/";

/**
 * Forward a browser request to the FastAPI backend with the session's access
 * token (backend-for-frontend, docs/adr/0011). The backend makes every
 * authorization decision; this only attaches the token, or none when there is
 * no session, and lets the backend answer 401.
 */
export async function forwardToBackend(
  request: NextRequest,
  segments: string[],
  deps: ProxyDeps = defaultDeps(),
): Promise<Response> {
  // "." and ".." would let the path climb out of /api/v1 on the backend.
  if (segments.length === 0 || segments.some((s) => s === "" || s === "." || s === "..")) {
    return problemResponse(404, "not_found", "There is nothing at this address.");
  }
  const upstream = new URL(
    `${API_PREFIX}${segments.map(encodeURIComponent).join("/")}${request.nextUrl.search}`,
    deps.apiBaseUrl,
  );
  if (upstream.origin !== new URL(deps.apiBaseUrl).origin || !upstream.pathname.startsWith(API_PREFIX)) {
    return problemResponse(404, "not_found", "There is nothing at this address.");
  }

  // The session cookie is SameSite=Lax; checking the origin as well stops a
  // page on another site from making changes in the user's name.
  if (!SAFE_METHODS.has(request.method)) {
    const origin = request.headers.get("origin");
    if (origin !== new URL(deps.appBaseUrl).origin) {
      return problemResponse(403, "cross_site_request", "This request must come from IT Support Copilot itself.");
    }
  }

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const sessionId = request.cookies.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    let token: string | null;
    try {
      token = await deps.accessTokenFor(sessionId);
    } catch (error) {
      if (error instanceof IdentityProviderUnavailableError) {
        console.warn("Token refresh failed: identity provider unavailable", error.cause);
        return problemResponse(
          503,
          "identity_provider_unavailable",
          "Sign-in cannot be checked right now. Try again shortly.",
        );
      }
      console.error("Session store unavailable", error);
      return problemResponse(503, "session_unavailable", "IT Support Copilot cannot check your session right now. Try again shortly.");
    }
    if (token) headers.set("authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await deps.fetch(upstream, {
      method: request.method,
      headers,
      body: SAFE_METHODS.has(request.method) ? undefined : await request.arrayBuffer(),
      // A redirect would carry the token to wherever it points.
      redirect: "manual",
      cache: "no-store",
    });
  } catch (error) {
    console.error("Backend unreachable", error);
    return problemResponse(502, "backend_unreachable", "The IT Support Copilot server could not be reached.");
  }

  const responseHeaders = new Headers({ "cache-control": "no-store" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = response.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}
