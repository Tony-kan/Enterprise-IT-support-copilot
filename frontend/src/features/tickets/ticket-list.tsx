"use client";

import { dotTone, StatusDot } from "@/components/common/status-dot";
import { GROUP_LABEL, LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import type { TicketSummary } from "@/lib/api/tickets";
import { cn } from "@/lib/utils";

import { STATUS_LABEL, STATUS_TONE, relativeTime } from "./ticket-text";

/** The person's tickets in two groups, Open and Closed; each row is selectable. */
export function TicketList({
  tickets,
  selectedRef,
  onSelect,
}: {
  tickets: TicketSummary[];
  selectedRef: string | null;
  onSelect: (ref: string) => void;
}) {
  const groups = [
    { key: "open", label: "Open", items: tickets.filter((ticket) => ticket.isOpen), empty: "Nothing open." },
    { key: "closed", label: "Closed", items: tickets.filter((ticket) => !ticket.isOpen), empty: "Nothing closed yet." },
  ];

  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`tickets-${group.key}`} className="flex flex-col gap-1">
          <h2 id={`tickets-${group.key}`} className={cn(GROUP_LABEL, "px-3")}>
            {group.label}
          </h2>
          {group.items.length === 0 ? (
            <p className="px-3 py-2 text-[15px] text-muted-foreground">{group.empty}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {group.items.map((ticket) => {
                const selected = ticket.ref === selectedRef;
                return (
                  <li key={ticket.ref}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSelect(ticket.ref)}
                      className={cn(LIST_ROW, "flex w-full flex-col gap-1", selected && SELECTED_ROW)}
                    >
                      <span className="text-base font-semibold text-ink">{ticket.title}</span>
                      <StatusDot tone={dotTone(STATUS_TONE[ticket.status])} className="text-sm">
                        {STATUS_LABEL[ticket.status]} · {ticket.ref} · updated {relativeTime(ticket.updatedAt)}
                      </StatusDot>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
