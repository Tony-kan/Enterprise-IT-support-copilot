"use client";

import { Check } from "lucide-react";
import { type ReactNode, Suspense } from "react";

import { ChatBubble } from "@/components/common/chat-bubble";
import { Disclosure } from "@/components/common/disclosure";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { cn } from "@/lib/utils";
import { DEFAULT_SCENARIO_ID } from "@/mocks/scenarios";
import type { Scenario } from "@/types";

import { ChatDetails } from "./chat-details";
import { Composer } from "./composer";
import { OutcomeCard } from "./outcome-card";
import { ScenarioSwitcher } from "./scenario-switcher";
import { StepCard, StepOptions } from "./step-card";
import { useChatSession, useScenarios } from "./use-chat";

const TITLE = "Chat with Copilot";

/**
 * Chat with Copilot: guided troubleshooting over the sample scenarios
 * (workflows A–D). One centred column; the step card is the focal element and
 * everything Copilot used to get there is behind "How Copilot worked this out".
 */
export function ChatPage() {
  const scenarios = useScenarios();

  if (scenarios.isPending) return <LoadingBlock label="Loading the conversation" />;
  if (scenarios.isError) {
    return (
      <Column>
        <PageHeader title={TITLE} />
        <LoadError onRetry={() => void scenarios.refetch()} retrying={scenarios.isFetching}>
          Copilot could not load this conversation.
        </LoadError>
      </Column>
    );
  }
  return <ChatSession scenarios={scenarios.data} />;
}

function Column({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto flex w-full max-w-[720px] flex-col gap-6", className)}>{children}</div>;
}

function ChatSession({ scenarios }: { scenarios: Scenario[] }) {
  const { state, scenario, answer, restart, focusRef, detailsOpen, setDetailsOpen } = useChatSession(
    scenarios,
    DEFAULT_SCENARIO_ID,
  );

  if (!scenario) {
    return (
      <Column>
        <PageHeader title={TITLE} />
        <p className="text-base text-muted-foreground">There is no conversation to show.</p>
      </Column>
    );
  }

  const step = state.outcome === null ? scenario.steps[state.step] : undefined;

  return (
    <Column className="max-[599px]:pb-44">
      <PageHeader
        title={TITLE}
        actions={
          <Suspense fallback={null}>
            <ScenarioSwitcher scenarios={scenarios} value={scenario.id} onChange={restart} />
          </Suspense>
        }
      />

      <ChatBubble from="user">{scenario.ask}</ChatBubble>
      <ChatBubble from="assistant">
        <p>{scenario.intro}</p>
        <Disclosure
          showLabel="How Copilot worked this out"
          hideLabel="Hide details"
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          className="mt-1"
        >
          <ChatDetails scenario={scenario} />
        </Disclosure>
      </ChatBubble>

      {state.done.length > 0 && (
        <ol aria-label="Steps you have tried" className="ml-[42px] flex flex-col gap-1.5">
          {state.done.map((done) => (
            <li key={done.n} className="flex items-start gap-2 text-[15px] text-ink-3">
              <Check className="mt-0.5 size-4 shrink-0 text-ok" strokeWidth={2.5} aria-hidden />
              <span>
                {done.title} · {done.result}
              </span>
            </li>
          ))}
        </ol>
      )}

      {step ? (
        <StepCard
          key={`${scenario.id}-${state.step}`}
          step={step}
          index={state.step}
          total={scenario.steps.length}
          onAnswer={answer}
          headingRef={focusRef}
          optionsClassName="max-[599px]:hidden"
          animateIn={state.done.length > 0}
        />
      ) : state.outcome ? (
        <OutcomeCard
          key={`${scenario.id}-${state.outcome}`}
          outcome={state.outcome}
          scenario={scenario}
          stepsTried={state.done.length}
          headingRef={focusRef}
          onRestart={() => restart(scenario.id)}
        />
      ) : null}

      <Composer className="max-[599px]:hidden" />

      {/* Small screens: the answers and the composer stay within thumb reach. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] min-[600px]:hidden">
        {step && (
          <StepOptions
            options={step.options}
            onAnswer={answer}
            className="grid grid-cols-2 pt-0 [&>*]:min-h-12 [&>*]:whitespace-normal"
          />
        )}
        <Composer id="composer-compact" />
      </div>
    </Column>
  );
}
