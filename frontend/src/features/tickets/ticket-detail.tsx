"use client";

import { type FormEvent, type ReactNode, type Ref, useEffect, useRef, useState } from "react";

import { Pill } from "@/components/common/pill";
import { Segmented } from "@/components/common/segmented";
import { StepperBar } from "@/components/common/stepper-bar";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { fileHref } from "@/lib/api/knowledge";
import type { TicketDetail as Ticket, TicketEvent } from "@/lib/api/tickets";
import { cn } from "@/lib/utils";

import {
  FLOW,
  IMPACT_LABEL,
  PRIORITY_LABEL,
  type Perspective,
  STATUS_LABEL,
  STATUS_TONE,
  eventAuthor,
  eventText,
  eventTime,
  flowIndex,
  handoverSources,
  headline,
} from "./ticket-text";
import { useAddComment, useCloseTicket } from "./use-tickets";

/**
 * One ticket, read as plain sentences: who has it, how far it has got, and its
 * history. The requester and IT see the same layout; IT also sees internal
 * notes, the requester's details and, through `children`, the triage panel.
 * Actions follow `ticket.actions`, which the API computes for the viewer.
 */
export function TicketDetail({
  ticket,
  perspective,
  headingRef,
  children,
}: {
  ticket: Ticket;
  perspective: Perspective;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <article aria-labelledby="ticket-title" className="flex max-w-[680px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-center gap-2 font-mono text-[13px] text-muted-foreground">
          {ticket.ref} · {PRIORITY_LABEL[ticket.priority]}
          <Pill tone={STATUS_TONE[ticket.status]}>{STATUS_LABEL[ticket.status]}</Pill>
        </p>
        <h2
          id="ticket-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-[28px] leading-tight font-bold text-ink outline-none"
        >
          {ticket.title}
        </h2>
        <p className="text-[17px] text-ink-2">{headline(ticket, perspective)}</p>
      </div>

      <StepperBar stages={FLOW} at={flowIndex(ticket.status)} label="Progress" />

      {ticket.resolution && (
        <section aria-labelledby="resolution-heading" className="rounded-xl bg-ok-soft px-4 py-3 text-ok-ink">
          <h3 id="resolution-heading" className="text-[15px] font-semibold">
            How it was resolved
          </h3>
          <p className="text-[15px] whitespace-pre-line">{ticket.resolution}</p>
        </section>
      )}

      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 rounded-xl bg-surface-2 px-4 py-3 text-[15px]">
        {perspective === "it" && (
          <>
            <dt className="text-muted-foreground">Raised by</dt>
            <dd className="text-ink">
              {ticket.requester.name}
              {ticket.requesterDepartment ? ` · ${ticket.requesterDepartment.name}` : ""}
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Team</dt>
        <dd className="text-ink">{ticket.team?.name ?? "Not sorted yet"}</dd>
        <dt className="text-muted-foreground">With</dt>
        <dd className="text-ink">{ticket.assignee?.name ?? "Nobody yet"}</dd>
        <dt className="text-muted-foreground">Affects</dt>
        <dd className="text-ink">
          {IMPACT_LABEL[ticket.impact]}
          {ticket.affectedService ? ` · ${ticket.affectedService}` : ""}
        </dd>
      </dl>

      <section aria-labelledby="description-heading" className="flex flex-col gap-1">
        <h3 id="description-heading" className="text-lg font-bold text-ink">
          {perspective === "requester" ? "What you wrote" : "What they wrote"}
        </h3>
        <p className="text-[15px] whitespace-pre-line text-ink-2">{ticket.description}</p>
      </section>

      {children}

      <section aria-labelledby="updates" className="flex flex-col gap-1">
        <h3 id="updates" className="text-lg font-bold text-ink">
          Updates
        </h3>
        <ol className={DIVIDER_LIST}>
          {ticket.events.map((event) => (
            <li key={event.id} className={cn("flex flex-col gap-1", event.internal && "rounded-lg bg-warn-soft/50 px-3")}>
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {eventTime(event.occurredAt)} · {eventAuthor(event)}
                {event.internal && <Pill tone="warn">Internal note</Pill>}
              </span>
              <span className="text-[15px] whitespace-pre-line text-ink">{eventText(event, perspective)}</span>
              <HandoverSources event={event} />
            </li>
          ))}
        </ol>
      </section>

      {/* Always mounted, even when no action is left (e.g. just closed), so the
          confirmation of the last action stays on screen and is announced. */}
      <TicketActions key={ticket.ref} ticket={ticket} perspective={perspective} />
    </article>
  );
}

/** The documents a handover from Copilot names: only those this viewer may read. */
function HandoverSources({ event }: { event: TicketEvent }) {
  const sources = handoverSources(event);
  if (sources.length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5 text-sm text-ink-3">
      <span className="font-semibold">Documents Copilot used</span>
      <ul aria-label="Documents Copilot used" className="flex flex-col gap-0.5">
        {sources.map((source) => (
          <li key={`${source.documentId}-${source.heading ?? ""}`}>
            <a href={fileHref(source.documentId)} className="text-terra-text underline underline-offset-[3px]">
              {source.title}
            </a>
            {source.heading ? ` · ${source.heading}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

type ComposeMode = "reply" | "note";

/** "Add an update" (and, for IT, an internal note) and "It's fixed, close this". */
function TicketActions({ ticket, perspective }: { ticket: Ticket; perspective: Perspective }) {
  const [composeOpen, setComposeOpen] = useState(false);
  const [mode, setMode] = useState<ComposeMode>("reply");
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const comment = useAddComment(ticket.ref);
  const close = useCloseTicket(ticket.ref);

  useEffect(() => {
    if (composeOpen) textRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      openRef.current?.focus();
    }
  }, [composeOpen]);

  function closeComposer() {
    returnFocus.current = true;
    comment.reset();
    setComposeOpen(false);
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    const internal = mode === "note";
    comment.mutate(
      { body: text, internal },
      {
        onSuccess: () => {
          setText("");
          setSent(internal ? "Note added. Only IT can see it." : "Update sent.");
          closeComposer();
        },
      },
    );
  }

  if (composeOpen) {
    return (
      <form className="flex flex-col gap-3" onSubmit={send}>
        {ticket.actions.addNote && (
          <Segmented
            label="Who can read this"
            tone="ink"
            size="compact"
            options={[
              { value: "reply", label: "Reply to requester" },
              { value: "note", label: "Internal note" },
            ]}
            value={mode}
            onChange={setMode}
          />
        )}
        <label htmlFor="ticket-update" className="text-[15px] font-semibold text-ink">
          {mode === "note" ? "Internal note (IT only)" : perspective === "it" ? "Reply" : "Your update"}
        </label>
        <textarea
          id="ticket-update"
          ref={textRef}
          rows={3}
          maxLength={5000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
        />
        {comment.isError && (
          <p role="alert" className="text-sm font-semibold text-danger-ink">
            Not sent: {comment.error.message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" size="touch" disabled={comment.isPending || !text.trim()}>
            {comment.isPending ? "Sending…" : mode === "note" ? "Add note" : "Send"}
          </Button>
          <Button type="button" variant="ghostLink" className="text-base" onClick={closeComposer}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 empty:hidden">
        {ticket.actions.comment && (
          <Button
            ref={openRef}
            variant="secondaryOutline"
            size="touch"
            onClick={() => {
              setSent(null);
              setComposeOpen(true);
            }}
          >
            {perspective === "it" ? "Reply or add a note" : "Add an update"}
          </Button>
        )}
        {ticket.actions.close && (
          <Button
            variant="ghostLink"
            className="text-base"
            disabled={close.isPending}
            onClick={() => close.mutate(undefined, { onSuccess: () => setSent("Closed. Thanks for letting IT know.") })}
          >
            {close.isPending ? "Closing…" : "It’s fixed, close this"}
          </Button>
        )}
      </div>
      {close.isError && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          Not closed: {close.error.message}
        </p>
      )}
      {sent && (
        <p role="status" className="text-sm text-muted-foreground">
          {sent}
        </p>
      )}
    </div>
  );
}
