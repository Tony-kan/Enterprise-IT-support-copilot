"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import type { Impact, TicketDetail } from "@/lib/api/tickets";
import { isDemoMode } from "@/lib/demo";
import { DEMO_TICKET_TEXT } from "@/mocks/tickets";

import { IMPACT_LABEL, PRIORITY_LABEL } from "./ticket-text";
import { useRaiseTicket } from "./use-tickets";

const DETAILS_MAX = 5000;

const IMPACT_OPTIONS: { value: Impact; label: string }[] = [
  { value: "me", label: "Just me" },
  { value: "team", label: "My team" },
  { value: "customers", label: "Customers are waiting" },
];

/**
 * Raise a ticket with two inputs: what is happening and who it affects. IT
 * sorts it into a team and category when they pick it up; the priority
 * follows who is affected, and IT can change it.
 */
export function NewTicketForm({
  onCancel,
  onOpen,
}: {
  onCancel: () => void;
  /** Show a ticket, e.g. the one just raised. */
  onOpen: (ref: string) => void;
}) {
  const params = useSearchParams();
  const fromChat = params.has("details");
  // ?details= carries a question chat could not answer, so it is not typed twice.
  const [details, setDetails] = useState(
    () => params.get("details")?.slice(0, DETAILS_MAX) ?? (isDemoMode(params.get("demo")) ? DEMO_TICKET_TEXT : ""),
  );
  // "Just me" by default: an untouched form never raises the priority.
  const [impact, setImpact] = useState<Impact>("me");
  const [error, setError] = useState<string | null>(null);
  const [raised, setRaised] = useState<TicketDetail | null>(null);
  const raise = useRaiseTicket();
  const detailsRef = useRef<HTMLTextAreaElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (raised) confirmationRef.current?.focus();
  }, [raised]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!details.trim()) {
      setError("Say what’s happening, in your own words.");
      detailsRef.current?.focus();
      return;
    }
    setError(null);
    raise.mutate({ description: details, impact }, { onSuccess: setRaised });
  }

  if (raised) {
    return (
      <section aria-labelledby="ticket-logged" className="flex max-w-[560px] flex-col items-start gap-2">
        <span className="font-mono text-[13px] font-semibold text-terra-text">{raised.ref}</span>
        <h2
          id="ticket-logged"
          ref={confirmationRef}
          tabIndex={-1}
          className="text-[28px] leading-tight font-bold text-ink outline-none"
        >
          Ticket logged
        </h2>
        <p className="text-base text-ink-2">
          IT has it as {PRIORITY_LABEL[raised.priority]} ({IMPACT_LABEL[raised.impact].toLowerCase()}). Updates
          will appear on the ticket.
        </p>
        <Button variant="secondaryOutline" size="touch" className="mt-2" onClick={() => onOpen(raised.ref)}>
          Open the ticket
        </Button>
      </section>
    );
  }

  return (
    <section aria-labelledby="new-heading" className="flex max-w-[560px] flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="new-heading" className="text-[28px] leading-tight font-bold text-ink">
          New ticket
        </h2>
        {fromChat ? (
          <p className="text-[15px] text-muted-foreground">
            Your question from chat is filled in. Add anything else IT should know.
          </p>
        ) : (
          <p className="text-[15px] text-muted-foreground">
            Faster option:{" "}
            <Link href="/chat" className="text-terra-text underline underline-offset-[3px]">
              ask Copilot in chat
            </Link>
            . It can often answer from the IT documents straight away.
          </p>
        )}
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-details" className="text-[15px] font-semibold text-ink">
            What’s happening?
          </label>
          <textarea
            id="ticket-details"
            ref={detailsRef}
            rows={4}
            maxLength={DETAILS_MAX}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder="e.g. Till 3 says “card reader not found”. I restarted it twice."
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "ticket-details-error" : "ticket-details-hint"}
            className="w-full rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink placeholder:text-muted-foreground aria-invalid:border-danger-ink"
          />
          {error ? (
            <p id="ticket-details-error" className="text-sm font-semibold text-danger-ink">
              {error}
            </p>
          ) : (
            <p id="ticket-details-hint" className="text-sm text-muted-foreground">
              The first line becomes the ticket’s title.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <p id="impact-label" className="text-[15px] font-semibold text-ink">
            Who’s affected?
          </p>
          <Segmented labelledBy="impact-label" tone="ink" options={IMPACT_OPTIONS} value={impact} onChange={setImpact} />
        </div>

        {raise.isError && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-[15px] text-danger-ink">
            The ticket was not logged: {raise.error.message} Your text is still here; try again.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" size="touch" disabled={raise.isPending}>
            {raise.isPending ? "Logging…" : "Submit"}
          </Button>
          <Button type="button" variant="ghostLink" className="text-base" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}
