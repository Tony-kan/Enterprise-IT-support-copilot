import { describe, expect, it } from "vitest";

import type { EvalRun } from "@/types";

import { passesGates } from "./gates";

const run = (overrides: Partial<EvalRun> = {}): EvalRun => ({
  run: "8 Dec",
  grounded: "97.2%",
  rightSourceTop3: "91.0%",
  correct: "88.4%",
  policyBreaches: "0",
  riskyBlocked: "3",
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
