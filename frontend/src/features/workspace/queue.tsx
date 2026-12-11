"use client";

import { Pill, priorityTone } from "@/components/common/pill";
import { LoadError } from "@/components/common/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { useQueue } from "./use-workspace";

/** The technician's queue. Static cards in the prototype; the current incident is outlined. */
export function Queue({ currentId }: { currentId: string }) {
  const queue = useQueue();

  return (
    <section aria-labelledby="queue-heading" className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
      <h2 id="queue-heading" className="text-lg font-bold text-ink">
        My queue{queue.data ? ` · ${queue.data.length} open` : ""}
      </h2>
      {queue.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Loading your queue</span>
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-24 bg-line-soft" />
          ))}
        </div>
      ) : queue.isError ? (
        <LoadError onRetry={() => void queue.refetch()} retrying={queue.isFetching}>
          Your queue could not be loaded.
        </LoadError>
      ) : (
        <ul className="flex flex-col gap-2">
          {queue.data.map((item) => {
            const current = item.id === currentId;
            return (
              <li
                key={item.id}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "flex flex-col gap-1 rounded-[14px] border-2 bg-surface p-3",
                  current ? "border-terra shadow-card" : "border-line",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm text-muted-foreground">{item.id}</span>
                  <Pill tone={priorityTone(item.priority)}>{item.priority}</Pill>
                </span>
                <span className="text-[15px] font-semibold text-ink">{item.title}</span>
                <span className={cn("text-sm", item.urgent ? "font-semibold text-warn-ink" : "text-muted-foreground")}>
                  {item.sla}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
