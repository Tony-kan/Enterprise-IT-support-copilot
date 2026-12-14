// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { forwardToBackend, type ProxyDeps } from "./backend-proxy";
import { SESSION_COOKIE } from "./cookie-names";
import { IdentityProviderUnavailableError } from "./oidc";

const APP = "http://localhost:3000";
const API = "http://api.internal:8000";

function deps(overrides: Partial<ProxyDeps> = {}): ProxyDeps & { fetch: ReturnType<typeof vi.fn> } {
  const fetchMock = vi.fn(async () =>
    Response.json({ ok: true }, { headers: { "set-cookie": "upstream=1", "x-internal": "secret" } }),
  );
  return {
    apiBaseUrl: API,
    appBaseUrl: APP,
    accessTokenFor: vi.fn(async () => "access-token"),
    fetch: fetchMock,
    ...overrides,
  } as ProxyDeps & { fetch: ReturnType<typeof vi.fn> };
}

function request(path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  return new NextRequest(`${APP}${path}`, init);
}

function forwarded(fetchMock: ReturnType<typeof vi.fn>): { url: URL; init: RequestInit } {
  const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
  return { url, init };
}

describe("forwardToBackend", () => {
  it("forwards to the same path on the backend with the session's token", async () => {
    const d = deps();
    const req = request("/api/v1/identity/me?x=1", {
      headers: { cookie: `${SESSION_COOKIE}=session-id; other=1`, accept: "application/json" },
    });

    const response = await forwardToBackend(req, ["identity", "me"], d);

    expect(response.status).toBe(200);
    expect(d.accessTokenFor).toHaveBeenCalledWith("session-id");
    const { url, init } = forwarded(d.fetch);
    expect(url.href).toBe(`${API}/api/v1/identity/me?x=1`);
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer access-token");
    expect(headers.get("accept")).toBe("application/json");
    // The browser's cookies never leave this server.
    expect(headers.get("cookie")).toBeNull();
    expect(init.redirect).toBe("manual");
  });

  it("passes back only the response headers the browser needs", async () => {
    const response = await forwardToBackend(request("/api/v1/identity/me"), ["identity", "me"], deps());

    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-internal")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("sends no token without a session, leaving the backend to answer 401", async () => {
    const d = deps();

    await forwardToBackend(request("/api/v1/identity/me"), ["identity", "me"], d);

    expect(d.accessTokenFor).not.toHaveBeenCalled();
    expect(new Headers(forwarded(d.fetch).init.headers).get("authorization")).toBeNull();
  });

  it("sends no token when the session has ended", async () => {
    const d = deps({ accessTokenFor: vi.fn(async () => null) });
    const req = request("/api/v1/identity/me", { headers: { cookie: `${SESSION_COOKIE}=gone` } });

    await forwardToBackend(req, ["identity", "me"], d);

    expect(new Headers(forwarded(d.fetch).init.headers).get("authorization")).toBeNull();
  });

  it.each([
    ["..", ["identity", "..", "..", "health"]],
    [".", ["."]],
    ["empty", ["identity", ""]],
    ["no path", []],
  ])("refuses a %s segment without calling the backend", async (_, segments) => {
    const d = deps();

    const response = await forwardToBackend(request("/api/v1/x"), segments, d);

    expect(response.status).toBe(404);
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("keeps encoded slashes and host-like segments on the backend's origin", async () => {
    const d = deps();

    await forwardToBackend(request("/api/v1/x"), ["//evil.test", "a/b"], d);

    const { url } = forwarded(d.fetch);
    expect(url.origin).toBe(API);
    expect(url.pathname).toBe("/api/v1/%2F%2Fevil.test/a%2Fb");
  });

  it("refuses a state-changing request from another site", async () => {
    const d = deps();
    const req = request("/api/v1/tickets", {
      method: "POST",
      headers: { origin: "https://evil.test", cookie: `${SESSION_COOKIE}=session-id` },
      body: "{}",
    });

    const response = await forwardToBackend(req, ["tickets"], d);

    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("cross_site_request");
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("refuses a state-changing request with no origin at all", async () => {
    const d = deps();

    const response = await forwardToBackend(request("/api/v1/tickets", { method: "POST", body: "{}" }), ["tickets"], d);

    expect(response.status).toBe(403);
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("forwards a same-origin POST with its body", async () => {
    const d = deps();
    const req = request("/api/v1/tickets", {
      method: "POST",
      headers: { origin: APP, "content-type": "application/json" },
      body: '{"title":"VPN"}',
    });

    await forwardToBackend(req, ["tickets"], d);

    const { init } = forwarded(d.fetch);
    expect(init.method).toBe("POST");
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"title":"VPN"}');
  });

  it("answers 503 when the provider is down during a refresh, not 401", async () => {
    const d = deps({
      accessTokenFor: vi.fn(async () => {
        throw new IdentityProviderUnavailableError("down");
      }),
    });
    const req = request("/api/v1/identity/me", { headers: { cookie: `${SESSION_COOKIE}=session-id` } });

    const response = await forwardToBackend(req, ["identity", "me"], d);

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    expect((await response.json()).code).toBe("identity_provider_unavailable");
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("answers 503 when the session store is down", async () => {
    const d = deps({
      accessTokenFor: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    });
    const req = request("/api/v1/identity/me", { headers: { cookie: `${SESSION_COOKIE}=session-id` } });

    const response = await forwardToBackend(req, ["identity", "me"], d);

    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe("session_unavailable");
  });

  it("answers 502 problem+json when the backend is unreachable", async () => {
    const d = deps({ fetch: vi.fn(async () => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch });

    const response = await forwardToBackend(request("/api/v1/health"), ["health"], d);

    expect(response.status).toBe(502);
    expect((await response.json()).code).toBe("backend_unreachable");
  });
});
