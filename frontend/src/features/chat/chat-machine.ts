import type { Scenario, ScenarioId, StepOption, Tone } from "@/types";

/*
 * The guided-troubleshooting conversation as pure functions
 * (docs/design/frontend-prototype.md §5.1). The screens hold a ChatState and
 * derive everything they show from it, so the status pill, the progress dots
 * and the rail cannot disagree.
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
  const done = [...state.done, { n: state.step + 1, title: current.title, result: option.label }];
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

export type StageState = "done" | "active" | "pending";

export type RailStage = { label: string; detail: string; state: StageState };

/** The four stages of "What Relay is doing". */
export function railStages(state: ChatState, scenario: Scenario): RailStage[] {
  const total = scenario.steps.length;
  const current = scenario.steps[state.step];
  const guide: RailStage =
    state.outcome === null
      ? {
          label: "Guide you through it",
          detail: `Step ${state.step + 1} of ${total}: ${current?.title ?? ""}`,
          state: "active",
        }
      : {
          label: "Guide you through it",
          detail: `${state.done.length} of ${total} steps tried`,
          state: "done",
        };
  const final: RailStage =
    state.outcome === "resolved"
      ? { label: scenario.finalStage, detail: "Resolved, no ticket needed", state: "done" }
      : state.outcome === "ticket"
        ? {
            label: scenario.finalStage,
            detail: `${scenario.ticket.id} sent to ${scenario.ticket.team}`,
            state: "done",
          }
        : { label: scenario.finalStage, detail: "", state: "pending" };
  return [
    { label: "Understand the problem", detail: `Classified as ${scenario.category}`, state: "done" },
    {
      label: "Find trusted answers",
      detail: `${scenario.sources.length} approved sources matched`,
      state: "done",
    },
    guide,
    final,
  ];
}

/** "P2" from "P2 · Trading impact". */
export function priorityCode(priority: string): string {
  return priority.split(" · ")[0] ?? priority;
}
