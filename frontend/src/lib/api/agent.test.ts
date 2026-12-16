import { describe, expect, it, vi } from "vitest";

import {
  answerBlocks,
  answerParts,
  conversationListSchema,
  conversationSchema,
  handoverDraftSchema,
  sendHandover,
} from "./agent";
import type { ApiClient } from "./client";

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
      kind: "question",
      text: "Card reader not found",
      evidence: null,
      semantic: null,
      created_at: "2026-12-15T09:00:00+00:00",
      sources: [],
      step: null,
      ticket: null,
      web: null,
      web_sources: [] as unknown[],
    },
    {
      id: "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
      speaker: "assistant",
      kind: "answer",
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
      step: null,
      ticket: null,
      web: null as string | null,
      web_sources: [] as unknown[],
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

describe("answers from the public web", () => {
  const page = {
    number: 1,
    url: "https://docs.example.org/http/502",
    title: "502 Bad Gateway",
    site: "docs.example.org",
    published_on: "2026-03-11",
    cited: true,
  };

  it("reads how the search went and the pages an answer came from", () => {
    const changed = structuredClone(raw);
    Object.assign(changed.messages[1]!, { web: "used", sources: [], web_sources: [page] });

    const message = conversationSchema.parse(changed).messages[1];

    expect(message?.web).toBe("used");
    expect(message?.webSources).toEqual([
      {
        number: 1,
        url: "https://docs.example.org/http/502",
        title: "502 Bad Gateway",
        site: "docs.example.org",
        publishedOn: "2026-03-11",
        cited: true,
      },
    ]);
  });

  it.each(["javascript:alert(1)", "data:text/html,hi", "ftp://docs.example.org/x"])(
    "never accepts %s as a link",
    (url) => {
      const changed = structuredClone(raw);
      Object.assign(changed.messages[1]!, { web: "used", web_sources: [{ ...page, url }] });
      expect(conversationSchema.safeParse(changed).success).toBe(false);
    },
  );

  it("rejects a search status it does not know", () => {
    const changed = structuredClone(raw);
    changed.messages[1]!.web = "maybe";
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

describe("handing over", () => {
  it("reads the ticket a handover raised", () => {
    const changed = structuredClone(raw);
    Object.assign(changed.messages[1]!, {
      kind: "handed_over",
      text: null,
      evidence: null,
      sources: [],
      ticket: { ref: "INC-1042", title: "Till 3", status: "logged", team: null },
    });

    expect(conversationSchema.parse(changed).messages[1]?.ticket).toEqual({
      ref: "INC-1042",
      title: "Till 3",
      status: "logged",
      team: null,
    });
  });

  const draft = {
    id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    update: null,
    title: "Till 3 cannot take cards",
    impact: "customers",
    affected_service: null,
    category: null,
    team: null,
    classified: false,
    said: ["Till 3 won't take cards"],
    steps: [{ text: "Reseat the cable", result: null }],
    next_step: "Check the reader.",
    sources: [{ document_id: DOC, title: "POS terminal guide", heading: null }],
    web_pages: [{ title: "502 Bad Gateway", url: "https://docs.example.org/http/502" }],
  };

  it("reads a draft into camelCase", () => {
    expect(handoverDraftSchema.parse(draft)).toMatchObject({
      affectedService: null,
      nextStep: "Check the reader.",
      sources: [{ documentId: DOC, title: "POS terminal guide", heading: null }],
      webPages: [{ title: "502 Bad Gateway", url: "https://docs.example.org/http/502" }],
    });
  });

  it("never accepts a web page that is not an http or https link", () => {
    const pages = [{ title: "x", url: "javascript:alert(1)" }];
    expect(handoverDraftSchema.safeParse({ ...draft, web_pages: pages }).success).toBe(false);
  });

  it("rejects an impact it does not know", () => {
    expect(handoverDraftSchema.safeParse({ ...draft, impact: "everyone" }).success).toBe(false);
  });

  it("sends blank fields as left out, so Copilot's suggestion stands", async () => {
    const request = vi.fn().mockResolvedValue(raw);
    const client: ApiClient = { request };

    await sendHandover(client, raw.id, draft.id, { title: "  ", impact: "team", affectedService: "", details: " Since 9am " });

    const [path, , init] = request.mock.calls[0] as [string, unknown, RequestInit];
    expect(path).toBe(`/agent/conversations/${raw.id}/handovers/${draft.id}/send`);
    expect(JSON.parse(String(init.body))).toEqual({
      title: null,
      impact: "team",
      affected_service: null,
      details: "Since 9am",
    });
  });
});
