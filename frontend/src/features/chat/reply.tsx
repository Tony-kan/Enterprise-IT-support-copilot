"use client";

import Link from "next/link";
import { Fragment } from "react";

import { Pill } from "@/components/common/pill";
import { ProgressDots } from "@/components/common/progress-dots";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/features/knowledge/knowledge-text";
import { STATUS_LABEL } from "@/features/tickets/ticket-text";
import {
  type Message,
  type Source,
  STEP_RESULT_LABEL,
  type StepResult,
  type WebSource,
} from "@/lib/api/agent";
import { fileHref } from "@/lib/api/knowledge";
import { cn } from "@/lib/utils";

import { CitedText, CiteNumber, citeAnchor, DocumentSourceItem } from "./citations";

const sourceId = citeAnchor;

/**
 * Copilot's reply. Only answers, steps and clarifying questions show model
 * text; every other reply is this screen's own sentence, worded from the
 * message's kind and evidence state (PROJECT_OVERVIEW.md §18.7), so nothing
 * reads as an answer that is not one.
 */
export function Reply({
  message,
  onAskAgain,
  onHandOver,
  onStepResult,
  asking,
}: {
  message: Message;
  /** Ask the same question again; only offered on the latest reply. */
  onAskAgain?: () => void;
  /** Prepare a handover to IT; only offered on the latest reply. */
  onHandOver?: () => void;
  /** Say whether the waiting step worked. */
  onStepResult?: (step: number, result: StepResult) => void;
  asking: boolean;
}) {
  switch (message.kind) {
    case "clarify":
      // A question to the person, not a statement of fact.
      return <p>{message.text}</p>;
    case "step":
      return <StepReply message={message} onStepResult={onStepResult} asking={asking} />;
    case "resolved":
      return <p>Good, that sorted it. If it happens again, ask here.</p>;
    case "unresolved":
      return <Unresolved message={message} onHandOver={onHandOver} asking={asking} />;
    case "handed_over":
    case "ticket_updated":
      return <HandedOver message={message} />;
    default:
      return <AnswerReply message={message} onAskAgain={onAskAgain} onHandOver={onHandOver} asking={asking} />;
  }
}

function HandOverButton({ onHandOver, asking }: { onHandOver?: () => void; asking: boolean }) {
  if (!onHandOver) return null;
  return (
    <Button variant="secondaryOutline" size="touch" onClick={onHandOver} disabled={asking}>
      Hand this to IT
    </Button>
  );
}

/** Where the conversation went: the ticket, as it stands now. */
function HandedOver({ message }: { message: Message }) {
  const ticket = message.ticket;
  if (!ticket) return <p>This was passed to IT.</p>;
  const link = (
    <Link
      href={`/tickets?ticket=${encodeURIComponent(ticket.ref)}`}
      className="font-semibold text-terra-text underline underline-offset-[3px]"
    >
      {ticket.ref}
    </Link>
  );
  const who = ticket.team ?? "IT";
  return (
    <div className="flex flex-col gap-1">
      {message.kind === "handed_over" ? (
        <p>
          Sent to {who} as {link}, with what you said and tried. They’ll reply on the ticket.
        </p>
      ) : (
        <p>
          Added to {link}, so {who} can see what happened since.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {ticket.title} · {STATUS_LABEL[ticket.status]}
      </p>
    </div>
  );
}

function ReviewDue({ sources, what }: { sources: Source[]; what: string }) {
  if (!sources.some((source) => source.reviewDue)) return null;
  return (
    <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">
      A document {what} uses is past its review date, so it may be out of date. If it does not work, hand it to IT.
    </p>
  );
}

function AnswerReply({
  message,
  onAskAgain,
  onHandOver,
  asking,
}: {
  message: Message;
  onAskAgain?: () => void;
  onHandOver?: () => void;
  asking: boolean;
}) {
  const askAgain = onAskAgain && (
    <Button variant="secondaryOutline" size="touch" onClick={onAskAgain} disabled={asking}>
      Ask again
    </Button>
  );

  switch (message.evidence) {
    case "answered": {
      if (message.web === "used") return <WebAnswer message={message} onHandOver={onHandOver} asking={asking} />;
      const cited = message.sources.filter((source) => source.cited);
      return (
        <div className="flex flex-col gap-3">
          <ReviewDue sources={cited} what="this answer" />
          <AnswerText messageId={message.id} text={message.text ?? ""} sources={cited} />
          <WordsOnly semantic={message.semantic} />
          <WebNotice web={message.web} answered />
          <SourceList messageId={message.id} heading="Sources" sources={cited} />
        </div>
      );
    }
    case "not_found":
      return (
        <div className="flex flex-col gap-3">
          <p>
            I couldn’t find this in the approved IT documents you can read, so I won’t guess. IT can help: hand it to
            them and they’ll see what you asked.
          </p>
          <WordsOnly semantic={message.semantic} />
          <WebNotice web={message.web} />
          {/* ADR 0020: unanswered questions are shown to IT administrators as knowledge gaps. */}
          <p className="text-sm text-muted-foreground">
            IT administrators see questions Copilot couldn’t answer, without your name, so they know which documents
            to write.
          </p>
          <div className="flex flex-wrap gap-2">
            {/* The web could not be checked: trying again may still find an answer. */}
            {message.web === "unavailable" && askAgain}
            <HandOverButton onHandOver={onHandOver} asking={asking} />
          </div>
        </div>
      );
    case "search_unavailable":
      return (
        <div className="flex flex-col gap-3">
          <p>
            I couldn’t search the IT documents just now, so I can’t tell whether they cover this. Ask again in a
            moment, or hand it to IT.
          </p>
          <div className="flex flex-wrap gap-2">
            {askAgain}
            <HandOverButton onHandOver={onHandOver} asking={asking} />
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
            <HandOverButton onHandOver={onHandOver} asking={asking} />
          </div>
        </div>
      );
  }
}

/**
 * An answer from public web pages (ADR 0021): labelled as such, never as
 * company procedure, with each page's site and date and a link to it.
 */
function WebAnswer({ message, onHandOver, asking }: { message: Message; onHandOver?: () => void; asking: boolean }) {
  const cited = message.webSources.filter((source) => source.cited);
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-xl bg-info-soft px-4 py-3 text-[15px] text-info-ink">
        No approved IT document covers this, so this comes from public web pages, not from company procedure. Check
        with IT before changing settings or installing anything.
      </p>
      <CitedText scope={message.id} text={message.text ?? ""} numbers={cited.map((source) => source.number)} />
      <section
        aria-label="Public web sources"
        className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-3"
      >
        <h3 className="text-sm font-semibold text-ink-3">Public web sources</h3>
        <ol className="flex flex-col gap-3">
          {cited.map((source) => (
            <WebSourceItem key={source.number} scope={message.id} source={source} />
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-2">
        <HandOverButton onHandOver={onHandOver} asking={asking} />
      </div>
    </div>
  );
}

function WebSourceItem({ scope, source }: { scope: string; source: WebSource }) {
  const published = dayLabel(source.publishedOn);
  return (
    <li id={citeAnchor(scope, source.number)} className="flex scroll-mt-24 gap-2.5">
      <CiteNumber n={source.number} />
      <span className="flex min-w-0 flex-col gap-0.5 text-[15px]">
        <span className="font-semibold text-ink">{source.title}</span>
        <span className="text-sm text-muted-foreground">
          {source.site} · {published ? `Published ${published}` : "Date unknown"}
        </span>
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="w-fit text-sm text-terra-text underline underline-offset-[3px]"
        >
          Open the page<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </span>
    </li>
  );
}

/** How a public web search went, under a reply that did not come from it (§18.7). */
function WebNotice({ web, answered = false }: { web: Message["web"]; answered?: boolean }) {
  const text = (() => {
    switch (web) {
      case "no_result":
        return "I also searched public web pages and found nothing reliable to answer from.";
      case "unavailable":
        return answered
          ? "I couldn’t check public web pages for anything newer just now, so this is from the approved documents only."
          : "I couldn’t check public web pages just now, so I can’t tell whether they cover this. Ask again in a moment.";
      case "withheld":
        return "I didn’t search public web pages, because your question includes details that stay inside the organization.";
      default:
        return null;
    }
  })();
  if (!text) return null;
  return <p className="text-sm text-muted-foreground">{text}</p>;
}

/** One troubleshooting step, and on the waiting one, a way to say how it went. */
function StepReply({
  message,
  onStepResult,
  asking,
}: {
  message: Message;
  onStepResult?: (step: number, result: StepResult) => void;
  asking: boolean;
}) {
  const cited = message.sources.filter((source) => source.cited);
  const step = message.step;
  if (!step) return <AnswerText messageId={message.id} text={message.text ?? ""} sources={cited} />;
  const label = `Step ${step.number} of ${step.total}`;
  return (
    <div className="flex flex-col gap-3">
      {step.intro && <AnswerText messageId={message.id} text={step.intro} sources={cited} />}
      <ReviewDue sources={cited} what="this step" />
      <section
        aria-label={label}
        className={cn(
          "flex flex-col gap-3 rounded-2xl border bg-surface p-4",
          step.awaiting ? "border-terra-border" : "border-line",
        )}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-terra-text">{label}</span>
          <ProgressDots total={step.total} current={step.number - 1} />
        </div>
        <AnswerText messageId={message.id} text={message.text ?? ""} sources={cited} />
        {step.awaiting && onStepResult && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondaryOutline"
                size="touch"
                disabled={asking}
                onClick={() => onStepResult(step.number, "fixed")}
              >
                {STEP_RESULT_LABEL.fixed}
              </Button>
              <Button
                variant="secondaryOutline"
                size="touch"
                disabled={asking}
                onClick={() => onStepResult(step.number, "not_fixed")}
              >
                {STEP_RESULT_LABEL.not_fixed}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">Or tell Copilot what happened, in the box below.</p>
          </>
        )}
        <StepSources messageId={message.id} sources={cited} />
      </section>
      <WordsOnly semantic={message.semantic} />
    </div>
  );
}

/** Where a step comes from, one line per source, inside its card. */
function StepSources({ messageId, sources }: { messageId: string; sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <ul aria-label="Sources" className="flex flex-col gap-1.5 border-t border-line-soft pt-3 text-sm text-ink-3">
      {sources.map((source) => (
        <li
          key={source.number}
          id={sourceId(messageId, source.number)}
          className="flex scroll-mt-24 flex-wrap items-center gap-x-2 gap-y-1"
        >
          <CiteNumber n={source.number} />
          <span>
            From <span className="font-semibold text-ink-2">{source.title}</span>
            {source.heading ? ` · ${source.heading}` : ""}
            {source.page ? ` · page ${source.page}` : ""}
          </span>
          {source.reviewDue && <Pill tone="warn">May be out of date</Pill>}
          {source.available ? (
            <a href={fileHref(source.documentId)} className="text-terra-text underline underline-offset-[3px]">
              Open the document
            </a>
          ) : (
            <span>No longer available.</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The steps did not fix it, or could not go on: it needs IT. */
function Unresolved({ message, onHandOver, asking }: { message: Message; onHandOver?: () => void; asking: boolean }) {
  const step = message.step;
  // Ended before the last step: the guide behind the next one changed or was withdrawn.
  const cutShort = step !== null && step.number < step.total;
  return (
    <div className="flex flex-col gap-3">
      <p>
        {cutShort
          ? "I can’t go on with these steps: the guide they come from has changed or is no longer available to you."
          : "That was the last step in the approved guide, and it didn’t fix the problem, so this needs someone from IT."}{" "}
        Hand it to IT and they’ll see what you tried.
      </p>
      <div className="flex flex-wrap gap-2">
        <HandOverButton onHandOver={onHandOver} asking={asking} />
      </div>
    </div>
  );
}

function AnswerText({ messageId, text, sources }: { messageId: string; text: string; sources: Source[] }) {
  return <CitedText scope={messageId} text={text} numbers={sources.map((source) => source.number)} />;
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
          <DocumentSourceItem key={source.number} scope={messageId} source={source} />
        ))}
      </ol>
    </section>
  );
}
