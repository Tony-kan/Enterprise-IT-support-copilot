import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Source } from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";
import type { Investigation } from "@/lib/api/investigations";

import { KONDWANI, STORE_SYSTEMS, detail, list, summary } from "../tickets/ticket-fixtures.test-helper";

const tickets = vi.hoisted(() => ({
  getQueue: vi.fn(),
  getTicket: vi.fn(),
  getTicketOptions: vi.fn(),
  updateTicket: vi.fn(),
  addComment: vi.fn(),
  closeTicket: vi.fn(),
  escalateTicket: vi.fn(),
}));
const investigations = vi.hoisted(() => ({
  listInvestigations: vi.fn(),
  investigate: vi.fn(),
  recordVerdict: vi.fn(),
}));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/tickets", () => tickets);
vi.mock("@/services/investigations", () => investigations);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));
vi.mock("@/features/identity/use-current-user", () => ({
  useCurrentUser: () => ({ data: { id: KONDWANI.id, roles: ["employee", "it_technician"] } }),
}));

const { WorkspacePage } = await import("./workspace-page");

const MINE = summary({ ref: "INC-1004", title: "VPN keeps dropping", status: "in_progress" });
const MANAGEABLE = { comment: true, addNote: true, close: false, manage: true };
const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

function document(changes: Partial<Source> = {}): Source {
  return {
    number: 1,
    documentId: DOC,
    title: "VPN guide",
    version: 1,
    heading: "Connecting",
    page: null,
    lastReviewedOn: null,
    reviewDue: false,
    cited: true,
    available: true,
    ...changes,
  };
}

function investigation(changes: Partial<Investigation> = {}): Investigation {
  return {
    id: "5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",
    ticketRef: "INC-1004",
    createdAt: new Date().toISOString(),
    focus: null,
    evidence: "answered",
    semantic: "used",
    cause: "The VPN client is out of date [2].",
    steps: ["Reinstall GlobalConnect [2].", "Sign in with the work account [1]."],
    documents: [document()],
    tickets: [
      {
        number: 2,
        ref: "INC-1001",
        title: "VPN won't connect from home",
        status: "resolved",
        resolution: "Reinstalled GlobalConnect.",
        cited: true,
      },
    ],
    verdict: null,
    ...changes,
  };
}

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WorkspacePage />
    </QueryClientProvider>,
  );
}

async function panel() {
  return within(await screen.findByRole("region", { name: "Investigate with Copilot" }));
}

describe("WorkspacePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
    tickets.getQueue.mockResolvedValue(list([MINE]));
    tickets.getTicket.mockResolvedValue(detail({ ...MINE, actions: MANAGEABLE }));
    tickets.getTicketOptions.mockResolvedValue({ teams: [STORE_SYSTEMS], categories: [], technicians: [KONDWANI] });
    investigations.listInvestigations.mockResolvedValue([]);
  });
  afterEach(cleanup);

  it("lists the open tickets assigned to the technician and opens the first", async () => {
    renderWorkspace();

    expect(screen.getByRole("heading", { level: 1, name: "Incident workspace" })).toBeTruthy();
    expect(await screen.findByRole("heading", { level: 2, name: "VPN keeps dropping" })).toBeTruthy();
    expect(tickets.getQueue).toHaveBeenCalledWith({ state: "open", assigned: "me" });
    expect(screen.getByText("1 open ticket assigned to you")).toBeTruthy();
  });

  it("opens the ticket named in the URL, so the queue can link any ticket here", async () => {
    search = new URLSearchParams("ticket=INC-2001");
    tickets.getTicket.mockResolvedValue(detail({ ref: "INC-2001", title: "Scanner offline", actions: MANAGEABLE }));
    renderWorkspace();

    expect(await screen.findByRole("heading", { level: 2, name: "Scanner offline" })).toBeTruthy();
    expect(tickets.getTicket).toHaveBeenCalledWith("INC-2001");
  });

  it("reports a failed list with a retry, not as nothing assigned", async () => {
    tickets.getQueue.mockRejectedValue(new ApiError({ kind: "http", status: 503, message: "Down" }));
    renderWorkspace();

    expect((await screen.findByRole("alert")).textContent).toContain("Your tickets could not be loaded.");
    expect(screen.queryByText("Nothing is assigned to you.")).toBeNull();
  });

  it("says when nothing is assigned, and where to pick a ticket up", async () => {
    tickets.getQueue.mockResolvedValue(list([]));
    renderWorkspace();

    expect(await screen.findByText("Nothing is assigned to you.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "ticket queue" }).getAttribute("href")).toBe("/queue");
  });
});

describe("WorkspacePage, investigating with Copilot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
    tickets.getQueue.mockResolvedValue(list([MINE]));
    tickets.getTicket.mockResolvedValue(detail({ ...MINE, actions: MANAGEABLE }));
    tickets.getTicketOptions.mockResolvedValue({ teams: [STORE_SYSTEMS], categories: [], technicians: [KONDWANI] });
    investigations.listInvestigations.mockResolvedValue([]);
  });
  afterEach(cleanup);

  it("investigates with the technician's focus and shows the cause, steps and sources", async () => {
    investigations.investigate.mockResolvedValue(investigation({ focus: "Is it the client?" }));
    renderWorkspace();
    const region = await panel();
    await region.findByRole("button", { name: "Investigate" });

    fireEvent.change(region.getByLabelText(/What should Copilot look into/), { target: { value: "Is it the client?" } });
    fireEvent.click(region.getByRole("button", { name: "Investigate" }));

    expect(await region.findByText("Most likely cause")).toBeTruthy();
    expect(investigations.investigate).toHaveBeenCalledWith("INC-1004", "Is it the client?");
    expect(region.getByText(/looking into “Is it the client\?”/)).toBeTruthy();
    expect(region.getByText(/Reinstall GlobalConnect/)).toBeTruthy();
    // Citations link to their numbered sources.
    const sources = within(region.getByRole("region", { name: "Sources" }));
    expect(sources.getByText("VPN guide")).toBeTruthy();
    const past = sources.getByRole("link", { name: "INC-1001 · VPN won't connect from home" });
    expect(past.getAttribute("href")).toBe("/queue?view=closed&ticket=INC-1001");
    expect(sources.getByText("Reinstalled GlobalConnect.")).toBeTruthy();
    expect(region.getAllByRole("link", { name: "Source 2" })[0]?.getAttribute("href")).toBe(
      `#source-inv-${investigation().id}-2`,
    );
    expect(region.getByRole("button", { name: "Investigate again" })).toBeTruthy();
  });

  it("shows the last investigation when the ticket opens", async () => {
    investigations.listInvestigations.mockResolvedValue([investigation()]);
    renderWorkspace();

    expect(await (await panel()).findByText(/The VPN client is out of date/)).toBeTruthy();
    expect(investigations.listInvestigations).toHaveBeenCalledWith("INC-1004");
  });

  it("shows a new investigation in place of the last one", async () => {
    const earlier = investigation({ id: "1f2e3d4c-5b6a-4978-8a9b-0c1d2e3f4a5b", cause: "Earlier cause [1]." });
    // The refetch after investigating has not come back yet.
    investigations.listInvestigations.mockResolvedValueOnce([earlier]).mockReturnValue(new Promise(() => {}));
    investigations.investigate.mockResolvedValue(investigation({ cause: "A newer cause [1]." }));
    renderWorkspace();
    const region = await panel();
    expect(await region.findByText(/Earlier cause/)).toBeTruthy();

    fireEvent.click(region.getByRole("button", { name: "Investigate again" }));

    expect(await region.findByText(/A newer cause/)).toBeTruthy();
    expect(region.queryByText(/Earlier cause/)).toBeNull();
  });

  it("lists only what an answer cites", async () => {
    investigations.listInvestigations.mockResolvedValue([
      investigation({ documents: [document(), document({ number: 3, title: "Old VPN guide", cited: false })] }),
    ]);
    renderWorkspace();
    const region = await panel();

    expect(await region.findByText("VPN guide")).toBeTruthy();
    expect(region.queryByText("Old VPN guide")).toBeNull();
  });

  it("says nothing covers it rather than showing an empty investigation", async () => {
    investigations.listInvestigations.mockResolvedValue([
      investigation({ evidence: "not_found", cause: null, steps: [], documents: [], tickets: [] }),
    ]);
    renderWorkspace();
    const region = await panel();

    expect(await region.findByText(/Nothing in the documents you can read/)).toBeTruthy();
    expect(region.queryByText("Most likely cause")).toBeNull();
    expect(region.queryByText("Was this investigation accurate?")).toBeNull();
  });

  it("lists what was found when no investigation could be written", async () => {
    investigations.listInvestigations.mockResolvedValue([
      investigation({
        evidence: "answer_unavailable",
        cause: null,
        steps: [],
        documents: [document({ cited: false })],
        tickets: [],
      }),
    ]);
    renderWorkspace();
    const region = await panel();

    expect(await region.findByText(/couldn’t write an investigation/)).toBeTruthy();
    expect(region.getByText("VPN guide")).toBeTruthy();
  });

  it("says when matching by meaning was unavailable", async () => {
    investigations.listInvestigations.mockResolvedValue([investigation({ semantic: "unavailable" })]);
    renderWorkspace();

    expect(await (await panel()).findByText(/Matching by meaning was unavailable/)).toBeTruthy();
  });

  it("records whether it was accurate", async () => {
    // The server holds the verdict once it is saved, so a refetch returns it.
    investigations.listInvestigations
      .mockResolvedValueOnce([investigation()])
      .mockResolvedValue([investigation({ verdict: "needs_correction" })]);
    investigations.recordVerdict.mockResolvedValue(investigation({ verdict: "needs_correction" }));
    renderWorkspace();
    const region = await panel();

    fireEvent.click(await region.findByRole("button", { name: "Needs correction" }));

    expect(await region.findByText(/Your answer helps measure/)).toBeTruthy();
    expect(investigations.recordVerdict).toHaveBeenCalledWith("INC-1004", investigation().id, "needs_correction");
    expect(region.getByRole("button", { name: "Needs correction" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says plainly when investigating failed", async () => {
    investigations.investigate.mockRejectedValue(new ApiError({ kind: "http", status: 502, message: "Copilot is down." }));
    renderWorkspace();
    const region = await panel();

    fireEvent.click(await region.findByRole("button", { name: "Investigate" }));

    expect((await region.findByRole("alert")).textContent).toContain("Copilot couldn’t investigate just now");
  });

  it("reports a failed load of the last investigation, and still lets the technician ask", async () => {
    investigations.listInvestigations.mockRejectedValue(new ApiError({ kind: "http", status: 503, message: "Down" }));
    renderWorkspace();
    const region = await panel();

    expect((await region.findByRole("alert")).textContent).toContain("could not be loaded");
    expect(region.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(region.getByRole("button", { name: "Investigate" })).toBeTruthy();
  });
});
