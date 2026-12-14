import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INCIDENTS, QUEUE } from "@/mocks/incident";

const getIncident = vi.fn();
const getQueue = vi.fn();

vi.mock("@/services/incidents", () => ({
  getIncident: (id: string) => getIncident(id),
  getQueue: () => getQueue(),
}));

const { WorkspacePage } = await import("./workspace-page");

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WorkspacePage incidentId="INC-48213" />
    </QueryClientProvider>,
  );
}

const ROLLBACK = "Roll back the 4 PIN pads to 4.11.3";
const MESSAGE = "Message the 4 store managers";

const accept = (title: string) => screen.getByRole("button", { name: `Accept: ${title}` });
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const inProgress = () => {
  const heading = screen.getByRole("heading", { name: "In progress" });
  return heading.parentElement as HTMLElement;
};

describe("WorkspacePage", () => {
  beforeEach(() => {
    getIncident.mockReset();
    getQueue.mockReset();
    getIncident.mockResolvedValue(INCIDENTS[0]);
    getQueue.mockResolvedValue(QUEUE);
  });
  afterEach(cleanup);

  it("shows the incident beside the queue, with a quiet header", async () => {
    renderWorkspace();
    expect(await screen.findByRole("heading", { level: 1, name: "Card reader not found: Store 04, Till 3" })).toBeTruthy();
    expect(screen.getByText("INC-48213 · P2 · linked to 3 others")).toBeTruthy();
    expect(screen.getByText("Response due in 18 min")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "My queue · 5" })).toBeTruthy();
    expect(screen.getByText("P2 · due in 18 min")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Investigation" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { name: "Likely cause · 82% confident" })).toBeTruthy();
  });

  it("keeps outlets and evidence closed until asked, each on its own", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    const outlets = screen.getByRole("button", { name: "4 affected outlets" });
    const evidence = screen.getByRole("button", { name: "Evidence (4)" });
    expect(outlets.getAttribute("aria-expanded")).toBe("false");
    expect(evidence.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("list", { name: "Evidence" })).toBeNull();

    fireEvent.click(outlets);
    expect(screen.getByRole("columnheader", { name: "First report" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Evidence" })).toBeNull();

    fireEvent.click(evidence);
    expect(within(screen.getByRole("list", { name: "Evidence" })).getByText("CHG-3391")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide outlets" }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("list", { name: "Evidence" })).toBeTruthy();
  });

  it("starts with the rollback accepted and carries accepted steps into the handover", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    expect(accept(ROLLBACK).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(accept(MESSAGE));

    openTab("Handover");
    const items = within(inProgress()).getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual([ROLLBACK, MESSAGE]);

    // Back on Investigation the choices are still there.
    openTab("Investigation");
    expect(accept(MESSAGE).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the empty state when nothing is accepted", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.click(accept(ROLLBACK));
    openTab("Handover");
    expect(within(inProgress()).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(inProgress()).getByText("Nothing yet. Accepted steps appear here.")).toBeTruthy();
  });

  it("sends the handover once", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover");
    fireEvent.click(screen.getByRole("button", { name: "Send handover" }));
    const sent = screen.getByRole("button", { name: "Sent to night shift" });
    expect(sent.hasAttribute("disabled")).toBe(true);
  });

  it("copies the handover as plain text with the accepted steps", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover");
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const text = writeText.mock.calls[0]?.[0] as string;
    expect(text).toContain(`In progress\n- ${ROLLBACK}`);
    expect(text).not.toMatch(/<[a-z]/);
    expect(await screen.findByText("Copied as plain text.")).toBeTruthy();
  });

  it("says so when the clipboard refuses", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover");
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText(/Couldn’t copy\./)).toBeTruthy();
  });

  it("moves between tabs with the arrow keys", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Investigation" }), { key: "ArrowRight" });
    const handover = screen.getByRole("tab", { name: "Handover" });
    expect(handover.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(handover);
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(handover.id);
  });

  it("takes feedback on the investigation in one line", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    const group = screen.getByRole("group", { name: "Was Copilot right?" });
    fireEvent.click(within(group).getByRole("button", { name: "No" }));
    expect(within(group).getByRole("status").textContent).toBe("Thanks, noted for evaluation.");
    fireEvent.click(within(group).getByRole("button", { name: "Yes" }));
    expect(within(group).getByRole("button", { name: "Yes" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(group).getByRole("button", { name: "No" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("shows a failed read as an error with a retry, not as a missing incident", async () => {
    getIncident.mockRejectedValue(new Error("boom"));
    renderWorkspace();
    expect((await screen.findByRole("alert")).textContent).toContain("This incident could not be loaded.");
    expect(screen.queryByText(/There is no incident/)).toBeNull();
  });
});
