"use client";

import { Check } from "lucide-react";
import { Suspense } from "react";

import { ChatBubble } from "@/components/common/chat-bubble";
import { PageHeader } from "@/components/common/page-header";
import { Pill, TONE_CLASSES } from "@/components/common/pill";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEFAULT_SCENARIO_ID } from "@/mocks/scenarios";
import type { Scenario } from "@/types";

import { AgentRail } from "./agent-rail";
import { chatStatus } from "./chat-machine";
import { Composer } from "./composer";
import { OutcomeCard } from "./outcome-card";
import { ScenarioSwitcher } from "./scenario-switcher";
import { StepCard, StepOptions } from "./step-card";
import { useChatSession, useScenarios } from "./use-chat";

const TITLE = "Chat with Relay";
const SUBTITLE =
  "Describe the problem in your own words. Relay finds the fix or gets the right person on it.";

/** Chat with Relay: guided troubleshooting over the sample scenarios (workflows A–D). */
export function ChatPage() {
  const scenarios = useScenarios();

  if (scenarios.isPending) return <LoadingBlock label="Loading the conversation" />;
  if (scenarios.isError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={TITLE} subtitle={SUBTITLE} />
        <LoadError onRetry={() => void scenarios.refetch()} retrying={scenarios.isFetching}>
          Relay could not load this conversation.
        </LoadError>
      </div>
    );
  }
  return <ChatSession scenarios={scenarios.data} />;
}

function ChatSession({ scenarios }: { scenarios: Scenario[] }) {
  const { state, scenario, answer, restart, focusRef } = useChatSession(scenarios, DEFAULT_SCENARIO_ID);

  if (!scenario) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={TITLE} subtitle={SUBTITLE} />
        <p className="text-base text-muted-foreground">There is no conversation to show.</p>
      </div>
    );
  }

  const status = chatStatus(state, scenario);
  const step = state.outcome === null ? scenario.steps[state.step] : undefined;
  // The status is announced once: the pill on wide screens, the strip on small ones.
  const statusText = (
    <>
      {status.label}
      {step && <span className="sr-only">: {step.title}</span>}
    </>
  );

  return (
    <div className="flex flex-col gap-6 max-[599px]:pb-44">
      <PageHeader
        title={TITLE}
        subtitle={SUBTITLE}
        actions={
          <span role="status" className="max-[599px]:hidden">
            <Pill tone={status.tone} className="px-3 py-1 text-sm">
              {statusText}
            </Pill>
          </span>
        }
      />
      <p
        role="status"
        className={cn(
          "-mx-[clamp(16px,3vw,40px)] px-[clamp(16px,3vw,40px)] py-2 text-[15px] font-semibold min-[600px]:hidden",
          TONE_CLASSES[status.tone],
        )}
      >
        {statusText}
      </p>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-5">
          <Suspense fallback={null}>
            <ScenarioSwitcher scenarios={scenarios} value={scenario.id} onChange={restart} />
          </Suspense>

          <ChatBubble from="user">{scenario.ask}</ChatBubble>
          <ChatBubble from="assistant">
            <p>{scenario.intro}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Based on {scenario.sources.length} CRDG sources
              <span className="max-[599px]:hidden"> · see the panel on the right</span>
            </p>
          </ChatBubble>

          {state.done.length > 0 && (
            <ol aria-label="Steps you have done" className="ml-11 flex flex-col gap-2">
              {state.done.map((done) => (
                <li key={done.n} className="flex gap-2">
                  <Check className="mt-0.5 size-5 shrink-0 text-ok" strokeWidth={2.5} aria-hidden />
                  <div className="flex flex-col">
                    <span className="text-[15px] font-semibold text-ink">
                      Step {done.n} · {done.title}
                    </span>
                    <span className="text-sm text-muted-foreground">You said: {done.result}</span>
                  </div>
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
            />
          ) : null}

          {state.outcome && (
            <Button
              variant="ghostLink"
              className="w-fit text-base"
              onClick={() => restart(scenario.id)}
            >
              Start this scenario again
            </Button>
          )}

          <Composer className="max-[599px]:hidden" />
        </div>

        <AgentRail state={state} scenario={scenario} />
      </div>

      {/* Small screens: quick replies and the composer stay at the bottom. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] min-[600px]:hidden">
        {step && (
          <StepOptions
            options={step.options}
            onAnswer={answer}
            className="grid grid-cols-2 pt-0 [&>*]:min-h-12 [&>*]:whitespace-normal"
          />
        )}
        <Composer compact />
      </div>
    </div>
  );
}
