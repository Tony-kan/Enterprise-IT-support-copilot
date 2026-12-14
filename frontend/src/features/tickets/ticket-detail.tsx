"use client";

import { type FormEvent, type Ref, useEffect, useRef, useState } from "react";

import { StepperBar } from "@/components/common/stepper-bar";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import type { Ticket } from "@/types";

/**
 * One ticket, read as plain sentences: who has it, how far it has got and the
 * updates. What Copilot told IT is folded away; the reply box opens on request.
 * Key it by ticket id so the reply box closes when another ticket is chosen.
 */
export function TicketDetail({ ticket, headingRef }: { ticket: Ticket; headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <article aria-labelledby="ticket-title" className="flex max-w-[640px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[13px] text-muted-foreground">
          {ticket.id} · {ticket.priority}
        </p>
        <h2
          id="ticket-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-[28px] leading-tight font-bold text-ink outline-none"
        >
          {ticket.title}
        </h2>
        <p className="text-[17px] text-ink-2">{ticket.headline}</p>
      </div>

      {/* A closed ticket has finished every stage; nothing is current any more. */}
      <StepperBar stages={ticket.flow} at={ticket.open ? ticket.at : ticket.flow.length} label="Progress" />

      <section aria-labelledby="updates" className="flex flex-col gap-1">
        <h3 id="updates" className="text-lg font-bold text-ink">
          Updates
        </h3>
        <ol className={DIVIDER_LIST}>
          {ticket.log.map((entry, index) => (
            <li key={index} className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">
                {entry.time} · {entry.who}
              </span>
              <span className="text-[15px] text-ink">{entry.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <details className="group rounded-xl">
        <summary className="min-h-9 w-fit cursor-pointer text-[15px] text-ink-3 underline underline-offset-[3px] hover:text-ink">
          What Copilot told IT
        </summary>
        <div className="mt-2 flex flex-col gap-1.5 border-l-2 border-line pl-4">
          <p className="text-[15px] text-ink-2">{ticket.summary}</p>
          <p className="text-sm text-muted-foreground">Written from your chat, so you don’t have to repeat yourself.</p>
        </div>
      </details>

      {ticket.open && <TicketActions />}
    </article>
  );
}

/** "Add an update" opens the reply box; Send and Cancel close it. Visual only in the prototype. */
function TicketActions() {
  const [composeOpen, setComposeOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (composeOpen) textRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      openRef.current?.focus();
    }
  }, [composeOpen]);

  function close() {
    returnFocus.current = true;
    setComposeOpen(false);
  }

  function send(event: FormEvent) {
    event.preventDefault();
    // TODO: post the update to the tickets API once it exists.
    setSent(true);
    close();
  }

  if (composeOpen) {
    return (
      <form className="flex flex-col gap-2" onSubmit={send}>
        <label htmlFor="ticket-update" className="text-[15px] font-semibold text-ink">
          Your update
        </label>
        <textarea
          id="ticket-update"
          ref={textRef}
          rows={3}
          className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" size="touch">
            Send
          </Button>
          <Button type="button" variant="ghostLink" className="text-base" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button
          ref={openRef}
          variant="secondaryOutline"
          size="touch"
          onClick={() => {
            setSent(false);
            setComposeOpen(true);
          }}
        >
          Add an update
        </Button>
        {/* TODO: close the ticket through the tickets API once it exists. */}
        <Button variant="ghostLink" className="text-base">
          It’s fixed, close this
        </Button>
      </div>
      {sent && (
        <p role="status" className="text-sm text-muted-foreground">
          Update sent. It shows here once IT has it.
        </p>
      )}
    </div>
  );
}
