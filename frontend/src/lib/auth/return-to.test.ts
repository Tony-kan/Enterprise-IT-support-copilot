import { describe, expect, it } from "vitest";

import { DEFAULT_RETURN_TO, safeReturnTo, signInHref, signInPageHref } from "./return-to";

describe("safeReturnTo", () => {
  it("keeps a same-site path with its query and hash", () => {
    expect(safeReturnTo("/tickets?view=open#latest")).toBe("/tickets?view=open#latest");
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["absolute URL", "https://evil.test/phish"],
    ["protocol-relative", "//evil.test/phish"],
    ["backslash trick", "/\\evil.test"],
    ["tab trick", "/\t/evil.test"],
    ["javascript URL", "javascript:alert(1)"],
    ["back into sign-in", "/auth/login?returnTo=/auth/login"],
    ["the sign-in page", "/sign-in?error=denied"],
  ])("replaces a %s value with the default", (_, value) => {
    expect(safeReturnTo(value)).toBe(DEFAULT_RETURN_TO);
  });
});

describe("signInHref", () => {
  it("encodes the path to come back to", () => {
    expect(signInHref("/tickets?view=open")).toBe("/auth/login?returnTo=%2Ftickets%3Fview%3Dopen");
  });
});

describe("signInPageHref", () => {
  it("is the bare page when there is nothing to explain or return to", () => {
    expect(signInPageHref()).toBe("/sign-in");
    expect(signInPageHref({ returnTo: DEFAULT_RETURN_TO })).toBe("/sign-in");
  });

  it("carries the failure and the destination", () => {
    expect(signInPageHref({ error: "denied", returnTo: "/tickets?view=open" })).toBe(
      "/sign-in?error=denied&returnTo=%2Ftickets%3Fview%3Dopen",
    );
  });
});
