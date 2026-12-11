"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { KpiCard } from "@/components/common/kpi-card";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DEFAULT_SOURCE_ID } from "@/mocks/knowledge";
import type { KnowledgeSource } from "@/types";

import { SourceDetail } from "./source-detail";
import { SourceList } from "./source-list";
import { useKnowledgeSources, useKnowledgeSummary } from "./use-knowledge";

/** Knowledge sources: what Relay may answer from, how ingestion is going, and what needs fixing. */
export function KnowledgePage() {
  const sources = useKnowledgeSources();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Knowledge sources"
        subtitle="What Relay may answer from. Every answer cites one of these."
        actions={
          // Visual only in the prototype. TODO: open the add-source flow once ingestion exists.
          <Button size="touch">
            <Plus aria-hidden />
            Add a source
          </Button>
        }
      />
      <Summary />
      {sources.isPending ? (
        <LoadingBlock label="Loading knowledge sources" />
      ) : sources.isError ? (
        <LoadError onRetry={() => void sources.refetch()} retrying={sources.isFetching}>
          Knowledge sources could not be loaded.
        </LoadError>
      ) : sources.data.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base text-muted-foreground">
          No knowledge sources are connected yet.
        </p>
      ) : (
        <Sources sources={sources.data} />
      )}
      <p className="text-sm text-muted-foreground">Sample data for the prototype.</p>
    </div>
  );
}

function Summary() {
  const summary = useKnowledgeSummary();
  if (summary.isPending) {
    return (
      <div role="status" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <span className="sr-only">Loading the summary</span>
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-24 bg-line-soft" />
        ))}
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
  const { data } = summary;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
      <KpiCard label="Sources connected" value={String(data.connected)} />
      <KpiCard label="Items indexed" value={data.itemsIndexed} />
      <KpiCard label="Need attention" value={String(data.needAttention)} tone={data.needAttention > 0 ? "warn" : "default"} />
      <KpiCard label="Last full sync" value={data.lastFullSync} />
    </div>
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
    <div className="flex flex-wrap items-start gap-6">
      <SourceList
        sources={sources}
        selectedId={selected.id}
        onSelect={(id) => {
          moveFocus.current = true;
          setSelectedId(id);
        }}
      />
      <SourceDetail
        key={selected.id}
        source={selected}
        resyncQueued={queued[selected.id] === true}
        onResync={() => setQueued((current) => ({ ...current, [selected.id]: true }))}
        headingRef={detailRef}
      />
    </div>
  );
}
