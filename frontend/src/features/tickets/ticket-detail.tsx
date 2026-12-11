"use client";

import type { Ref } from "react";

import { IdBadge } from "@/components/common/mono";
import { Pill } from "@/components/common/pill";
import { StepperBar } from "@/components/common/stepper-bar";
import { Button } from "@/components/ui/button";
import type { Ticket } from "@/types";

/** One ticket: where it is up to, what Relay told IT, the updates, and a reply box. */
export function TicketDetail({ ticket, headingRef }: { ticket: Ticket; headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <article
      aria-labelledby="ticket-title"
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <IdBadge>{ticket.id}</IdBadge>
          <Pill tone={ticket.tone}>{ticket.status}</Pill>
          <span className="text-sm text-muted-foreground">{ticket.opened}</span>
        </div>
        <h2
          id="ticket-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-[22px] leading-tight font-bold text-ink outline-none"
        >
          {ticket.title}
        </h2>
      </div>

      {/* A closed ticket has finished every stage; nothing is current any more. */}
      <StepperBar stages={ticket.flow} at={ticket.open ? ticket.at : ticket.flow.length} label="Progress" />

      <dl className="grid gap-3 rounded-xl bg-surface-2 p-4 sm:grid-cols-3">
        {(
          [
            ["Team", ticket.team],
            ["With", ticket.with],
            ["Priority", ticket.priority],
          ] as const
        ).map(([term, value]) => (
          <div key={term} className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted-foreground">{term}</dt>
            <dd className="text-[15px] font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="relay-told" className="flex flex-col gap-2">
        <h3 id="relay-told" className="text-lg font-bold text-ink">
          What Relay told IT
        </h3>
        <p className="rounded-xl bg-background p-4 text-[15px] text-ink-2">{ticket.summary}</p>
        <p className="text-sm text-muted-foreground">
          Written from your chat, so you don’t have to repeat yourself.
        </p>
      </section>

      <section aria-labelledby="updates" className="flex flex-col gap-3">
        <h3 id="updates" className="text-lg font-bold text-ink">
          Updates
        </h3>
        <ol className="flex flex-col gap-3 border-l-2 border-line pl-4">
          {ticket.log.map((entry, index) => (
            <li key={index} className="flex flex-col gap-0.5">
              <span className="text-sm text-muted-foreground">
                <span className="font-mono">{entry.time}</span> · {entry.who}
              </span>
              <span className="text-[15px] text-ink">{entry.text}</span>
            </li>
          ))}
        </ol>
      </section>

      {ticket.open && (
        // Visual only in the prototype. TODO: post updates and closures to the tickets API.
        <form className="flex flex-col gap-2" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="ticket-update" className="text-[15px] font-semibold text-ink">
            Add an update
          </label>
          <textarea
            id="ticket-update"
            rows={3}
            className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="touch">
              Send update
            </Button>
            <Button type="button" variant="secondaryOutline" size="touch">
              It’s fixed, close this
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}
