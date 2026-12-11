"use client";

import { CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { type Ref, useState } from "react";

import { FOCAL_CARD } from "@/components/common/surfaces";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Scenario } from "@/types";

import type { Outcome } from "./chat-machine";

const appear = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: "easeOut" },
} as const;

/** How the conversation ended: fixed in chat, or handed to IT. */
export function OutcomeCard({
  outcome,
  scenario,
  stepsTried,
  headingRef,
  onRestart,
}: {
  outcome: Exclude<Outcome, null>;
  scenario: Scenario;
  stepsTried: number;
  headingRef?: Ref<HTMLHeadingElement>;
  onRestart: () => void;
}) {
  if (outcome === "resolved") {
    return <ResolvedCard text={scenario.resolved} headingRef={headingRef} onRestart={onRestart} />;
  }
  const { ticket } = scenario;
  return (
    <motion.section {...appear} aria-labelledby="outcome-heading" className={cn(FOCAL_CARD, "flex flex-col gap-3")}>
      <div className="flex flex-col gap-1">
        <span className="font-mono text-[13px] font-semibold text-terra-text">{ticket.id}</span>
        <h2
          id="outcome-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold text-ink outline-none"
        >
          {ticket.heading}
        </h2>
      </div>
      <p className="text-base text-ink-2">{ticket.note}</p>
      <p className="text-[15px] text-muted-foreground">
        {ticket.next} · your {stepsTried} {stepsTried === 1 ? "step is" : "steps are"} on the ticket
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
        <Link href="/tickets" className={buttonVariants({ size: "touch" })}>
          Track this ticket
        </Link>
        <Button variant="ghostLink" className="text-base" onClick={onRestart}>
          Start again
        </Button>
      </div>
    </motion.section>
  );
}

function ResolvedCard({
  text,
  headingRef,
  onRestart,
}: {
  text: string;
  headingRef?: Ref<HTMLHeadingElement>;
  onRestart: () => void;
}) {
  // Kept from the first design (§11.3): Analytics' employee rating needs a source.
  // TODO: send the answer to the feedback API once it exists.
  const [helpful, setHelpful] = useState<"yes" | "no" | null>(null);
  return (
    <motion.section
      {...appear}
      aria-labelledby="outcome-heading"
      className="flex flex-col gap-3 rounded-[18px] bg-ok-soft px-6 py-[22px] max-sm:px-4"
    >
      <div className="flex items-center gap-2 text-ok-ink">
        <CheckCircle2 className="size-6 shrink-0" aria-hidden />
        <h2
          id="outcome-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold outline-none"
        >
          Sorted. You’re back up and running.
        </h2>
      </div>
      <p className="text-base text-ink-2">{text}</p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div role="group" aria-labelledby="helpful-label" className="flex flex-wrap items-center gap-2">
          <span id="helpful-label" className="text-[15px] text-ink-3">
            Did this help?
          </span>
          {(
            [
              ["yes", "Yes"],
              ["no", "No"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={helpful === value}
              onClick={() => setHelpful(value)}
              className={cn(
                "min-h-9 rounded-lg border px-3 text-sm font-semibold",
                helpful === value
                  ? "border-ok-border bg-surface text-ok-ink"
                  : "border-transparent text-ok-ink underline underline-offset-[3px] hover:bg-surface/60",
              )}
            >
              {label}
            </button>
          ))}
          {helpful && (
            <span role="status" className="text-sm text-muted-foreground">
              Thanks, noted.
            </span>
          )}
        </div>
        <Button variant="ghostLink" className="text-base" onClick={onRestart}>
          Start again
        </Button>
      </div>
    </motion.section>
  );
}
