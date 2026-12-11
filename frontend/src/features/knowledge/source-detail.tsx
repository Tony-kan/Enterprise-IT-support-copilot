"use client";

import type { Ref } from "react";

import { DIVIDER_LIST, FOCAL_CARD } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { midSentence } from "@/lib/text";
import { cn } from "@/lib/utils";
import { INGESTION_STAGES } from "@/mocks/knowledge";
import type { KnowledgeSource, StageState } from "@/types";

const DOT: Record<StageState, string> = {
  done: "bg-ok",
  warn: "bg-warn-dot",
  active: "bg-info",
  todo: "bg-line-strong",
};

const STATE_TEXT: Record<StageState, string> = {
  done: "done",
  warn: "needs attention",
  active: "in progress",
  todo: "waiting",
};

/** One source: who it is for, what needs fixing first, then how ingestion is going. */
export function SourceDetail({
  source,
  resyncQueued,
  onResync,
  headingRef,
}: {
  source: KnowledgeSource;
  resyncQueued: boolean;
  onResync: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <article aria-labelledby="source-name" className="flex max-w-[600px] min-w-0 flex-col gap-7">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-[13px] break-all text-muted-foreground">
          {source.kind} · {source.path}
        </p>
        <h2
          id="source-name"
          ref={headingRef}
          tabIndex={-1}
          className="text-[28px] leading-tight font-bold text-ink outline-none"
        >
          {source.name}
        </h2>
        <p className="text-base text-ink-2">
          Visible to {midSentence(source.audience)} · syncs {midSentence(source.schedule)} · owned by {source.owner}
        </p>
      </header>

      {source.issues.length > 0 && (
        <section aria-labelledby="attention-heading" className="flex flex-col gap-3">
          <h3 id="attention-heading" className="text-lg font-bold text-ink">
            Needs your attention
          </h3>
          <ul className="flex flex-col gap-3">
            {source.issues.map((issue) => (
              <li key={issue.doc} className={cn(FOCAL_CARD, "flex flex-wrap items-center gap-x-4 gap-y-3")}>
                <span className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                  <span className="font-mono text-sm font-semibold break-all text-ink">{issue.doc}</span>
                  <span className="text-[15px] text-ink-2">{issue.why}</span>
                </span>
                {/* Secondary, not filled: a source can have several issues, and only one
                    filled button may be in view (§11.3). Visual only in the prototype.
                    TODO: wire to the ingestion API. */}
                <Button variant="secondaryOutline" size="touch">
                  {issue.fix}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="ingestion-heading" className="flex flex-col gap-1">
        <h3 id="ingestion-heading" className="text-lg font-bold text-ink">
          Ingestion
        </h3>
        <ol aria-labelledby="ingestion-heading" className={DIVIDER_LIST}>
          {INGESTION_STAGES.map((stage, index) => {
            const state = source.stages[index] ?? "todo";
            return (
              <li key={stage} className="flex items-center gap-3">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[state])} />
                <span className="flex-1 text-[15px] text-ink">
                  {stage}
                  <span className="sr-only">: {STATE_TEXT[state]}</span>
                </span>
                <span
                  className={cn(
                    "text-right text-sm",
                    state === "warn" ? "font-semibold text-warn-ink" : "text-muted-foreground",
                  )}
                >
                  {source.stageNotes[index]}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* TODO: queue a re-sync through the ingestion API. */}
        <Button variant="secondaryOutline" size="touch" onClick={onResync} disabled={resyncQueued}>
          {resyncQueued ? "Re-sync queued" : "Re-sync now"}
        </Button>
        <span className="text-sm text-muted-foreground">Cited {source.cited} this week</span>
      </div>
    </article>
  );
}
