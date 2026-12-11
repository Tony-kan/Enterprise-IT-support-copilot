"use client";

import { ArrowLeft, Check, CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";

import { ChatBubble } from "@/components/common/chat-bubble";
import { IdBadge } from "@/components/common/mono";
import { Pill, TONE_CLASSES } from "@/components/common/pill";
import { ProductMark } from "@/components/common/product-mark";
import { ProgressDots } from "@/components/common/progress-dots";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EMPLOYEE_SITE } from "@/mocks/organization";
import type { Scenario } from "@/types";

import { chatStatus, priorityCode } from "./chat-machine";
import { Composer } from "./composer";
import { StepOptions } from "./step-card";
import { useChatSession, useScenarios } from "./use-chat";

const appear = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: "easeOut" },
} as const;

/** The phone layout of the chat (390×844 reference), playing scenario D. */
export function MobileChat() {
  const scenarios = useScenarios();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-background">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface px-2 py-2">
        <Link href="/chat" aria-label="Back" className={buttonVariants({ variant: "ghost", size: "icon-touch" })}>
          <ArrowLeft aria-hidden />
        </Link>
        <ProductMark className="size-8 rounded-[9px]" />
        <div className="min-w-0 flex-1">
          <p className="text-base leading-tight font-bold text-ink">Relay</p>
          <p className="truncate text-[13px] text-muted-foreground">{EMPLOYEE_SITE}</p>
        </div>
        <Pill className="mr-2">Prototype</Pill>
      </header>
      {scenarios.isPending ? (
        <div className="p-4">
          <LoadingBlock label="Loading the conversation" />
        </div>
      ) : scenarios.isError ? (
        <div className="p-4">
          <LoadError onRetry={() => void scenarios.refetch()} retrying={scenarios.isFetching}>
            Relay could not load this conversation.
          </LoadError>
        </div>
      ) : (
        <MobileSession scenarios={scenarios.data} />
      )}
    </div>
  );
}

function MobileSession({ scenarios }: { scenarios: Scenario[] }) {
  const { state, scenario, answer, restart, focusRef } = useChatSession(scenarios, "D");
  if (!scenario) return <p className="p-4 text-base text-muted-foreground">There is no conversation to show.</p>;

  const status = chatStatus(state, scenario);
  const code = priorityCode(scenario.priority);
  const step = state.outcome === null ? scenario.steps[state.step] : undefined;
  const strip =
    state.outcome === "resolved"
      ? "Resolved"
      : state.outcome === "ticket"
        ? `Handed to ${scenario.ticket.team} · ${code}`
        : `Guiding you · step ${state.step + 1} of ${scenario.steps.length} · ${code}`;

  return (
    <>
      <p role="status" className={cn("px-4 py-2 text-[15px] font-semibold", TONE_CLASSES[status.tone])}>
        {strip}
        {step && <span className="sr-only">: {step.title}</span>}
      </p>

      <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-48">
        <ChatBubble from="user">{scenario.ask}</ChatBubble>
        <ChatBubble from="assistant">{scenario.intro}</ChatBubble>

        {state.done.length > 0 && (
          <ol aria-label="Steps you have done" className="flex flex-col gap-1.5">
            {state.done.map((done) => (
              <li key={done.n} className="flex items-start gap-2 text-sm text-ink-2">
                <Check className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={2.5} aria-hidden />
                <span>
                  {done.title} · {done.result.toLowerCase()}
                </span>
              </li>
            ))}
          </ol>
        )}

        {step ? (
          <motion.section
            key={state.step}
            {...appear}
            initial={state.done.length > 0 ? appear.initial : false}
            aria-labelledby="mobile-step"
            className="flex flex-col gap-2 rounded-2xl border border-terra-border bg-surface p-4 shadow-card"
          >
            <ProgressDots total={scenario.steps.length} current={state.step} />
            <h2
              id="mobile-step"
              ref={focusRef}
              tabIndex={-1}
              className="text-lg leading-tight font-bold text-ink outline-none"
            >
              {step.title}
            </h2>
            <p className="text-[15px] text-ink-2">{step.body}</p>
            <p className="text-[13px] text-muted-foreground">
              From <span className="font-mono">{step.src}</span>
            </p>
          </motion.section>
        ) : state.outcome === "resolved" ? (
          <motion.section
            key="resolved"
            {...appear}
            aria-labelledby="mobile-outcome"
            className="flex flex-col gap-2 rounded-2xl border border-ok-border bg-ok-soft p-4"
          >
            <div className="flex items-center gap-2 text-ok-ink">
              <CheckCircle2 className="size-5 shrink-0" aria-hidden />
              <h2 id="mobile-outcome" ref={focusRef} tabIndex={-1} className="text-lg font-bold outline-none">
                {scenario.resolved.split(". ")[0]}
              </h2>
            </div>
            <p className="text-[15px] text-ink-2">{scenario.resolved}</p>
            <Button variant="ghostLink" className="w-fit" onClick={() => restart("D")}>
              Start again
            </Button>
          </motion.section>
        ) : (
          <motion.section
            key="ticket"
            {...appear}
            aria-labelledby="mobile-outcome"
            className="flex flex-col gap-3 rounded-2xl border-2 border-terra-border bg-surface p-4 shadow-card"
          >
            <h2 id="mobile-outcome" ref={focusRef} tabIndex={-1} className="text-lg font-bold text-ink outline-none">
              {scenario.ticket.heading}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <IdBadge>{scenario.ticket.id}</IdBadge>
              <Pill tone="danger">{code}</Pill>
            </div>
            <p className="text-[15px] text-ink-2">{scenario.ticket.note}</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/tickets" className={buttonVariants({ size: "touch" })}>
                Track this ticket
              </Link>
              <Button variant="secondaryOutline" size="touch" onClick={() => restart("D")}>
                Start again
              </Button>
            </div>
          </motion.section>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-[430px] flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {step && (
          <StepOptions
            options={step.options}
            onAnswer={answer}
            className="grid grid-cols-2 pt-0 [&>*]:min-h-12 [&>*]:whitespace-normal"
          />
        )}
        <Composer compact />
      </div>
    </>
  );
}
