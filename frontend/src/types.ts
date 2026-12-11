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

// ── Chat ────────────────────────────────────────────────────────────────────

export type ScenarioId = "A" | "B" | "C" | "D";

export type Source = { id: string; title: string };

export type StepOptionKind = "next" | "resolved" | "ticket";

export type StepOption = { label: string; kind: StepOptionKind; primary?: boolean };

/** `src` is shown only in the chat's details panel, not on each step. */
export type Step = { title: string; body: string; src: string; options: StepOption[] };

export type Scenario = {
  id: ScenarioId;
  /** Short name on the prototype's demo switcher. */
  demoLabel: string;
  ask: string;
  intro: string;
  category: string;
  priority: string;
  /** Kept for IT screens and analytics; not shown to employees. */
  confidence: number;
  guard: string;
  sources: Source[];
  steps: Step[];
  resolved: string;
  ticket: {
    heading: string;
    id: string;
    team: string;
    priority: string;
    next: string;
    note: string;
  };
};

// ── Tickets ─────────────────────────────────────────────────────────────────

export type TicketLogEntry = { time: string; who: string; text: string };

export type Ticket = {
  id: string;
  title: string;
  status: string;
  tone: Tone;
  open: boolean;
  team: string;
  with: string;
  priority: string;
  updated: string;
  opened: string;
  flow: string[];
  /** Index into `flow` of the current stage. */
  at: number;
  summary: string;
  log: TicketLogEntry[];
};

export type TicketCategory = { value: string; label: string };

export type Impact = "me" | "team" | "customers";

/** A ticket that matches what someone is about to raise. */
export type DuplicateHint = { ticketId: string; title: string; scope: string };

// ── Incident workspace ──────────────────────────────────────────────────────

export type QueueItem = {
  id: string;
  priority: "P2" | "P3" | "P4";
  title: string;
  sla: string;
  urgent?: boolean;
};

export type AffectedSite = {
  site: string;
  ticket: string;
  tills: string;
  firmware: string;
  hardware: string;
  firstReport: string;
};

export type EvidenceType = "Change" | "Log" | "Asset" | "Vendor";

export type Evidence = { type: EvidenceType; text: string; ref: string };

export type SuggestedAction = {
  id: string;
  title: string;
  detail: string;
  acceptedByDefault: boolean;
};

export type Incident = {
  id: string;
  title: string;
  priority: string;
  responseDue: string;
  opened: string;
  linked: string[];
  assignment: string;
  investigation: { label: string; done: boolean }[];
  cause: {
    confidence: number;
    summary: string;
    citations: string[];
    alternative: { summary: string; confidence: number; whyLessLikely: string };
  };
  affected: AffectedSite[];
  evidence: Evidence[];
  actions: SuggestedAction[];
  handover: {
    to: string;
    situation: string;
    likelyCause: string;
    alreadyTried: string;
    openQuestions: string[];
    contacts: string;
    sentStatus: string;
  };
};

// ── Knowledge sources ───────────────────────────────────────────────────────

export type StageState = "done" | "warn" | "active" | "todo";

export type KnowledgeIssue = { doc: string; why: string; fix: string };

export type KnowledgeSource = {
  id: string;
  name: string;
  kind: string;
  path: string;
  items: string;
  audience: string;
  status: string;
  tone: Tone;
  synced: string;
  schedule: string;
  owner: string;
  cited: string;
  stages: StageState[];
  stageNotes: string[];
  issues: KnowledgeIssue[];
};

export type KnowledgeSummary = {
  connected: number;
  itemsIndexed: string;
  needAttention: number;
  lastFullSync: string;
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
  riskyBlocked: string;
};

export type KnowledgeGap = {
  tag: string;
  tone: Tone;
  title: string;
  body: string;
  cta: string;
  href: string;
};

export type Analytics = {
  ranges: Record<RangeKey, AnalyticsRange>;
  byCategory: { label: string; value: number; lagging?: string }[];
  /** Self-resolution % per week, oldest first; the last is this week. */
  weekly: { week: string; value: number }[];
  evalRuns: EvalRun[];
  gates: string;
  gaps: KnowledgeGap[];
};
