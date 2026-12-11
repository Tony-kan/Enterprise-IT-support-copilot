"use client";

import { Pill } from "@/components/common/pill";
import { cn } from "@/lib/utils";
import type { Ticket } from "@/types";

export type TicketFilter = "open" | "closed";

/** The person's tickets, filtered to open or closed, each a selectable row. */
export function TicketList({
  tickets,
  filter,
  onFilter,
  selectedId,
  onSelect,
}: {
  tickets: Ticket[];
  filter: TicketFilter;
  onFilter: (filter: TicketFilter) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const counts = {
    open: tickets.filter((ticket) => ticket.open).length,
    closed: tickets.filter((ticket) => !ticket.open).length,
  };
  const shown = tickets.filter((ticket) => ticket.open === (filter === "open"));

  return (
    <section aria-label="Your tickets" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
      <div role="group" aria-label="Show tickets" className="flex gap-2">
        {(["open", "closed"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => onFilter(value)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-[15px] font-semibold",
              filter === value
                ? "border-ink bg-ink text-white"
                : "border-line-input bg-surface text-ink-3 hover:bg-surface-2",
            )}
          >
            {value === "open" ? "Open" : "Closed"} · {counts[value]}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-4 text-[15px] text-muted-foreground">
          {filter === "open" ? "You have no open tickets." : "You have no closed tickets."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((ticket) => {
            const selected = ticket.id === selectedId;
            return (
              <li key={ticket.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(ticket.id)}
                  className={cn(
                    "flex w-full flex-col gap-1 rounded-[14px] border-2 bg-surface p-4 text-left transition-colors",
                    selected ? "border-terra shadow-card" : "border-line hover:border-line-strong",
                  )}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm text-muted-foreground">{ticket.id}</span>
                    <Pill tone={ticket.tone}>{ticket.status}</Pill>
                  </span>
                  <span className="text-base font-semibold text-ink">{ticket.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {ticket.team} · {ticket.updated}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
