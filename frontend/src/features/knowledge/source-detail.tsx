"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import type { Ref } from "react";

import { Pill } from "@/components/common/pill";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { INGESTION_STAGES } from "@/mocks/knowledge";
import type { KnowledgeSource, StageState } from "@/types";

const DOT: Record<StageState, string> = {
  done: "bg-ok",
  warn: "bg-warn-dot",
  active: "bg-terra",
  todo: "bg-line-strong",
};

const STATE_TEXT: Record<StageState, string> = {
  done: "done",
  warn: "needs attention",
  active: "in progress",
  todo: "waiting",
};

/** One source: its ingestion pipeline, what needs fixing, and who can see it. */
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
    <article
      aria-labelledby="source-name"
      className="flex min-w-0 flex-[1_1_380px] flex-col gap-5 rounded-2xl border border-line bg-surface p-5"
    >
      <header className="flex flex-col gap-1.5">
        <Pill tone={source.tone}>{source.status}</Pill>
        <h2
          id="source-name"
          ref={headingRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold text-ink outline-none"
        >
          {source.name}
        </h2>
        <p className="text-[15px] text-muted-foreground">
          {source.kind} · <span className="font-mono text-sm">{source.path}</span>
        </p>
      </header>

      <section aria-labelledby="ingestion-heading" className="flex flex-col gap-2">
        <h3 id="ingestion-heading" className="text-lg font-bold text-ink">
          Ingestion
        </h3>
        <ol aria-labelledby="ingestion-heading" className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {INGESTION_STAGES.map((stage, index) => {
            const state = source.stages[index] ?? "todo";
            return (
              <li key={stage} className="flex items-center gap-3 px-3 py-2.5">
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[state])} />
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

      {source.issues.length > 0 && (
        <section aria-labelledby="attention-heading" className="flex flex-col gap-2">
          <h3 id="attention-heading" className="text-lg font-bold text-ink">
            Needs attention
          </h3>
          <ul className="flex flex-col gap-2">
            {source.issues.map((issue) => (
              <li
                key={issue.doc}
                className="flex flex-col gap-2 rounded-xl border border-warn-border bg-warn-soft p-3"
              >
                <span className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn-ink" aria-hidden />
                  <span className="flex flex-col gap-0.5">
                    <span className="font-mono text-sm font-semibold break-all text-ink">{issue.doc}</span>
                    <span className="text-[15px] text-ink-2">{issue.why}</span>
                  </span>
                </span>
                {/* Visual only in the prototype. TODO: wire to the ingestion API. */}
                <span className="flex flex-wrap gap-2 pl-6">
                  <Button variant="secondaryOutline" size="touch">
                    {issue.fix}
                  </Button>
                  <Button variant="ghost" size="touch" className="text-ink-3">
                    Exclude
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="grid gap-3 rounded-xl bg-surface-2 p-4 sm:grid-cols-2">
        {(
          [
            ["Who can see answers from it", source.audience],
            ["Sync schedule", source.schedule],
            ["Owner", source.owner],
            ["Cited this week", source.cited],
          ] as const
        ).map(([term, value]) => (
          <div key={term} className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted-foreground">{term}</dt>
            <dd className="text-[15px] font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        {/* TODO: queue a re-sync through the ingestion API. */}
        <Button size="touch" onClick={onResync} disabled={resyncQueued}>
          <RefreshCw aria-hidden />
          {resyncQueued ? "Re-sync queued" : "Re-sync now"}
        </Button>
        {/* Visual only in the prototype. TODO: open a retrieval test against this source. */}
        <Button variant="secondaryOutline" size="touch">
          Test a question
        </Button>
      </div>
    </article>
  );
}
