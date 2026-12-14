import { INCIDENTS, QUEUE } from "@/mocks/incident";
import type { Incident, QueueItem } from "@/types";

/** The technician's queue. Sample data. */
export async function getQueue(): Promise<QueueItem[]> {
  return QUEUE;
}

/** One incident with Copilot's investigation, or null when there is no such incident. */
export async function getIncident(id: string): Promise<Incident | null> {
  return INCIDENTS.find((incident) => incident.id === id) ?? null;
}

/** Ids of incidents that have a workspace. */
export function incidentIds(): string[] {
  return INCIDENTS.map((incident) => incident.id);
}
