"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { BarRow } from "@/components/common/bar-row";
import { Disclosure } from "@/components/common/disclosure";
import { KpiStat } from "@/components/common/kpi-stat";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { StatusDot } from "@/components/common/status-dot";
import { DIVIDER_LIST, FOCAL_CARD } from "@/components/common/surfaces";
import { cn } from "@/lib/utils";
import { getAnalytics } from "@/services/analytics";
import type { Analytics, EvalRun, RangeKey } from "@/types";

import { GATES_TEXT, passesGates, wholePercent } from "./gates";
import { WeeklyChart } from "./weekly-chart";

const RANGES: { value: RangeKey; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

const EVAL_COLUMNS = ["Grounded", "Right source in top 3", "Correct", "Breaches"];

/** Analytics & evaluation: how much Copilot solves, how good its answers are, and where it struggles. */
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

  return (
    <div className="flex max-w-[1000px] flex-col gap-10">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-[620px] flex-col gap-2">
          <h1 className="text-[32px] leading-[1.15] font-bold text-balance text-ink max-sm:text-[28px]">
            Copilot solves {current.self} of problems without a technician
          </h1>
          <p className="text-base text-muted-foreground">{current.headline}</p>
        </div>
        <Segmented label="Date range" size="compact" options={RANGES} value={range} onChange={setRange} />
      </header>

      <div role="group" aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-5">
        {current.kpis.map((kpi) => (
          <KpiStat key={kpi.label} label={kpi.label} value={kpi.value} delta={kpi.delta} />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-12 gap-y-10">
        <section aria-labelledby="weekly" className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <h2 id="weekly" className="text-lg font-bold text-ink">
            Solved without a ticket, by week
          </h2>
          <WeeklyChart weeks={data.weekly} />
        </section>
        <section aria-labelledby="by-category" className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <h2 id="by-category" className="text-lg font-bold text-ink">
            By category
          </h2>
          <div className="flex flex-col gap-3.5">
            {data.byCategory.map((row) => (
              <BarRow key={row.label} label={row.label} value={row.value} />
            ))}
          </div>
        </section>
      </div>

      <AnswerQuality runs={data.evalRuns} questions={data.evalQuestions} />

      <section aria-labelledby="struggles" className="flex flex-col gap-1">
        <h2 id="struggles" className="text-lg font-bold text-ink">
          Where Copilot struggles
        </h2>
        <ul className={DIVIDER_LIST}>
          {data.gaps.map((gap) => (
            <li key={gap.title} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
              <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
                <h3 className="text-base font-semibold text-ink">{gap.title}</h3>
                <p className="text-[15px] text-muted-foreground">{gap.body}</p>
              </div>
              <Link
                href={gap.href}
                className="inline-flex min-h-11 items-center text-[15px] text-terra-text underline underline-offset-[3px] hover:text-terra-ink"
              >
                {gap.cta}
                <span className="sr-only">: {gap.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted-foreground">Sample data for the prototype. These are not measurements.</p>
    </div>
  );
}

/** The latest evaluation run in one sentence, checked against the release gates; past runs on request. */
function AnswerQuality({ runs, questions }: { runs: EvalRun[]; questions: number }) {
  const latest = runs[0];
  return (
    <section aria-labelledby="evaluation" className={cn(FOCAL_CARD, "flex flex-col gap-3")}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="evaluation" className="text-lg font-bold text-ink">
          Answer quality
        </h2>
        {latest &&
          (passesGates(latest) ? (
            <StatusDot tone="ok" className="text-[15px] font-semibold text-ok-ink">
              All release gates passed · {latest.run}
            </StatusDot>
          ) : (
            <StatusDot tone="warn" className="text-[15px]">
              Release gates not met · {latest.run}
            </StatusDot>
          ))}
      </div>
      {latest ? (
        <p className="text-base text-ink-2">
          <strong className="text-ink">{wholePercent(latest.grounded)}</strong> of answers grounded in a source,{" "}
          <strong className="text-ink">{wholePercent(latest.correct)}</strong> fully correct,{" "}
          <strong className="text-ink">{latest.policyBreaches}</strong> policy{" "}
          {latest.policyBreaches === "1" ? "breach" : "breaches"} across {questions} test questions.
        </p>
      ) : (
        <p className="text-base text-muted-foreground">No evaluation has run yet.</p>
      )}
      {runs.length > 0 && (
        <Disclosure showLabel="See past runs" hideLabel="Hide history" regionClassName="flex flex-col gap-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[15px] whitespace-nowrap">
              <caption className="sr-only">Weekly evaluation runs</caption>
              <thead className="text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    Run
                  </th>
                  {EVAL_COLUMNS.map((column) => (
                    <th key={column} scope="col" className="py-2 pl-4 text-right font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runs.map((run, index) => (
                  <tr key={run.run} className="border-t border-line">
                    <th scope="row" className="py-2 pr-4 font-semibold text-ink">
                      {run.run}
                      {index === 0 && <span className="ml-2 text-[13px] font-normal text-muted-foreground">Latest</span>}
                    </th>
                    {[run.grounded, run.rightSourceTop3, run.correct, run.policyBreaches].map((value, column) => (
                      <td key={column} className="py-2 pl-4 text-right text-ink tabular-nums">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Kept from the first design (§11.3): "gates passed" should say what the gates are. */}
          <p className="text-sm text-muted-foreground">{GATES_TEXT}</p>
        </Disclosure>
      )}
    </section>
  );
}
