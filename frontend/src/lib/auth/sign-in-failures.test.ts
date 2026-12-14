import { describe, expect, it } from "vitest";

import { SIGN_IN_FAILURES, signInFailureText } from "./sign-in-failures";

describe("signInFailureText", () => {
  it("explains each reason the sign-in routes send", () => {
    expect(signInFailureText("unavailable")).toBe(SIGN_IN_FAILURES.unavailable);
    expect(signInFailureText("expired")).toBe(SIGN_IN_FAILURES.expired);
  });

  it("falls back to the general message for anything else", () => {
    expect(signInFailureText(null)).toBe(SIGN_IN_FAILURES.failed);
    expect(signInFailureText("toString")).toBe(SIGN_IN_FAILURES.failed);
    expect(signInFailureText("<script>")).toBe(SIGN_IN_FAILURES.failed);
  });
});
