/**
 * Shapes of the prototype's sample data (docs/design/frontend-prototype.md §6).
 * They describe what the screens need, not the backend contract: when the API
 * exists, its Zod schemas in src/lib/api become the source of truth.
 */

export type Tone = "ok" | "warn" | "info" | "danger" | "neutral" | "accent";

export type Person = {
  name: string;
  role: string;
};

export type Organization = {
  name: string;
  shortName: string;
};

// ── Analytics ───────────────────────────────────────────────────────────────

export type RangeKey = "7d" | "30d" | "90d";

export type Kpi = { label: string; value: string; delta: string };

export type AnalyticsRange = { label: string; self: string; headline: string; kpis: Kpi[] };

export type EvalRun = {
  run: string;
  grounded: string;
  rightSourceTop3: string;
  correct: string;
  policyBreaches: string;
};

/** A topic Copilot handles badly, with where to fix it. */
export type KnowledgeGap = {
  title: string;
  body: string;
  cta: string;
  href: string;
};

export type Analytics = {
  ranges: Record<RangeKey, AnalyticsRange>;
  byCategory: { label: string; value: number }[];
  /** Self-resolution % per week, oldest first; the last is this week. */
  weekly: { week: string; value: number }[];
  /** Newest first. */
  evalRuns: EvalRun[];
  /** Size of the evaluation set each run answers. */
  evalQuestions: number;
  gaps: KnowledgeGap[];
};
