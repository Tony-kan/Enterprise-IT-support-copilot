import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { isSignedOutError, redirectToSignIn } from "./sign-in";

describe("isSignedOutError", () => {
  it("is true only for a 401 from the server", () => {
    expect(isSignedOutError(new ApiError({ kind: "http", status: 401, message: "Sign in" }))).toBe(true);
    expect(isSignedOutError(new ApiError({ kind: "http", status: 403, message: "No" }))).toBe(false);
    expect(isSignedOutError(new ApiError({ kind: "network", message: "Down" }))).toBe(false);
    expect(isSignedOutError(new Error("401"))).toBe(false);
  });
});

describe("redirectToSignIn", () => {
  it("goes to sign-in and comes back to the current page", () => {
    const assign = vi.fn();

    redirectToSignIn({ pathname: "/tickets", search: "?view=open", assign });

    expect(assign).toHaveBeenCalledWith("/auth/login?returnTo=%2Ftickets%3Fview%3Dopen");
  });
});
