// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { SESSION_COOKIE } from "@/lib/auth/cookie-names";

import { config, proxy } from "./proxy";

describe("proxy", () => {
  it("sends a visitor without a session to Copilot's sign-in page, remembering the page", () => {
    const response = proxy(new NextRequest("http://localhost:3000/tickets?view=open"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/sign-in?returnTo=%2Ftickets%3Fview%3Dopen",
    );
  });

  it("lets a request with a session cookie through", () => {
    const request = new NextRequest("http://localhost:3000/tickets", {
      headers: { cookie: `${SESSION_COOKIE}=abc` },
    });

    expect(proxy(request).headers.get("location")).toBeNull();
  });

  it("does not run on the sign-in page and routes, the API proxy or static files", () => {
    const pattern = new RegExp(`^${config.matcher[0]}$`.replace("/(", "/(?:"));
    expect(pattern.test("/tickets")).toBe(true);
    expect(pattern.test("/auth/login")).toBe(false);
    expect(pattern.test("/sign-in")).toBe(false);
    expect(pattern.test("/sign-in-elsewhere")).toBe(true);
    expect(pattern.test("/api/v1/identity/me")).toBe(false);
    expect(pattern.test("/_next/static/chunk.js")).toBe(false);
    expect(pattern.test("/favicon.ico")).toBe(false);
  });
});
