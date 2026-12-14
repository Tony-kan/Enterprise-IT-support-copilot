import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { person, userQuery } from "./current-user.test-helper";

const useCurrentUser = vi.fn();
vi.mock("@/features/identity/use-current-user", () => ({ useCurrentUser: () => useCurrentUser() }));

const { AreaGate } = await import("./area-gate");

function renderGate(areaHref = "/knowledge") {
  return render(
    <AreaGate areaHref={areaHref}>
      <p>Protected content</p>
    </AreaGate>,
  );
}

describe("AreaGate", () => {
  beforeEach(() => useCurrentUser.mockReset());
  afterEach(cleanup);

  it("shows a loading state, not the page, while the profile loads", () => {
    useCurrentUser.mockReturnValue(userQuery.pending());

    renderGate();

    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("shows the page to someone whose role includes the area", () => {
    useCurrentUser.mockReturnValue(userQuery.loaded(person(["it_administrator"])));

    renderGate("/knowledge");

    expect(screen.getByText("Protected content")).toBeTruthy();
  });

  it("refuses a technician the knowledge area and offers one they can use", () => {
    useCurrentUser.mockReturnValue(userQuery.loaded(person(["employee", "it_technician"])));

    renderGate("/knowledge");

    expect(screen.getByRole("heading", { name: "You don’t have access to Knowledge library" })).toBeTruthy();
    expect(screen.queryByText("Protected content")).toBeNull();
    expect(screen.getByRole("link", { name: "Go to Chat with Copilot" }).getAttribute("href")).toBe("/chat");
  });

  it("gives a department without a role nothing", () => {
    // Being in IT is an attribute, not a role.
    useCurrentUser.mockReturnValue(userQuery.loaded(person([])));

    renderGate("/workspace");

    expect(screen.getByRole("heading", { name: "Your account doesn’t have access to IT Support Copilot yet" })).toBeTruthy();
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("reports a failed profile load with a retry, never as no access", () => {
    const query = userQuery.failed(
      new ApiError({ kind: "http", status: 503, code: "identity_provider_unavailable", message: "Sign-in cannot be checked right now." }),
    );
    useCurrentUser.mockReturnValue(query);

    renderGate();

    expect(screen.getByRole("alert").textContent).toContain("We couldn’t load your profile");
    expect(screen.queryByText(/don’t have access/)).toBeNull();
    expect(screen.queryByText("Protected content")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(query.refetch).toHaveBeenCalled();
  });

  it("says it is taking an expired session to sign in", () => {
    useCurrentUser.mockReturnValue(
      userQuery.failed(new ApiError({ kind: "http", status: 401, code: "unauthenticated", message: "Sign in to continue." })),
    );

    renderGate();

    expect(screen.getByRole("status").textContent).toContain("Taking you to sign in");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
