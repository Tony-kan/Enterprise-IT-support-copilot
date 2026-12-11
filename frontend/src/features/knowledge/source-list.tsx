"use client";

import { dotTone, StatusDot } from "@/components/common/status-dot";
import { LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import { cn } from "@/lib/utils";
import type { KnowledgeSource } from "@/types";

/** Every connected source as a borderless, selectable row: name and size, status on the right. */
export function SourceList({
  sources,
  selectedId,
  onSelect,
}: {
  sources: KnowledgeSource[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul aria-label="Sources" className="flex flex-col gap-1">
      {sources.map((source) => {
        const selected = source.id === selectedId;
        return (
          <li key={source.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(source.id)}
              className={cn(LIST_ROW, "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1", selected && SELECTED_ROW)}
            >
              <span className="flex min-w-0 flex-[1_1_180px] flex-col gap-0.5">
                <span className="text-base font-semibold text-ink">{source.name}</span>
                <span className="text-sm text-muted-foreground">{source.items}</span>
              </span>
              <StatusDot tone={dotTone(source.tone)} className="text-sm">
                {source.status}
              </StatusDot>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
