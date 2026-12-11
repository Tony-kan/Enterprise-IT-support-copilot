"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { buttonVariants } from "@/components/ui/button";
import type { Ticket } from "@/types";

import { NewTicketForm } from "./new-ticket-form";
import { TicketDetail } from "./ticket-detail";
import { type TicketFilter, TicketList } from "./ticket-list";
import { useTickets } from "./use-tickets";

const TITLE = "My tickets";
const SUBTITLE = "Everything you’ve asked IT for, and where it’s up to.";

/**
 * My tickets. `view` is "detail" on /tickets and "new" on /tickets/new. The
 * selected ticket lives in the URL (?ticket=ID) so other screens can link to it.
 */
export function TicketsPage({ view }: { view: "detail" | "new" }) {
  const tickets = useTickets();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={TITLE}
        subtitle={SUBTITLE}
        actions={
          view === "detail" && (
            <Link href="/tickets/new" className={buttonVariants({ size: "touch" })}>
              <Plus aria-hidden />
              Raise a ticket
            </Link>
          )
        }
      />
      {tickets.isPending ? (
        <LoadingBlock label="Loading your tickets" />
      ) : tickets.isError ? (
        <LoadError onRetry={() => void tickets.refetch()} retrying={tickets.isFetching}>
          Your tickets could not be loaded.
        </LoadError>
      ) : (
        <TicketsView tickets={tickets.data} view={view} />
      )}
    </div>
  );
}

function TicketsView({ tickets, view }: { tickets: Ticket[]; view: "detail" | "new" }) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = tickets.find((ticket) => ticket.id === params.get("ticket"));
  const selected = requested ?? tickets.find((ticket) => ticket.open) ?? tickets[0] ?? null;
  const [filter, setFilter] = useState<TicketFilter>(selected && !selected.open ? "closed" : "open");
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected?.id]);

  function select(id: string) {
    moveFocus.current = true;
    if (view === "new") router.push(`/tickets?ticket=${id}`);
    else router.replace(`/tickets?ticket=${id}`, { scroll: false });
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <TicketList
        tickets={tickets}
        filter={filter}
        onFilter={setFilter}
        selectedId={view === "detail" ? (selected?.id ?? null) : null}
        onSelect={select}
      />
      <div className="flex min-w-0 flex-[999_1_520px] flex-col">
        {view === "new" ? (
          <NewTicketForm
            onCancel={() => router.push(selected ? `/tickets?ticket=${selected.id}` : "/tickets")}
            onDone={() => router.push("/tickets")}
          />
        ) : selected ? (
          <TicketDetail ticket={selected} headingRef={detailRef} />
        ) : (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base text-muted-foreground">
            You haven’t raised any tickets yet.
          </p>
        )}
      </div>
    </div>
  );
}
