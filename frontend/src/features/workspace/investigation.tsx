"use client";

import { Check } from "lucide-react";

import { Pill } from "@/components/common/pill";
import { cn } from "@/lib/utils";
import type { EvidenceType, Incident, Tone } from "@/types";

import type { Accepted } from "./handover";

const EVIDENCE_TONE: Record<EvidenceType, Tone> = {
  Change: "accent",
  Log: "info",
  Asset: "neutral",
  Vendor: "warn",
};

export type Feedback = "yes" | "no" | null;

const FEEDBACK_REPLY: Record<"yes" | "no", string> = {
  yes: "Thanks. This feeds the weekly evaluation.",
  no: "Thanks. Tell Relay what was wrong in the handover notes.",
};

/** Relay's investigation: cause, affected outlets, evidence and suggested steps for the technician to accept. */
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
    <div className="flex flex-col gap-6">
      <section aria-label="Relay investigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-surface-2 px-4 py-3">
        <span className="text-[15px] font-bold text-ink">Relay investigation</span>
        <ol className="flex flex-wrap gap-x-5 gap-y-2">
          {incident.investigation.map((stage) => (
            <li
              key={stage.label}
              aria-current={stage.done ? undefined : "step"}
              className={cn("flex items-center gap-1.5 text-sm", stage.done ? "text-ok-ink" : "font-semibold text-terra-text")}
            >
              {stage.done ? (
                <Check className="size-4" strokeWidth={3} aria-hidden />
              ) : (
                <span aria-hidden className="size-2.5 rounded-full bg-terra" />
              )}
              {stage.label}
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="cause-heading"
        className="flex flex-col gap-3 rounded-2xl border-2 border-terra-border bg-surface p-5 shadow-card"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="cause-heading" className="text-xl font-bold text-ink">
            Most likely cause
          </h2>
          <span className="text-sm font-semibold text-terra-text">
            Confidence {cause.confidence}% · hypothesis 1 of 2
          </span>
        </div>
        <p className="text-base text-ink-2">{cause.summary}</p>
        <ul aria-label="Cited in" className="flex flex-wrap gap-2">
          {cause.citations.map((citation) => (
            <li key={citation} className="rounded-lg border border-line bg-surface-2 px-2 py-0.5 font-mono text-sm text-ink-3">
              {citation}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-0.5 border-t border-line-soft pt-3 text-[15px]">
          <span className="font-semibold text-ink">
            Also possible: {cause.alternative.summary} ({cause.alternative.confidence}%)
          </span>
          <span className="text-muted-foreground">{cause.alternative.whyLessLikely}</span>
        </div>
      </section>

      <section aria-labelledby="affected-heading" className="flex flex-col gap-3">
        <h2 id="affected-heading" className="text-xl font-bold text-ink">
          Affected outlets
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[560px] text-left text-[15px] whitespace-nowrap">
            <thead className="bg-surface-2 text-sm text-muted-foreground">
              <tr>
                {["Outlet", "Ticket", "Tills down", "Firmware", "Hardware"].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-2.5 font-semibold">
                    {heading}
                  </th>
                ))}
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                  First report
                </th>
              </tr>
            </thead>
            <tbody>
              {incident.affected.map((site) => (
                <tr key={site.ticket} className="border-t border-line-soft">
                  <th scope="row" className="px-4 py-2.5 font-semibold text-ink">
                    {site.site}
                  </th>
                  <td className="px-4 py-2.5 font-mono text-sm">{site.ticket}</td>
                  <td className="px-4 py-2.5">{site.tills}</td>
                  <td className="px-4 py-2.5 font-mono text-sm">{site.firmware}</td>
                  <td className="px-4 py-2.5">{site.hardware}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-sm">{site.firstReport}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="evidence-heading" className="flex flex-col gap-3">
        <h2 id="evidence-heading" className="text-xl font-bold text-ink">
          Evidence Relay gathered
        </h2>
        <ul className="flex flex-col gap-2">
          {incident.evidence.map((item) => (
            <li key={item.ref} className="flex flex-wrap items-start gap-3 rounded-xl border border-line bg-surface p-3">
              <Pill tone={EVIDENCE_TONE[item.type]} className="mt-0.5 min-w-16 justify-center">
                {item.type}
              </Pill>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] text-ink">{item.text}</span>
                <span className="font-mono text-[13px] text-muted-foreground">{item.ref}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="steps-heading" className="text-xl font-bold text-ink">
            Suggested next steps
          </h2>
          <p className="text-[15px] text-muted-foreground">Relay suggests. You decide. Nothing runs without you.</p>
        </div>
        <ul className="flex flex-col gap-2">
          {incident.actions.map((action) => {
            const on = accepted[action.id] === true;
            return (
              <li
                key={action.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-xl border p-3 transition-colors",
                  on ? "border-ok-border bg-ok-soft" : "border-line bg-surface",
                )}
              >
                <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                  <span className="text-[15px] font-semibold text-ink">{action.title}</span>
                  <span className="text-sm text-ink-2">{action.detail}</span>
                </div>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Accept: ${action.title}`}
                  onClick={() => onToggle(action.id)}
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-[10px] border px-4 text-[15px] font-semibold",
                    on ? "border-ok bg-ok text-white" : "border-line-input bg-surface text-ink hover:bg-surface-2",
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

      <section aria-labelledby="feedback-label" className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 p-4">
        <span id="feedback-label" className="text-[15px] font-semibold text-ink">
          Was this investigation accurate?
        </span>
        <div role="group" aria-labelledby="feedback-label" className="flex gap-2">
          {(
            [
              ["yes", "Accurate"],
              ["no", "Needs correction"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={feedback === value}
              onClick={() => onFeedback(value)}
              className={cn(
                "min-h-11 rounded-[10px] border px-4 text-[15px] font-semibold",
                feedback === value
                  ? "border-ink bg-ink text-white"
                  : "border-line-input bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm text-ink-2">
          {feedback ? FEEDBACK_REPLY[feedback] : ""}
        </p>
      </section>
    </div>
  );
}
