"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { buttonVariants } from "@/components/ui/button";
import { TicketPanel } from "@/features/tickets/ticket-panel";
import { useQueue } from "@/features/tickets/use-tickets";
import type { AssignedFilter, StateFilter } from "@/lib/api/tickets";

import { QueueList } from "./queue-list";
import { TriagePanel } from "./triage-panel";

const VIEWS = {
  unassigned: { label: "Unassigned", state: "open", assigned: "unassigned", empty: "Nothing waiting to be picked up." },
  mine: { label: "Mine", state: "open", assigned: "me", empty: "Nothing assigned to you." },
  open: { label: "All open", state: "open", assigned: "any", empty: "No open tickets." },
  closed: { label: "Resolved and closed", state: "closed", assigned: "any", empty: "Nothing resolved yet." },
} satisfies Record<string, { label: string; state: StateFilter; assigned: AssignedFilter; empty: string }>;

type View = keyof typeof VIEWS;

function isView(value: string | null): value is View {
  return value !== null && value in VIEWS;
}

/**
 * IT's ticket queue: every ticket, most urgent first, with triage on the
 * selected one. The view and the ticket live in the URL (?view=…&ticket=…).
 */
export function QueuePage() {
  const router = useRouter();
  const params = useSearchParams();
  const view: View = isView(params.get("view")) ? (params.get("view") as View) : "unassigned";
  const filters = { state: VIEWS[view].state, assigned: VIEWS[view].assigned };
  const queue = useQueue(filters);
  const [notice, setNotice] = useState<string | null>(null);
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  const requested = params.get("ticket");
  const selected = requested ?? queue.data?.items[0]?.ref ?? null;

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected]);

  function navigate(next: { view?: View; ticket?: string | null }) {
    const search = new URLSearchParams();
    search.set("view", next.view ?? view);
    const ticket = next.ticket === undefined ? requested : next.ticket;
    if (ticket) search.set("ticket", ticket);
    router.replace(`/queue?${search}`, { scroll: false });
  }

  return (
    <Panes
      list={
        <>
          <PageHeader title="Ticket queue" subtitle="Every ticket raised with IT, most urgent first." />
          <Segmented
            label="Which tickets"
            size="compact"
            options={Object.entries(VIEWS).map(([value, v]) => ({ value: value as View, label: v.label }))}
            value={view}
            onChange={(value) => {
              setNotice(null);
              navigate({ view: value, ticket: null });
            }}
          />
          {queue.isPending ? (
            <LoadingBlock label="Loading the queue" />
          ) : queue.isError ? (
            <LoadError onRetry={() => void queue.refetch()} retrying={queue.isFetching}>
              The queue could not be loaded.
            </LoadError>
          ) : (
            <>
              <p className="px-3 text-sm text-muted-foreground">
                {queue.data.total} {queue.data.total === 1 ? "ticket" : "tickets"}
              </p>
              <QueueList
                tickets={queue.data.items}
                selectedRef={selected}
                empty={VIEWS[view].empty}
                onSelect={(ref) => {
                  moveFocus.current = true;
                  setNotice(null);
                  navigate({ ticket: ref });
                }}
              />
            </>
          )}
        </>
      }
      detail={
        selected ? (
          <div className="flex flex-col gap-3">
            {notice && (
              <p role="status" className="rounded-xl bg-ok-soft px-4 py-2 text-[15px] text-ok-ink">
                {notice}
              </p>
            )}
            <TicketPanel
              ticketRef={selected}
              perspective="it"
              headingRef={detailRef}
              extra={(ticket) => (
                <>
                  <Link
                    href={`/workspace?ticket=${encodeURIComponent(ticket.ref)}`}
                    className={buttonVariants({ variant: "secondaryOutline", size: "touch", className: "w-fit" })}
                  >
                    Investigate with Copilot
                  </Link>
                  <TriagePanel key={ticket.updatedAt} ticket={ticket} onDone={setNotice} />
                </>
              )}
            />
          </div>
        ) : queue.isSuccess ? (
          <p className="text-base text-muted-foreground">Choose a ticket to see it here.</p>
        ) : null
      }
    />
  );
}
