import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { SidebarProvider } from "@/components/ui/sidebar";
import type { Role } from "@/lib/roles";

import { SidebarNavMenu } from "./sidebar-nav";

beforeAll(() => {
  // jsdom has no matchMedia; the sidebar asks it whether the screen is narrow.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

function links(roles: Role[]) {
  render(
    <SidebarProvider>
      <SidebarNavMenu pathname="/chat" roles={roles} />
    </SidebarProvider>,
  );
  return screen.queryAllByRole("link").map((link) => link.getAttribute("href"));
}

describe("SidebarNavMenu", () => {
  afterEach(cleanup);

  it("shows an employee the employee areas and no IT group", () => {
    expect(links(["employee"])).toEqual(["/chat", "/tickets", "/search"]);
    expect(screen.queryByText("For IT")).toBeNull();
  });

  it("shows a technician the queue and workspace but not knowledge, analytics or administration", () => {
    expect(links(["employee", "it_technician"])).toEqual(["/chat", "/tickets", "/search", "/queue", "/workspace"]);
  });

  it("shows someone with no role no areas at all", () => {
    expect(links([])).toEqual([]);
  });

  it("marks the current page", () => {
    links(["employee"]);

    expect(screen.getByRole("link", { name: "Chat with Copilot" }).getAttribute("aria-current")).toBe("page");
  });
});
