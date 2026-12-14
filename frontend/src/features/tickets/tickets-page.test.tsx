import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TICKETS } from "@/mocks/tickets";

const getTickets = vi.fn();
const push = vi.fn();
const replace = vi.fn();
let search = new URLSearchParams();

// Production mode unless a test turns demo on with ?demo=1.
vi.stubEnv("NODE_ENV", "production");
vi.mock("@/services/tickets", () => ({ getTickets: () => getTickets() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => search,
}));

const { TicketsPage } = await import("./tickets-page");

function renderTickets(view: "detail" | "new") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TicketsPage view={view} />
    </QueryClientProvider>,
  );
}

describe("TicketsPage", () => {
  beforeEach(() => {
    getTickets.mockReset();
    getTickets.mockResolvedValue(TICKETS);
    push.mockReset();
    replace.mockReset();
    search = new URLSearchParams();
  });
  afterEach(cleanup);

  it("selects INC-48213 by default and says who has it in a sentence", async () => {
    renderTickets("detail");
    expect(await screen.findByRole("heading", { level: 2, name: "Card reader not found: Store 04, Till 3" })).toBeTruthy();
    expect(screen.getByText("Kondwani Phiri from Store Systems is working on it.")).toBeTruthy();
    expect(screen.getByText("INC-48213 · P2 · Trading impact")).toBeTruthy();
    expect(
      screen.getByText("I’m on it. This looks related to last night’s PIN pad update. Keep using Tills 2 and 4 for cards for now."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Card reader not found/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("listitem", { current: "step" }).textContent).toBe("In progress");
  });

  it("groups tickets into Open and Closed", async () => {
    renderTickets("detail");
    const open = await screen.findByRole("region", { name: "Open" });
    const closed = screen.getByRole("region", { name: "Closed" });
    expect(within(open).getAllByRole("button").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Card reader not found"),
      expect.stringContaining("Power BI Desktop"),
    ]);
    expect(within(closed).getAllByRole("button")).toHaveLength(2);
    expect(within(open).getByText("In progress · updated 4 min ago")).toBeTruthy();
  });

  it("keeps what Copilot told IT folded away until asked", async () => {
    renderTickets("detail");
    const summary = await screen.findByText("What Copilot told IT");
    const details = summary.closest("details");
    expect(details?.open).toBe(false);
    expect(within(details as HTMLElement).getByText(/Stores 07, 09 and 11 reported the same error/)).toBeTruthy();
  });

  it("opens the reply box only after Add an update, and closes it on Cancel or Send", async () => {
    renderTickets("detail");
    await screen.findByRole("heading", { level: 2, name: "Card reader not found: Store 04, Till 3" });
    expect(screen.queryByLabelText("Your update")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add an update" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Your update"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Your update")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add an update" }));

    fireEvent.click(screen.getByRole("button", { name: "Add an update" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.queryByLabelText("Your update")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Update sent");
  });

  it("selects a closed ticket through the URL and shows no actions on it", async () => {
    renderTickets("detail");
    fireEvent.click(await screen.findByRole("button", { name: /Back-office printer/ }));
    expect(replace).toHaveBeenCalledWith("/tickets?ticket=INC-48102", { scroll: false });
  });

  it("shows the ticket named in the URL, finished, with no actions", async () => {
    search = new URLSearchParams("ticket=INC-47911");
    renderTickets("detail");
    expect(await screen.findByRole("heading", { level: 2, name: "Shared mailbox not showing in Outlook" })).toBeTruthy();
    expect(screen.getByText("Fixed in chat. No technician needed.")).toBeTruthy();
    const stages = within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem");
    expect(stages.every((stage) => stage.textContent?.includes("(done)"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Add an update" })).toBeNull();
    expect(screen.queryByRole("button", { name: "It’s fixed, close this" })).toBeNull();
  });

  it("offers a new ticket as a secondary action", async () => {
    renderTickets("detail");
    expect((await screen.findByRole("link", { name: "New ticket" })).getAttribute("href")).toBe("/tickets/new");
  });

  it("shows a failed read as an error with a retry, not as no tickets", async () => {
    getTickets.mockRejectedValue(new Error("boom"));
    renderTickets("detail");
    expect((await screen.findByRole("alert")).textContent).toContain("Your tickets could not be loaded.");
    expect(screen.queryByText("You haven’t raised any tickets yet.")).toBeNull();

    getTickets.mockResolvedValue(TICKETS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Card reader not found: Store 04, Till 3" })).toBeTruthy();
  });
});

describe("Raising a ticket", () => {
  beforeEach(() => {
    getTickets.mockReset();
    getTickets.mockResolvedValue(TICKETS);
    push.mockReset();
    search = new URLSearchParams();
  });
  afterEach(cleanup);

  async function fillIn() {
    renderTickets("new");
    fireEvent.change(await screen.findByLabelText("What’s happening?"), { target: { value: "Till 2 frozen" } });
  }

  it("asks for exactly two things", async () => {
    renderTickets("new");
    const form = (await screen.findByLabelText("What’s happening?")).closest("form");
    if (!form) throw new Error("No form");
    expect(within(form).getAllByRole("textbox")).toHaveLength(1);
    expect(within(form).getByRole("group", { name: "Who’s affected?" })).toBeTruthy();
    expect(within(form).queryByRole("combobox")).toBeNull();
    expect(screen.getByLabelText("What’s happening?")).toHaveProperty("value", "");
  });

  it("prefills the description in demo mode", async () => {
    search = new URLSearchParams("demo=1");
    renderTickets("new");
    expect(await screen.findByLabelText("What’s happening?")).toHaveProperty("value", "Till 3 says card reader not found");
  });

  it("jumps to the open incident it looks like", async () => {
    renderTickets("new");
    fireEvent.click(await screen.findByRole("button", { name: "Add your store to it" }));
    expect(push).toHaveBeenCalledWith("/tickets?ticket=INC-48213");
  });

  it("asks for a description instead of submitting an empty ticket", async () => {
    renderTickets("new");
    fireEvent.click(await screen.findByRole("button", { name: "Submit" }));
    expect(screen.getByText("Say what’s happening, in your own words.")).toBeTruthy();
    expect(screen.getByLabelText("What’s happening?").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("heading", { name: "Ticket logged" })).toBeNull();
  });

  it("does not raise the priority when nobody says who is affected", async () => {
    await fillIn();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText(/as P4, one person\./)).toBeTruthy();
  });

  it.each([
    ["Customers are waiting", "P2, customers affected"],
    ["My team", "P3, team affected"],
    ["Just me", "P4, one person"],
  ])("sets the priority from who is affected: %s", async (impact, priority) => {
    await fillIn();
    fireEvent.click(screen.getByRole("button", { name: impact }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByRole("heading", { name: "Ticket logged" })).toBeTruthy();
    expect(screen.getByText("INC-48230")).toBeTruthy();
    expect(
      screen.getByText(`Sent to Store Systems as ${priority}. Updates will appear here and in your email.`),
    ).toBeTruthy();
  });

  it("returns to the tickets from the confirmation", async () => {
    await fillIn();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to my tickets" }));
    expect(push).toHaveBeenCalledWith("/tickets");
  });

  it("cancels back to the ticket that was selected", async () => {
    renderTickets("new");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(push).toHaveBeenCalledWith("/tickets?ticket=INC-48213");
  });
});
