"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { Pill } from "@/components/common/pill";
import { LoadError } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { CitedText, CiteNumber, citeAnchor, DocumentSourceItem } from "@/features/chat/citations";
import { STATUS_LABEL, STATUS_TONE, relativeTime } from "@/features/tickets/ticket-text";
import { FOCUS_MAX, type Investigation, type TicketSource, type Verdict } from "@/lib/api/investigations";
import type { TicketDetail } from "@/lib/api/tickets";

import { useInvestigate, useInvestigations, useRecordVerdict } from "./use-investigations";

const VERDICT_OPTIONS: { value: Verdict; label: string }[] = [
  { value: "accurate", label: "Accurate" },
  { value: "needs_correction", label: "Needs correction" },
];

/** Where a past ticket opens: the queue view it sits in now. */
export function pastTicketHref(source: TicketSource): string {
  const open = source.status !== "resolved" && source.status !== "closed";
  return `/queue?view=${open ? "open" : "closed"}&ticket=${encodeURIComponent(source.ref)}`;
}

/**
 * Workflow E: the technician asks Copilot to look into the ticket. Copilot
 * suggests a likely cause and next steps from the documents this technician
 * may read and from tickets IT has resolved, each cited. Nothing on the
 * ticket changes, and only the technician who asked sees it (ADR 0019).
 */
export function InvestigationPanel({ ticket }: { ticket: TicketDetail }) {
  const investigations = useInvestigations(ticket.ref);
  const run = useInvestigate(ticket.ref);
  const [focus, setFocus] = useState("");
  const latest = investigations.data?.[0] ?? run.data ?? null;

  function submit(event: FormEvent) {
    event.preventDefault();
    run.mutate(focus);
  }

  return (
    <section
      aria-labelledby="investigation-heading"
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex flex-col gap-1">
        <h3 id="investigation-heading" className="text-lg font-bold text-ink">
          Investigate with Copilot
        </h3>
        <p className="text-[15px] text-ink-3">
          Copilot looks through the IT documents you can read and the tickets IT has resolved, then suggests a likely
          cause and next steps. It changes nothing on the ticket, and only you see it.
        </p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="investigation-focus" className="text-[15px] font-semibold text-ink">
          What should Copilot look into? <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="investigation-focus"
          rows={2}
          maxLength={FOCUS_MAX}
          value={focus}
          onChange={(event) => setFocus(event.target.value)}
          placeholder="e.g. Could last night’s terminal update be the cause?"
          className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="touch" disabled={run.isPending}>
            {run.isPending ? "Investigating…" : latest ? "Investigate again" : "Investigate"}
          </Button>
          {run.isPending && (
            <span role="status" className="text-[15px] text-muted-foreground">
              Looking through documents and resolved tickets…
            </span>
          )}
        </div>
        {run.isError && (
          <p role="alert" className="text-[15px] font-semibold text-danger-ink">
            Copilot couldn’t investigate just now: {run.error.message}
          </p>
        )}
      </form>

      {investigations.isPending ? (
        <p role="status" className="text-[15px] text-muted-foreground">
          Loading your last investigation…
        </p>
      ) : investigations.isError && !latest ? (
        <LoadError onRetry={() => void investigations.refetch()} retrying={investigations.isFetching}>
          Your last investigation of this ticket could not be loaded. You can still ask for a new one.
        </LoadError>
      ) : latest ? (
        <Findings key={latest.id} ticketRef={ticket.ref} investigation={latest} />
      ) : null}
    </section>
  );
}

function Findings({ ticketRef, investigation }: { ticketRef: string; investigation: Investigation }) {
  const scope = `inv-${investigation.id}`;
  const answered = investigation.evidence === "answered";
  // An answer lists what it cites; otherwise, everything Copilot found.
  const documents = answered ? investigation.documents.filter((d) => d.cited) : investigation.documents;
  const tickets = answered ? investigation.tickets.filter((t) => t.cited) : investigation.tickets;
  const numbers = [...documents, ...tickets].map((source) => source.number);

  return (
    <div aria-label="Copilot’s investigation" role="region" className="flex flex-col gap-4 border-t border-line-soft pt-4">
      <p className="text-sm text-muted-foreground">
        Investigated {relativeTime(investigation.createdAt)}
        {investigation.focus ? ` · looking into “${investigation.focus}”` : ""}
      </p>

      {investigation.evidence === "answered" ? (
        <>
          {investigation.cause && (
            <div className="flex flex-col gap-1 rounded-lg border-l-4 border-terra bg-terra-soft/40 px-3 py-2">
              <h4 className="text-[15px] font-semibold text-ink">Most likely cause</h4>
              <CitedText scope={scope} text={investigation.cause} numbers={numbers} />
            </div>
          )}
          {investigation.steps.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h4 className="text-[15px] font-semibold text-ink">Suggested next steps</h4>
              <ol className="flex list-decimal flex-col gap-1.5 pl-6 marker:text-ink-3">
                {investigation.steps.map((step, i) => (
                  <li key={i}>
                    <CitedText scope={scope} text={step} numbers={numbers} />
                  </li>
                ))}
              </ol>
              <p className="text-sm text-muted-foreground">Copilot suggests. You decide what to do.</p>
            </div>
          )}
        </>
      ) : (
        <p className="text-[15px] text-ink-2">{EVIDENCE_TEXT[investigation.evidence]}</p>
      )}

      {investigation.semantic === "unavailable" && investigation.evidence !== "search_unavailable" && (
        <p className="text-sm text-muted-foreground">
          Matching by meaning was unavailable, so only sources sharing the ticket’s words were found. Something worded
          differently may have been missed.
        </p>
      )}

      {numbers.length > 0 && (
        <section aria-label="Sources" className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-ink-3">Sources</h4>
          <ol className="flex flex-col gap-3">
            {documents.map((source) => (
              <DocumentSourceItem key={source.number} scope={scope} source={source} />
            ))}
            {tickets.map((source) => (
              <PastTicketItem key={source.number} scope={scope} source={source} />
            ))}
          </ol>
        </section>
      )}

      {answered && <VerdictControl ticketRef={ticketRef} investigation={investigation} />}
    </div>
  );
}

const EVIDENCE_TEXT: Record<Exclude<Investigation["evidence"], "answered">, string> = {
  not_found:
    "Nothing in the documents you can read, or in tickets IT has resolved, covers this. Try again and say what Copilot should look into.",
  search_unavailable:
    "Copilot couldn’t search just now, so it can’t say whether anything covers this. Try again shortly.",
  answer_unavailable:
    "Copilot found the sources below but couldn’t write an investigation from them just now. Try again shortly.",
};

function PastTicketItem({ scope, source }: { scope: string; source: TicketSource }) {
  return (
    <li id={citeAnchor(scope, source.number)} className="flex scroll-mt-24 gap-2.5">
      <CiteNumber n={source.number} />
      <span className="flex min-w-0 flex-col gap-0.5 text-[15px]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={pastTicketHref(source)}
            className="font-semibold text-ink underline decoration-line underline-offset-[3px] hover:decoration-ink"
          >
            {source.ref} · {source.title}
          </Link>
          <Pill tone={STATUS_TONE[source.status]}>{STATUS_LABEL[source.status]}</Pill>
        </span>
        {source.resolution && (
          <span className="line-clamp-3 text-sm whitespace-pre-line text-ink-3">
            <span className="font-semibold text-ink-2">How it was resolved: </span>
            {source.resolution}
          </span>
        )}
      </span>
    </li>
  );
}

function VerdictControl({ ticketRef, investigation }: { ticketRef: string; investigation: Investigation }) {
  const save = useRecordVerdict(ticketRef);
  return (
    <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
      <span id={`verdict-${investigation.id}`} className="text-[15px] font-semibold text-ink">
        Was this investigation accurate?
      </span>
      <Segmented
        labelledBy={`verdict-${investigation.id}`}
        options={VERDICT_OPTIONS}
        value={save.isPending ? (save.variables?.verdict ?? investigation.verdict) : investigation.verdict}
        onChange={(verdict) => save.mutate({ id: investigation.id, verdict })}
      />
      {save.isError ? (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          Not saved: {save.error.message}
        </p>
      ) : (
        investigation.verdict && (
          <p role="status" className="text-sm text-muted-foreground">
            Thanks. Your answer helps measure how well Copilot investigates.
          </p>
        )
      )}
    </div>
  );
}
