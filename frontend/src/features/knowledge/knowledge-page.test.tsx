import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KNOWLEDGE_SOURCES, KNOWLEDGE_SUMMARY } from "@/mocks/knowledge";

const getKnowledgeSources = vi.fn();
const getKnowledgeSummary = vi.fn();

vi.mock("@/services/knowledge", () => ({
  getKnowledgeSources: () => getKnowledgeSources(),
  getKnowledgeSummary: () => getKnowledgeSummary(),
}));

const { KnowledgePage } = await import("./knowledge-page");

function renderKnowledge() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <KnowledgePage />
    </QueryClientProvider>,
  );
}

const detail = () => screen.getByRole("article");
const stage = (name: string) =>
  within(within(detail()).getByRole("list", { name: "Ingestion" })).getAllByRole("listitem").find((item) => item.textContent?.startsWith(name));

describe("KnowledgePage", () => {
  beforeEach(() => {
    getKnowledgeSources.mockReset();
    getKnowledgeSummary.mockReset();
    getKnowledgeSources.mockResolvedValue(KNOWLEDGE_SOURCES);
    getKnowledgeSummary.mockResolvedValue(KNOWLEDGE_SUMMARY);
  });
  afterEach(cleanup);

  it("opens on Store Systems runbooks with its two failed documents above ingestion", async () => {
    renderKnowledge();
    expect(await screen.findByRole("heading", { level: 2, name: "Store Systems runbooks" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Store Systems runbooks/ }).getAttribute("aria-pressed")).toBe("true");
    expect(within(detail()).getByText("POS-Till-Rebuild-v3.pdf")).toBeTruthy();
    expect(within(detail()).getByText("PINpad-Swap-Procedure.pdf")).toBeTruthy();
    expect(stage("Read")?.textContent).toContain("needs attention");
    expect(within(detail()).queryByRole("button", { name: "Exclude" })).toBeNull();

    const attention = within(detail()).getByRole("heading", { name: "Needs your attention" });
    const ingestion = within(detail()).getByRole("heading", { name: "Ingestion" });
    expect(attention.compareDocumentPosition(ingestion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says who can see a source in one sentence, keeping acronyms", async () => {
    renderKnowledge();
    await screen.findByRole("heading", { level: 2, name: "Store Systems runbooks" });
    expect(
      within(detail()).getByText("Visible to store managers and IT · syncs nightly · owned by Store Systems"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /PIN pad vendor manuals/ }));
    expect(within(detail()).getByText("Visible to IT team only · syncs weekly · owned by POS Platform")).toBeTruthy();
  });

  it("sums up the sources in a sentence instead of KPI cards", async () => {
    renderKnowledge();
    expect(await screen.findByText("Copilot only answers from these. 10,672 items, synced 06:00.")).toBeTruthy();
    expect(screen.queryByText("Need attention")).toBeNull();
  });

  it("says when the summary fails instead of showing nothing", async () => {
    getKnowledgeSummary.mockRejectedValue(new Error("boom"));
    renderKnowledge();
    expect((await screen.findByRole("alert")).textContent).toContain("The summary could not be loaded.");
    expect(screen.getByRole("heading", { level: 2, name: "Store Systems runbooks" })).toBeTruthy();
  });

  it("shows status in each row as words beside a dot", async () => {
    renderKnowledge();
    const row = await screen.findByRole("button", { name: /PIN pad vendor manuals/ });
    expect(row.textContent).toContain("34 documents");
    expect(row.textContent).toContain("Out of date");
  });

  it("updates the detail, pipeline and issues when another source is selected", async () => {
    renderKnowledge();
    fireEvent.click(await screen.findByRole("button", { name: /Software catalogue/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Software catalogue" })).toBeTruthy();
    expect(stage("Split into passages")?.textContent).toContain("in progress");
    expect(stage("Index")?.textContent).toContain("waiting");
    expect(screen.queryByRole("heading", { name: "Needs your attention" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2, name: "Software catalogue" }));
  });

  it("queues a re-sync for the selected source only", async () => {
    renderKnowledge();
    fireEvent.click(await screen.findByRole("button", { name: "Re-sync now" }));
    expect(screen.getByRole("button", { name: "Re-sync queued" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: /IT knowledge base/ }));
    expect(screen.getByRole("button", { name: "Re-sync now" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Store Systems runbooks/ }));
    expect(screen.getByRole("button", { name: "Re-sync queued" })).toBeTruthy();
  });

  it("shows a failed read as an error with a retry, not as no sources", async () => {
    getKnowledgeSources.mockRejectedValue(new Error("boom"));
    renderKnowledge();
    expect((await screen.findByRole("alert")).textContent).toContain("Knowledge sources could not be loaded.");
    expect(screen.queryByText("No knowledge sources are connected yet.")).toBeNull();
  });
});
