"use client";

import { CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { type Ref, useState } from "react";

import { IdBadge } from "@/components/common/mono";
import { buttonVariants } from "@/components/ui/button";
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
}: {
  outcome: Exclude<Outcome, null>;
  scenario: Scenario;
  stepsTried: number;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  if (outcome === "resolved") {
    return <ResolvedCard text={scenario.resolved} headingRef={headingRef} />;
  }
  const { ticket } = scenario;
  return (
    <motion.section
      {...appear}
      aria-labelledby="outcome-heading"
      className="flex flex-col gap-4 rounded-2xl border-2 border-terra-border bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2
          id="outcome-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold text-ink outline-none"
        >
          {ticket.heading}
        </h2>
        <IdBadge>{ticket.id}</IdBadge>
      </div>
      <p className="text-base text-ink-2">{ticket.note}</p>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Detail term="Team" value={ticket.team} />
        <Detail term="Priority" value={ticket.priority} />
        <Detail term="What happens next" value={ticket.next} />
        <Detail
          term="Sent with the ticket"
          value={`Your words + ${stepsTried} ${stepsTried === 1 ? "step" : "steps"} you tried`}
        />
      </dl>
      <Link href="/tickets" className={cn(buttonVariants({ size: "touch" }), "w-fit")}>
        View in My tickets
      </Link>
    </motion.section>
  );
}

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="text-base font-semibold text-ink">{value}</dd>
    </div>
  );
}

function ResolvedCard({ text, headingRef }: { text: string; headingRef?: Ref<HTMLHeadingElement> }) {
  const [helpful, setHelpful] = useState<"yes" | "no" | null>(null);
  return (
    <motion.section
      {...appear}
      aria-labelledby="outcome-heading"
      className="flex flex-col gap-3 rounded-2xl border border-ok-border bg-ok-soft p-5"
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
      <div className="flex flex-wrap items-center gap-2">
        <span id="helpful-label" className="text-[15px] font-semibold text-ok-ink">
          Was this helpful?
        </span>
        <div role="group" aria-labelledby="helpful-label" className="flex gap-2">
          {(
            [
              ["yes", "Yes"],
              ["no", "Not really"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={helpful === value}
              onClick={() => setHelpful(value)}
              className={cn(
                "min-h-11 rounded-[10px] border px-4 text-[15px] font-semibold",
                helpful === value
                  ? "border-ok bg-ok text-white"
                  : "border-ok-border bg-surface text-ok-ink hover:bg-surface-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
