"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/lib/demo";
import {
  DEMO_TICKET_TEXT,
  DUPLICATE_HINT,
  IMPACT_PRIORITY,
  NEW_TICKET_ID,
  NEW_TICKET_TEAM,
} from "@/mocks/tickets";
import type { Impact } from "@/types";

const IMPACT_OPTIONS: { value: Impact; label: string }[] = [
  { value: "me", label: "Just me" },
  { value: "team", label: "My team" },
  { value: "customers", label: "Customers are waiting" },
];

/**
 * Raise a ticket with two inputs: what is happening and who it affects.
 * Copilot infers the category, and the location comes from the person's
 * profile. In the prototype nothing is sent: submitting shows the
 * confirmation Copilot would give.
 */
export function NewTicketForm({
  onCancel,
  onDone,
  onOpenDuplicate,
}: {
  onCancel: () => void;
  onDone: () => void;
  /** Open the existing ticket the duplicate hint points to. */
  onOpenDuplicate: (id: string) => void;
}) {
  const params = useSearchParams();
  const [details, setDetails] = useState(() => (isDemoMode(params.get("demo")) ? DEMO_TICKET_TEXT : ""));
  // "Just me" by default: an untouched form never raises the priority.
  const [impact, setImpact] = useState<Impact>("me");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const detailsRef = useRef<HTMLTextAreaElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (submitted) confirmationRef.current?.focus();
  }, [submitted]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!details.trim()) {
      setError("Say what’s happening, in your own words.");
      detailsRef.current?.focus();
      return;
    }
    setError(null);
    // TODO: create the ticket through the tickets API once it exists.
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <section aria-labelledby="ticket-logged" className="flex max-w-[560px] flex-col items-start gap-2">
        <span className="font-mono text-[13px] font-semibold text-terra-text">{NEW_TICKET_ID}</span>
        <h2
          id="ticket-logged"
          ref={confirmationRef}
          tabIndex={-1}
          className="text-[28px] leading-tight font-bold text-ink outline-none"
        >
          Ticket logged
        </h2>
        <p className="text-base text-ink-2">
          Sent to {NEW_TICKET_TEAM} as {IMPACT_PRIORITY[impact]}. Updates will appear here and in your email.
        </p>
        <Button variant="secondaryOutline" size="touch" className="mt-2" onClick={onDone}>
          Back to my tickets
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
        <p className="text-[15px] text-muted-foreground">
          Faster option:{" "}
          <Link href="/chat" className="text-terra-text underline underline-offset-[3px]">
            ask Copilot in chat
          </Link>
          . It can often fix things in minutes.
        </p>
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
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "ticket-details-error" : undefined}
            className="w-full rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink aria-invalid:border-danger-ink"
          />
          {error && (
            <p id="ticket-details-error" className="text-sm font-semibold text-danger-ink">
              {error}
            </p>
          )}
        </div>

        {/* TODO: match against open tickets once the tickets API exists; the hint is fixed sample data. */}
        <p className="rounded-xl bg-info-soft px-4 py-3 text-[15px] text-info-ink">
          Looks like <span className="font-mono font-semibold">{DUPLICATE_HINT.ticketId}</span>, already open for{" "}
          {DUPLICATE_HINT.scope}.{" "}
          <button
            type="button"
            onClick={() => onOpenDuplicate(DUPLICATE_HINT.ticketId)}
            className="min-h-9 font-semibold underline underline-offset-[3px]"
          >
            Add your store to it
          </button>
        </p>

        <div className="flex flex-col gap-2">
          <p id="impact-label" className="text-[15px] font-semibold text-ink">
            Who’s affected?
          </p>
          <Segmented labelledBy="impact-label" tone="ink" options={IMPACT_OPTIONS} value={impact} onChange={setImpact} />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button type="submit" size="touch">
              Submit
            </Button>
            <Button type="button" variant="ghostLink" className="text-base" onClick={onCancel}>
              Cancel
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">Copilot picks the right team and priority for you.</p>
        </div>
      </form>
    </section>
  );
}
