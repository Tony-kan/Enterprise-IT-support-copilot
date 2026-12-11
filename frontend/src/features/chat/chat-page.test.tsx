import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SCENARIOS } from "@/mocks/scenarios";

const getScenarios = vi.fn();

vi.mock("@/services/scenarios", () => ({ getScenarios: () => getScenarios() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const { ChatPage } = await import("./chat-page");

function renderChat() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ChatPage />
    </QueryClientProvider>,
  );
}

/** The wide-screen status pill (the small-screen strip says the same thing). */
async function statusPill() {
  const statuses = await screen.findAllByRole("status");
  const pill = statuses.find((element) => element.tagName === "SPAN");
  if (!pill) throw new Error("No status pill");
  return pill;
}

/** Options appear in the step card and in the small-screen bar; use the step card's. */
function clickOption(name: string) {
  const card = document.getElementById("current-step")?.closest("section");
  if (!card) throw new Error("No current step");
  fireEvent.click(within(card).getByRole("button", { name }));
}

describe("ChatPage", () => {
  beforeEach(() => {
    getScenarios.mockReset();
    getScenarios.mockResolvedValue(SCENARIOS);
  });
  afterEach(cleanup);

  it("opens on scenario D at step 1", async () => {
    renderChat();
    expect(await screen.findByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
    expect((await statusPill()).textContent).toContain("Guiding you · step 1 of 4");
    expect(screen.getByRole("button", { name: "D · POS terminal down" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("walks to a handoff and links to My tickets", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    clickOption("Done, still not working");
    clickOption("Done, still not working");
    clickOption("Done, still not working");
    expect((await statusPill()).textContent).toContain("Guiding you · step 4 of 4");
    clickOption("Still not working");

    expect(screen.getByRole("heading", { name: "Store Systems is on it" })).toBeTruthy();
    expect((await statusPill()).textContent).toBe("Handed to Store Systems");
    expect(screen.getByText("Your words + 4 steps you tried")).toBeTruthy();
    expect(screen.getByText("INC-48213 sent to Store Systems")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View in My tickets" }).getAttribute("href")).toBe("/tickets");
    // Focus follows the conversation to the outcome.
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Store Systems is on it" }));
  });

  it("resolves and starts again", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    clickOption("That fixed it");
    expect(screen.getByRole("heading", { name: "Sorted. You’re back up and running." })).toBeTruthy();
    expect((await statusPill()).textContent).toBe("Resolved");
    expect(screen.getByText("1 of 4 steps tried")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start this scenario again" }));
    expect(screen.getByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start this scenario again" })).toBeNull();
  });

  it("restarts when another scenario is chosen", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    clickOption("Done, still not working");
    fireEvent.click(screen.getByRole("button", { name: "B · MFA new phone" }));
    expect(screen.getByRole("heading", { name: "Confirm it’s you" })).toBeTruthy();
    expect((await statusPill()).textContent).toContain("Guiding you · step 1 of 5");
    expect(screen.queryByRole("list", { name: "Steps you have done" })).toBeNull();
  });

  it("shows a failed read as an error with a retry, not as an empty chat", async () => {
    getScenarios.mockRejectedValue(new Error("boom"));
    renderChat();
    expect((await screen.findByRole("alert")).textContent).toContain("Relay could not load this conversation.");
    expect(screen.queryByText("There is no conversation to show.")).toBeNull();

    getScenarios.mockResolvedValue(SCENARIOS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
  });
});
