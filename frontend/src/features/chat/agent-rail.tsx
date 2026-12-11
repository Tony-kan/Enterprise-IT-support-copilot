"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";
import { useId, useState } from "react";

import { StageTimeline } from "@/components/common/stage-timeline";
import { cn } from "@/lib/utils";
import type { Scenario } from "@/types";

import { type ChatState, railStages } from "./chat-machine";

/**
 * "What Relay is doing": the stages, how Relay read the problem, its sources
 * and the guardrail. On small screens it folds behind a disclosure button.
 */
export function AgentRail({ state, scenario }: { state: ChatState; scenario: Scenario }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <aside
      aria-label="What Relay is doing"
      className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 rounded-2xl border border-line bg-surface-2 p-5"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 items-center justify-between gap-2 text-left text-lg font-bold text-ink min-[600px]:hidden"
      >
        What Relay is doing
        <ChevronDown className={cn("size-5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      <div id={contentId} className={cn("flex-col gap-6", open ? "flex" : "hidden", "min-[600px]:flex")}>
        <section aria-labelledby="rail-doing" className="flex flex-col gap-4">
          <h2 id="rail-doing" className="text-lg font-bold text-ink max-[599px]:sr-only">
            What Relay is doing
          </h2>
          <StageTimeline stages={railStages(state, scenario)} />
        </section>

        <section
          aria-labelledby="rail-read"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
        >
          <h2 id="rail-read" className="text-base font-bold text-ink">
            How I read this
          </h2>
          <dl className="flex flex-col gap-2 text-[15px]">
            <div>
              <dt className="text-[13px] text-muted-foreground">Category</dt>
              <dd className="text-ink">{scenario.category}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">Priority</dt>
              <dd className="text-ink">{scenario.priority}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">Confidence</dt>
              <dd className="flex items-center gap-3 text-ink">
                <span className="font-semibold">{scenario.confidence}%</span>
                <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full rounded-full bg-terra"
                    style={{ width: `${scenario.confidence}%` }}
                  />
                </span>
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="rail-sources" className="flex flex-col gap-2">
          <h2 id="rail-sources" className="text-base font-bold text-ink">
            Sources I’m using
          </h2>
          <ul className="flex flex-col gap-2">
            {scenario.sources.map((source) => (
              <li key={source.id} className="flex flex-col text-[15px]">
                <span className="font-mono text-sm font-semibold text-terra-text">{source.id}</span>
                <span className="text-ink-2">{source.title}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="flex gap-2 rounded-xl bg-sidebar p-3 text-sm text-ink-2">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
          <span>{scenario.guard}</span>
        </p>
      </div>
    </aside>
  );
}
