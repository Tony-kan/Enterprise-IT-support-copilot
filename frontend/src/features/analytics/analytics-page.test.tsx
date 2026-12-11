import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANALYTICS } from "@/mocks/analytics";
import type { Analytics } from "@/types";

const getAnalytics = vi.fn();

vi.mock("@/services/analytics", () => ({ getAnalytics: () => getAnalytics() }));

const { AnalyticsPage } = await import("./analytics-page");

function renderAnalytics() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AnalyticsPage />
    </QueryClientProvider>,
  );
}

/** The value shown under each KPI label. */
function kpiValues() {
  const group = screen.getByRole("group", { name: "Key figures" });
  return ANALYTICS.ranges["7d"].kpis.map((kpi) => within(group).getByText(kpi.label).nextSibling?.textContent);
}

describe("AnalyticsPage", () => {
  beforeEach(() => {
    getAnalytics.mockReset();
    getAnalytics.mockResolvedValue(ANALYTICS);
  });
  afterEach(cleanup);

  it("leads with the finding for the last 7 days", async () => {
    renderAnalytics();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Relay now solves 58% of problems without a technician" }),
    ).toBeTruthy();
    expect(kpiValues()).toEqual(["386", "58%", "96%", "6.5 min", "4.4 / 5"]);
  });

  it.each([
    ["30 days", "55%", ["1,612", "55%", "94%", "7.1 min", "4.3 / 5"]],
    ["90 days", "51%", ["4,540", "51%", "92%", "8.0 min", "4.2 / 5"]],
  ])("updates the title and all five KPIs for %s", async (label, self, values) => {
    renderAnalytics();
    fireEvent.click(await screen.findByRole("button", { name: label }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      `Relay now solves ${self} of problems without a technician`,
    );
    expect(kpiValues()).toEqual(values);
    expect(screen.getByRole("button", { name: label }).getAttribute("aria-pressed")).toBe("true");
  });

  it("describes the weekly trend for screen readers and offers it as a table", async () => {
    renderAnalytics();
    const chart = await screen.findByRole("img", { name: /38% in the week of 21 Sep, rising to 58% this week/ });
    expect(chart).toBeTruthy();
    const table = screen.getByRole("table", { hidden: true, name: "Self-resolution by week" });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(13);
  });

  it("reports the release gates from the latest run", async () => {
    renderAnalytics();
    expect(await screen.findByText("All release gates passed")).toBeTruthy();
  });

  it("does not claim the gates passed when the latest run fails one", async () => {
    const failing: Analytics = {
      ...ANALYTICS,
      evalRuns: [{ ...ANALYTICS.evalRuns[0]!, policyBreaches: "1" }, ...ANALYTICS.evalRuns.slice(1)],
    };
    getAnalytics.mockResolvedValue(failing);
    renderAnalytics();
    expect(await screen.findByText("Release gates not met")).toBeTruthy();
    expect(screen.queryByText("All release gates passed")).toBeNull();
  });

  it("links each struggle to where it can be fixed", async () => {
    renderAnalytics();
    const links = (await screen.findAllByRole("link")).map((link) => link.getAttribute("href"));
    expect(links).toEqual(["/knowledge", "/knowledge", "/workspace/INC-48213"]);
  });

  it("shows a failed read as an error with a retry", async () => {
    getAnalytics.mockRejectedValue(new Error("boom"));
    renderAnalytics();
    expect((await screen.findByRole("alert")).textContent).toContain("Analytics could not be loaded.");
  });
});
