import { describe, expect, it } from "vitest";

import { ANALYTICS } from "./analytics";
import { DEFAULT_INCIDENT_ID, INCIDENTS, QUEUE } from "./incident";
import { DEFAULT_SCENARIO_ID, SCENARIOS } from "./scenarios";

/** Sample figures were adapted by hand; these keep them consistent with each other. */

describe("scenarios", () => {
  it("cannot step past the last step", () => {
    for (const scenario of SCENARIOS) {
      const last = scenario.steps.at(-1);
      expect(last?.options.some((option) => option.kind === "next")).toBe(false);
    }
  });

  it("has an outcome text for every outcome a scenario can reach", () => {
    for (const scenario of SCENARIOS) {
      const kinds = scenario.steps.flatMap((step) => step.options.map((option) => option.kind));
      if (kinds.includes("resolved")) expect(scenario.resolved).not.toBe("");
      expect(scenario.ticket.id).toMatch(/^(INC|REQ)-\d+$/);
    }
  });

  it("opens on a scenario that exists", () => {
    expect(SCENARIOS.some((scenario) => scenario.id === DEFAULT_SCENARIO_ID)).toBe(true);
  });

});


describe("incident workspace", () => {
  it("opens on an incident that is in the queue", () => {
    expect(INCIDENTS.some((incident) => incident.id === DEFAULT_INCIDENT_ID)).toBe(true);
    expect(QUEUE[0]?.id).toBe(DEFAULT_INCIDENT_ID);
  });

  it("links the incident to the other affected outlets' tickets", () => {
    for (const incident of INCIDENTS) {
      const others = incident.affected.map((site) => site.ticket).filter((id) => id !== incident.id);
      expect(others.toSorted()).toEqual(incident.linked.toSorted());
    }
  });
});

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
