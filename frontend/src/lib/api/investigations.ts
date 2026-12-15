import { z } from "zod";

import { evidenceSchema, sourceSchema } from "./agent";
import type { ApiClient } from "./client";
import { semanticSchema } from "./retrieval";
import { TICKET_STATUSES } from "./tickets";

/*
 * Copilot's investigations of tickets, for IT (ADR 0019, docs/api/README.md).
 * An investigation belongs to the technician who asked for it.
 */

const timestamp = z.iso.datetime({ offset: true });

/** Longest focus the backend accepts. */
export const FOCUS_MAX = 500;

export const VERDICTS = ["accurate", "needs_correction"] as const;
export type Verdict = (typeof VERDICTS)[number];

const ticketSourceSchema = z
  .object({
    number: z.number().int(),
    ref: z.string(),
    title: z.string(),
    status: z.enum(TICKET_STATUSES),
    resolution: z.string().nullable(),
    cited: z.boolean(),
  });
/** A past ticket Copilot was given, as it stands now. */
export type TicketSource = z.infer<typeof ticketSourceSchema>;

export const investigationSchema = z
  .object({
    id: z.uuid(),
    ticket_ref: z.string(),
    created_at: timestamp,
    focus: z.string().nullable(),
    evidence: evidenceSchema,
    semantic: semanticSchema,
    cause: z.string().nullable(),
    steps: z.array(z.string()),
    documents: z.array(sourceSchema),
    tickets: z.array(ticketSourceSchema),
    verdict: z.enum(VERDICTS).nullable(),
  })
  .transform((raw) => ({
    id: raw.id,
    ticketRef: raw.ticket_ref,
    createdAt: raw.created_at,
    focus: raw.focus,
    /**
     * `answered`: a cause and/or steps, each cited. `not_found`: nothing the
     * technician may read, and no resolved ticket, covers it. `search_unavailable`:
     * searching failed, so nothing is known either way. `answer_unavailable`:
     * sources were found but nothing could be written from them just now.
     */
    evidence: raw.evidence,
    semantic: raw.semantic,
    cause: raw.cause,
    steps: raw.steps,
    /** Numbered together with `tickets`: documents first. */
    documents: raw.documents,
    tickets: raw.tickets,
    verdict: raw.verdict,
  }));
export type Investigation = z.infer<typeof investigationSchema>;

const investigationListSchema = z.object({ investigations: z.array(investigationSchema) });

function path(ref: string, suffix = "") {
  return `/agent/tickets/${encodeURIComponent(ref)}/investigations${suffix}`;
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** The caller's latest investigations of a ticket, newest first. */
export async function listInvestigations(client: ApiClient, ref: string): Promise<Investigation[]> {
  return (await client.request(path(ref), investigationListSchema)).investigations;
}

/** Ask Copilot to look into a ticket. A blank focus is sent as none. */
export function investigate(client: ApiClient, ref: string, focus: string): Promise<Investigation> {
  return client.request(path(ref), investigationSchema, json("POST", { focus: focus.trim() || null }));
}

export function recordVerdict(client: ApiClient, ref: string, id: string, verdict: Verdict): Promise<Investigation> {
  return client.request(path(ref, `/${id}/verdict`), investigationSchema, json("PUT", { verdict }));
}
