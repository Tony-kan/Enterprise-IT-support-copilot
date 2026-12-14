import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { person, userQuery } from "./current-user.test-helper";

const useCurrentUser = vi.fn();
vi.mock("@/features/identity/use-current-user", () => ({ useCurrentUser: () => useCurrentUser() }));

const { SignedInPerson, personSubtitle } = await import("./signed-in-person");

describe("SignedInPerson", () => {
  beforeEach(() => useCurrentUser.mockReset());
  afterEach(cleanup);

  it("shows the signed-in person's name, most specific role and department", () => {
    useCurrentUser.mockReturnValue(userQuery.loaded(person(["employee", "it_technician"])));

    render(<SignedInPerson />);

    expect(screen.getByText("Kondwani Phiri")).toBeTruthy();
    expect(screen.getByText("IT technician · Information Technology")).toBeTruthy();
  });

  it("signs out with a POST form, not a link", () => {
    useCurrentUser.mockReturnValue(userQuery.loaded(person(["employee"])));

    render(<SignedInPerson />);

    const form = screen.getByRole("button", { name: "Sign out" }).closest("form");
    expect(form?.getAttribute("action")).toBe("/auth/logout");
    expect(form?.getAttribute("method")).toBe("post");
  });

  it("shows no one while the profile loads", () => {
    useCurrentUser.mockReturnValue(userQuery.pending());

    render(<SignedInPerson />);

    expect(screen.getByRole("status").textContent).toContain("Loading your profile");
    expect(screen.queryByText("Kondwani Phiri")).toBeNull();
  });

  it("does not pretend someone is signed in when the profile fails, but still offers sign-out", () => {
    useCurrentUser.mockReturnValue(userQuery.failed(new ApiError({ kind: "network", message: "Down" })));

    render(<SignedInPerson />);

    expect(screen.getByText("Profile unavailable")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });
});

describe("personSubtitle", () => {
  it("names a person with no role as such", () => {
    expect(personSubtitle([], "Procurement")).toBe("No Relay role · Procurement");
  });

  it("leaves out a missing department", () => {
    expect(personSubtitle(["org_administrator", "employee"], null)).toBe("Organization administrator");
  });
});
