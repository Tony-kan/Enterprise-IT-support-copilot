import { describe, expect, it } from "vitest";

import type { AuditEntry } from "@/lib/api/admin";

import { auditActor, auditSummary, roleLabel } from "./admin-text";

function entry(action: string, details: Record<string, unknown> = {}, actor: AuditEntry["actor"] = null): AuditEntry {
  return {
    id: "9e1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601",
    occurredAt: "2026-12-14T09:00:00+00:00",
    actor,
    action,
    targetType: null,
    targetId: null,
    details,
  };
}

describe("auditSummary", () => {
  it("describes changes to a team in one sentence", () => {
    expect(
      auditSummary(
        entry("admin.team.updated", {
          name: "Network Operations",
          changes: { name: { from: "Network", to: "Network Operations" }, retired: { from: false, to: true } },
        }),
      ),
    ).toBe("Team “Network Operations”: renamed from “Network”, retired");
  });

  it("describes re-routing a category, including to no team", () => {
    expect(auditSummary(entry("admin.category.updated", { name: "VPN", changes: { team: { from: "A", to: "B" } } }))).toBe(
      "Category “VPN”: now routed to B",
    );
    expect(auditSummary(entry("admin.category.updated", { name: "VPN", changes: { team: { from: "A", to: null } } }))).toBe(
      "Category “VPN”: now routed to no team",
    );
  });

  it("shows the exact query sent to the public web, and only why one was withheld", () => {
    expect(auditSummary(entry("agent.web_search.sent", { provider: "tavily", query: "HTTP error 502" }))).toBe(
      "Searched the public web (tavily) for “HTTP error 502”",
    );
    expect(auditSummary(entry("agent.web_search.withheld", { reason: "network_address" }))).toBe(
      "Did not search the public web: the question held a network address",
    );
    expect(auditSummary(entry("agent.web_search.withheld", { reason: "nothing_left_to_search" }))).toBe(
      "Did not search the public web: too little of the question to search",
    );
    expect(auditSummary(entry("agent.web_search.withheld", { reason: "new_reason" }))).toBe(
      "Did not search the public web: the question held internal details",
    );
  });

  it("falls back to the action's name for one this build does not know", () => {
    expect(auditSummary(entry("search.web.queried"))).toBe("search.web.queried");
  });

  it("names the application when no person acted", () => {
    expect(auditActor(entry("identity.department.created"))).toBe("The application");
    expect(auditActor(entry("admin.team.created", {}, { id: "x", name: "Thoko Mwale" }))).toBe("Thoko Mwale");
  });
});

describe("roleLabel", () => {
  it("labels known roles and keeps unknown ones as they are", () => {
    expect(roleLabel("it_technician")).toBe("IT technician");
    expect(roleLabel("auditor")).toBe("auditor");
  });
});
