"use client";

import { LoadError } from "@/components/common/query-state";
import { GROUP_LABEL, LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { useQueue } from "./use-workspace";

/** The technician's queue. Static rows in the prototype; the current incident is the tinted one. */
export function Queue({ currentId }: { currentId: string }) {
  const queue = useQueue();

  return (
    <section aria-labelledby="queue-heading" className="flex min-w-0 flex-col gap-2">
      <h2 id="queue-heading" className={cn(GROUP_LABEL, "px-3")}>
        My queue{queue.data ? ` · ${queue.data.length}` : ""}
      </h2>
      {queue.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Loading your queue</span>
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-16 bg-line-soft" />
          ))}
        </div>
      ) : queue.isError ? (
        <LoadError onRetry={() => void queue.refetch()} retrying={queue.isFetching}>
          Your queue could not be loaded.
        </LoadError>
      ) : (
        <ul className="flex flex-col gap-1">
          {queue.data.map((item) => {
            const current = item.id === currentId;
            return (
              <li
                key={item.id}
                aria-current={current ? "true" : undefined}
                className={cn(LIST_ROW, "flex flex-col gap-1 hover:bg-transparent", current && SELECTED_ROW)}
              >
                <span className="text-[15px] font-semibold text-ink">{item.title}</span>
                <span className={cn("text-sm", item.urgent ? "font-semibold text-warn-ink" : "text-muted-foreground")}>
                  {item.priority} · {item.sla}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
