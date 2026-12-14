import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SIGN_IN_FAILURES } from "@/lib/auth/sign-in-failures";

const search = { current: new URLSearchParams() };
vi.mock("next/navigation", () => ({ useSearchParams: () => search.current }));

const { ContinueToSignIn } = await import("./continue-to-sign-in");

function renderWith(query: string) {
  search.current = new URLSearchParams(query);
  render(<ContinueToSignIn />);
  return screen.getByRole("link", { name: /Continue with your work account|Taking you to sign in/ });
}

describe("ContinueToSignIn", () => {
  afterEach(cleanup);

  it("leads to the identity provider, coming back to where the person was going", () => {
    expect(renderWith("returnTo=%2Ftickets%3Fview%3Dopen").getAttribute("href")).toBe(
      "/auth/login?returnTo=%2Ftickets%3Fview%3Dopen",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("will not return to another site", () => {
    expect(renderWith("returnTo=https%3A%2F%2Fevil.test").getAttribute("href")).toBe(
      "/auth/login?returnTo=%2Fchat",
    );
  });

  it("explains why the last attempt failed", () => {
    renderWith("error=unavailable");

    expect(screen.getByRole("alert").textContent).toBe(SIGN_IN_FAILURES.unavailable);
  });

  it("shows the general message for an error it does not know", () => {
    renderWith("error=%3Cb%3Ehi%3C%2Fb%3E");

    expect(screen.getByRole("alert").textContent).toBe(SIGN_IN_FAILURES.failed);
  });

  it("shows that it is leaving once clicked", () => {
    const link = renderWith("");

    fireEvent.click(link);

    expect(screen.getByRole("link", { name: "Taking you to sign in…" }).getAttribute("aria-disabled")).toBe("true");
  });
});
