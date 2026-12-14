import type { Incident, SuggestedAction } from "@/types";

/*
 * The handover is built from the investigation plus the technician's
 * decisions: only actions they accepted are "in progress". Pure, so the
 * Investigation and Handover tabs cannot disagree.
 */

export type Accepted = Record<string, boolean>;

export function defaultAccepted(actions: SuggestedAction[]): Accepted {
  return Object.fromEntries(actions.map((action) => [action.id, action.acceptedByDefault]));
}

/** Accepted actions, in the order Copilot suggested them. */
export function actionsInFlight(actions: SuggestedAction[], accepted: Accepted): SuggestedAction[] {
  return actions.filter((action) => accepted[action.id] === true);
}

/** The handover as plain text, for pasting into another tool. */
export function handoverText(incident: Incident, accepted: Accepted): string {
  const { handover } = incident;
  const inProgress = actionsInFlight(incident.actions, accepted);
  return [
    `Handover: ${incident.id} · ${incident.title}`,
    `For: ${handover.to}`,
    "",
    "Situation",
    handover.situation,
    "",
    "Cause",
    handover.cause,
    "",
    "In progress",
    ...(inProgress.length > 0 ? inProgress.map((action) => `- ${action.title}`) : ["- Nothing yet"]),
    "",
    "Still open",
    handover.stillOpen,
  ].join("\n");
}
