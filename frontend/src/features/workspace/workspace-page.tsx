"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { QueueList } from "@/features/queue/queue-list";
import { TriagePanel } from "@/features/queue/triage-panel";
import { TicketPanel } from "@/features/tickets/ticket-panel";
import { useQueue } from "@/features/tickets/use-tickets";

import { InvestigationPanel } from "./investigation-panel";

const MINE = { state: "open", assigned: "me" } as const;

/**
 * The technician's workspace (workflow E): the open tickets assigned to them,
 * and one ticket with Copilot's investigation beside its triage and history.
 * The ticket lives in the URL (?ticket=…), so the queue can link any ticket here.
 */
export function WorkspacePage() {
  const router = useRouter();
  const params = useSearchParams();
  const mine = useQueue(MINE);
  const [notice, setNotice] = useState<string | null>(null);
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  const requested = params.get("ticket");
  const selected = requested ?? mine.data?.items[0]?.ref ?? null;

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected]);

  return (
    <Panes
      list={
        <>
          <PageHeader title="Incident workspace" subtitle="Your open tickets, with Copilot to help investigate them." />
          {mine.isPending ? (
            <LoadingBlock label="Loading your tickets" />
          ) : mine.isError ? (
            <LoadError onRetry={() => void mine.refetch()} retrying={mine.isFetching}>
              Your tickets could not be loaded.
            </LoadError>
          ) : (
            <>
              <p className="px-3 text-sm text-muted-foreground">
                {mine.data.total} open {mine.data.total === 1 ? "ticket" : "tickets"} assigned to you
              </p>
              <QueueList
                tickets={mine.data.items}
                selectedRef={selected}
                empty="Nothing is assigned to you."
                onSelect={(ref) => {
                  moveFocus.current = true;
                  setNotice(null);
                  router.replace(`/workspace?ticket=${encodeURIComponent(ref)}`, { scroll: false });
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
                  <InvestigationPanel ticket={ticket} />
                  <TriagePanel key={ticket.updatedAt} ticket={ticket} onDone={setNotice} />
                </>
              )}
            />
          </div>
        ) : mine.isSuccess ? (
          <p className="text-base text-muted-foreground">
            Pick a ticket up from the{" "}
            <Link href="/queue" className="text-terra-text underline underline-offset-[3px]">
              ticket queue
            </Link>{" "}
            and it will appear here.
          </p>
        ) : null
      }
    />
  );
}
