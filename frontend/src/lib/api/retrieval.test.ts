import { describe, expect, it } from "vitest";

import { HIGHLIGHT_END as E, HIGHLIGHT_START as S, searchResponseSchema, snippetParts } from "./retrieval";

describe("snippetParts", () => {
  it("splits a snippet into plain and matched parts", () => {
    expect(snippetParts(`Open ${S}VPN${E} then ${S}sign in${E}.`)).toEqual([
      { text: "Open ", match: false },
      { text: "VPN", match: true },
      { text: " then ", match: false },
      { text: "sign in", match: true },
      { text: ".", match: false },
    ]);
  });

  it("copes with no matches and with a match at the start", () => {
    expect(snippetParts("plain")).toEqual([{ text: "plain", match: false }]);
    expect(snippetParts(`${S}VPN${E} guide`)).toEqual([
      { text: "VPN", match: true },
      { text: " guide", match: false },
    ]);
  });
});

describe("snippetParts with adjacent matches", () => {
  it("joins matches with nothing between them", () => {
    expect(snippetParts(`shows ${S}E${E}${S}-42${E} now`)).toEqual([
      { text: "shows ", match: false },
      { text: "E-42", match: true },
      { text: " now", match: false },
    ]);
  });
});

describe("searchResponseSchema", () => {
  const body = {
    query: "vpn",
    semantic: "used",
    results: [
      {
        document_id: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
        title: "VPN guide",
        version: 1,
        heading: null,
        page: null,
        snippet: "Open GlobalConnect",
        score: 0.0328,
        review_due: false,
      },
    ],
  };

  it("reads the backend's response, including whether meaning took part", () => {
    const parsed = searchResponseSchema.parse(body);

    expect(parsed.semantic).toBe("used");
    expect(parsed.results[0]).toMatchObject({ documentId: body.results[0].document_id, score: 0.0328 });
  });

  it("refuses a response that does not say whether meaning took part", () => {
    expect(searchResponseSchema.safeParse({ ...body, semantic: "maybe" }).success).toBe(false);
    expect(searchResponseSchema.safeParse({ query: "vpn", results: [] }).success).toBe(false);
  });
});
