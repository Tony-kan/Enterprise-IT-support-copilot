"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { buttonVariants } from "@/components/ui/button";
import type { Ticket } from "@/types";

import { NewTicketForm } from "./new-ticket-form";
import { TicketDetail } from "./ticket-detail";
import { TicketList } from "./ticket-list";
import { useTickets } from "./use-tickets";

const TITLE = "My tickets";

function Header() {
  return (
    <PageHeader
      title={TITLE}
      actions={
        <Link href="/tickets/new" className={buttonVariants({ variant: "secondaryOutline", size: "touch" })}>
          New ticket
        </Link>
      }
    />
  );
}

/**
 * My tickets. `view` is "detail" on /tickets and "new" on /tickets/new. The
 * selected ticket lives in the URL (?ticket=ID) so other screens can link to it.
 */
export function TicketsPage({ view }: { view: "detail" | "new" }) {
  const tickets = useTickets();

  if (tickets.isPending) {
    return (
      <div className="flex flex-col gap-6">
        <Header />
        <LoadingBlock label="Loading your tickets" />
      </div>
    );
  }
  if (tickets.isError) {
    return (
      <div className="flex flex-col gap-6">
        <Header />
        <LoadError onRetry={() => void tickets.refetch()} retrying={tickets.isFetching}>
          Your tickets could not be loaded.
        </LoadError>
      </div>
    );
  }
  return <TicketsView tickets={tickets.data} view={view} />;
}

function TicketsView({ tickets, view }: { tickets: Ticket[]; view: "detail" | "new" }) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = tickets.find((ticket) => ticket.id === params.get("ticket"));
  const selected = requested ?? tickets.find((ticket) => ticket.open) ?? tickets[0] ?? null;
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected?.id, view]);

  function select(id: string) {
    moveFocus.current = true;
    if (view === "new") router.push(`/tickets?ticket=${id}`);
    else router.replace(`/tickets?ticket=${id}`, { scroll: false });
  }

  return (
    <Panes
      list={
        <>
          <Header />
          <TicketList tickets={tickets} selectedId={view === "detail" ? (selected?.id ?? null) : null} onSelect={select} />
        </>
      }
      detail={
        view === "new" ? (
          <NewTicketForm
            onCancel={() => router.push(selected ? `/tickets?ticket=${selected.id}` : "/tickets")}
            onDone={() => router.push("/tickets")}
            onOpenDuplicate={select}
          />
        ) : selected ? (
          <TicketDetail key={selected.id} ticket={selected} headingRef={detailRef} />
        ) : (
          <p className="text-base text-muted-foreground">You haven’t raised any tickets yet.</p>
        )
      }
    />
  );
}
