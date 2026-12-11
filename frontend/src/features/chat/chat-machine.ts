import type { Scenario, ScenarioId, StepOption, Tone } from "@/types";

/*
 * The guided-troubleshooting conversation as pure functions
 * (docs/design/frontend-prototype.md §5.1). The screens hold a ChatState and
 * derive everything they show from it, so the step label, the progress dots
 * and the status strip cannot disagree.
 */

export type Outcome = null | "resolved" | "ticket";

export type DoneStep = { n: number; title: string; result: string };

export type ChatState = {
  scenarioId: ScenarioId;
  /** Index of the current step. */
  step: number;
  done: DoneStep[];
  outcome: Outcome;
};

export function startChat(scenarioId: ScenarioId): ChatState {
  return { scenarioId, step: 0, done: [], outcome: null };
}

/** Answer the current step with one of its options. */
export function choose(state: ChatState, scenario: Scenario, option: StepOption): ChatState {
  const current = scenario.steps[state.step];
  // Nothing to answer once there is an outcome, or if the state and scenario disagree.
  if (state.outcome !== null || current === undefined || state.scenarioId !== scenario.id) {
    return state;
  }
  const done = [...state.done, { n: state.step + 1, title: current.title, result: answerPhrase(option.label) }];
  switch (option.kind) {
    case "next":
      // A "next" on the last step has nowhere to go; hand off rather than stall.
      return state.step + 1 < scenario.steps.length
        ? { ...state, step: state.step + 1, done }
        : { ...state, done, outcome: "ticket" };
    case "resolved":
      return { ...state, done, outcome: "resolved" };
    case "ticket":
      return { ...state, done, outcome: "ticket" };
  }
}

export type ChatStatus = { tone: Tone; label: string };

export function chatStatus(state: ChatState, scenario: Scenario): ChatStatus {
  if (state.outcome === "resolved") return { tone: "ok", label: "Resolved" };
  if (state.outcome === "ticket") return { tone: "info", label: `Handed to ${scenario.ticket.team}` };
  return {
    tone: "accent",
    label: `Guiding you · step ${state.step + 1} of ${scenario.steps.length}`,
  };
}

/** "P2" from "P2 · Trading impact". */
export function priorityCode(priority: string): string {
  return priority.split(" · ")[0] ?? priority;
}

/**
 * An answer as it reads mid-sentence ("Check the cable · done, still not
 * working"): the first letter lower-cased, except the pronoun "I".
 */
export function answerPhrase(label: string): string {
  if (/^I(\s|’|')/.test(label)) return label;
  return label.charAt(0).toLowerCase() + label.slice(1);
}
