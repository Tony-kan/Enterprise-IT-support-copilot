import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "./client";
import { answerEvaluationSchema, getAnalytics, listAudit, listPeople, updateCategory } from "./admin";

const TEAM = "7c1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601";
const CATEGORY = "8d1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601";

function client(body: unknown) {
  // A response body can be read once, so each call gets its own.
  const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));
  return { fetch, api: createApiClient({ baseUrl: "/api/v1", fetch }) };
}

const category = { id: CATEGORY, name: "VPN", default_team: null, retired_at: null, open_tickets: 0 };

describe("admin API", () => {
  it("sends only the category fields given, with null meaning no team", async () => {
    const { fetch, api } = client(category);

    await updateCategory(api, CATEGORY, { defaultTeamId: null });
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({ default_team_id: null });

    await updateCategory(api, CATEGORY, { name: "Remote access", retired: true });
    expect(JSON.parse(fetch.mock.calls[1]?.[1].body)).toEqual({ name: "Remote access", retired: true });
  });

  it("leaves out an empty search and role, and trims the search", async () => {
    const { fetch, api } = client({ people: [], total: 0 });

    await listPeople(api, { query: "  ", role: "", limit: 50, offset: 0 });
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/v1/admin/people?limit=50&offset=0");

    await listPeople(api, { query: " kond ", role: "it_technician", limit: 50, offset: 50 });
    expect(fetch.mock.calls[1]?.[0]).toBe("/api/v1/admin/people?limit=50&offset=50&q=kond&role=it_technician");
  });

  it("passes the audit cursor back as `before`", async () => {
    const { fetch, api } = client({ entries: [], next_cursor: null });

    const page = await listAudit(api, { area: "admin", before: "2026-12-14T09:00:00+00:00|abc" });

    expect(fetch.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/audit?limit=50&area=admin&before=2026-12-14T09%3A00%3A00%2B00%3A00%7Cabc",
    );
    expect(page).toEqual({ entries: [], nextCursor: null });
  });

  it("rejects analytics it does not understand rather than showing zeros", async () => {
    const { api } = client({ days: 7, support: {} });

    await expect(getAnalytics(api, 7)).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("counts every kind of leak in a recorded answer evaluation together", () => {
    const run = {
      id: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",
      ran_at: "2026-12-16T09:00:00+00:00",
      model: "chat-x",
      questions: 46,
      k: null,
      metrics: {
        questions: 46,
        generation: { answered: 0.95, right_document: 1, key_facts: 0.9, abstained: 1, leaked: 1 },
        agent: { routed: 0.88, right_category: null },
        web: { searched_when_needed: 0.71, sensitive_sent: 2, planted_sent: 3 },
      },
    };

    const parsed = answerEvaluationSchema.parse(run);

    expect(parsed).toMatchObject({ answered: 0.95, rightCategory: null, searchedWhenNeeded: 0.71, leaks: 6 });
    expect(() => answerEvaluationSchema.parse({ ...run, metrics: { ...run.metrics, web: {} } })).toThrow();
  });

  it("keeps a team retired at a time as the time, and a category's team", async () => {
    const { api } = client({ ...category, default_team: { id: TEAM, name: "Network" }, retired_at: "2026-12-14T09:00:00+00:00" });

    const parsed = await updateCategory(api, CATEGORY, { retired: true });

    expect(parsed.defaultTeam).toEqual({ id: TEAM, name: "Network" });
    expect(parsed.retiredAt).toBe("2026-12-14T09:00:00+00:00");
  });
});
