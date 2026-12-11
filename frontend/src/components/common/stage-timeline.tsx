import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export type TimelineStage = {
  label: string;
  detail?: string;
  state: "done" | "active" | "pending";
};

const TAG: Record<TimelineStage["state"], string> = { done: "Done", active: "Now", pending: "Next" };

/** A vertical list of stages joined by a line: done, the one happening now, and what is next. */
export function StageTimeline({ stages, className }: { stages: TimelineStage[]; className?: string }) {
  return (
    <ol className={cn("flex flex-col", className)}>
      {stages.map((stage, index) => (
        <li key={stage.label} className="relative flex gap-3 pb-5 last:pb-0">
          {index < stages.length - 1 && (
            <span
              aria-hidden
              className={cn(
                "absolute top-6 bottom-0 left-[11px] w-0.5",
                stage.state === "done" ? "bg-ok-border" : "bg-line",
              )}
            />
          )}
          <span
            aria-hidden
            className={cn(
              "relative mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
              stage.state === "done" && "bg-ok text-white",
              stage.state === "active" && "border-[3px] border-terra bg-surface",
              stage.state === "pending" && "border-2 border-line-strong bg-surface",
            )}
          >
            {stage.state === "done" && <Check className="size-3.5" strokeWidth={3} />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={cn(
                  "text-[15px] text-ink",
                  stage.state === "active" ? "font-bold" : "font-semibold",
                )}
              >
                {stage.label}
              </span>
              <span
                className={cn(
                  "shrink-0 text-[13px]",
                  stage.state === "active" ? "font-semibold text-terra-text" : "text-muted-foreground",
                )}
              >
                {TAG[stage.state]}
              </span>
            </div>
            {stage.detail && <span className="text-sm text-ink-2">{stage.detail}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}
