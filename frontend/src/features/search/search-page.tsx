"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Pill } from "@/components/common/pill";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { fileHref } from "@/lib/api/knowledge";
import { type SearchResponse, type SearchResult, snippetParts } from "@/lib/api/retrieval";
import { searchKnowledge } from "@/services/retrieval";

const MIN_LENGTH = 2;

type SearchSemantic = SearchResponse["semantic"];

/**
 * Search over the approved documents the person may read, by their words and
 * by meaning. Nothing else is searched, and a document they may not read never
 * appears: to them it does not exist (PROJECT_OVERVIEW.md §18.7). The query
 * lives in ?q=.
 */
export function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const query = (params.get("q") ?? "").trim();
  const [text, setText] = useState(query);
  const results = useQuery({
    queryKey: ["retrieval", "search", query],
    queryFn: () => searchKnowledge(query),
    enabled: query.length >= MIN_LENGTH,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = text.trim();
    router.replace(next ? `/search?q=${encodeURIComponent(next)}` : "/search", { scroll: false });
  }

  return (
    <div className="flex max-w-[760px] flex-col gap-6">
      <PageHeader
        title="Search knowledge"
        subtitle="Approved IT documents you’re allowed to read. Words that match are highlighted."
      />
      <form role="search" onSubmit={submit} className="flex flex-wrap gap-2">
        <label htmlFor="search-text" className="sr-only">
          Search for
        </label>
        <input
          id="search-text"
          type="search"
          value={text}
          maxLength={200}
          placeholder="e.g. VPN won’t connect, printer label jam"
          onChange={(event) => setText(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink placeholder:text-muted-foreground"
        />
        <Button type="submit" size="touch">
          Search
        </Button>
      </form>

      {query.length > 0 && query.length < MIN_LENGTH ? (
        <p className="text-[15px] text-muted-foreground">Type at least {MIN_LENGTH} characters.</p>
      ) : !query ? null : results.isPending ? (
        <LoadingBlock label="Searching" />
      ) : results.isError ? (
        <LoadError onRetry={() => void results.refetch()} retrying={results.isFetching}>
          The search could not be completed. This is not the same as finding nothing; try again.
        </LoadError>
      ) : results.data.results.length === 0 ? (
        <>
          <MeaningUnavailable semantic={results.data.semantic} />
          <p role="status" className="text-[15px] text-ink-2">
            No approved document you can read matches “{query}”. Try other words, or ask IT in a ticket.
          </p>
        </>
      ) : (
        <section aria-label="Results" className="flex flex-col gap-2">
          <MeaningUnavailable semantic={results.data.semantic} />
          <p role="status" className="text-sm text-muted-foreground">
            {results.data.results.length} {results.data.results.length === 1 ? "passage" : "passages"} for “{query}”
          </p>
          <ol className={DIVIDER_LIST}>
            {results.data.results.map((result, index) => (
              <Result key={`${result.documentId}-${index}`} result={result} />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/**
 * Search still worked, by words only: say so, because a passage that says the
 * same thing in other words may be missing (degraded, not failed).
 */
function MeaningUnavailable({ semantic }: { semantic: SearchSemantic }) {
  if (semantic !== "unavailable") return null;
  return (
    <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">
      Matching by meaning is unavailable right now, so these results match your words only. Passages that say the same
      thing in other words may be missing; try again later.
    </p>
  );
}

/** Text with its matches highlighted. Plain text only: never markup. */
function Highlighted({ text }: { text: string }) {
  return snippetParts(text).map((part, i) =>
    part.match ? (
      <mark key={i} className="rounded bg-terra-soft px-0.5 text-terra-ink">
        {part.text}
      </mark>
    ) : (
      <span key={i}>{part.text}</span>
    ),
  );
}

function Result({ result }: { result: SearchResult }) {
  return (
    <li className="flex flex-col gap-1.5">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold text-ink">{result.title}</span>
        {result.reviewDue && <Pill tone="warn">May be out of date</Pill>}
      </span>
      {(result.heading || result.page) && (
        <span className="text-sm text-muted-foreground">
          {result.heading && <Highlighted text={result.heading} />}
          {result.heading && result.page ? " · " : ""}
          {result.page ? `page ${result.page}` : ""}
        </span>
      )}
      <p className="text-[15px] text-ink-2">
        {/* Rendered as text: the snippet is document content, never markup. */}
        <Highlighted text={result.snippet} />
      </p>
      <a href={fileHref(result.documentId)} className="w-fit text-sm text-terra-text underline underline-offset-[3px]">
        Open the document
      </a>
    </li>
  );
}
