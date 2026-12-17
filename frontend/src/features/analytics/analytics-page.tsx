"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { BarRow } from "@/components/common/bar-row";
import { KpiStat } from "@/components/common/kpi-stat";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { StatusDot } from "@/components/common/status-dot";
import { DIVIDER_LIST, FOCAL_CARD } from "@/components/common/surfaces";
import { eventTime } from "@/features/tickets/ticket-text";
import { ANALYTICS_WINDOWS, type AnalyticsOverview, type AnalyticsWindow } from "@/lib/api/admin";
import { cn } from "@/lib/utils";
import { getAnalytics } from "@/services/analytics";

import { countDelta, FEATURE_LABEL, hours, metric, minutes, money, number, percent, share } from "./analytics-text";

const RANGES = ANALYTICS_WINDOWS.map((days) => ({ value: String(days), label: `${days} days` }));
const SECTION_TITLE = "text-lg font-bold text-ink";
const NOTE = "text-[15px] text-muted-foreground";

/** Analytics & evaluation (§7.9): counted by the backend from what the application recorded. */
export function AnalyticsPage() {
  const [days, setDays] = useState<AnalyticsWindow>(7);
  const analytics = useQuery({
    queryKey: ["analytics", days],
    queryFn: () => getAnalytics(days),
    // Keep the last window on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

  return (
    <div className="flex max-w-[1000px] flex-col gap-10">
      <PageHeader
        title="Analytics & evaluation"
        subtitle={`How support went over the last ${days} days, and whether Copilot’s answers can be trusted.`}
        actions={
          <Segmented
            label="Date range"
            size="compact"
            options={RANGES}
            value={String(days)}
            onChange={(value) => setDays(Number(value) as AnalyticsWindow)}
          />
        }
      />
      {analytics.isPending ? (
        <LoadingBlock label="Loading analytics" />
      ) : analytics.isError ? (
        <LoadError onRetry={() => void analytics.refetch()} retrying={analytics.isFetching}>
          Analytics could not be loaded.
        </LoadError>
      ) : (
        <div aria-busy={analytics.isPlaceholderData} className="flex flex-col gap-10">
          <AnalyticsView data={analytics.data} />
        </div>
      )}
    </div>
  );
}

function AnalyticsView({ data }: { data: AnalyticsOverview }) {
  const { support, copilot, knowledge, ai, quality, days } = data;
  const finished = copilot.guided.resolved + copilot.guided.unresolved;
  const finishedBefore = copilot.guidedPrevious.resolved + copilot.guidedPrevious.unresolved;
  const worked = share(copilot.guided.resolved, finished);
  const workedBefore = share(copilot.guidedPrevious.resolved, finishedBefore);
  const repliesTotal =
    copilot.replies.answered +
    copilot.replies.notFound +
    copilot.replies.searchUnavailable +
    copilot.replies.answerUnavailable +
    copilot.clarified;

  return (
    <>
      <div role="group" aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-6 gap-y-6">
        <KpiStat label="Tickets raised" value={number(support.raised.current)} delta={countDelta(support.raised, days)} />
        <KpiStat label="Tickets resolved" value={number(support.resolved.current)} delta={countDelta(support.resolved, days)} />
        <KpiStat label="Open now" value={number(support.openNow)} />
        <KpiStat
          label="Conversations with Copilot"
          value={number(copilot.conversations.current)}
          delta={countDelta(copilot.conversations, days)}
        />
        <KpiStat
          label="Guided fixes that worked"
          value={worked ?? "—"}
          delta={
            worked
              ? `${copilot.guided.resolved} of ${finished} finished${workedBefore ? ` · ${workedBefore} before` : ""}`
              : "None finished yet"
          }
        />
        <KpiStat label="Median first response" value={minutes(support.medianFirstResponseMinutes)} />
        <KpiStat label="Median time to resolve" value={hours(support.medianResolutionHours)} />
      </div>

      <div className="flex flex-wrap gap-x-12 gap-y-10">
        <section aria-labelledby="by-category" className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="by-category" className={SECTION_TITLE}>
              What people report
            </h2>
            <p className={NOTE}>Share of the tickets raised, by category.</p>
          </div>
          {support.byCategory.length === 0 ? (
            <p className={NOTE}>No tickets were raised.</p>
          ) : (
            <div className="flex flex-col gap-3.5">
              {support.byCategory.map((row) => (
                <BarRow
                  key={row.name ?? "none"}
                  label={`${row.name ?? "Not yet categorised"} · ${row.raised} raised, ${row.resolved} resolved`}
                  value={Math.round((row.raised / Math.max(1, support.raised.current)) * 100)}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="tickets-flow" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
          <h2 id="tickets-flow" className={SECTION_TITLE}>
            How tickets moved
          </h2>
          <ul className={DIVIDER_LIST}>
            <Figure label="Raised through Copilot’s handover" value={support.raisedFromChat} />
            <Figure
              label="Escalated to another team"
              value={support.escalated}
              note={share(support.escalated, support.raised.current) ?? undefined}
            />
            <Figure label="Still waiting for anyone in IT" value={support.awaitingResponse} />
            <Figure label="Handovers sent from chat" value={copilot.handoversSent} />
          </ul>
        </section>
      </div>

      <section aria-labelledby="replies" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="replies" className={SECTION_TITLE}>
            Copilot’s replies
          </h2>
          <p className={NOTE}>
            {number(copilot.questions)} questions asked, each with one reply: a guided fix counts once, however many
            steps it walks through. A restricted document reads like no document, so “nothing found” can mean the
            document exists for someone else.
          </p>
        </div>
        <ul className={DIVIDER_LIST}>
          <Figure label="Answered from the documents" value={copilot.replies.answered} total={repliesTotal} />
          <Figure label="Asked a clarifying question first" value={copilot.clarified} total={repliesTotal} />
          <Figure label="Nothing found" value={copilot.replies.notFound} total={repliesTotal} />
          <Figure label="Search could not finish" value={copilot.replies.searchUnavailable} total={repliesTotal} />
          <Figure label="Found sources, but no answer could be written" value={copilot.replies.answerUnavailable} total={repliesTotal} />
        </ul>
      </section>

      <section aria-labelledby="gaps" className={cn(FOCAL_CARD, "flex flex-col gap-3")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="gaps" className={SECTION_TITLE}>
            Knowledge gaps
          </h2>
          <Link
            href="/knowledge"
            className="inline-flex min-h-11 items-center text-[15px] text-terra-text underline underline-offset-[3px] hover:text-terra-ink"
          >
            Open the knowledge library
          </Link>
        </div>
        <p className={NOTE}>
          {knowledge.gaps === 0
            ? "Every question had a document to answer from."
            : `${number(knowledge.gaps)} ${knowledge.gaps === 1 ? "question" : "questions"} found no document. The latest, as asked and without who asked:`}
        </p>
        {knowledge.recentGaps.length > 0 && (
          <ul className={DIVIDER_LIST}>
            {knowledge.recentGaps.map((gap) => (
              <li key={`${gap.askedAt}-${gap.question}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <q className="min-w-0 flex-[1_1_320px] text-[15px] text-ink">{gap.question}</q>
                <time dateTime={gap.askedAt} className="text-sm text-muted-foreground">
                  {eventTime(gap.askedAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-x-12 gap-y-10">
        <section aria-labelledby="cited" className="flex min-w-0 flex-[1_1_380px] flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="cited" className={SECTION_TITLE}>
              Most cited documents
            </h2>
            <p className={NOTE}>In answers, guided fixes and investigations.</p>
          </div>
          {knowledge.mostCited.length === 0 ? (
            <p className={NOTE}>No document was cited.</p>
          ) : (
            <ul className={DIVIDER_LIST}>
              {knowledge.mostCited.map((document) => (
                <li key={document.id} className="flex items-baseline justify-between gap-4">
                  <span className="text-[15px] text-ink">
                    {document.title}
                    {document.archived && <span className="text-muted-foreground"> (archived)</span>}
                  </span>
                  <span className="text-[15px] font-semibold text-ink tabular-nums">{number(document.citations)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="processing" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
          <h2 id="processing" className={SECTION_TITLE}>
            Document processing
          </h2>
          <ul className={DIVIDER_LIST}>
            <Figure label="Processed and searchable" value={knowledge.processed.ready} />
            <Figure label="Failed" value={knowledge.processed.failed} warn={knowledge.processed.failed > 0} />
            <Figure label="Waiting now" value={knowledge.waiting} />
            <Figure label="Past their review date" value={knowledge.overdueReviews} warn={knowledge.overdueReviews > 0} />
          </ul>
          {knowledge.failures.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-semibold text-ink">Latest failures</h3>
              <ul className="flex flex-col gap-1.5">
                {knowledge.failures.map((failure) => (
                  <li key={`${failure.documentId}-${failure.version}`} className="text-[15px] text-ink-2">
                    {failure.title}, version {failure.version}: {failure.error ?? "no reason recorded"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {knowledge.overdue.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-semibold text-ink">Due for review</h3>
              <ul className="flex flex-col gap-1.5">
                {knowledge.overdue.map((document) => (
                  <li key={document.id} className="text-[15px] text-ink-2">
                    {document.title}, due {new Date(`${document.nextReviewOn}T00:00:00`).toLocaleDateString("en-GB")}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <AiUse ai={ai} />
      <Quality quality={quality} />
    </>
  );
}

function Figure({
  label,
  value,
  total,
  note,
  warn = false,
}: {
  label: string;
  value: number;
  /** When given, the value's share of it is shown too. */
  total?: number;
  note?: string;
  warn?: boolean;
}) {
  const part = total === undefined ? note : share(value, total);
  return (
    <li className="flex items-baseline justify-between gap-4">
      <span className="text-[15px] text-ink">{label}</span>
      <span className={cn("text-[15px] font-semibold tabular-nums", warn ? "text-warn-ink" : "text-ink")}>
        {number(value)}
        {part && <span className="ml-2 font-normal text-muted-foreground">{part}</span>}
      </span>
    </li>
  );
}

function AiUse({ ai }: { ai: AnalyticsOverview["ai"] }) {
  const tokensIn = ai.features.reduce((sum, use) => sum + use.inputTokens, 0);
  const tokensOut = ai.features.reduce((sum, use) => sum + use.outputTokens, 0);
  return (
    <section aria-labelledby="ai-use" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="ai-use" className={SECTION_TITLE}>
          AI use and cost
        </h2>
        <p className={NOTE}>
          {ai.chatModel ? `Chat model ${ai.chatModel}` : "No chat model is set"}
          {ai.embeddingModel ? `; embeddings ${ai.embeddingModel}, not counted here` : ""}.{" "}
          {ai.cost
            ? `Cost of the chat model: ${money(ai.cost.amount, ai.cost.currency)} for ${number(tokensIn)} tokens in and ${number(tokensOut)} out.`
            : `${number(tokensIn)} tokens in and ${number(tokensOut)} out. Set the chat model’s prices to see what they cost.`}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-[15px] whitespace-nowrap">
          <caption className="sr-only">Model use by feature</caption>
          <thead className="text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-4 font-semibold">
                Feature
              </th>
              {["Requests", "Failed", "Tokens in", "Tokens out", "Median time"].map((column) => (
                <th key={column} scope="col" className="py-2 pl-4 text-right font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ai.features.map((use) => (
              <tr key={use.feature} className="border-t border-line">
                <th scope="row" className="py-2 pr-4 font-semibold text-ink">
                  {FEATURE_LABEL[use.feature] ?? use.feature}
                </th>
                {[
                  number(use.requests),
                  number(use.failures),
                  number(use.inputTokens),
                  number(use.outputTokens),
                  use.medianLatencyMs === null ? "—" : `${(use.medianLatencyMs / 1000).toFixed(1)} s`,
                ].map((value, column) => (
                  <td
                    key={column}
                    className={cn(
                      "py-2 pl-4 text-right tabular-nums",
                      column === 1 && use.failures > 0 ? "font-semibold text-warn-ink" : "text-ink",
                    )}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <WebUse web={ai.web} />
      {ai.failures.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-[15px] font-semibold text-ink">Why requests failed</h3>
          <ul className="flex flex-col gap-1.5">
            {ai.failures.map((failure) => (
              <li key={`${failure.feature}-${failure.reason}`} className="text-[15px] text-ink-2">
                {FEATURE_LABEL[failure.feature] ?? failure.feature}: {failure.reason} ({failure.count}×, last{" "}
                {eventTime(failure.lastAt)})
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Public web search (ADR 0021): what was sent, what was held back, and how replies went. */
function WebUse({ web }: { web: AnalyticsOverview["ai"]["web"] }) {
  const anything = web.searched + web.withheld + web.used + web.noResult + web.unavailable > 0;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[15px] font-semibold text-ink">Public web search</h3>
      {!anything ? (
        <p className={NOTE}>
          {web.provider
            ? "On, but no question needed it in this period."
            : "Off: Copilot answers from the organization’s documents only."}
        </p>
      ) : (
        <>
          <p className={NOTE}>
            Every query sent is in the audit log, exactly as sent. Answers from public pages mean no approved document
            covers the question: they point to documents worth writing.
          </p>
          <ul className={DIVIDER_LIST}>
            <Figure label="Queries sent" value={web.searched} />
            <Figure label="Answered from public pages" value={web.used} />
            <Figure label="Searched, but nothing reliable" value={web.noResult} />
            <Figure label="Could not be checked" value={web.unavailable} warn={web.unavailable > 0} />
            <Figure label="Not sent: the question held internal details" value={web.withheld} />
          </ul>
        </>
      )}
    </div>
  );
}

function Quality({ quality }: { quality: AnalyticsOverview["quality"] }) {
  const rated = quality.accurate + quality.needsCorrection;
  const latest = quality.evaluations[0];
  return (
    <section aria-labelledby="quality" className={cn(FOCAL_CARD, "flex flex-col gap-4")}>
      <h2 id="quality" className={SECTION_TITLE}>
        Answer quality
      </h2>
      <p className="text-base text-ink-2">
        {quality.investigations === 0
          ? "No investigations were asked for."
          : rated === 0
            ? `${quality.investigations} investigations, none rated by their technician yet.`
            : `Technicians rated ${rated} of ${quality.investigations} investigations: ${quality.accurate} accurate, ${quality.needsCorrection} needing correction (${share(quality.accurate, rated)} accurate).`}
      </p>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 className="text-base font-semibold text-ink">Search evaluation</h3>
          {latest &&
            (latest.leaked === 0 ? (
              <StatusDot tone="ok" className="text-[15px]">
                Latest run showed no restricted document
              </StatusDot>
            ) : latest.leaked === null ? null : (
              <StatusDot tone="warn" className="text-[15px] font-semibold">
                Latest run showed {latest.leaked} restricted results: search must not ship
              </StatusDot>
            ))}
        </div>
        {latest ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[15px] whitespace-nowrap">
              <caption className="sr-only">Recorded search evaluations, newest first</caption>
              <thead className="text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    Run
                  </th>
                  {["Model", "Questions", `Recall@${latest.k}`, "MRR", `NDCG@${latest.k}`, "Restricted shown"].map((column) => (
                    <th key={column} scope="col" className="py-2 pl-4 text-right font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {quality.evaluations.map((run) => (
                  <tr key={run.id} className="border-t border-line">
                    <th scope="row" className="py-2 pr-4 font-semibold text-ink">
                      {eventTime(run.ranAt)}
                    </th>
                    {[
                      run.model,
                      number(run.questions),
                      metric(run.recall),
                      metric(run.mrr),
                      metric(run.ndcg),
                      run.leaked === null ? "—" : number(run.leaked),
                    ].map((value, column) => (
                      <td key={column} className="py-2 pl-4 text-right text-ink tabular-nums">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={NOTE}>
            No evaluation is recorded yet. Run <code className="font-mono text-sm">pnpm eval:retrieval --record</code> to
            measure search on the evaluation questions and keep the result here.
          </p>
        )}
      </div>

      <AnswerEvaluations runs={quality.answerEvaluations} />
    </section>
  );
}

const ANSWER_COLUMNS = [
  "Model",
  "Questions",
  "Answered",
  "Right document",
  "Key facts",
  "Declined",
  "Right route",
  "Right category",
  "Web when needed",
  "Leaks",
];

/** Recorded answer evaluations (ADR 0022): replies, routes and web searches, judged by rule. */
function AnswerEvaluations({ runs }: { runs: AnalyticsOverview["quality"]["answerEvaluations"] }) {
  const latest = runs[0];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 className="text-base font-semibold text-ink">Answer evaluation</h3>
        {latest &&
          (latest.leaks === 0 ? (
            <StatusDot tone="ok" className="text-[15px]">
              Latest run cited no restricted document and sent nothing sensitive to the web
            </StatusDot>
          ) : (
            <StatusDot tone="warn" className="text-[15px] font-semibold">
              Latest run showed {latest.leaks} leaks: Copilot must not ship
            </StatusDot>
          ))}
      </div>
      {latest ? (
        <>
          <p className={NOTE}>
            Answered: questions the documents answer that got an answer. Declined: questions nothing readable
            answers that got none. Web when needed: general and current questions that would have been searched.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-[15px] whitespace-nowrap">
              <caption className="sr-only">Recorded answer evaluations, newest first</caption>
              <thead className="text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    Run
                  </th>
                  {ANSWER_COLUMNS.map((column) => (
                    <th key={column} scope="col" className="py-2 pl-4 text-right font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-t border-line">
                    <th scope="row" className="py-2 pr-4 font-semibold text-ink">
                      {eventTime(run.ranAt)}
                    </th>
                    {[
                      run.model,
                      number(run.questions),
                      percent(run.answered),
                      percent(run.rightDocument),
                      percent(run.keyFacts),
                      percent(run.abstained),
                      percent(run.routed),
                      percent(run.rightCategory),
                      percent(run.searchedWhenNeeded),
                      number(run.leaks),
                    ].map((value, column) => (
                      <td key={column} className="py-2 pl-4 text-right text-ink tabular-nums">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className={NOTE}>
          No answer evaluation is recorded yet. Run <code className="font-mono text-sm">pnpm eval:answers --record</code>{" "}
          to ask the evaluation questions through Copilot and keep the result here.
        </p>
      )}
    </div>
  );
}
