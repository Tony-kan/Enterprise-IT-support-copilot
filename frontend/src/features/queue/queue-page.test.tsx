import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import {
  KONDWANI,
  RETAIL_TECH,
  STORE_SYSTEMS,
  detail,
  list,
  summary,
} from "../tickets/ticket-fixtures.test-helper";

const services = vi.hoisted(() => ({
  getQueue: vi.fn(),
  getTicket: vi.fn(),
  getTicketOptions: vi.fn(),
  updateTicket: vi.fn(),
  addComment: vi.fn(),
  closeTicket: vi.fn(),
  escalateTicket: vi.fn(),
}));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/tickets", () => services);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));
vi.mock("@/features/identity/use-current-user", () => ({
  useCurrentUser: () => ({ data: { id: KONDWANI.id, roles: ["employee", "it_technician"] } }),
}));

const { QueuePage } = await import("./queue-page");

const UNASSIGNED = summary({ ref: "INC-1005", title: "Printer jams", status: "logged", assignee: null, team: null, priority: "P4" });
const NETWORK = { id: "3e4f5a6b-7c8d-4e9f-8a0b-1c2d3e4f5a6b", name: "Network Operations" };
const OPTIONS = { teams: [STORE_SYSTEMS, NETWORK], categories: [{ ...RETAIL_TECH, defaultTeamId: STORE_SYSTEMS.id }], technicians: [KONDWANI] };
const MANAGEABLE = { comment: true, addNote: true, close: false, manage: true };

function renderQueue() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <QueuePage />
    </QueryClientProvider>,
  );
}

describe("QueuePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
    services.getQueue.mockResolvedValue(list([UNASSIGNED]));
    services.getTicket.mockResolvedValue(
      detail({ ...UNASSIGNED, description: "Back-office printer jams on labels.", actions: MANAGEABLE }),
    );
    services.getTicketOptions.mockResolvedValue(OPTIONS);
  });
  afterEach(cleanup);

  it("opens on unassigned tickets and shows who raised the selected one", async () => {
    renderQueue();

    expect(await screen.findByRole("heading", { level: 2, name: "Printer jams" })).toBeTruthy();
    expect(services.getQueue).toHaveBeenCalledWith({ state: "open", assigned: "unassigned" });
    expect(screen.getByText("Raised by")).toBeTruthy();
    expect(screen.getByText("Chikondi Banda · Retail Operations")).toBeTruthy();
  });

  it("switches views through the URL", async () => {
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Mine" }));

    expect(replace).toHaveBeenCalledWith("/queue?view=mine", { scroll: false });
  });

  it("reports a failed queue with a retry, not as an empty one", async () => {
    services.getQueue.mockRejectedValue(new ApiError({ kind: "http", status: 503, message: "Down" }));
    renderQueue();

    expect((await screen.findByRole("alert")).textContent).toContain("The queue could not be loaded.");
    expect(screen.queryByText("Nothing waiting to be picked up.")).toBeNull();
  });

  it("takes an unassigned ticket for the signed-in technician", async () => {
    // Like the server: the change comes back with a new updatedAt, which
    // remounts the triage panel; the confirmation must survive that.
    const taken = detail({
      ...UNASSIGNED,
      status: "assigned",
      assignee: KONDWANI,
      updatedAt: "2026-12-14T10:30:00Z",
      actions: MANAGEABLE,
    });
    services.updateTicket.mockImplementation(async () => {
      services.getTicket.mockResolvedValue(taken);
      return taken;
    });
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Take it" }));

    expect(await screen.findByText("It’s yours.")).toBeTruthy();
    expect(services.updateTicket).toHaveBeenCalledWith("INC-1005", { assigneeId: KONDWANI.id });
    // The form starts again from the server's state, so saving now would not unassign.
    expect(await screen.findByText("Kondwani Phiri has it.")).toBeTruthy();
    const triage = screen.getByRole("region", { name: "Triage" });
    expect((within(triage).getByLabelText("With") as HTMLSelectElement).value).toBe(KONDWANI.id);
    expect((within(triage).getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends only the fields that changed", async () => {
    services.updateTicket.mockResolvedValue(detail());
    renderQueue();

    const triage = await screen.findByRole("region", { name: "Triage" });
    fireEvent.change(within(triage).getByLabelText("Priority"), { target: { value: "P1" } });
    fireEvent.change(within(triage).getByLabelText("Category"), { target: { value: RETAIL_TECH.id } });
    fireEvent.click(within(triage).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(services.updateTicket).toHaveBeenCalledWith("INC-1005", { priority: "P1", categoryId: RETAIL_TECH.id });
  });

  it("does not resolve without a written resolution", async () => {
    services.updateTicket.mockResolvedValue(detail());
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Resolve…" }));
    const submit = screen.getByRole("button", { name: "Resolve ticket" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("How was it resolved?"), { target: { value: "Set tray 2 to labels" } });
    fireEvent.click(submit);

    expect(await screen.findByText("Resolved. The requester can see how.")).toBeTruthy();
    expect(services.updateTicket).toHaveBeenCalledWith("INC-1005", { status: "resolved", resolution: "Set tray 2 to labels" });
  });

  it("says why a change was refused and keeps the form", async () => {
    services.updateTicket.mockRejectedValue(
      new ApiError({ kind: "http", status: 422, code: "unknown_reference", message: "Tickets can only be assigned to an IT technician." }),
    );
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Take it" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Not saved: Tickets can only be assigned to an IT technician.");
  });

  it("adds an internal note that only IT will see", async () => {
    services.addComment.mockResolvedValue(detail());
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Reply or add a note" }));
    fireEvent.click(screen.getByRole("button", { name: "Internal note" }));
    fireEvent.change(screen.getByLabelText("Internal note (IT only)"), { target: { value: "Same as INC-998" } });
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));

    expect(await screen.findByText("Note added. Only IT can see it.")).toBeTruthy();
    expect(services.addComment).toHaveBeenCalledWith("INC-1005", { body: "Same as INC-998", internal: true });
  });

  it("links the ticket to the workspace to investigate it", async () => {
    renderQueue();

    const link = await screen.findByRole("link", { name: "Investigate with Copilot" });
    expect(link.getAttribute("href")).toBe("/workspace?ticket=INC-1005");
  });

  it("escalates to another team with a note, and only once both are given", async () => {
    services.getTicket.mockResolvedValue(
      detail({ ...UNASSIGNED, team: STORE_SYSTEMS, description: "Wi-Fi down.", actions: MANAGEABLE }),
    );
    services.escalateTicket.mockResolvedValue(detail());
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Escalate…" }));
    const form = within(screen.getByRole("form", { name: "Escalate to another team" }));
    // The ticket's own team is not offered.
    const teams = form.getByLabelText("Pass it to") as HTMLSelectElement;
    expect(Array.from(teams.options).map((option) => option.text)).toEqual(["Choose a team", "Network Operations"]);
    const submit = form.getByRole("button", { name: "Escalate" }) as HTMLButtonElement;
    fireEvent.change(teams, { target: { value: NETWORK.id } });
    fireEvent.change(form.getByLabelText("Note for them"), { target: { value: "Too short" } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(form.getByLabelText("Note for them"), { target: { value: "The switch port is dead." } });
    fireEvent.click(submit);

    expect(await screen.findByText("Escalated to Network Operations. It’s back in their queue, unassigned.")).toBeTruthy();
    expect(services.escalateTicket).toHaveBeenCalledWith("INC-1005", { teamId: NETWORK.id, note: "The switch port is dead." });
  });

  it("says why an escalation was refused and keeps the note", async () => {
    services.escalateTicket.mockRejectedValue(
      new ApiError({ kind: "http", status: 409, code: "ticket_not_open", message: "Only an open ticket can be escalated." }),
    );
    renderQueue();

    fireEvent.click(await screen.findByRole("button", { name: "Escalate…" }));
    const form = within(screen.getByRole("form", { name: "Escalate to another team" }));
    fireEvent.change(form.getByLabelText("Pass it to"), { target: { value: NETWORK.id } });
    fireEvent.change(form.getByLabelText("Note for them"), { target: { value: "The switch port is dead." } });
    fireEvent.click(form.getByRole("button", { name: "Escalate" }));

    expect((await form.findByRole("alert")).textContent).toBe("Not escalated: Only an open ticket can be escalated.");
    expect((form.getByLabelText("Note for them") as HTMLTextAreaElement).value).toBe("The switch port is dead.");
  });

  it("degrades triage, not the ticket, when the options fail", async () => {
    services.getTicketOptions.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Boom" }));
    renderQueue();

    expect((await screen.findByRole("alert")).textContent).toContain("triage is unavailable until they load");
    expect(screen.getByRole("heading", { level: 2, name: "Printer jams" })).toBeTruthy();
  });

  it("offers no triage on a ticket the viewer may not manage", async () => {
    services.getTicket.mockResolvedValue(
      detail({ ...UNASSIGNED, status: "closed", isOpen: false, actions: { comment: false, addNote: false, close: false, manage: false } }),
    );
    renderQueue();

    await screen.findByRole("heading", { level: 2, name: "Printer jams" });
    expect(screen.queryByRole("region", { name: "Triage" })).toBeNull();
    expect(services.getTicketOptions).not.toHaveBeenCalled();
  });
});
