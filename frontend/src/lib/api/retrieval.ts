import { z } from "zod";

import type { ApiClient } from "./client";

/* Keyword search over the documents the caller may read (docs/api/README.md). */

/** Wraps each match in a snippet (backend/app/modules/retrieval/service.py). */
export const HIGHLIGHT_START = "\u0002";
export const HIGHLIGHT_END = "\u0003";

const resultSchema = z
  .object({
    document_id: z.uuid(),
    title: z.string(),
    version: z.number().int(),
    heading: z.string().nullable(),
    page: z.number().int().nullable(),
    snippet: z.string(),
    rank: z.number(),
    review_due: z.boolean(),
  })
  .transform((r) => ({
    documentId: r.document_id,
    title: r.title,
    version: r.version,
    heading: r.heading,
    page: r.page,
    snippet: r.snippet,
    rank: r.rank,
    reviewDue: r.review_due,
  }));
export type SearchResult = z.infer<typeof resultSchema>;

export const searchResponseSchema = z.object({ query: z.string(), results: z.array(resultSchema) });
export type SearchResponse = z.infer<typeof searchResponseSchema>;

export function searchKnowledge(client: ApiClient, query: string) {
  return client.request(`/retrieval/search?q=${encodeURIComponent(query)}&limit=20`, searchResponseSchema);
}

/** A snippet as plain-text parts, each saying whether it is a match. Never HTML. */
export function snippetParts(snippet: string): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  for (const [index, piece] of snippet.split(HIGHLIGHT_START).entries()) {
    if (index === 0) {
      if (piece) parts.push({ text: piece, match: false });
      continue;
    }
    const [match, ...rest] = piece.split(HIGHLIGHT_END);
    if (match) parts.push({ text: match, match: true });
    const after = rest.join("");
    if (after) parts.push({ text: after, match: false });
  }
  return parts;
}
