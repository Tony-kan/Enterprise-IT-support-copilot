"use client";

import { CheckCircle2, ImagePlus, Info } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EMPLOYEE_SITE } from "@/mocks/organization";
import {
  CATEGORY_TEAM,
  DUPLICATE_HINT,
  IMPACT_PRIORITY,
  NEW_TICKET_ID,
  TICKET_CATEGORIES,
} from "@/mocks/tickets";
import type { Impact } from "@/types";

const IMPACT_OPTIONS: { value: Impact; label: string }[] = [
  { value: "me", label: "Just me" },
  { value: "team", label: "My team" },
  { value: "customers", label: "Customers are waiting" },
];

const fieldClass =
  "min-h-11 w-full rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink aria-invalid:border-danger-ink";

type Errors = { category?: string; summary?: string };

/**
 * Raise a ticket. In the prototype nothing is sent: submitting shows the
 * confirmation Relay would give, with the team and priority it would assign.
 */
export function NewTicketForm({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const [category, setCategory] = useState("");
  const [where, setWhere] = useState(EMPLOYEE_SITE);
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [impact, setImpact] = useState<Impact>("customers");
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const summaryRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (submitted) confirmationRef.current?.focus();
  }, [submitted]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!category) found.category = "Choose what it’s about.";
    if (!summary.trim()) found.summary = "Add a short summary.";
    setErrors(found);
    if (found.category) categoryRef.current?.focus();
    else if (found.summary) summaryRef.current?.focus();
    // TODO: create the ticket through the tickets API once it exists.
    else setSubmitted(true);
  }

  if (submitted) {
    return (
      <section
        aria-labelledby="ticket-logged"
        className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-6"
      >
        <CheckCircle2 className="size-10 text-ok" aria-hidden />
        <h2
          id="ticket-logged"
          ref={confirmationRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold text-ink outline-none"
        >
          Ticket <span className="font-mono">{NEW_TICKET_ID}</span> logged
        </h2>
        <p className="text-base text-ink-2">
          Relay sorted it to {CATEGORY_TEAM[category] ?? "the service desk"} as {IMPACT_PRIORITY[impact]}.
        </p>
        <Button variant="secondaryOutline" size="touch" onClick={onDone}>
          Back to my tickets
        </Button>
      </section>
    );
  }

  return (
    <section aria-labelledby="raise-heading" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="raise-heading" className="text-[22px] leading-tight font-bold text-ink">
          Raise a ticket
        </h2>
        <p className="text-[15px] text-muted-foreground">
          Most problems are quicker in{" "}
          <Link href="/chat" className="font-semibold text-terra-text underline underline-offset-4">
            Chat with Relay
          </Link>
          : it walks you through the fix and raises the ticket for you if it can’t.
        </p>
      </div>

      <div className="flex gap-3 rounded-xl border border-info-border bg-info-soft p-4 text-info-ink">
        <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="text-[15px]">
          This may already be reported:{" "}
          <Link
            href={`/tickets?ticket=${DUPLICATE_HINT.ticketId}`}
            className="font-mono font-semibold underline underline-offset-4"
          >
            {DUPLICATE_HINT.ticketId}
          </Link>{" "}
          “{DUPLICATE_HINT.title}” is open for {DUPLICATE_HINT.scope}. Add your store to it instead of a new
          ticket?
        </p>
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field id="ticket-category" label="What’s it about?" error={errors.category}>
          <select
            id="ticket-category"
            ref={categoryRef}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-invalid={errors.category ? true : undefined}
            aria-describedby={errors.category ? "ticket-category-error" : undefined}
            className={fieldClass}
          >
            <option value="">Choose one</option>
            {TICKET_CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field id="ticket-where" label="Where?">
          <input
            id="ticket-where"
            value={where}
            onChange={(event) => setWhere(event.target.value)}
            className={fieldClass}
          />
        </Field>

        <Field id="ticket-summary" label="Short summary" error={errors.summary}>
          <input
            id="ticket-summary"
            ref={summaryRef}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            aria-invalid={errors.summary ? true : undefined}
            aria-describedby={errors.summary ? "ticket-summary-error" : undefined}
            className={fieldClass}
          />
        </Field>

        <Field id="ticket-details" label="What’s happening?">
          <textarea
            id="ticket-details"
            rows={4}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            className={cn(fieldClass, "py-2")}
          />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-semibold text-ink">Who’s affected?</legend>
          <Segmented label="Who’s affected?" options={IMPACT_OPTIONS} value={impact} onChange={setImpact} />
        </fieldset>

        {/* Visual only in the prototype. TODO: attach files once uploads exist. */}
        <button
          type="button"
          className="flex min-h-11 w-fit items-center gap-2 rounded-[10px] border-2 border-dashed border-line-strong px-4 text-[15px] font-semibold text-ink-3 hover:bg-surface-2"
        >
          <ImagePlus className="size-5" aria-hidden />
          Add a photo or screenshot
        </button>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="submit" size="touch">
            Submit ticket
          </Button>
          <Button type="button" variant="secondaryOutline" size="touch" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
