import type { EvalRun } from "@/types";

/** Release gates (docs/design/frontend-prototype.md §5.6): grounded ≥ 95%, correct ≥ 85%, no policy breaches. */
export const GATES = { grounded: 95, correct: 85, policyBreaches: 0 } as const;

const percent = (value: string) => Number.parseFloat(value.replace("%", ""));

/** Whether a run passes every release gate. Unreadable figures fail, never pass. */
export function passesGates(run: EvalRun): boolean {
  const grounded = percent(run.grounded);
  const correct = percent(run.correct);
  const breaches = Number(run.policyBreaches);
  if ([grounded, correct, breaches].some(Number.isNaN)) return false;
  return grounded >= GATES.grounded && correct >= GATES.correct && breaches <= GATES.policyBreaches;
}

/** The gates as one sentence, from the same numbers the check uses. */
export const GATES_TEXT = `Release gates: grounded ≥ ${GATES.grounded}%, correct ≥ ${GATES.correct}%, policy breaches ${GATES.policyBreaches}.`;

/** "97%" from "97.2%": the rounded figure for a sentence. */
export function wholePercent(value: string): string {
  const parsed = percent(value);
  return Number.isNaN(parsed) ? value : `${Math.round(parsed)}%`;
}
