"use client";

import { Check } from "lucide-react";

import { Disclosure } from "@/components/common/disclosure";
import { DIVIDER_LIST, FOCAL_CARD } from "@/components/common/surfaces";
import { cn } from "@/lib/utils";
import type { Incident } from "@/types";

import type { Accepted } from "./handover";

export type Feedback = "yes" | "no" | null;

/**
 * Copilot's investigation. The likely cause is the focal card; the affected
 * outlets and the evidence open beneath it on request. The technician accepts
 * the steps they want; nothing runs without them.
 */
export function Investigation({
  incident,
  accepted,
  onToggle,
  feedback,
  onFeedback,
}: {
  incident: Incident;
  accepted: Accepted;
  onToggle: (id: string) => void;
  feedback: Feedback;
  onFeedback: (value: "yes" | "no") => void;
}) {
  const { cause } = incident;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="cause-label" className={cn(FOCAL_CARD, "flex flex-col gap-3")}>
        <h2 id="cause-label" className="text-sm font-semibold text-terra-text">
          Likely cause · {cause.confidence}% confident
        </h2>
        <p className="text-lg text-ink">{cause.summary}</p>
        <p className="text-[15px] text-muted-foreground">
          Less likely: {cause.alternative.summary} ({cause.alternative.confidence}%). {cause.alternative.whyLessLikely}
        </p>
        <div className="flex flex-col gap-1">
          <Disclosure
            showLabel={`${incident.affected.length} affected outlets`}
            hideLabel="Hide outlets"
            regionClassName="pb-2"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-[15px] whitespace-nowrap">
                <caption className="sr-only">Affected outlets</caption>
                <thead className="text-sm text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-semibold">Outlet</th>
                    <th scope="col" className="py-2 pr-4 font-semibold">Tills down</th>
                    <th scope="col" className="py-2 pr-4 font-semibold">Ticket</th>
                    <th scope="col" className="py-2 text-right font-semibold">First report</th>
                  </tr>
                </thead>
                <tbody>
                  {incident.affected.map((site) => (
                    <tr key={site.ticket} className="border-t border-line">
                      <th scope="row" className="py-2 pr-4 font-semibold text-ink">
                        {site.site}
                      </th>
                      <td className="py-2 pr-4">{site.tills}</td>
                      <td className="py-2 pr-4 font-mono text-sm">{site.ticket}</td>
                      <td className="py-2 text-right font-mono text-sm">{site.firstReport}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Disclosure>
          <Disclosure showLabel={`Evidence (${incident.evidence.length})`} hideLabel="Hide evidence">
            <ul aria-label="Evidence" className={DIVIDER_LIST}>
              {incident.evidence.map((item) => (
                <li key={item.ref} className="flex flex-col gap-0.5">
                  <span className="text-[15px] text-ink">{item.text}</span>
                  <span className="font-mono text-[13px] text-muted-foreground">{item.ref}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="flex flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="steps-heading" className="text-lg font-bold text-ink">
            Suggested next steps
          </h2>
          <p className="text-[15px] text-muted-foreground">Nothing runs until you accept it.</p>
        </div>
        <ul className={DIVIDER_LIST}>
          {incident.actions.map((action) => {
            const on = accepted[action.id] === true;
            return (
              <li key={action.id} className="flex flex-wrap items-center gap-3">
                <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                  <span className="text-base font-semibold text-ink">{action.title}</span>
                  <span className="text-sm text-muted-foreground">{action.detail}</span>
                </div>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Accept: ${action.title}`}
                  onClick={() => onToggle(action.id)}
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-[10px] border px-4 text-[15px] font-semibold",
                    on
                      ? "border-ok-border bg-ok-soft text-ok-ink"
                      : "border-line-button bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
                  {on ? "Accepted" : "Accept"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div role="group" aria-labelledby="feedback-label" className="flex flex-wrap items-center gap-2 text-[15px]">
        <span id="feedback-label" className="text-ink-3">
          Was Copilot right?
        </span>
        {(
          [
            ["yes", "Yes"],
            ["no", "No"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={feedback === value}
            onClick={() => onFeedback(value)}
            className={cn(
              "min-h-9 rounded-lg border px-3 text-sm font-semibold",
              feedback === value
                ? "border-ink bg-ink text-white"
                : "border-line-button bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {label}
          </button>
        ))}
        {/* TODO: record the answer for the weekly evaluation once the API exists. */}
        <span role="status" className="text-sm text-muted-foreground">
          {feedback ? "Thanks, noted for evaluation." : ""}
        </span>
      </div>
    </div>
  );
}
