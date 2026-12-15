import { describe, expect, it } from "vitest";

import { APP_AREAS, NAV_GROUPS, areaByHref, areaForPath, areasFor, isAreaActive } from "./navigation";

describe("APP_AREAS", () => {
  it("has a unique route for every area", () => {
    const hrefs = APP_AREAS.map((area) => area.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("puts every area in a sidebar group", () => {
    const audiences = new Set(NAV_GROUPS.map((group) => group.audience));
    for (const area of APP_AREAS) expect(audiences.has(area.audience)).toBe(true);
  });

  it("finds an area by its route", () => {
    expect(areaByHref("/chat").title).toBe("Chat with Copilot");
  });

  it("fails loudly for an unregistered route", () => {
    expect(() => areaByHref("/nope")).toThrow("/nope");
  });
});

describe("isAreaActive", () => {
  it("matches the area and its sub-pages only", () => {
    expect(isAreaActive("/tickets", "/tickets")).toBe(true);
    expect(isAreaActive("/tickets/new", "/tickets")).toBe(true);
    expect(isAreaActive("/ticketsx", "/tickets")).toBe(false);
    expect(isAreaActive(null, "/tickets")).toBe(false);
  });
});

describe("areaForPath", () => {
  it("finds the area that owns a page, sub-pages included", () => {
    expect(areaForPath("/tickets/new")?.href).toBe("/tickets");
    expect(areaForPath("/workspace")?.href).toBe("/workspace");
  });

  it("is null outside every area", () => {
    expect(areaForPath("/")).toBeNull();
    expect(areaForPath(null)).toBeNull();
  });
});

describe("areasFor", () => {
  const titles = (roles: Parameters<typeof areasFor>[0]) => areasFor(roles).map((area) => area.href);

  it("gives an employee the employee areas only", () => {
    expect(titles(["employee"])).toEqual(["/chat", "/tickets", "/search"]);
  });

  it("adds the queue and workspace for a technician, but not knowledge or analytics", () => {
    expect(titles(["employee", "it_technician"])).toEqual(["/chat", "/tickets", "/search", "/queue", "/workspace"]);
  });

  it("gives an IT administrator the queue, workspace, knowledge, analytics and administration", () => {
    expect(titles(["it_administrator"])).toEqual([
      "/search",
      "/queue",
      "/workspace",
      "/knowledge",
      "/analytics",
      "/admin",
    ]);
  });

  it("gives an organization administrator administration", () => {
    expect(titles(["org_administrator"])).toEqual(["/search", "/admin"]);
  });

  it("gives someone with no role nothing", () => {
    expect(titles([])).toEqual([]);
  });
});
