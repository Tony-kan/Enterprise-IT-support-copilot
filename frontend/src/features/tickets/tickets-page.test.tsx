import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TICKETS } from "@/mocks/tickets";

const getTickets = vi.fn();
const push = vi.fn();
const replace = vi.fn();
let search = new URLSearchParams();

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

  it("selects INC-48213 by default, with the summary and updates Relay sent", async () => {
    renderTickets("detail");
    expect(await screen.findByRole("heading", { level: 2, name: "Card reader not found: Store 04, Till 3" })).toBeTruthy();
    expect(screen.getByText(/Stores 07, 09 and 11 reported the same error/)).toBeTruthy();
    expect(screen.getByText("I’m on it. This looks related to last night’s PIN pad update. Keep using Tills 2 and 4 for cards for now.")).toBeTruthy();
    const row = screen.getByRole("button", { name: /INC-48213/ });
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("listitem", { current: "step" }).textContent).toBe("In progress");
  });

  it("filters to closed tickets and selects one through the URL", async () => {
    renderTickets("detail");
    await screen.findByRole("button", { name: "Open · 2" });
    expect(screen.queryByRole("button", { name: /INC-48102/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Closed · 2" }));
    fireEvent.click(screen.getByRole("button", { name: /INC-48102/ }));
    expect(replace).toHaveBeenCalledWith("/tickets?ticket=INC-48102", { scroll: false });
  });

  it("shows the ticket named in the URL, under its own filter", async () => {
    search = new URLSearchParams("ticket=INC-47911");
    renderTickets("detail");
    expect(await screen.findByRole("heading", { level: 2, name: "Shared mailbox not showing in Outlook" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Closed · 2" }).getAttribute("aria-pressed")).toBe("true");
    // Every stage of a closed ticket is done, and it takes no more updates.
    expect(screen.queryByRole("listitem", { current: "step" })).toBeNull();
    const stages = within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem");
    expect(stages.at(-1)?.textContent).toBe("Resolved (done)");
    expect(screen.queryByRole("button", { name: "Send update" })).toBeNull();
  });

  it("offers a way to raise a ticket", async () => {
    renderTickets("detail");
    expect((await screen.findByRole("link", { name: "Raise a ticket" })).getAttribute("href")).toBe("/tickets/new");
  });

  it("shows a failed read as an error with a retry, not as no tickets", async () => {
    getTickets.mockRejectedValue(new Error("boom"));
    renderTickets("detail");
    expect((await screen.findByRole("alert")).textContent).toContain("Your tickets could not be loaded.");
    expect(screen.queryByText("You haven’t raised any tickets yet.")).toBeNull();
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
    fireEvent.change(await screen.findByLabelText("What’s it about?"), { target: { value: "store-hardware" } });
    fireEvent.change(screen.getByLabelText("Short summary"), { target: { value: "Till 2 frozen" } });
  }

  it("warns that the problem may already be reported", async () => {
    renderTickets("new");
    const banner = await screen.findByText(/This may already be reported/);
    expect(within(banner).getByRole("link", { name: "INC-48213" }).getAttribute("href")).toBe(
      "/tickets?ticket=INC-48213",
    );
    expect(screen.getByLabelText("Where?")).toHaveProperty("value", "Store 04 · Old Town, Lilongwe");
  });

  it("asks for what is missing instead of submitting", async () => {
    renderTickets("new");
    fireEvent.click(await screen.findByRole("button", { name: "Submit ticket" }));
    expect(screen.getByText("Choose what it’s about.")).toBeTruthy();
    expect(screen.getByText("Add a short summary.")).toBeTruthy();
    expect(screen.getByLabelText("What’s it about?").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText(/logged/)).toBeNull();
  });

  it.each([
    ["Customers are waiting", "P2 (customers affected)"],
    ["My team", "P3 (team affected)"],
    ["Just me", "P4 (one person)"],
  ])("sets the priority from who is affected: %s", async (impact, priority) => {
    await fillIn();
    fireEvent.click(screen.getByRole("button", { name: impact }));
    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));
    expect(screen.getByRole("heading", { name: "Ticket INC-48230 logged" })).toBeTruthy();
    expect(screen.getByText(`Relay sorted it to Store Systems as ${priority}.`)).toBeTruthy();
  });

  it("returns to the tickets from the confirmation", async () => {
    await fillIn();
    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to my tickets" }));
    expect(push).toHaveBeenCalledWith("/tickets");
  });

  it("cancels back to the ticket that was selected", async () => {
    renderTickets("new");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(push).toHaveBeenCalledWith("/tickets?ticket=INC-48213");
  });
});
