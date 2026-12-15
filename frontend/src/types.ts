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
