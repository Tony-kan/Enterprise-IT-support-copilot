import type { Compared } from "@/lib/api/admin";

/** "42%" of a part in a whole, or null when there is no whole to speak of. */
export function share(part: number, whole: number): string | null {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : null;
}

/** How a count moved against the window before: "+3 vs prior 7 days", "Same as prior 7 days". */
export function countDelta({ current, previous }: Compared, days: number): string {
  const change = current - previous;
  if (change === 0) return `Same as prior ${days} days`;
  return `${change > 0 ? "+" : "−"}${Math.abs(change)} vs prior ${days} days`;
}

/** A median duration in minutes, read as minutes, hours or days. */
export function minutes(value: number | null): string {
  if (value === null) return "—";
  if (value < 60) return `${Math.round(value)} min`;
  return hours(value / 60);
}

export function hours(value: number | null): string {
  if (value === null) return "—";
  if (value < 1) return `${Math.round(value * 60)} min`;
  if (value < 48) return `${Number(value.toFixed(1))} h`;
  return `${Number((value / 24).toFixed(1))} days`;
}

const NUMBER = new Intl.NumberFormat("en-GB");

export function number(value: number): string {
  return NUMBER.format(value);
}

/** A decimal string from the API in its currency, e.g. "EUR 1.2034" as "€1.20"; under a cent says so. */
export function money(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${currency} ${amount}`;
  const format = new Intl.NumberFormat("en-GB", { style: "currency", currency });
  if (value > 0 && value < 0.01) return `Under ${format.format(0.01)}`;
  return format.format(value);
}

/** A 0–1 metric with three decimals, as the evaluation reports it. */
export function metric(value: number | null): string {
  return value === null ? "—" : value.toFixed(3);
}

/** A 0–1 share from an answer evaluation, as a whole percentage. */
export function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export const FEATURE_LABEL: Record<string, string> = {
  chat: "Chat",
  handover: "Handover to IT",
  investigation: "Investigations",
  web_search: "Public web search",
};
