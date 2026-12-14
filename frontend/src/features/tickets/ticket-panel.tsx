"use client";

import type { ReactNode, Ref } from "react";

import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { ApiError } from "@/lib/api";
import type { TicketDetail as Ticket } from "@/lib/api/tickets";

import { TicketDetail } from "./ticket-detail";
import type { Perspective } from "./ticket-text";
import { useTicket } from "./use-tickets";

/** Loads one ticket and shows it, or says plainly why it can't. */
export function TicketPanel({
  ticketRef,
  perspective,
  headingRef,
  extra,
}: {
  ticketRef: string;
  perspective: Perspective;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Rendered inside the ticket, e.g. IT's triage panel. */
  extra?: (ticket: Ticket) => ReactNode;
}) {
  const ticket = useTicket(ticketRef);

  if (ticket.isPending) return <LoadingBlock label="Loading the ticket" />;
  if (ticket.isError) {
    if (ticket.error instanceof ApiError && ticket.error.status === 404) {
      // Not found and not yours read the same (the API does not say which).
      return (
        <p className="text-base text-muted-foreground">
          There is no ticket {ticketRef}, or it isn’t one you can see.
        </p>
      );
    }
    return (
      <LoadError onRetry={() => void ticket.refetch()} retrying={ticket.isFetching}>
        Ticket {ticketRef} could not be loaded.
      </LoadError>
    );
  }
  return (
    <TicketDetail key={ticket.data.ref} ticket={ticket.data} perspective={perspective} headingRef={headingRef}>
      {extra?.(ticket.data)}
    </TicketDetail>
  );
}
