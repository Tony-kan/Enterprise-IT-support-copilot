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

const accept = (title: string) => screen.getByRole("button", { name: `Accept: ${title}` });
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const inFlight = () => {
  const heading = screen.getByRole("heading", { name: "Actions in flight" });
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

  it("shows the incident beside the queue", async () => {
    renderWorkspace();
    expect(await screen.findByRole("heading", { level: 1, name: "Card reader not found: Store 04, Till 3" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "My queue · 5 open" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Investigation" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("columnheader", { name: "First report" })).toBeTruthy();
  });

  it("starts with the rollback accepted and carries accepted steps into the handover", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    expect(accept("Roll back the 4 affected PIN pads to 4.11.3").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(accept("Message the 4 store managers"));

    openTab("Handover summary");
    const items = within(inFlight()).getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual(["Roll back the 4 affected PIN pads to 4.11.3", "Message the 4 store managers"]);

    // Back on Investigation the choices are still there.
    openTab("Investigation");
    expect(accept("Message the 4 store managers").getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the empty state when nothing is accepted", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.click(accept("Roll back the 4 affected PIN pads to 4.11.3"));
    openTab("Handover summary");
    expect(within(inFlight()).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(inFlight()).getByText(/None yet\./)).toBeTruthy();
  });

  it("sends the handover once", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover summary");
    fireEvent.click(screen.getByRole("button", { name: "Send handover" }));
    const sent = screen.getByRole("button", { name: "Sent to night shift" });
    expect(sent).toHaveProperty("disabled", true);
    expect(screen.getByText("Handover added to INC-48213 and the 3 linked tickets.")).toBeTruthy();
  });

  it("copies the handover as plain text with the accepted steps", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover summary");
    fireEvent.click(screen.getByRole("button", { name: "Copy as text" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const text = writeText.mock.calls[0]?.[0] as string;
    expect(text).toContain("Actions in flight\n- Roll back the 4 affected PIN pads to 4.11.3");
    expect(text).not.toMatch(/<[a-z]/);
    expect(await screen.findByText("Copied as plain text.")).toBeTruthy();
  });

  it("says so when the clipboard refuses", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    openTab("Handover summary");
    fireEvent.click(screen.getByRole("button", { name: "Copy as text" }));
    expect(await screen.findByText(/Couldn’t copy\./)).toBeTruthy();
  });

  it("moves between tabs with the arrow keys", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Investigation" }), { key: "ArrowRight" });
    const handover = screen.getByRole("tab", { name: "Handover summary" });
    expect(handover.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(handover);
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(handover.id);
  });

  it("takes feedback on the investigation", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Needs correction" }));
    expect(screen.getByText("Thanks. Tell Relay what was wrong in the handover notes.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Accurate" }));
    expect(screen.getByRole("button", { name: "Accurate" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Needs correction" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("shows a failed read as an error with a retry, not as a missing incident", async () => {
    getIncident.mockRejectedValue(new Error("boom"));
    renderWorkspace();
    expect((await screen.findByRole("alert")).textContent).toContain("This incident could not be loaded.");
    expect(screen.queryByText(/There is no incident/)).toBeNull();
  });
});
