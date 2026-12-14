"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { buttonVariants } from "@/components/ui/button";
import type { TicketSummary } from "@/lib/api/tickets";

import { NewTicketForm } from "./new-ticket-form";
import { TicketList } from "./ticket-list";
import { TicketPanel } from "./ticket-panel";
import { useMyTickets } from "./use-tickets";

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
 * selected ticket lives in the URL (?ticket=INC-1001) so other screens can link to it.
 */
export function TicketsPage({ view }: { view: "detail" | "new" }) {
  const tickets = useMyTickets();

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
  return <TicketsView tickets={tickets.data.items} view={view} />;
}

function TicketsView({ tickets, view }: { tickets: TicketSummary[]; view: "detail" | "new" }) {
  const router = useRouter();
  const params = useSearchParams();
  // A ticket named in the URL is shown even if it is not in this list yet
  // (just raised); the panel says so if it can't be seen.
  const requested = params.get("ticket");
  const selected = requested ?? tickets.find((ticket) => ticket.isOpen)?.ref ?? tickets[0]?.ref ?? null;
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected, view]);

  function select(ref: string) {
    moveFocus.current = true;
    if (view === "new") router.push(`/tickets?ticket=${ref}`);
    else router.replace(`/tickets?ticket=${ref}`, { scroll: false });
  }

  return (
    <Panes
      list={
        <>
          <Header />
          <TicketList tickets={tickets} selectedRef={view === "detail" ? selected : null} onSelect={select} />
        </>
      }
      detail={
        view === "new" ? (
          <NewTicketForm
            onCancel={() => router.push(selected ? `/tickets?ticket=${selected}` : "/tickets")}
            onOpen={(ref) => router.push(`/tickets?ticket=${ref}`)}
          />
        ) : selected ? (
          <TicketPanel ticketRef={selected} perspective="requester" headingRef={detailRef} />
        ) : (
          <p className="text-base text-muted-foreground">You haven’t raised any tickets yet.</p>
        )
      }
    />
  );
}
