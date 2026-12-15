import { describe, expect, it } from "vitest";

import { HIGHLIGHT_END as E, HIGHLIGHT_START as S, snippetParts } from "./retrieval";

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
