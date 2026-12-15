import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { detail, event, list, summary } from "./ticket-fixtures.test-helper";

const services = vi.hoisted(() => ({
  getMyTickets: vi.fn(),
  getTicket: vi.fn(),
  raiseTicket: vi.fn(),
  addComment: vi.fn(),
  closeTicket: vi.fn(),
}));
const push = vi.fn();
const replace = vi.fn();
let search = new URLSearchParams();

// Production mode unless a test turns demo on with ?demo=1.
vi.stubEnv("NODE_ENV", "production");
vi.mock("@/services/tickets", () => services);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => search,
}));

const { TicketsPage } = await import("./tickets-page");

const OPEN = summary();
const CLOSED = summary({
  ref: "INC-998",
  title: "Shared mailbox not showing",
  status: "closed",
  isOpen: false,
  updatedAt: "2026-11-26T10:00:00Z",
});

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
    vi.clearAllMocks();
    services.getMyTickets.mockResolvedValue(list([OPEN, CLOSED]));
    services.getTicket.mockResolvedValue(detail());
    search = new URLSearchParams();
  });
  afterEach(cleanup);

  it("selects the first open ticket and says who has it in a sentence", async () => {
    renderTickets("detail");

    expect(await screen.findByRole("heading", { level: 2, name: "Card reader not found on Till 3" })).toBeTruthy();
    expect(services.getTicket).toHaveBeenCalledWith("INC-1001");
    expect(screen.getByText("Kondwani Phiri from Store Systems is working on it.")).toBeTruthy();
    expect(screen.getByText("I’m on it. Keep using Tills 2 and 4 for cards.")).toBeTruthy();
    expect(screen.getByRole("listitem", { current: "step" }).textContent).toBe("In progress");
    expect(screen.getByRole("button", { name: /Card reader not found/ }).getAttribute("aria-pressed")).toBe("true");
    // IT's view adds who raised it; the requester's does not.
    expect(screen.queryByText("Raised by")).toBeNull();
  });

  it("shows what Copilot handed over, with the documents it used", async () => {
    const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
    services.getTicket.mockResolvedValue(
      detail({
        events: [
          event({
            kind: "handover",
            author: null,
            body: "From a conversation with IT Support Copilot.\n\nSuggested next step: Check the reader.",
            data: { sources: [{ document_id: DOC, title: "POS terminal guide", heading: "Card reader" }] },
          }),
        ],
      }),
    );
    renderTickets("detail");

    expect(await screen.findByText(/Suggested next step: Check the reader./)).toBeTruthy();
    const used = screen.getByRole("list", { name: "Documents Copilot used" });
    expect(within(used).getByRole("link", { name: "POS terminal guide" }).getAttribute("href")).toContain(DOC);
    expect(used.textContent).toContain("· Card reader");
  });

  it("groups tickets into Open and Closed", async () => {
    renderTickets("detail");

    const open = await screen.findByRole("region", { name: "Open" });
    const closed = screen.getByRole("region", { name: "Closed" });
    expect(within(open).getAllByRole("button").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Card reader not found"),
    ]);
    expect(within(closed).getAllByRole("button").map((row) => row.textContent)).toEqual([
      expect.stringContaining("Shared mailbox not showing"),
    ]);
  });

  it("puts the chosen ticket in the URL", async () => {
    renderTickets("detail");

    fireEvent.click(await screen.findByRole("button", { name: /Shared mailbox/ }));

    expect(replace).toHaveBeenCalledWith("/tickets?ticket=INC-998", { scroll: false });
  });

  it("reports a failed list with a retry, not as no tickets", async () => {
    services.getMyTickets.mockRejectedValueOnce(new ApiError({ kind: "http", status: 500, message: "Boom" }));
    renderTickets("detail");

    expect((await screen.findByRole("alert")).textContent).toContain("Your tickets could not be loaded.");
    expect(screen.queryByText("You haven’t raised any tickets yet.")).toBeNull();
    services.getMyTickets.mockResolvedValue(list([OPEN]));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Open" })).toBeTruthy();
  });

  it("says when a ticket in the URL can't be seen, without saying whether it exists", async () => {
    search = new URLSearchParams("ticket=INC-5000");
    services.getTicket.mockRejectedValue(new ApiError({ kind: "http", status: 404, code: "ticket_not_found", message: "No" }));
    renderTickets("detail");

    expect(await screen.findByText("There is no ticket INC-5000, or it isn’t one you can see.")).toBeTruthy();
  });

  it("reports a ticket that failed to load with a retry", async () => {
    services.getTicket.mockRejectedValue(new ApiError({ kind: "network", message: "Down" }));
    renderTickets("detail");

    expect((await screen.findByRole("alert")).textContent).toContain("Ticket INC-1001 could not be loaded.");
  });

  it("sends an update on the ticket", async () => {
    services.addComment.mockResolvedValue(detail());
    renderTickets("detail");

    fireEvent.click(await screen.findByRole("button", { name: "Add an update" }));
    fireEvent.change(screen.getByLabelText("Your update"), { target: { value: "Still broken after lunch" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Update sent.")).toBeTruthy();
    expect(services.addComment).toHaveBeenCalledWith("INC-1001", { body: "Still broken after lunch", internal: false });
    // A requester is never offered internal notes.
    expect(screen.queryByText("Internal note")).toBeNull();
  });

  it("keeps the update and says why when it is not sent", async () => {
    services.addComment.mockRejectedValue(new ApiError({ kind: "http", status: 409, message: "This ticket is closed." }));
    renderTickets("detail");

    fireEvent.click(await screen.findByRole("button", { name: "Add an update" }));
    fireEvent.change(screen.getByLabelText("Your update"), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Not sent: This ticket is closed.");
    expect((screen.getByLabelText("Your update") as HTMLTextAreaElement).value).toBe("Hello");
  });

  it("closes the ticket when the requester says it's fixed", async () => {
    // Like the server: once closed, the ticket comes back with no actions left.
    const closed = detail({
      status: "closed",
      isOpen: false,
      closedAt: "2026-12-14T11:00:00Z",
      actions: { comment: false, addNote: false, close: false, manage: false },
    });
    services.closeTicket.mockImplementation(async () => {
      services.getTicket.mockResolvedValue(closed);
      return closed;
    });
    renderTickets("detail");

    fireEvent.click(await screen.findByRole("button", { name: "It’s fixed, close this" }));

    expect(await screen.findByText("Closed on 14 Dec.")).toBeTruthy();
    // The confirmation outlives the buttons it replaced.
    expect(screen.getByRole("status").textContent).toBe("Closed. Thanks for letting IT know.");
    expect(screen.queryByRole("button", { name: "It’s fixed, close this" })).toBeNull();
    expect(services.closeTicket).toHaveBeenCalledWith("INC-1001");
  });

  it("offers no actions on a closed ticket", async () => {
    services.getTicket.mockResolvedValue(
      detail({ status: "closed", isOpen: false, actions: { comment: false, addNote: false, close: false, manage: false } }),
    );
    renderTickets("detail");

    await screen.findByRole("heading", { level: 2, name: "Card reader not found on Till 3" });
    expect(screen.queryByRole("button", { name: "Add an update" })).toBeNull();
    expect(screen.queryByRole("button", { name: "It’s fixed, close this" })).toBeNull();
  });

  it("shows how a resolved ticket was fixed", async () => {
    services.getTicket.mockResolvedValue(
      detail({ status: "resolved", isOpen: false, resolution: "Rolled back last night’s PIN pad update." }),
    );
    renderTickets("detail");

    const resolution = await screen.findByRole("region", { name: "How it was resolved" });
    expect(resolution.textContent).toContain("Rolled back last night’s PIN pad update.");
  });
});

describe("New ticket", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    services.getMyTickets.mockResolvedValue(list([OPEN]));
    search = new URLSearchParams();
  });
  afterEach(cleanup);

  it("asks for a description before sending anything", async () => {
    renderTickets("new");

    fireEvent.click(await screen.findByRole("button", { name: "Submit" }));

    expect(screen.getByText("Say what’s happening, in your own words.")).toBeTruthy();
    expect(services.raiseTicket).not.toHaveBeenCalled();
  });

  it("logs the ticket and confirms its number and priority", async () => {
    services.raiseTicket.mockResolvedValue(detail({ ref: "INC-1042", priority: "P3", impact: "team", status: "logged" }));
    renderTickets("new");

    fireEvent.change(await screen.findByLabelText("What’s happening?"), { target: { value: "Shared drive won't map" } });
    fireEvent.click(screen.getByRole("button", { name: "My team" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(await screen.findByRole("heading", { name: "Ticket logged" })).toBeTruthy();
    expect(services.raiseTicket).toHaveBeenCalledWith({ description: "Shared drive won't map", impact: "team" });
    expect(screen.getByText("INC-1042")).toBeTruthy();
    expect(screen.getByText(/P3 · Medium \(a team\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open the ticket" }));
    expect(push).toHaveBeenCalledWith("/tickets?ticket=INC-1042");
  });

  it("keeps the text and explains when the ticket was not logged", async () => {
    services.raiseTicket.mockRejectedValue(new ApiError({ kind: "network", message: "The server could not be reached." }));
    renderTickets("new");

    fireEvent.change(await screen.findByLabelText("What’s happening?"), { target: { value: "Printer jam" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect((await screen.findByRole("alert")).textContent).toContain("The ticket was not logged");
    expect((screen.getByLabelText("What’s happening?") as HTMLTextAreaElement).value).toBe("Printer jam");
    expect(screen.queryByRole("heading", { name: "Ticket logged" })).toBeNull();
  });
});
