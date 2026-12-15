import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "./client";
import { investigate, investigationSchema, listInvestigations, recordVerdict } from "./investigations";
import { escalateTicket } from "./tickets";

const ID = "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b";

const raw = {
  id: ID,
  ticket_ref: "INC-1004",
  created_at: "2026-12-15T09:00:00+00:00",
  focus: null,
  evidence: "answered",
  semantic: "used",
  cause: "Out of date [2].",
  steps: ["Reinstall it [2]."],
  documents: [
    {
      number: 1,
      document_id: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
      title: "VPN guide",
      version: 2,
      heading: null,
      page: 3,
      last_reviewed_on: "2026-01-10",
      review_due: true,
      cited: false,
      available: true,
    },
  ],
  tickets: [
    { number: 2, ref: "INC-1001", title: "VPN down", status: "closed", resolution: "Reinstalled.", cited: true },
  ],
  verdict: null,
};

function fakeClient(result: unknown) {
  const request = vi.fn().mockResolvedValue(result);
  const client: ApiClient = { request };
  const call = () => request.mock.calls[0] as [string, unknown, RequestInit | undefined];
  return { client, call };
}

describe("investigationSchema", () => {
  it("reads an investigation, documents numbered before past tickets", () => {
    const parsed = investigationSchema.parse(raw);

    expect(parsed.ticketRef).toBe("INC-1004");
    expect(parsed.documents[0]).toMatchObject({ number: 1, title: "VPN guide", reviewDue: true, lastReviewedOn: "2026-01-10" });
    expect(parsed.tickets[0]).toEqual({
      number: 2,
      ref: "INC-1001",
      title: "VPN down",
      status: "closed",
      resolution: "Reinstalled.",
      cited: true,
    });
  });

  it("rejects an evidence state or verdict it does not know", () => {
    expect(investigationSchema.safeParse({ ...raw, evidence: "guessed" }).success).toBe(false);
    expect(investigationSchema.safeParse({ ...raw, verdict: "great" }).success).toBe(false);
  });
});

describe("requests", () => {
  it("sends a blank focus as none", async () => {
    const { client, call } = fakeClient(raw);

    await investigate(client, "INC-1004", "   ");

    const [path, , init] = call();
    expect(path).toBe("/agent/tickets/INC-1004/investigations");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ focus: null });
  });

  it("lists the caller's investigations", async () => {
    const { client, call } = fakeClient({ investigations: [] });

    expect(await listInvestigations(client, "INC-1004")).toEqual([]);
    expect(call()[0]).toBe("/agent/tickets/INC-1004/investigations");
  });

  it("records a verdict with PUT", async () => {
    const { client, call } = fakeClient(raw);

    await recordVerdict(client, "INC-1004", ID, "accurate");

    const [path, , init] = call();
    expect(path).toBe(`/agent/tickets/INC-1004/investigations/${ID}/verdict`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ verdict: "accurate" });
  });

  it("escalates with the team and the note, trimmed", async () => {
    const { client, call } = fakeClient({});

    await escalateTicket(client, "INC-1004", { teamId: "t-1", note: "  Switch port is dead.  " });

    const [path, , init] = call();
    expect(path).toBe("/tickets/INC-1004/escalate");
    expect(JSON.parse(String(init?.body))).toEqual({ team_id: "t-1", note: "Switch port is dead." });
  });
});
