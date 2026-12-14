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

/** Options appear in the step card and in the small-screen bar; use the step card's. */
function stepCard() {
  const card = document.getElementById("current-step")?.closest("section");
  if (!card) throw new Error("No current step");
  return card;
}

function clickOption(name: string) {
  fireEvent.click(within(stepCard()).getByRole("button", { name }));
}

function detailsToggle() {
  return screen.getByRole("button", { name: /How Copilot worked this out|Hide details/ });
}

describe("ChatPage", () => {
  beforeEach(() => {
    getScenarios.mockReset();
    getScenarios.mockResolvedValue(SCENARIOS);
  });
  afterEach(cleanup);

  it("opens on scenario D at step 1 with one progress indicator", async () => {
    renderChat();
    expect(await screen.findByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
    expect(within(stepCard()).getByText("Step 1 of 4")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Till" }).getAttribute("aria-pressed")).toBe("true");
    // The source is in the details panel, not on the step.
    expect(within(stepCard()).queryByText(/KB-0520/)).toBeNull();
  });

  it("shows how Copilot worked it out only on request, without confidence", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    expect(detailsToggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Sources" })).toBeNull();

    fireEvent.click(detailsToggle());
    expect(detailsToggle().getAttribute("aria-expanded")).toBe("true");
    const sources = screen.getByRole("list", { name: "Sources" });
    expect(within(sources).getByText("KB-0520")).toBeTruthy();
    expect(screen.getByText("Understood as Store systems › POS card reader · P2 · Trading impact")).toBeTruthy();
    expect(screen.queryByText(/96/)).toBeNull();
  });

  it("closes the details when another scenario is chosen", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    fireEvent.click(detailsToggle());
    clickOption("Done, still not working");
    fireEvent.click(screen.getByRole("button", { name: "MFA" }));

    expect(screen.getByRole("heading", { name: "Confirm it’s you" })).toBeTruthy();
    expect(detailsToggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Steps you have tried" })).toBeNull();
  });

  it("walks to a handoff and links to My tickets", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    clickOption("Done, still not working");
    expect(screen.getByText("Check the reader cable · done, still not working")).toBeTruthy();
    clickOption("Done, still not working");
    clickOption("Done, still not working");
    expect(within(stepCard()).getByText("Step 4 of 4")).toBeTruthy();
    clickOption("Still not working");

    const heading = screen.getByRole("heading", { name: "Store Systems is on it" });
    const card = heading.closest("section");
    if (!card) throw new Error("No outcome card");
    expect(within(card).getByText("INC-48213")).toBeTruthy();
    expect(
      within(card).getByText("Technician response within 30 min · your 4 steps are on the ticket"),
    ).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Track this ticket" }).getAttribute("href")).toBe("/tickets");
    // Focus follows the conversation to the outcome.
    expect(document.activeElement).toBe(heading);
  });

  it("resolves, takes feedback and starts again", async () => {
    renderChat();
    await screen.findByRole("heading", { name: "Check the reader cable" });
    clickOption("That fixed it");
    expect(screen.getByRole("heading", { name: "Sorted. You’re back up and running." })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(screen.getByRole("button", { name: "Yes" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Thanks, noted.");

    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
  });

  it("shows a failed read as an error with a retry, not as an empty chat", async () => {
    getScenarios.mockRejectedValue(new Error("boom"));
    renderChat();
    expect((await screen.findByRole("alert")).textContent).toContain("Copilot could not load this conversation.");
    expect(screen.queryByText("There is no conversation to show.")).toBeNull();

    getScenarios.mockResolvedValue(SCENARIOS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Check the reader cable" })).toBeTruthy();
  });
});
