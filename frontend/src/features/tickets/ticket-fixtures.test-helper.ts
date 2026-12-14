import type { TicketDetail, TicketEvent, TicketList, TicketSummary } from "@/lib/api/tickets";

/* Tickets as the API client returns them (after parsing), for tests. Invented data. */

export const KONDWANI = { id: "8b0e5f8e-6f4c-4a8a-9a52-1f1d2c3b4a51", name: "Kondwani Phiri" };
export const CHIKONDI = { id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040", name: "Chikondi Banda" };
const RETAIL = { id: "5646cca7-7e0b-4da6-a307-a0041756ad47", name: "Retail Operations" };
export const STORE_SYSTEMS = { id: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", name: "Store Systems" };
export const RETAIL_TECH = { id: "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f60", name: "Retail and warehouse technology" };

export function summary(overrides: Partial<TicketSummary> = {}): TicketSummary {
  return {
    ref: "INC-1001",
    title: "Card reader not found on Till 3",
    status: "in_progress",
    isOpen: true,
    priority: "P2",
    impact: "customers",
    requester: CHIKONDI,
    requesterDepartment: RETAIL,
    assignee: KONDWANI,
    team: STORE_SYSTEMS,
    createdAt: "2026-12-14T09:42:00Z",
    updatedAt: "2026-12-14T09:51:00Z",
    ...overrides,
  };
}

let eventId = 0;
export function event(overrides: Partial<TicketEvent> = {}): TicketEvent {
  eventId += 1;
  return {
    id: `00000000-0000-4000-8000-${String(eventId).padStart(12, "0")}`,
    kind: "comment",
    occurredAt: "2026-12-14T09:51:00Z",
    author: KONDWANI,
    internal: false,
    body: "I’m on it.",
    data: {},
    ...overrides,
  };
}

export function detail(overrides: Partial<TicketDetail> = {}): TicketDetail {
  return {
    ...summary(),
    description: "Till 3 says card reader not found.\nRestarted it twice.",
    category: null,
    affectedService: null,
    resolution: null,
    resolvedAt: null,
    closedAt: null,
    events: [
      event({ kind: "created", author: CHIKONDI, body: null, occurredAt: "2026-12-14T09:42:00Z" }),
      event({ kind: "comment", body: "I’m on it. Keep using Tills 2 and 4 for cards." }),
    ],
    actions: { comment: true, addNote: false, close: true, manage: false },
    ...overrides,
  };
}

export function list(items: TicketSummary[]): TicketList {
  return { items, total: items.length };
}
