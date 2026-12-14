"use client";

import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DEFAULT_SOURCE_ID } from "@/mocks/knowledge";
import type { KnowledgeSource } from "@/types";

import { SourceDetail } from "./source-detail";
import { SourceList } from "./source-list";
import { useKnowledgeSources, useKnowledgeSummary } from "./use-knowledge";

function Header() {
  return (
    <PageHeader
      title="Knowledge sources"
      actions={
        // Visual only in the prototype. TODO: open the add-source flow once ingestion exists.
        <Button variant="secondaryOutline" size="touch">
          Add source
        </Button>
      }
    />
  );
}

/** Knowledge sources: what Copilot may answer from, what needs fixing, and how ingestion is going. */
export function KnowledgePage() {
  const sources = useKnowledgeSources();

  return (
    <div className="flex flex-col gap-8">
      {sources.isPending ? (
        <div className="flex flex-col gap-5">
          <Header />
          <LoadingBlock label="Loading knowledge sources" />
        </div>
      ) : sources.isError ? (
        <div className="flex flex-col gap-5">
          <Header />
          <LoadError onRetry={() => void sources.refetch()} retrying={sources.isFetching}>
            Knowledge sources could not be loaded.
          </LoadError>
        </div>
      ) : sources.data.length === 0 ? (
        <div className="flex flex-col gap-5">
          <Header />
          <p className="text-base text-muted-foreground">No knowledge sources are connected yet.</p>
        </div>
      ) : (
        <Sources sources={sources.data} />
      )}
      <p className="text-sm text-muted-foreground">Sample data for the prototype.</p>
    </div>
  );
}

/** One sentence in place of the KPI row. Its failure is said, never shown as zero. */
function Summary() {
  const summary = useKnowledgeSummary();
  if (summary.isPending) {
    return (
      <div role="status">
        <span className="sr-only">Loading the summary</span>
        <Skeleton className="h-5 w-64 bg-line-soft" />
      </div>
    );
  }
  if (summary.isError) {
    return (
      <LoadError onRetry={() => void summary.refetch()} retrying={summary.isFetching}>
        The summary could not be loaded.
      </LoadError>
    );
  }
  return (
    <p className="text-[15px] text-muted-foreground">
      Copilot only answers from these. {summary.data.itemsIndexed} items, synced {summary.data.lastFullSync}.
    </p>
  );
}

function Sources({ sources }: { sources: KnowledgeSource[] }) {
  const [selectedId, setSelectedId] = useState(
    sources.some((source) => source.id === DEFAULT_SOURCE_ID) ? DEFAULT_SOURCE_ID : (sources[0]?.id ?? ""),
  );
  const [queued, setQueued] = useState<Record<string, boolean>>({});
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const selected = sources.find((source) => source.id === selectedId) ?? sources[0];

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selectedId]);

  if (!selected) return null;

  return (
    <Panes
      listClassName="@[820px]:flex-[1_1_340px]"
      detailClassName="@[820px]:flex-[999_1_440px]"
      list={
        <>
          <div className="flex flex-col gap-2">
            <Header />
            <Summary />
          </div>
          <SourceList
            sources={sources}
            selectedId={selected.id}
            onSelect={(id) => {
              moveFocus.current = true;
              setSelectedId(id);
            }}
          />
        </>
      }
      detail={
        <SourceDetail
          key={selected.id}
          source={selected}
          resyncQueued={queued[selected.id] === true}
          onResync={() => setQueued((current) => ({ ...current, [selected.id]: true }))}
          headingRef={detailRef}
        />
      }
    />
  );
}
