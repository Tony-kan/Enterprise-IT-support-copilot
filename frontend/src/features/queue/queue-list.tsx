"use client";

import { Pill } from "@/components/common/pill";
import { LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import { STATUS_LABEL, STATUS_TONE, relativeTime } from "@/features/tickets/ticket-text";
import type { TicketSummary } from "@/lib/api/tickets";
import { cn } from "@/lib/utils";

/** The queue: most urgent first. Each row says who raised it and who has it. */
export function QueueList({
  tickets,
  selectedRef,
  onSelect,
  empty,
}: {
  tickets: TicketSummary[];
  selectedRef: string | null;
  onSelect: (ref: string) => void;
  empty: string;
}) {
  if (tickets.length === 0) return <p className="px-3 py-2 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {tickets.map((ticket) => {
        const selected = ticket.ref === selectedRef;
        return (
          <li key={ticket.ref}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(ticket.ref)}
              className={cn(LIST_ROW, "flex w-full flex-col gap-1", selected && SELECTED_ROW)}
            >
              <span className="flex flex-wrap items-center gap-2 font-mono text-[13px] text-muted-foreground">
                <Pill tone={ticket.priority === "P1" || ticket.priority === "P2" ? "danger" : "neutral"}>
                  {ticket.priority}
                </Pill>
                {ticket.ref}
                <Pill tone={STATUS_TONE[ticket.status]}>{STATUS_LABEL[ticket.status]}</Pill>
              </span>
              <span className="text-base font-semibold text-ink">{ticket.title}</span>
              <span className="text-sm text-muted-foreground">
                {ticket.requester.name}
                {ticket.requesterDepartment ? ` · ${ticket.requesterDepartment.name}` : ""} · {relativeTime(ticket.createdAt)}
              </span>
              <span className="text-sm text-ink-3">
                {ticket.assignee ? `With ${ticket.assignee.name}` : "Unassigned"}
                {ticket.team ? ` · ${ticket.team.name}` : ""}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
