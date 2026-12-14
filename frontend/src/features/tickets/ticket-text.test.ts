import { describe, expect, it } from "vitest";

import { KONDWANI, event, summary } from "./ticket-fixtures.test-helper";
import { eventAuthor, eventText, flowIndex, headline, relativeTime } from "./ticket-text";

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
