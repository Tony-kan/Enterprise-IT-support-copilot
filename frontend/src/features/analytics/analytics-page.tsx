"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BarRow } from "@/components/common/bar-row";
import { KpiCard } from "@/components/common/kpi-card";
import { PageHeader } from "@/components/common/page-header";
import { Pill } from "@/components/common/pill";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAnalytics } from "@/services/analytics";
import type { Analytics, RangeKey } from "@/types";

import { passesGates } from "./gates";
import { WeeklyChart } from "./weekly-chart";

const RANGES: { value: RangeKey; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

const EVAL_COLUMNS = [
  "Grounded in sources",
  "Right source in top 3",
  "Correct answer",
  "Policy breaches",
  "Risky actions blocked",
];

/** Analytics & evaluation: how much Relay solves, how good its answers are, and where it struggles. */
export function AnalyticsPage() {
  const analytics = useQuery({ queryKey: ["analytics"], queryFn: getAnalytics });

  if (analytics.isPending) return <LoadingBlock label="Loading analytics" />;
  if (analytics.isError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Analytics & evaluation" />
        <LoadError onRetry={() => void analytics.refetch()} retrying={analytics.isFetching}>
          Analytics could not be loaded.
        </LoadError>
      </div>
    );
  }
  return <AnalyticsView data={analytics.data} />;
}

function AnalyticsView({ data }: { data: Analytics }) {
  const [range, setRange] = useState<RangeKey>("7d");
  const current = data.ranges[range];
  const latest = data.evalRuns[0];
  const gatesPassed = latest ? passesGates(latest) : false;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <PageHeader
          title={`Relay now solves ${current.self} of problems without a technician`}
          subtitle={current.headline}
        />
        <Segmented label="Date range" options={RANGES} value={range} onChange={setRange} />
        <div role="group" aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
          {current.kpis.map((kpi) => (
            <KpiCard key={kpi.label} label={kpi.label} value={kpi.value} delta={kpi.delta} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        <section
          aria-labelledby="by-category"
          className="flex min-w-0 flex-[1_1_360px] flex-col gap-4 rounded-2xl border border-line bg-surface p-5"
        >
          <h2 id="by-category" className="text-xl font-bold text-ink">
            Self-resolution by category
          </h2>
          <div className="flex flex-col gap-3">
            {data.byCategory.map((row) => (
              <BarRow
                key={row.label}
                label={row.label}
                value={row.value}
                emphasis={row.lagging ? "muted" : "default"}
              />
            ))}
          </div>
          {data.byCategory
            .filter((row) => row.lagging)
            .map((row) => (
              <p key={row.label} className="text-sm text-ink-2">
                {row.lagging}
              </p>
            ))}
        </section>

        <section
          aria-labelledby="weekly"
          className="flex min-w-0 flex-[1_1_360px] flex-col gap-4 rounded-2xl border border-line bg-surface p-5"
        >
          <h2 id="weekly" className="text-xl font-bold text-ink">
            Self-resolution, last 12 weeks
          </h2>
          <WeeklyChart weeks={data.weekly} />
        </section>
      </div>

      <section aria-labelledby="evaluation" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="evaluation" className="text-xl font-bold text-ink">
            Answer quality: weekly evaluation
          </h2>
          {latest &&
            (gatesPassed ? (
              <Pill tone="ok">
                <CheckCircle2 className="size-4" aria-hidden />
                All release gates passed
              </Pill>
            ) : (
              <Pill tone="warn">
                <AlertTriangle className="size-4" aria-hidden />
                Release gates not met
              </Pill>
            ))}
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-[15px] whitespace-nowrap">
            <thead className="bg-surface-2 text-sm text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Run
                </th>
                {EVAL_COLUMNS.map((column) => (
                  <th key={column} scope="col" className="px-4 py-2.5 text-right font-semibold">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.evalRuns.map((run, index) => (
                <tr
                  key={run.run}
                  aria-current={index === 0 ? "true" : undefined}
                  className={cn("border-t border-line-soft", index === 0 && "bg-terra-soft/60 font-semibold")}
                >
                  <th scope="row" className="px-4 py-2.5 font-semibold text-ink">
                    {run.run}
                    {index === 0 && <span className="ml-2 text-[13px] font-normal text-muted-foreground">Latest</span>}
                  </th>
                  {[run.grounded, run.rightSourceTop3, run.correct, run.policyBreaches, run.riskyBlocked].map(
                    (value, column) => (
                      <td key={column} className="px-4 py-2.5 text-right text-ink tabular-nums">
                        {value}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">{data.gates}</p>
      </section>

      <section aria-labelledby="struggles" className="flex flex-col gap-3">
        <h2 id="struggles" className="text-xl font-bold text-ink">
          Where Relay struggles this week
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          {data.gaps.map((gap) => (
            <li key={gap.title} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
              <Pill tone={gap.tone}>{gap.tag}</Pill>
              <h3 className="text-base font-bold text-ink">{gap.title}</h3>
              <p className="flex-1 text-[15px] text-ink-2">{gap.body}</p>
              <Link href={gap.href} className={cn(buttonVariants({ variant: "ghostLink" }), "w-fit justify-start")}>
                {gap.cta}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted-foreground">Sample data for the prototype. These are not measurements.</p>
    </div>
  );
}
