"use client";

import { Pill } from "@/components/common/pill";
import { cn } from "@/lib/utils";
import type { KnowledgeSource } from "@/types";

/** Every connected source as a selectable row. */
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
    <section aria-labelledby="sources-heading" className="flex min-w-0 flex-[999_1_480px] flex-col gap-3">
      <h2 id="sources-heading" className="text-xl font-bold text-ink">
        Sources
      </h2>
      <ul className="flex flex-col gap-2">
        {sources.map((source) => {
          const selected = source.id === selectedId;
          return (
            <li key={source.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(source.id)}
                className={cn(
                  "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[14px] border-2 bg-surface p-4 text-left transition-colors",
                  selected ? "border-terra shadow-card" : "border-line hover:border-line-strong",
                )}
              >
                <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
                  <span className="text-base font-semibold text-ink">{source.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {source.kind} · {source.items} · {source.audience}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <Pill tone={source.tone}>{source.status}</Pill>
                  <span className="text-[13px] text-muted-foreground">{source.synced}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
