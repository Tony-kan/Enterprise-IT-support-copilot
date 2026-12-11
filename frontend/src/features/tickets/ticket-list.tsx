"use client";

import { type DotTone, StatusDot } from "@/components/common/status-dot";
import { GROUP_LABEL, LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import { cn } from "@/lib/utils";
import type { Ticket, Tone } from "@/types";

/** Status dot colour for a ticket's tone. */
export function dotTone(tone: Tone): DotTone {
  return tone === "ok" || tone === "warn" || tone === "info" ? tone : "neutral";
}

/** The person's tickets in two groups, Open and Closed; each row is selectable. */
export function TicketList({
  tickets,
  selectedId,
  onSelect,
}: {
  tickets: Ticket[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const groups = [
    { key: "open", label: "Open", items: tickets.filter((ticket) => ticket.open), empty: "Nothing open." },
    { key: "closed", label: "Closed", items: tickets.filter((ticket) => !ticket.open), empty: "Nothing closed yet." },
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
                const selected = ticket.id === selectedId;
                return (
                  <li key={ticket.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSelect(ticket.id)}
                      className={cn(LIST_ROW, "flex w-full flex-col gap-1", selected && SELECTED_ROW)}
                    >
                      <span className="text-base font-semibold text-ink">{ticket.title}</span>
                      <StatusDot tone={dotTone(ticket.tone)} className="text-sm">
                        {ticket.status} · {ticket.updated}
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
