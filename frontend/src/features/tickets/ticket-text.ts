import type { Impact, Priority, TicketDetail, TicketEvent, TicketStatus, TicketSummary } from "@/lib/api/tickets";
import type { Tone } from "@/types";

/* How tickets read on screen. Pure functions, so they are easy to test. */

export const STATUS_LABEL: Record<TicketStatus, string> = {
  logged: "Logged",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const STATUS_TONE: Record<TicketStatus, Tone> = {
  logged: "neutral",
  assigned: "info",
  in_progress: "warn",
  resolved: "ok",
  closed: "ok",
};

/** "Who is affected?" as the person raising a ticket answers it. */
export const IMPACT_OPTIONS: { value: Impact; label: string }[] = [
  { value: "me", label: "Just me" },
  { value: "team", label: "My team" },
  { value: "customers", label: "Customers are waiting" },
];

export const IMPACT_LABEL: Record<Impact, string> = {
  me: "One person",
  team: "A team",
  customers: "Customers affected",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  P1: "P1 · Critical",
  P2: "P2 · High",
  P3: "P3 · Medium",
  P4: "P4 · Standard",
};

/** The stages shown on the progress bar. */
export const FLOW = ["Logged", "Assigned", "In progress", "Resolved"];

/** Index into FLOW of the current stage; past the end once a ticket is closed. */
export function flowIndex(status: TicketStatus): number {
  return { logged: 0, assigned: 1, in_progress: 2, resolved: 3, closed: FLOW.length }[status];
}

export type Perspective = "requester" | "it";

function dayMonth(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));
}

export function eventTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "just now", "4 min ago", "3 h ago", "yesterday", or a date. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return "yesterday";
  return dayMonth(iso);
}

/** One plain sentence: who has the ticket, or how it ended. */
export function headline(ticket: TicketSummary | TicketDetail, perspective: Perspective): string {
  const team = ticket.team ? ` from ${ticket.team.name}` : "";
  switch (ticket.status) {
    case "logged":
      return ticket.team ? `Waiting for ${ticket.team.name} to pick it up.` : "Waiting for IT to pick it up.";
    case "assigned":
      return `${ticket.assignee?.name ?? "A technician"}${team} has it.`;
    case "in_progress":
      return `${ticket.assignee?.name ?? "A technician"}${team} is working on it.`;
    case "resolved":
      return perspective === "requester"
        ? "Resolved. If it’s still not working, add an update and IT will look again."
        : "Resolved. Waiting to be closed.";
    case "closed":
      if ("closedAt" in ticket && ticket.closedAt) return `Closed on ${dayMonth(ticket.closedAt)}.`;
      return "Closed.";
  }
}

function named(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** What one history line says. Unknown kinds fall back to their body. */
export function eventText(event: TicketEvent, perspective: Perspective): string {
  const { data } = event;
  switch (event.kind) {
    case "created": {
      if (data.via !== "copilot") return "Ticket raised.";
      const team = named(data.team);
      return `Raised from a conversation with Copilot${team ? ` and sent to ${team}` : ""}.`;
    }
    case "handover":
      return event.body ?? "Passed on from a conversation with Copilot.";
    case "escalation": {
      // IT only: the note a technician left for the team it went to.
      const to = named(data.to);
      return `Escalated${to ? ` to ${to}` : ""}: ${event.body ?? ""}`;
    }
    case "comment":
    case "note":
      return event.body ?? "";
    case "status": {
      const to = named(data.to) as TicketStatus | null;
      if (data.by_requester === true) return perspective === "requester" ? "You closed this ticket." : "Closed by the requester.";
      return to && to in STATUS_LABEL ? `Moved to ${STATUS_LABEL[to]}.` : "Status changed.";
    }
    case "assignment": {
      const to = named(data.to);
      return to ? `Assigned to ${to}.` : "No longer assigned.";
    }
    case "priority":
      return `Priority changed from ${named(data.from) ?? "none"} to ${named(data.to) ?? "none"}.`;
    case "team": {
      const to = named(data.to);
      return to ? `Sent to ${to}.` : "Team cleared.";
    }
    case "category": {
      const to = named(data.to);
      return to ? `Category: ${to}.` : "Category cleared.";
    }
    case "service": {
      const to = named(data.to);
      return to ? `Affected service: ${to}.` : "Affected service cleared.";
    }
    case "resolution":
      return `How it was resolved: ${event.body ?? ""}`;
    default:
      return event.body ?? "Updated.";
  }
}

/** Who did it, as the requester or IT should read it. */
export function eventAuthor(event: TicketEvent): string {
  return event.author?.name ?? "IT Support Copilot";
}

export type HandoverSource = { documentId: string; title: string; heading: string | null };

/**
 * The documents a handover names. The API leaves out any the viewer may not
 * read, so this lists only what they could open themselves.
 */
export function handoverSources(event: TicketEvent): HandoverSource[] {
  if (event.kind !== "handover" || !Array.isArray(event.data.sources)) return [];
  return event.data.sources.flatMap((raw: unknown) => {
    if (typeof raw !== "object" || raw === null) return [];
    const { document_id: documentId, title, heading } = raw as Record<string, unknown>;
    if (typeof documentId !== "string" || typeof title !== "string") return [];
    return [{ documentId, title, heading: typeof heading === "string" ? heading : null }];
  });
}
