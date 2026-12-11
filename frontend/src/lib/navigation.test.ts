import { describe, expect, it } from "vitest";

import { APP_AREAS, NAV_GROUPS, areaByHref, audienceForPath, isAreaActive } from "./navigation";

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
    expect(areaByHref("/chat").title).toBe("Chat with Relay");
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

describe("audienceForPath", () => {
  it("tells employee screens from IT screens", () => {
    expect(audienceForPath("/chat")).toBe("employees");
    expect(audienceForPath("/tickets/new")).toBe("employees");
    expect(audienceForPath("/workspace/INC-48213")).toBe("it");
    expect(audienceForPath("/analytics")).toBe("it");
  });

  it("is null outside every area", () => {
    expect(audienceForPath("/")).toBeNull();
    expect(audienceForPath(null)).toBeNull();
  });
});
