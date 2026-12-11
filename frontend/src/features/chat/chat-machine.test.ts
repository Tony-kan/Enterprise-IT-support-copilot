import { describe, expect, it } from "vitest";

import { SCENARIOS } from "@/mocks/scenarios";
import type { Scenario, ScenarioId, StepOption } from "@/types";

import { answerPhrase, type ChatState, chatStatus, choose, priorityCode, startChat } from "./chat-machine";

function scenario(id: ScenarioId): Scenario {
  const found = SCENARIOS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`No scenario ${id}`);
  return found;
}

function option(state: ChatState, s: Scenario, kind: StepOption["kind"]): StepOption {
  const found = s.steps[state.step]?.options.find((candidate) => candidate.kind === kind);
  if (!found) throw new Error(`Step ${state.step + 1} of ${s.id} has no ${kind} option`);
  return found;
}

/** Answer "next" until the last step. */
function walkToLastStep(s: Scenario): ChatState {
  let state = startChat(s.id);
  while (state.step < s.steps.length - 1) state = choose(state, s, option(state, s, "next"));
  return state;
}

describe("choose", () => {
  const d = scenario("D");

  it("moves to the next step and records the answer", () => {
    const state = choose(startChat("D"), d, option(startChat("D"), d, "next"));
    expect(state.step).toBe(1);
    expect(state.outcome).toBeNull();
    expect(state.done).toEqual([
      { n: 1, title: "Check the reader cable", result: "done, still not working" },
    ]);
  });

  it("resolves from any step", () => {
    const start = startChat("D");
    const state = choose(start, d, option(start, d, "resolved"));
    expect(state.outcome).toBe("resolved");
    expect(state.done).toHaveLength(1);
  });

  it("hands off to a ticket after the last step", () => {
    const last = walkToLastStep(d);
    expect(last.step).toBe(3);
    const state = choose(last, d, option(last, d, "ticket"));
    expect(state.outcome).toBe("ticket");
    expect(state.done).toHaveLength(4);
  });

  it("ignores answers once there is an outcome", () => {
    const start = startChat("D");
    const resolved = choose(start, d, option(start, d, "resolved"));
    expect(choose(resolved, d, option(start, d, "next"))).toBe(resolved);
  });

  it("ignores answers meant for another scenario", () => {
    const start = startChat("A");
    expect(choose(start, d, option(startChat("D"), d, "next"))).toBe(start);
  });

  it("hands off rather than stalling on a next past the last step", () => {
    const last = walkToLastStep(d);
    const state = choose(last, d, { label: "Next", kind: "next" });
    expect(state.outcome).toBe("ticket");
  });

  it("does not change the state it is given", () => {
    const start = startChat("D");
    choose(start, d, option(start, d, "next"));
    expect(start).toEqual(startChat("D"));
  });
});

describe("every scenario", () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))(
    "%s reaches each outcome its options allow",
    (_id, s) => {
      const reachable = new Set<string>();
      // Depth-first over every path through the scenario's options.
      const visit = (state: ChatState) => {
        if (state.outcome !== null) {
          reachable.add(state.outcome);
          return;
        }
        for (const candidate of s.steps[state.step]?.options ?? []) visit(choose(state, s, candidate));
      };
      visit(startChat(s.id));
      const offered = new Set(
        s.steps.flatMap((step) =>
          step.options.filter((o) => o.kind !== "next").map((o) => o.kind as string),
        ),
      );
      expect(reachable).toEqual(offered);
    },
  );
});

describe("chatStatus", () => {
  const d = scenario("D");

  it("guides with step N of M while there is no outcome", () => {
    const state = choose(startChat("D"), d, option(startChat("D"), d, "next"));
    expect(chatStatus(state, d)).toEqual({ tone: "accent", label: "Guiding you · step 2 of 4" });
  });

  it("reports a resolution", () => {
    const start = startChat("D");
    expect(chatStatus(choose(start, d, option(start, d, "resolved")), d)).toEqual({ tone: "ok", label: "Resolved" });
  });

  it("reports a handoff", () => {
    const last = walkToLastStep(d);
    expect(chatStatus(choose(last, d, option(last, d, "ticket")), d)).toEqual({
      tone: "info",
      label: "Handed to Store Systems",
    });
  });
});

describe("answerPhrase", () => {
  it("lower-cases the first letter so the answer reads mid-sentence", () => {
    expect(answerPhrase("Done, still not working")).toBe("done, still not working");
  });

  it("keeps the pronoun I", () => {
    expect(answerPhrase("I’ve entered the code")).toBe("I’ve entered the code");
    expect(answerPhrase("I don’t have that number")).toBe("I don’t have that number");
  });
});

describe("option weight", () => {
  it("never offers more than one filled (primary) answer on a step", () => {
    for (const s of SCENARIOS) {
      for (const step of s.steps) {
        expect(step.options.filter((candidate) => candidate.primary).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("gives troubleshooting answers in A and D equal weight", () => {
    for (const id of ["A", "D"] as const) {
      for (const step of scenario(id).steps) {
        expect(step.options.some((candidate) => candidate.primary)).toBe(false);
      }
    }
  });
});

describe("priorityCode", () => {
  it("takes the code from a priority label", () => {
    expect(priorityCode("P2 · Trading impact")).toBe("P2");
  });
});
