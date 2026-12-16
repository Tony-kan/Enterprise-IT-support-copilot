"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { IMPACT_OPTIONS } from "@/features/tickets/ticket-text";
import {
  HANDOVER_DETAILS_MAX,
  HANDOVER_SERVICE_MAX,
  HANDOVER_TITLE_MAX,
  type HandoverDraft,
  type HandoverChoices,
} from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";
import type { Impact } from "@/lib/api/tickets";

import { useDraftHandover, useSendHandover } from "./use-conversation";

const FIELD = "w-full rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink";

/**
 * Handing a conversation to IT (ADR 0018): prepare, show, then send on the
 * person's say-so. Started from a click, never from an effect, so one click
 * prepares one handover.
 */
export function useHandover(conversationId: string) {
  const [open, setOpen] = useState(false);
  const draft = useDraftHandover(conversationId);
  const send = useSendHandover(conversationId);

  function start() {
    send.reset();
    setOpen(true);
    draft.mutate();
  }

  function close() {
    setOpen(false);
    draft.reset();
    send.reset();
  }

  function submit(handoverId: string, choices: HandoverChoices) {
    send.mutate({ handoverId, choices }, { onSuccess: close });
  }

  return { open, start, close, submit, draft, send };
}

export type HandoverFlow = ReturnType<typeof useHandover>;

/** Why a handover was not prepared or sent, in the person's terms. */
function failureText(error: Error): string {
  switch (error instanceof ApiError ? error.code : null) {
    case "nothing_to_hand_over":
      return "Nothing has happened here since you last sent this to IT.";
    case "handover_out_of_date":
      return "The conversation has moved on since this was prepared, so it was not sent. Prepare it again to check what IT will see.";
    case "ticket_closed":
      return "That ticket was closed meanwhile, so nothing was added. Prepare it again to raise a new one.";
    case "handover_already_sent":
      return "This was already sent to IT.";
    default:
      return `It was not sent: ${error.message}`;
  }
}

const codeOf = (error: Error | null) => (error instanceof ApiError ? error.code : null);

/** What IT will see, and the person's go-ahead. Nothing is sent until they press Send. */
export function HandoverPanel({ flow }: { flow: HandoverFlow }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const status = flow.draft.status;
  useEffect(() => {
    if (flow.open) headingRef.current?.focus({ preventScroll: true });
  }, [flow.open]);
  useEffect(() => {
    // To the top of the conversation's scroll area, so the panel is read from its
    // start: when it opens, and again once what IT will see has filled it in.
    if (flow.open) headingRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [flow.open, status]);

  if (!flow.open) return null;
  const { draft } = flow;
  const update = draft.data?.update ?? null;

  return (
    <section
      aria-labelledby="handover-heading"
      className="flex flex-col gap-4 rounded-2xl border border-terra-border bg-surface p-5"
    >
      <h2 id="handover-heading" ref={headingRef} tabIndex={-1} className="text-lg font-bold text-ink outline-none">
        {update ? `Add this to ${update.ref}` : "Hand this to IT"}
      </h2>
      {draft.isPending && (
        <p role="status" className="animate-pulse text-ink-3">
          Preparing what IT will see…
        </p>
      )}
      {draft.isError && (
        <>
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-[15px] text-danger-ink">
            {codeOf(draft.error) === "nothing_to_hand_over"
              ? failureText(draft.error)
              : `This could not be prepared: ${draft.error.message}`}
          </p>
          <div className="flex flex-wrap gap-2">
            {codeOf(draft.error) !== "nothing_to_hand_over" && (
              <Button variant="secondaryOutline" size="touch" onClick={flow.start}>
                Try again
              </Button>
            )}
            <Button variant="secondaryOutline" size="touch" onClick={flow.close}>
              Close
            </Button>
          </div>
        </>
      )}
      {draft.data && <HandoverForm key={draft.data.id} draft={draft.data} flow={flow} />}
    </section>
  );
}

function HandoverForm({ draft, flow }: { draft: HandoverDraft; flow: HandoverFlow }) {
  const [title, setTitle] = useState(draft.title);
  const [impact, setImpact] = useState<Impact>(draft.impact);
  const [service, setService] = useState(draft.affectedService ?? "");
  const [details, setDetails] = useState("");
  const { send } = flow;
  const update = draft.update;

  function submit(event: FormEvent) {
    event.preventDefault();
    flow.submit(draft.id, { title, impact, affectedService: service, details });
  }

  const code = codeOf(send.error);
  // What was prepared no longer matches: it must be prepared and checked again.
  const stale = code === "handover_out_of_date" || code === "ticket_closed";
  const sent = code === "handover_already_sent";
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {update ? (
        <p className="text-[15px] text-ink-2">
          IT already has {update.ref}, “{update.title}”. This adds what happened since, so you don’t raise it twice.
        </p>
      ) : (
        <p className="text-[15px] text-ink-2">
          Check what IT will see, change anything that’s wrong, then send it. Nothing is sent until you do.
        </p>
      )}

      {!update && (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="handover-title" className="text-[15px] font-semibold text-ink">
              Title
            </label>
            <input
              id="handover-title"
              value={title}
              maxLength={HANDOVER_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              className={`${FIELD} h-11`}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span id="handover-impact" className="text-[15px] font-semibold text-ink">
              Who is affected?
            </span>
            <Segmented labelledBy="handover-impact" tone="ink" options={IMPACT_OPTIONS} value={impact} onChange={setImpact} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="handover-service" className="text-[15px] font-semibold text-ink">
              Affected system or device <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <input
              id="handover-service"
              value={service}
              maxLength={HANDOVER_SERVICE_MAX}
              onChange={(event) => setService(event.target.value)}
              className={`${FIELD} h-11`}
            />
          </div>
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="handover-details" className="text-[15px] font-semibold text-ink">
          Anything else IT should know? <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="handover-details"
          rows={2}
          value={details}
          maxLength={HANDOVER_DETAILS_MAX}
          onChange={(event) => setDetails(event.target.value)}
          placeholder="e.g. It started after this morning’s update."
          className={`${FIELD} py-2.5`}
        />
      </div>

      <WhatItSees draft={draft} />

      {send.isError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-[15px] text-danger-ink">
          {failureText(send.error)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {stale ? (
          <Button type="button" variant="dark" size="touch" onClick={flow.start}>
            Prepare it again
          </Button>
        ) : (
          !sent && (
            <Button type="submit" variant="dark" size="touch" disabled={send.isPending}>
              {send.isPending ? "Sending…" : update ? `Add to ${update.ref}` : "Send to IT"}
            </Button>
          )
        )}
        <Button type="button" variant="secondaryOutline" size="touch" onClick={flow.close} disabled={send.isPending}>
          {sent ? "Close" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}

const RESULT = { fixed: "fixed it", not_fixed: "didn’t fix it" } as const;

/** The handover as IT will read it: written from what is stored, not by the model. */
function WhatItSees({ draft }: { draft: HandoverDraft }) {
  const tried = draft.steps.filter((step) => step.result !== null);
  const untried = draft.steps.length - tried.length;
  return (
    <section aria-label="What IT will see" className="flex flex-col gap-3 rounded-xl bg-surface-2 px-4 py-3 text-[15px]">
      {!draft.update && (
        <p>
          <span className="font-semibold text-ink">Goes to: </span>
          {draft.team
            ? `${draft.team}${draft.category ? ` (${draft.category})` : ""}`
            : "IT, who will pick the right team."}
        </p>
      )}
      {draft.said.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold text-ink">What you said</h3>
          <ul className="flex flex-col gap-1 text-ink-2">
            {draft.said.map((text, i) => (
              <li key={i} className="border-l-2 border-line pl-3 whitespace-pre-line">
                {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {tried.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold text-ink">What you tried</h3>
          <ol className="flex list-decimal flex-col gap-1 pl-6 text-ink-2 marker:text-ink-3">
            {tried.map((step, i) => (
              <li key={i}>
                {step.text} <span className="text-muted-foreground">({step.result && RESULT[step.result]})</span>
              </li>
            ))}
          </ol>
          {untried > 0 && (
            <p className="text-sm text-muted-foreground">
              {untried === 1 ? "1 more step in the guide was not tried." : `${untried} more steps in the guide were not tried.`}
            </p>
          )}
        </div>
      )}
      {draft.sources.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold text-ink">Documents Copilot used</h3>
          <ul className="flex flex-col gap-0.5 text-ink-2">
            {draft.sources.map((source) => (
              <li key={`${source.documentId}-${source.heading ?? ""}`}>
                {source.title}
                {source.heading ? ` · ${source.heading}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {draft.webPages.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold text-ink">Public web pages Copilot answered from</h3>
          <ul className="flex flex-col gap-0.5 text-ink-2">
            {draft.webPages.map((page) => (
              <li key={page.url} className="break-words">
                {page.title} · {new URL(page.url).hostname.replace(/^www\./, "")}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>
        <span className="font-semibold text-ink">Suggested next step: </span>
        {draft.nextStep}
      </p>
      {!draft.update && (
        <p className="text-sm text-muted-foreground">
          Your name and department go with it. {draft.classified ? "Copilot suggested the title, who is affected and where it goes." : "Copilot couldn’t suggest where it goes, so IT will sort it."}
        </p>
      )}
    </section>
  );
}
