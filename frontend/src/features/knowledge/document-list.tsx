"use client";

import { Pill } from "@/components/common/pill";
import { LIST_ROW, SELECTED_ROW } from "@/components/common/surfaces";
import type { KnowledgeDocument } from "@/lib/api/knowledge";
import { cn } from "@/lib/utils";

import { audienceSummary, processingLabel } from "./knowledge-text";

/** Library rows: title, category and version, who can read it, and whether a review is due. */
export function DocumentList({
  documents,
  selectedId,
  onSelect,
  empty,
}: {
  documents: KnowledgeDocument[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  empty: string;
}) {
  if (documents.length === 0) return <p className="px-3 py-2 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {documents.map((document) => {
        const selected = document.id === selectedId;
        return (
          <li key={document.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(document.id)}
              className={cn(LIST_ROW, "flex w-full flex-col gap-1", selected && SELECTED_ROW)}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-ink">{document.title}</span>
                {document.reviewDue && document.status === "active" && <Pill tone="warn">Review due</Pill>}
                {document.currentVersion.processingStatus !== "ready" && (
                  <Pill tone={processingLabel(document.currentVersion.processingStatus, null).tone}>
                    {processingLabel(document.currentVersion.processingStatus, null).text}
                  </Pill>
                )}
              </span>
              <span className="text-sm text-muted-foreground">
                {document.category?.name ?? "No category"} · v{document.currentVersion.number} ·{" "}
                {document.owner.name}
              </span>
              <span className="text-sm text-ink-3">Read by: {audienceSummary(document)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
