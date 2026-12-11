import { describe, expect, it } from "vitest";

import { APP_AREAS, areaByHref } from "./navigation";

describe("APP_AREAS", () => {
  it("has a unique route for every area", () => {
    const hrefs = APP_AREAS.map((area) => area.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("finds an area by its route", () => {
    expect(areaByHref("/chat").title).toBe("Support chat");
  });

  it("fails loudly for an unregistered route", () => {
    expect(() => areaByHref("/nope")).toThrow("/nope");
  });
});
