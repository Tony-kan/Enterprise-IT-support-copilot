import { describe, expect, it } from "vitest";

import { KONDWANI, event, summary } from "./ticket-fixtures.test-helper";
import { eventAuthor, eventText, flowIndex, handoverSources, headline, relativeTime } from "./ticket-text";

describe("headline", () => {
  it("says who has an open ticket", () => {
    expect(headline(summary({ status: "assigned" }), "requester")).toBe("Kondwani Phiri from Store Systems has it.");
    expect(headline(summary({ status: "logged", assignee: null, team: null }), "requester")).toBe(
      "Waiting for IT to pick it up.",
    );
  });

  it("tells the requester what to do if a resolved ticket is still broken", () => {
    expect(headline(summary({ status: "resolved", isOpen: false }), "requester")).toContain("add an update");
  });
});

describe("eventText", () => {
  it("writes changes as sentences", () => {
    expect(eventText(event({ kind: "assignment", data: { from: null, to: "Kondwani Phiri" } }), "it")).toBe(
      "Assigned to Kondwani Phiri.",
    );
    expect(eventText(event({ kind: "status", data: { from: "logged", to: "in_progress" } }), "it")).toBe(
      "Moved to In progress.",
    );
    expect(eventText(event({ kind: "priority", data: { from: "P4", to: "P1" } }), "it")).toBe(
      "Priority changed from P4 to P1.",
    );
  });

  it("speaks to the requester when they closed it", () => {
    const closed = event({ kind: "status", data: { to: "closed", by_requester: true } });
    expect(eventText(closed, "requester")).toBe("You closed this ticket.");
    expect(eventText(closed, "it")).toBe("Closed by the requester.");
  });

  it("says a ticket came from chat, and where it went", () => {
    expect(eventText(event({ kind: "created", data: { via: "copilot", team: "Store Systems" } }), "it")).toBe(
      "Raised from a conversation with Copilot and sent to Store Systems.",
    );
    expect(eventText(event({ kind: "created", data: { via: "copilot", team: null } }), "it")).toBe(
      "Raised from a conversation with Copilot.",
    );
    expect(eventText(event({ kind: "created", data: {} }), "it")).toBe("Ticket raised.");
  });

  it("shows a handover as Copilot wrote it", () => {
    expect(eventText(event({ kind: "handover", body: "Tried in chat:\n1. Restart" }), "it")).toBe(
      "Tried in chat:\n1. Restart",
    );
  });

  it("shows an escalation with where it went and the note", () => {
    const escalated = event({ kind: "escalation", internal: true, body: "Switch port is dead.", data: { from: "Service Desk", to: "Network Operations" } });
    expect(eventText(escalated, "it")).toBe("Escalated to Network Operations: Switch port is dead.");
  });

  it("falls back to the body for a kind it does not know", () => {
    expect(eventText(event({ kind: "linked", body: "Linked to INC-998" }), "it")).toBe("Linked to INC-998");
  });

  it("names the system when nobody did it", () => {
    expect(eventAuthor(event({ author: null }))).toBe("IT Support Copilot");
    expect(eventAuthor(event({ author: KONDWANI }))).toBe("Kondwani Phiri");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-14T12:00:00Z");

  it("reads like speech", () => {
    expect(relativeTime("2026-12-14T11:59:40Z", now)).toBe("just now");
    expect(relativeTime("2026-12-14T11:56:00Z", now)).toBe("4 min ago");
    expect(relativeTime("2026-12-14T09:00:00Z", now)).toBe("3 h ago");
    expect(relativeTime("2026-12-13T09:00:00Z", now)).toBe("yesterday");
    expect(relativeTime("2026-12-07T09:00:00Z", now)).toBe("7 Dec");
  });
});

describe("flowIndex", () => {
  it("puts a closed ticket past every stage", () => {
    expect(flowIndex("logged")).toBe(0);
    expect(flowIndex("resolved")).toBe(3);
    expect(flowIndex("closed")).toBe(4);
  });
});

describe("handoverSources", () => {
  const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

  it("lists the documents a handover names, skipping anything malformed", () => {
    const sources = handoverSources(
      event({
        kind: "handover",
        data: {
          sources: [
            { document_id: DOC, title: "POS terminal guide", heading: "Card reader" },
            { document_id: DOC, title: "POS terminal guide" },
            { title: "No id" },
            "nonsense",
          ],
        },
      }),
    );

    expect(sources).toEqual([
      { documentId: DOC, title: "POS terminal guide", heading: "Card reader" },
      { documentId: DOC, title: "POS terminal guide", heading: null },
    ]);
  });

  it("is empty for anything but a handover", () => {
    expect(handoverSources(event({ kind: "comment", data: { sources: [{ document_id: DOC, title: "x" }] } }))).toEqual([]);
  });
});
