import type { Incident, SuggestedAction } from "@/types";

/*
 * The handover is built from the investigation plus the technician's
 * decisions: only actions they accepted are "in flight". Pure, so the
 * Investigation and Handover tabs cannot disagree.
 */

export type Accepted = Record<string, boolean>;

export function defaultAccepted(actions: SuggestedAction[]): Accepted {
  return Object.fromEntries(actions.map((action) => [action.id, action.acceptedByDefault]));
}

/** Accepted actions, in the order Relay suggested them. */
export function actionsInFlight(actions: SuggestedAction[], accepted: Accepted): SuggestedAction[] {
  return actions.filter((action) => accepted[action.id] === true);
}

/** The handover as plain text, for pasting into another tool. */
export function handoverText(incident: Incident, accepted: Accepted): string {
  const { handover } = incident;
  const inFlight = actionsInFlight(incident.actions, accepted);
  return [
    `Handover: ${incident.id} · ${incident.title}`,
    `To: ${handover.to}`,
    "",
    "Situation",
    handover.situation,
    "",
    "Likely cause",
    handover.likelyCause,
    "",
    "Already tried",
    handover.alreadyTried,
    "",
    "Actions in flight",
    ...(inFlight.length > 0 ? inFlight.map((action) => `- ${action.title}`) : ["- None yet"]),
    "",
    "Open questions for L3",
    ...handover.openQuestions.map((question) => `- ${question}`),
    "",
    "Contacts",
    handover.contacts,
  ].join("\n");
}
