import { SCENARIOS } from "@/mocks/scenarios";
import type { Scenario } from "@/types";

/** Scripted conversations for the chat prototype. Sample data, no model. */
export async function getScenarios(): Promise<Scenario[]> {
  return SCENARIOS;
}
