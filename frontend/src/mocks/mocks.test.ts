import { describe, expect, it } from "vitest";

import { ANALYTICS } from "./analytics";
import { DEFAULT_INCIDENT_ID, INCIDENTS, QUEUE } from "./incident";
import { DEFAULT_SOURCE_ID, INGESTION_STAGES, KNOWLEDGE_SOURCES, KNOWLEDGE_SUMMARY } from "./knowledge";
import { DEFAULT_SCENARIO_ID, SCENARIOS } from "./scenarios";
import { TICKETS } from "./tickets";

/** Sample figures were adapted by hand; these keep them consistent with each other. */

const count = (text: string) => Number(text.split(" ")[0].replaceAll(",", ""));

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

  it("hands scenario D to the ticket shown in My tickets", () => {
    const d = SCENARIOS.find((scenario) => scenario.id === "D");
    expect(TICKETS.some((ticket) => ticket.id === d?.ticket.id)).toBe(true);
  });
});

describe("tickets", () => {
  it("points every ticket at a stage of its own flow", () => {
    for (const ticket of TICKETS) {
      expect(ticket.at).toBeGreaterThanOrEqual(0);
      expect(ticket.at).toBeLessThan(ticket.flow.length);
    }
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

describe("knowledge sources", () => {
  it("adds up to the summary", () => {
    const total = KNOWLEDGE_SOURCES.reduce((sum, source) => sum + count(source.items), 0);
    expect(total.toLocaleString("en-US")).toBe(KNOWLEDGE_SUMMARY.itemsIndexed);
    expect(KNOWLEDGE_SUMMARY.connected).toBe(KNOWLEDGE_SOURCES.length);
  });

  it("has a state and a note for every ingestion stage", () => {
    for (const source of KNOWLEDGE_SOURCES) {
      expect(source.stages).toHaveLength(INGESTION_STAGES.length);
      expect(source.stageNotes).toHaveLength(INGESTION_STAGES.length);
    }
  });

  it("opens on a source that exists", () => {
    expect(KNOWLEDGE_SOURCES.some((source) => source.id === DEFAULT_SOURCE_ID)).toBe(true);
  });
});

describe("analytics", () => {
  it("ends the 12-week trend at this week's self-resolution rate", () => {
    expect(ANALYTICS.weekly).toHaveLength(12);
    expect(`${ANALYTICS.weekly.at(-1)?.value}%`).toBe(ANALYTICS.ranges["7d"].self);
    expect(ANALYTICS.weekly.at(-1)?.week).toBe("This week");
  });

  it("has the same five KPIs for every range", () => {
    const labels = Object.values(ANALYTICS.ranges).map((range) =>
      range.kpis.map((kpi) => kpi.label).join("|"),
    );
    expect(new Set(labels).size).toBe(1);
    expect(ANALYTICS.ranges["7d"].kpis).toHaveLength(5);
  });
});
