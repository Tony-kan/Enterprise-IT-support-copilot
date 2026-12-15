import { describe, expect, it } from "vitest";

import { answerBlocks, answerParts, conversationListSchema, conversationSchema } from "./agent";

const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

const raw = {
  id: "7d2f8a1e-3b4c-4d5e-8f60-718293a4b5c6",
  title: "Card reader not found",
  created_at: "2026-12-15T09:00:00+00:00",
  updated_at: "2026-12-15T09:00:04+00:00",
  messages: [
    {
      id: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      speaker: "user",
      text: "Card reader not found",
      evidence: null,
      semantic: null,
      created_at: "2026-12-15T09:00:00+00:00",
      sources: [],
    },
    {
      id: "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
      speaker: "assistant",
      text: "Reseat the cable [1].",
      evidence: "answered",
      semantic: "used",
      created_at: "2026-12-15T09:00:04+00:00",
      sources: [
        {
          number: 1,
          document_id: DOC,
          title: "POS terminal guide",
          version: 2,
          heading: "Card reader",
          page: null,
          last_reviewed_on: "2026-01-10",
          review_due: false,
          cited: true,
          available: true,
        },
      ],
    },
  ],
};

describe("conversationSchema", () => {
  it("reads a conversation into camelCase", () => {
    const conversation = conversationSchema.parse(raw);
    expect(conversation.updatedAt).toBe(raw.updated_at);
    expect(conversation.messages[1]?.evidence).toBe("answered");
    expect(conversation.messages[1]?.sources[0]).toMatchObject({
      documentId: DOC,
      lastReviewedOn: "2026-01-10",
      reviewDue: false,
      cited: true,
      available: true,
    });
  });

  it("rejects an evidence state it does not know, rather than showing it as an answer", () => {
    const changed = structuredClone(raw);
    changed.messages[1]!.evidence = "guessed";
    expect(conversationSchema.safeParse(changed).success).toBe(false);
  });
});

describe("conversationListSchema", () => {
  it("lists summaries", () => {
    expect(
      conversationListSchema.parse({ conversations: [{ id: raw.id, title: "VPN", updated_at: raw.updated_at }] }),
    ).toEqual([{ id: raw.id, title: "VPN", updatedAt: raw.updated_at }]);
  });
});

describe("answerParts", () => {
  it("splits text around its citations", () => {
    expect(answerParts("Restart it [1] then sign in [2][3].")).toEqual([
      { text: "Restart it " },
      { cite: 1 },
      { text: " then sign in " },
      { cite: 2 },
      { cite: 3 },
      { text: "." },
    ]);
  });

  it("leaves text without citations alone", () => {
    expect(answerParts("No citations")).toEqual([{ text: "No citations" }]);
    expect(answerParts("Brackets [a] stay [ 1 ]")).toEqual([{ text: "Brackets [a] stay [ 1 ]" }]);
  });
});

describe("answerBlocks", () => {
  it("reads paragraphs, numbered steps and bullets", () => {
    expect(answerBlocks("First line\nsame paragraph\n\n1. Unplug it [1]\n2) Wait\n\n- Note\n* Other\nAfter")).toEqual([
      { kind: "paragraph", lines: ["First line", "same paragraph"] },
      { kind: "steps", start: 1, items: ["Unplug it [1]", "Wait"] },
      { kind: "bullets", items: ["Note", "Other"] },
      { kind: "paragraph", lines: ["After"] },
    ]);
  });

  it("keeps the number a list starts from and drops empty paragraphs", () => {
    expect(answerBlocks("\n\n3. Third\n\n\n4. Fourth\n")).toEqual([
      { kind: "steps", start: 3, items: ["Third"] },
      { kind: "steps", start: 4, items: ["Fourth"] },
    ]);
  });
});
