import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Horizontal progress through a few stages. `at` is the index of the current
 * stage; pass `stages.length` when everything is done and every bar turns green.
 */
export function StepperBar({
  stages,
  at,
  label,
  className,
}: {
  stages: string[];
  at: number;
  label: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cn("flex gap-1", className)}>
      {stages.map((stage, index) => {
        const state = index < at ? "done" : index === at ? "current" : "upcoming";
        return (
          <li
            key={stage}
            aria-current={state === "current" ? "step" : undefined}
            className="flex min-w-0 flex-1 flex-col gap-1.5"
          >
            <span
              aria-hidden
              className={cn(
                "h-1 rounded-full",
                state === "done" && "bg-ok",
                state === "current" && "bg-terra",
                state === "upcoming" && "bg-line",
              )}
            />
            <span
              className={cn(
                "flex items-center gap-1 text-[13px] leading-tight",
                state === "current" ? "font-bold text-ink" : "text-muted-foreground",
                state === "done" && "text-ok-ink",
              )}
            >
              {state === "done" && <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden />}
              {stage}
              {state !== "current" && <span className="sr-only">{state === "done" ? " (done)" : " (to come)"}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
