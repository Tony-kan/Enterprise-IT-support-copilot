"use client";

import { useId, useState } from "react";

import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { eventTime } from "@/features/tickets/ticket-text";
import { AUDIT_AREAS, type AuditArea } from "@/lib/api/admin";

import { AUDIT_AREA_LABEL, auditActor, auditSummary } from "./admin-text";
import { useAuditLog } from "./use-admin";

/** The audit log, newest first, a page at a time. */
export function AuditPanel() {
  const [area, setArea] = useState<AuditArea | "">("");
  const log = useAuditLog(area);
  const areaId = useId();
  const entries = log.data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <section aria-labelledby="audit-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="audit-heading" className="text-lg font-bold text-ink">
          Audit log
        </h2>
        <p className="text-[15px] text-muted-foreground">
          Who changed what, and every refused request. Entries cannot be edited or removed.
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={areaId} className="text-[15px] font-semibold text-ink">
          Area
        </label>
        <select
          id={areaId}
          className="min-h-11 w-fit rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink"
          value={area}
          onChange={(event) => setArea(event.target.value as AuditArea | "")}
        >
          <option value="">Everything</option>
          {AUDIT_AREAS.map((value) => (
            <option key={value} value={value}>
              {AUDIT_AREA_LABEL[value]}
            </option>
          ))}
        </select>
      </div>
      {log.isPending ? (
        <LoadingBlock label="Loading the audit log" />
      ) : log.isError && entries.length === 0 ? (
        <LoadError onRetry={() => void log.refetch()} retrying={log.isFetching}>
          The audit log could not be loaded.
        </LoadError>
      ) : entries.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">Nothing recorded{area ? " in this area" : ""} yet.</p>
      ) : (
        <>
          <ul className={DIVIDER_LIST}>
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
                  <span className="text-[15px] text-ink">{auditSummary(entry)}</span>
                  <span className="text-sm text-muted-foreground">{auditActor(entry)}</span>
                </div>
                <time dateTime={entry.occurredAt} className="text-sm text-muted-foreground tabular-nums">
                  {eventTime(entry.occurredAt)}
                </time>
              </li>
            ))}
          </ul>
          {log.isFetchNextPageError && (
            <p role="alert" className="text-sm font-semibold text-danger-ink">
              Older entries could not be loaded. Try again.
            </p>
          )}
          {log.hasNextPage && (
            <Button
              variant="secondaryOutline"
              size="touch"
              className="w-fit"
              disabled={log.isFetchingNextPage}
              onClick={() => void log.fetchNextPage()}
            >
              {log.isFetchingNextPage ? "Loading…" : "Show older entries"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
