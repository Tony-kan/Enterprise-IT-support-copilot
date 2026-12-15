import { describe, expect, it } from "vitest";

import { ANALYTICS } from "./analytics";

/** Sample figures were adapted by hand; these keep them consistent with each other. */

describe("analytics", () => {
  it("ends the 12-week trend at this week's self-resolution rate", () => {
    expect(ANALYTICS.weekly).toHaveLength(12);
    expect(`${ANALYTICS.weekly.at(-1)?.value}%`).toBe(ANALYTICS.ranges["7d"].self);
    expect(ANALYTICS.weekly.at(-1)?.week).toBe("This week");
  });

  it("has the same four KPIs for every range", () => {
    const labels = Object.values(ANALYTICS.ranges).map((range) =>
      range.kpis.map((kpi) => kpi.label).join("|"),
    );
    expect(new Set(labels).size).toBe(1);
    expect(ANALYTICS.ranges["7d"].kpis).toHaveLength(4);
  });
});
