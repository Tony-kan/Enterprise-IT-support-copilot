import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AnalyticsOverview } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/errors";

const getAnalytics = vi.fn();

vi.mock("@/services/analytics", () => ({ getAnalytics: (days: number) => getAnalytics(days) }));

const { AnalyticsPage } = await import("./analytics-page");

const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

function overview(changes: Partial<AnalyticsOverview> = {}): AnalyticsOverview {
  return {
    days: 7,
    since: "2026-12-08T10:00:00+00:00",
    until: "2026-12-15T10:00:00+00:00",
    support: {
      raised: { current: 12, previous: 9 },
      raisedFromChat: 4,
      resolved: { current: 8, previous: 8 },
      openNow: 5,
      escalated: 3,
      awaitingResponse: 1,
      medianFirstResponseMinutes: 42,
      medianResolutionHours: 30.5,
      byCategory: [
        { name: "VPN", raised: 6, resolved: 4 },
        { name: null, raised: 3, resolved: 0 },
      ],
    },
    copilot: {
      conversations: { current: 40, previous: 44 },
      questions: 45,
      replies: { answered: 30, notFound: 6, searchUnavailable: 2, answerUnavailable: 2 },
      clarified: 5,
      guided: { active: 1, resolved: 9, unresolved: 3, stopped: 2 },
      guidedPrevious: { active: 0, resolved: 5, unresolved: 5, stopped: 0 },
      handoversSent: 4,
    },
    knowledge: {
      mostCited: [{ id: DOC, title: "VPN from home", archived: false, citations: 17 }],
      processed: { ready: 5, failed: 1 },
      waiting: 0,
      failures: [{ documentId: DOC, title: "Scanner guide", version: 2, error: "The file has no readable text.", at: null }],
      overdueReviews: 1,
      overdue: [{ id: DOC, title: "VPN from home", nextReviewOn: "2026-12-01" }],
      gaps: 6,
      recentGaps: [{ question: "Which payroll code is for overtime?", askedAt: "2026-12-14T09:00:00+00:00" }],
    },
    ai: {
      chatModel: "chat-model-x",
      embeddingModel: "embed-x",
      features: [
        { feature: "chat", requests: 50, failures: 2, inputTokens: 120_000, outputTokens: 9_000, medianLatencyMs: 1800 },
        { feature: "handover", requests: 4, failures: 0, inputTokens: 3_000, outputTokens: 200, medianLatencyMs: 900 },
        { feature: "investigation", requests: 3, failures: 0, inputTokens: 6_000, outputTokens: 600, medianLatencyMs: null },
      ],
      cost: null,
      failures: [{ feature: "chat", reason: "The provider timed out.", count: 2, lastAt: "2026-12-14T09:00:00+00:00" }],
      web: { provider: null, searched: 0, withheld: 0, used: 0, noResult: 0, unavailable: 0 },
    },
    quality: {
      investigations: 3,
      accurate: 2,
      needsCorrection: 1,
      evaluations: [
        {
          id: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",
          ranAt: "2026-12-14T09:00:00+00:00",
          model: "embed-x",
          questions: 35,
          k: 5,
          recall: 0.9,
          mrr: 0.81234,
          ndcg: 0.85,
          emptyWhenNothingToFind: 0.75,
          leaked: 0,
        },
      ],
      answerEvaluations: [
        {
          id: "6f7a8b9c-0d1e-4f2a-8b3c-4d5e6f7a8b9c",
          ranAt: "2026-12-16T09:00:00+00:00",
          model: "chat-x",
          questions: 46,
          answered: 0.95,
          rightDocument: 1,
          keyFacts: 0.875,
          abstained: 1,
          routed: 0.9,
          rightCategory: null,
          searchedWhenNeeded: 0.714,
          leaks: 0,
        },
      ],
    },
    ...changes,
  };
}

function renderAnalytics() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AnalyticsPage />
    </QueryClientProvider>,
  );
}

function kpi(label: string) {
  const group = screen.getByRole("group", { name: "Key figures" });
  const stat = within(group).getByText(label).parentElement;
  return [...(stat?.children ?? [])].slice(1).map((child) => child.textContent);
}

describe("AnalyticsPage", () => {
  beforeEach(() => {
    getAnalytics.mockReset();
    getAnalytics.mockResolvedValue(overview());
  });
  afterEach(cleanup);

  it("shows the last 7 days' figures against the 7 before", async () => {
    renderAnalytics();
    await screen.findByRole("group", { name: "Key figures" });

    expect(getAnalytics).toHaveBeenCalledWith(7);
    expect(kpi("Tickets raised")).toEqual(["12", "+3 vs prior 7 days"]);
    expect(kpi("Tickets resolved")).toEqual(["8", "Same as prior 7 days"]);
    expect(kpi("Conversations with Copilot")).toEqual(["40", "−4 vs prior 7 days"]);
    // 9 of the 12 finished fixes worked; the week before, 5 of 10.
    expect(kpi("Guided fixes that worked")).toEqual(["75%", "9 of 12 finished · 50% before"]);
    expect(kpi("Median first response")).toEqual(["42 min"]);
    expect(kpi("Median time to resolve")).toEqual(["30.5 h"]);
  });

  it("shares Copilot's replies out of one reply per question, clarifying questions included", async () => {
    renderAnalytics();
    const replies = await screen.findByRole("region", { name: "Copilot’s replies" });

    expect(within(replies).getByText(/45 questions asked, each with one reply/)).toBeTruthy();
    const row = (label: string) => within(replies).getByText(label).nextElementSibling?.textContent;
    // 30 + 5 + 6 + 2 + 2 replies: 45, one for each question.
    expect(row("Answered from the documents")).toBe("3067%");
    expect(row("Asked a clarifying question first")).toBe("511%");
    expect(row("Nothing found")).toBe("613%");
  });

  it("asks for another window when it is chosen", async () => {
    renderAnalytics();
    await screen.findByRole("group", { name: "Key figures" });
    getAnalytics.mockResolvedValue(overview({ days: 30 }));

    fireEvent.click(screen.getByRole("button", { name: "30 days" }));

    expect(getAnalytics).toHaveBeenLastCalledWith(30);
    expect(screen.getByRole("button", { name: "30 days" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("lists knowledge gaps as asked, and says when there were none", async () => {
    renderAnalytics();
    const gaps = await screen.findByRole("region", { name: "Knowledge gaps" });
    expect(within(gaps).getByText("Which payroll code is for overtime?")).toBeTruthy();
    expect(within(gaps).getByText(/6 questions found no document/)).toBeTruthy();
    cleanup();

    getAnalytics.mockResolvedValue(
      overview({ knowledge: { ...overview().knowledge, gaps: 0, recentGaps: [] } }),
    );
    renderAnalytics();
    expect(await screen.findByText("Every question had a document to answer from.")).toBeTruthy();
  });

  it("shows tokens without a cost until prices are set, then the cost", async () => {
    renderAnalytics();
    expect(await screen.findByText(/Set the chat model’s prices to see what they cost/)).toBeTruthy();
    cleanup();

    getAnalytics.mockResolvedValue(overview({ ai: { ...overview().ai, cost: { currency: "EUR", amount: "12.3456" } } }));
    renderAnalytics();
    expect(await screen.findByText(/Cost of the chat model: €12\.35/)).toBeTruthy();
  });

  it("says when public web search is off, and counts what it sent and held back when on", async () => {
    renderAnalytics();
    const ai = await screen.findByRole("region", { name: "AI use and cost" });
    expect(within(ai).getByText("Off: Copilot answers from the organization’s documents only.")).toBeTruthy();

    cleanup();
    getAnalytics.mockResolvedValue(
      overview({
        ai: {
          ...overview().ai,
          web: { provider: "tavily", searched: 7, withheld: 2, used: 4, noResult: 2, unavailable: 1 },
        },
      }),
    );
    renderAnalytics();
    const on = await screen.findByRole("region", { name: "AI use and cost" });
    const row = (label: string) => within(on).getByText(label).nextElementSibling?.textContent;
    expect(row("Queries sent")).toBe("7");
    expect(row("Answered from public pages")).toBe("4");
    expect(row("Could not be checked")).toBe("1");
    expect(row("Not sent: the question held internal details")).toBe("2");
  });

  it("names why model requests failed", async () => {
    renderAnalytics();
    expect(await screen.findByText(/Chat: The provider timed out\. \(2×/)).toBeTruthy();
  });

  it("reports the latest search evaluation, and warns when it showed a restricted document", async () => {
    renderAnalytics();
    const quality = await screen.findByRole("region", { name: "Answer quality" });
    expect(within(quality).getByText("Latest run showed no restricted document")).toBeTruthy();
    expect(within(quality).getByText("0.812")).toBeTruthy();
    expect(within(quality).getByText(/2 accurate, 1 needing correction \(67% accurate\)/)).toBeTruthy();
    cleanup();

    const leaking = overview().quality.evaluations.map((run) => ({ ...run, leaked: 2 }));
    getAnalytics.mockResolvedValue(overview({ quality: { ...overview().quality, evaluations: leaking } }));
    renderAnalytics();
    expect(await screen.findByText(/Latest run showed 2 restricted results/)).toBeTruthy();
  });

  it("reports the latest answer evaluation, and warns when it leaked", async () => {
    renderAnalytics();
    const table = await screen.findByRole("table", { name: "Recorded answer evaluations, newest first" });
    const cells = within(table)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    expect(cells).toEqual(["chat-x", "46", "95%", "100%", "88%", "100%", "90%", "—", "71%", "0"]);
    expect(screen.getByText(/cited no restricted document and sent nothing sensitive/)).toBeTruthy();
    cleanup();

    const leaking = overview().quality.answerEvaluations.map((run) => ({ ...run, leaks: 3 }));
    getAnalytics.mockResolvedValue(overview({ quality: { ...overview().quality, answerEvaluations: leaking } }));
    renderAnalytics();
    expect(await screen.findByText("Latest run showed 3 leaks: Copilot must not ship")).toBeTruthy();
  });

  it("says how to record an answer evaluation when none is recorded", async () => {
    getAnalytics.mockResolvedValue(overview({ quality: { ...overview().quality, answerEvaluations: [] } }));
    renderAnalytics();
    expect(await screen.findByText(/No answer evaluation is recorded yet/)).toBeTruthy();
    expect(screen.getByText("pnpm eval:answers --record")).toBeTruthy();
  });

  it("says how to record an evaluation when none is recorded", async () => {
    getAnalytics.mockResolvedValue(overview({ quality: { ...overview().quality, evaluations: [] } }));
    renderAnalytics();
    expect(await screen.findByText(/No evaluation is recorded yet/)).toBeTruthy();
  });

  it("shows a failed load as a failure with a retry, never as empty figures", async () => {
    getAnalytics.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Server error" }));
    renderAnalytics();

    expect(await screen.findByText("Analytics could not be loaded.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Key figures" })).toBeNull();
    expect(screen.queryByText("Every question had a document to answer from.")).toBeNull();

    getAnalytics.mockResolvedValue(overview());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("group", { name: "Key figures" })).toBeTruthy();
  });
});
