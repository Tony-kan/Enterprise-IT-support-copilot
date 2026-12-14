import { describe, expect, it } from "vitest";

import { INCIDENTS } from "@/mocks/incident";
import type { Incident } from "@/types";

import { actionsInFlight, defaultAccepted, handoverText } from "./handover";

const incident = INCIDENTS[0] as Incident;

describe("handover", () => {
  it("starts with Copilot's default suggestion accepted", () => {
    expect(defaultAccepted(incident.actions)).toEqual({ a1: true, a2: false, a3: false, a4: false });
  });

  it("puts exactly the accepted actions in flight, in suggested order", () => {
    const inFlight = actionsInFlight(incident.actions, { a3: true, a1: true, a2: false });
    expect(inFlight.map((action) => action.id)).toEqual(["a1", "a3"]);
  });

  it("has nothing in flight when nothing is accepted", () => {
    expect(actionsInFlight(incident.actions, {})).toEqual([]);
  });

  it("writes the accepted actions into the plain-text handover", () => {
    const text = handoverText(incident, { a2: true });
    expect(text).toContain("For: Store Systems L3, night shift");
    expect(text).toContain("In progress\n- Pause 4.12.0 for the other 7 outlets");
    expect(text).not.toContain("Roll back the 4 PIN pads");
    expect(text).toContain("Still open\nVendor hasn’t confirmed the fault yet (VEND-PP-412).");
  });

  it("says nothing yet when nothing is accepted", () => {
    expect(handoverText(incident, {})).toContain("In progress\n- Nothing yet");
  });
});
