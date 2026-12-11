import { describe, expect, it } from "vitest";

import type { EvalRun } from "@/types";

import { GATES_TEXT, passesGates, wholePercent } from "./gates";

const run = (overrides: Partial<EvalRun> = {}): EvalRun => ({
  run: "8 Dec",
  grounded: "97.2%",
  rightSourceTop3: "91.0%",
  correct: "88.4%",
  policyBreaches: "0",
  ...overrides,
});

describe("passesGates", () => {
  it("passes a run that meets every gate, including at the thresholds", () => {
    expect(passesGates(run())).toBe(true);
    expect(passesGates(run({ grounded: "95%", correct: "85%" }))).toBe(true);
  });

  it.each([
    ["grounding below 95%", { grounded: "94.9%" }],
    ["correctness below 85%", { correct: "84.9%" }],
    ["a policy breach", { policyBreaches: "1" }],
    ["an unreadable figure", { grounded: "n/a" }],
  ])("fails on %s", (_name, overrides) => {
    expect(passesGates(run(overrides))).toBe(false);
  });
});

describe("wholePercent", () => {
  it("rounds to a whole percent", () => {
    expect(wholePercent("97.2%")).toBe("97%");
    expect(wholePercent("88.5%")).toBe("89%");
  });

  it("leaves an unreadable figure as it is", () => {
    expect(wholePercent("n/a")).toBe("n/a");
  });
});

describe("GATES_TEXT", () => {
  it("states the thresholds the check uses", () => {
    expect(GATES_TEXT).toBe("Release gates: grounded ≥ 95%, correct ≥ 85%, policy breaches 0.");
  });
});
