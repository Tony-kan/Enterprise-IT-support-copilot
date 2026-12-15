"use client";

import Link from "next/link";
import { Fragment } from "react";

import { Pill } from "@/components/common/pill";
import { Button, buttonVariants } from "@/components/ui/button";
import { dayLabel } from "@/features/knowledge/knowledge-text";
import { answerBlocks, answerParts, type Message, type Source } from "@/lib/api/agent";
import { fileHref } from "@/lib/api/knowledge";

/** Where "Raise a ticket" goes, with the question already in the form. */
export function ticketHref(question: string | null): string {
  return question ? `/tickets/new?details=${encodeURIComponent(question)}` : "/tickets/new";
}

const sourceId = (messageId: string, n: number) => `source-${messageId}-${n}`;

/**
 * Copilot's reply, worded from its evidence state (PROJECT_OVERVIEW.md
 * §18.7). Only `answered` shows model text; every other state is this
 * screen's own sentence, so nothing reads as an answer that is not one.
 */
export function Reply({
  message,
  question,
  onAskAgain,
  asking,
}: {
  message: Message;
  /** The question it replies to, for "Raise a ticket". */
  question: string | null;
  /** Ask the same question again; only offered on the latest reply. */
  onAskAgain?: () => void;
  asking: boolean;
}) {
  const askAgain = onAskAgain && (
    <Button variant="secondaryOutline" size="touch" onClick={onAskAgain} disabled={asking}>
      Ask again
    </Button>
  );
  const ticket = (
    <Link href={ticketHref(question)} className={buttonVariants({ variant: "secondaryOutline", size: "touch" })}>
      Raise a ticket
    </Link>
  );

  switch (message.evidence) {
    case "answered": {
      const cited = message.sources.filter((source) => source.cited);
      return (
        <div className="flex flex-col gap-3">
          {cited.some((source) => source.reviewDue) && (
            <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">
              A document this answer uses is past its review date, so the answer may be out of date. If it does not
              work, raise a ticket.
            </p>
          )}
          <AnswerText messageId={message.id} text={message.text ?? ""} sources={cited} />
          <WordsOnly semantic={message.semantic} />
          <SourceList messageId={message.id} heading="Sources" sources={cited} />
        </div>
      );
    }
    case "not_found":
      return (
        <div className="flex flex-col gap-3">
          <p>
            I couldn’t find this in the approved IT documents you can read, so I won’t guess. IT can help with it in a
            ticket.
          </p>
          <WordsOnly semantic={message.semantic} />
          <div className="flex flex-wrap gap-2">{ticket}</div>
        </div>
      );
    case "search_unavailable":
      return (
        <div className="flex flex-col gap-3">
          <p>
            I couldn’t search the IT documents just now, so I can’t tell whether they cover this. Ask again in a
            moment, or raise a ticket.
          </p>
          <div className="flex flex-wrap gap-2">
            {askAgain}
            {ticket}
          </div>
        </div>
      );
    default:
      // answer_unavailable, or no evidence state at all: never shown as an answer.
      return (
        <div className="flex flex-col gap-3">
          <p>
            I found documents that may help, but couldn’t write an answer from them just now. You can open them below,
            or ask again in a moment.
          </p>
          <SourceList messageId={message.id} heading="Documents that may help" sources={message.sources} />
          <div className="flex flex-wrap gap-2">
            {askAgain}
            {ticket}
          </div>
        </div>
      );
  }
}

/**
 * The answer as plain text with its paragraphs, steps and [n] citations.
 * Model output is never rendered as markup.
 */
function AnswerText({ messageId, text, sources }: { messageId: string; text: string; sources: Source[] }) {
  const numbers = new Set(sources.map((source) => source.number));
  const inline = (line: string) =>
    answerParts(line).map((part, i) =>
      "cite" in part ? (
        numbers.has(part.cite) ? (
          <a
            key={i}
            href={`#${sourceId(messageId, part.cite)}`}
            aria-label={`Source ${part.cite}`}
            className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-md bg-terra-soft px-1 align-[0.1em] text-[12px] leading-[18px] font-semibold text-terra-ink no-underline hover:bg-terra-tint"
          >
            {part.cite}
          </a>
        ) : null
      ) : (
        <Fragment key={i}>{part.text}</Fragment>
      ),
    );

  return (
    <div className="flex flex-col gap-3">
      {answerBlocks(text).map((block, i) => {
        if (block.kind === "steps") {
          return (
            <ol key={i} start={block.start} className="flex list-decimal flex-col gap-1.5 pl-6 marker:text-ink-3">
              {block.items.map((item, j) => (
                <li key={j}>{inline(item)}</li>
              ))}
            </ol>
          );
        }
        if (block.kind === "bullets") {
          return (
            <ul key={i} className="flex list-disc flex-col gap-1.5 pl-6 marker:text-ink-3">
              {block.items.map((item, j) => (
                <li key={j}>{inline(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** Search by meaning did not take part: something worded differently may have been missed (degraded). */
function WordsOnly({ semantic }: { semantic: Message["semantic"] }) {
  if (semantic !== "unavailable") return null;
  return (
    <p className="text-sm text-muted-foreground">
      Matching by meaning was unavailable, so I only looked for passages with your words. A document that puts it
      differently may have been missed.
    </p>
  );
}

function SourceList({ messageId, heading, sources }: { messageId: string; heading: string; sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <section aria-label={heading} className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-3">
      <h3 className="text-sm font-semibold text-ink-3">{heading}</h3>
      <ol className="flex flex-col gap-3">
        {sources.map((source) => (
          <li key={source.number} id={sourceId(messageId, source.number)} className="flex scroll-mt-24 gap-2.5">
            <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-terra-soft px-1 text-[12px] font-semibold text-terra-ink">
              {source.number}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5 text-[15px]">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-ink">{source.title}</span>
                {source.reviewDue && <Pill tone="warn">May be out of date</Pill>}
              </span>
              {(source.heading || source.page) && (
                <span className="text-sm text-muted-foreground">
                  {[source.heading, source.page ? `page ${source.page}` : null].filter(Boolean).join(" · ")}
                </span>
              )}
              {source.reviewDue && source.lastReviewedOn && (
                <span className="text-sm text-warn-ink">Last reviewed {dayLabel(source.lastReviewedOn)}</span>
              )}
              {source.available ? (
                <a href={fileHref(source.documentId)} className="w-fit text-sm text-terra-text underline underline-offset-[3px]">
                  Open the document
                </a>
              ) : (
                <span className="text-sm text-muted-foreground">This document is no longer available.</span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
