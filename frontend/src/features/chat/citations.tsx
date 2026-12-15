"use client";

import { Fragment } from "react";

import { Pill } from "@/components/common/pill";
import { dayLabel } from "@/features/knowledge/knowledge-text";
import { answerBlocks, answerParts, type Source } from "@/lib/api/agent";
import { fileHref } from "@/lib/api/knowledge";

/*
 * Cited text and its numbered sources, shared by chat answers and the
 * technician's investigations (ADR 0016, ADR 0019). Model output is always
 * rendered as text, never as markup.
 */

/** The id a source's list item carries, so a citation can link to it. */
export const citeAnchor = (scope: string, n: number) => `source-${scope}-${n}`;

export function CiteNumber({ n }: { n: number }) {
  return (
    <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-terra-soft px-1 text-[12px] font-semibold text-terra-ink">
      {n}
    </span>
  );
}

/**
 * Plain text with its paragraphs, steps and [n] citations, each linking to
 * its source. A citation with no source in `numbers` is left out.
 */
export function CitedText({ scope, text, numbers }: { scope: string; text: string; numbers: readonly number[] }) {
  const known = new Set(numbers);
  const inline = (line: string) =>
    answerParts(line).map((part, i) =>
      "cite" in part ? (
        known.has(part.cite) ? (
          <a
            key={i}
            href={`#${citeAnchor(scope, part.cite)}`}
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

/** One document in a list of sources: title, section, review state, and a way to open it. */
export function DocumentSourceItem({ scope, source }: { scope: string; source: Source }) {
  return (
    <li id={citeAnchor(scope, source.number)} className="flex scroll-mt-24 gap-2.5">
      <CiteNumber n={source.number} />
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
  );
}
