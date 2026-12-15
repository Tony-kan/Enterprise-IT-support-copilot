import { z } from "zod";

import type { ApiClient } from "./client";

/* Tickets API (docs/api/README.md). Responses are validated and turned into camelCase. */

export const TICKET_STATUSES = ["logged", "assigned", "in_progress", "resolved", "closed"] as const;
export const PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export const IMPACTS = ["me", "team", "customers"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Impact = (typeof IMPACTS)[number];

const named = z.object({ id: z.uuid(), name: z.string() });
export type Named = z.infer<typeof named>;

const timestamp = z.iso.datetime({ offset: true });

const summaryFields = {
  ref: z.string(),
  title: z.string(),
  status: z.enum(TICKET_STATUSES),
  is_open: z.boolean(),
  priority: z.enum(PRIORITIES),
  impact: z.enum(IMPACTS),
  requester: named,
  requester_department: named.nullable(),
  assignee: named.nullable(),
  team: named.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
};

type SummaryInput = z.infer<z.ZodObject<typeof summaryFields>>;

function summaryOf(raw: SummaryInput) {
  return {
    ref: raw.ref,
    title: raw.title,
    status: raw.status,
    isOpen: raw.is_open,
    priority: raw.priority,
    impact: raw.impact,
    requester: raw.requester,
    requesterDepartment: raw.requester_department,
    assignee: raw.assignee,
    team: raw.team,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export const ticketSummarySchema = z.object(summaryFields).transform(summaryOf);
export type TicketSummary = z.infer<typeof ticketSummarySchema>;

const eventSchema = z
  .object({
    id: z.uuid(),
    // Kept open: a kind this build does not know is still shown, generically.
    kind: z.string(),
    occurred_at: timestamp,
    author: named.nullable(),
    internal: z.boolean(),
    body: z.string().nullable(),
    data: z.record(z.string(), z.unknown()),
  })
  .transform((raw) => ({
    id: raw.id,
    kind: raw.kind,
    occurredAt: raw.occurred_at,
    author: raw.author,
    internal: raw.internal,
    body: raw.body,
    data: raw.data,
  }));
export type TicketEvent = z.infer<typeof eventSchema>;

export const ticketDetailSchema = z
  .object({
    ...summaryFields,
    description: z.string(),
    category: named.nullable(),
    affected_service: z.string().nullable(),
    resolution: z.string().nullable(),
    resolved_at: timestamp.nullable(),
    closed_at: timestamp.nullable(),
    events: z.array(eventSchema),
    actions: z.object({ comment: z.boolean(), add_note: z.boolean(), close: z.boolean(), manage: z.boolean() }),
  })
  .transform((raw) => ({
    ...summaryOf(raw),
    description: raw.description,
    category: raw.category,
    affectedService: raw.affected_service,
    resolution: raw.resolution,
    resolvedAt: raw.resolved_at,
    closedAt: raw.closed_at,
    events: raw.events,
    actions: {
      comment: raw.actions.comment,
      addNote: raw.actions.add_note,
      close: raw.actions.close,
      manage: raw.actions.manage,
    },
  }));
export type TicketDetail = z.infer<typeof ticketDetailSchema>;

export const ticketListSchema = z.object({ items: z.array(ticketSummarySchema), total: z.number().int() });
export type TicketList = z.infer<typeof ticketListSchema>;

export const ticketOptionsSchema = z
  .object({
    teams: z.array(named),
    categories: z.array(z.object({ id: z.uuid(), name: z.string(), default_team_id: z.uuid().nullable() })),
    technicians: z.array(named),
  })
  .transform((raw) => ({
    teams: raw.teams,
    categories: raw.categories.map((c) => ({ id: c.id, name: c.name, defaultTeamId: c.default_team_id })),
    technicians: raw.technicians,
  }));
export type TicketOptions = z.infer<typeof ticketOptionsSchema>;

export type StateFilter = "open" | "closed" | "all";
export type AssignedFilter = "me" | "unassigned" | "any";

export type NewTicket = { description: string; impact: Impact; title?: string };

/** Fields a technician changes; `null` clears one. Leave a field out to keep it. */
export type TicketChanges = Partial<{
  status: TicketStatus;
  priority: Priority;
  assigneeId: string | null;
  teamId: string | null;
  categoryId: string | null;
  affectedService: string | null;
  resolution: string | null;
}>;

function json(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

function path(ref: string, suffix = "") {
  return `/tickets/${encodeURIComponent(ref)}${suffix}`;
}

export function getMyTickets(client: ApiClient, state: StateFilter = "all"): Promise<TicketList> {
  return client.request(`/tickets/mine?state=${state}&limit=200`, ticketListSchema);
}

export function getQueue(
  client: ApiClient,
  { state = "open", assigned = "any" }: { state?: StateFilter; assigned?: AssignedFilter } = {},
): Promise<TicketList> {
  return client.request(`/tickets/queue?state=${state}&assigned=${assigned}&limit=200`, ticketListSchema);
}

export function getTicket(client: ApiClient, ref: string): Promise<TicketDetail> {
  return client.request(path(ref), ticketDetailSchema);
}

export function raiseTicket(client: ApiClient, ticket: NewTicket): Promise<TicketDetail> {
  return client.request("/tickets", ticketDetailSchema, json("POST", ticket));
}

export function addComment(
  client: ApiClient,
  ref: string,
  comment: { body: string; internal?: boolean },
): Promise<TicketDetail> {
  return client.request(path(ref, "/comments"), ticketDetailSchema, json("POST", comment));
}

export function closeTicket(client: ApiClient, ref: string): Promise<TicketDetail> {
  return client.request(path(ref, "/close"), ticketDetailSchema, json("POST"));
}

export function updateTicket(client: ApiClient, ref: string, changes: TicketChanges): Promise<TicketDetail> {
  const body: Record<string, unknown> = {};
  if ("status" in changes) body.status = changes.status;
  if ("priority" in changes) body.priority = changes.priority;
  if ("assigneeId" in changes) body.assignee_id = changes.assigneeId;
  if ("teamId" in changes) body.team_id = changes.teamId;
  if ("categoryId" in changes) body.category_id = changes.categoryId;
  if ("affectedService" in changes) body.affected_service = changes.affectedService;
  if ("resolution" in changes) body.resolution = changes.resolution;
  return client.request(path(ref), ticketDetailSchema, json("PATCH", body));
}

/** Shortest and longest escalation note the backend accepts. */
export const ESCALATION_NOTE_MIN = 10;
export const ESCALATION_NOTE_MAX = 3000;

/** Pass an open ticket to another team with a note for them (IT only). It returns to their queue. */
export function escalateTicket(
  client: ApiClient,
  ref: string,
  escalation: { teamId: string; note: string },
): Promise<TicketDetail> {
  return client.request(
    path(ref, "/escalate"),
    ticketDetailSchema,
    json("POST", { team_id: escalation.teamId, note: escalation.note.trim() }),
  );
}

export function getTicketOptions(client: ApiClient): Promise<TicketOptions> {
  return client.request("/tickets/options", ticketOptionsSchema);
}
