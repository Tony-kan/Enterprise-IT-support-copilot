import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { person, userQuery } from "@/components/app-shell/current-user.test-helper";
import type { AuditEntry, Category, Team } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/errors";
import type { Role } from "@/lib/roles";

const admin = vi.hoisted(() => ({
  listPeople: vi.fn(),
  listDepartments: vi.fn(),
  listTeams: vi.fn(),
  createTeam: vi.fn(),
  updateTeam: vi.fn(),
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  listAudit: vi.fn(),
  getSystem: vi.fn(),
}));
const currentUser = vi.hoisted(() => ({ query: undefined as unknown }));

vi.mock("@/services/admin", () => admin);
vi.mock("@/features/identity/use-current-user", () => ({ useCurrentUser: () => currentUser.query }));
vi.mock("@/components/app-shell/backend-status", () => ({ BackendStatus: () => <p>Backend status</p> }));

const { AdminPage } = await import("./admin-page");

const DESK: Team = {
  id: "7c1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601",
  name: "Service Desk",
  retiredAt: null,
  openTickets: 3,
  categories: ["Printers"],
};
const NETWORK: Team = {
  id: "7c1a2b3c-4d5e-4f60-8a71-b2c3d4e5f602",
  name: "Network",
  retiredAt: null,
  openTickets: 1,
  categories: ["VPN"],
};
const VPN: Category = {
  id: "8d1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601",
  name: "VPN",
  defaultTeam: { id: NETWORK.id, name: "Network" },
  retiredAt: null,
  openTickets: 1,
};

function entry(changes: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: "9e1a2b3c-4d5e-4f60-8a71-b2c3d4e5f601",
    occurredAt: "2026-12-14T09:00:00+00:00",
    actor: { id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040", name: "Thoko Mwale" },
    action: "admin.team.created",
    targetType: "support_team",
    targetId: NETWORK.id,
    details: { name: "Network" },
    ...changes,
  };
}

function signedInAs(roles: Role[]) {
  currentUser.query = userQuery.loaded(person(roles));
}

function renderAdmin() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminPage />
    </QueryClientProvider>,
  );
}

function teamRow(name: string) {
  const list = screen.getByRole("region", { name: "Support teams" });
  const heading = within(list).getByRole("heading", { level: 3, name: new RegExp(`^${name}`) });
  return heading.closest("li") as HTMLElement;
}

describe("AdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signedInAs(["employee", "it_administrator"]);
    admin.listTeams.mockResolvedValue([DESK, NETWORK]);
    admin.listCategories.mockResolvedValue([VPN]);
    admin.listPeople.mockResolvedValue({ people: [], total: 0 });
    admin.listDepartments.mockResolvedValue([]);
    admin.listAudit.mockResolvedValue({ entries: [], nextCursor: null });
  });
  afterEach(cleanup);

  it("shows teams with their tickets and categories, and categories with their team", async () => {
    renderAdmin();

    expect(await screen.findByText("3 open tickets · receives Printers")).toBeTruthy();
    expect(screen.getByText("Goes to Network · 1 open ticket")).toBeTruthy();
  });

  it("lets an IT administrator rename a team", async () => {
    admin.updateTeam.mockResolvedValue({ ...NETWORK, name: "Network Operations" });
    renderAdmin();
    await screen.findByText("3 open tickets · receives Printers");

    fireEvent.click(within(teamRow("Network")).getByRole("button", { name: "Rename Network" }));
    const form = screen.getByRole("form", { name: "Rename Network" });
    fireEvent.change(within(form).getByLabelText("New name"), { target: { value: "  Network Operations " } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(admin.updateTeam).toHaveBeenCalledWith(NETWORK.id, { name: "Network Operations" }));
    // Lists refresh from the server afterwards.
    await waitFor(() => expect(admin.listTeams).toHaveBeenCalledTimes(2));
  });

  it("says why a team cannot be retired, and keeps it", async () => {
    admin.updateTeam.mockRejectedValue(
      new ApiError({
        kind: "http",
        status: 409,
        code: "team_in_use",
        message: "Tickets in VPN go to this team. Send them to another team before retiring it.",
      }),
    );
    renderAdmin();
    await screen.findByText("3 open tickets · receives Printers");

    fireEvent.click(within(teamRow("Network")).getByRole("button", { name: "Retire Network" }));

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Not changed: Tickets in VPN go to this team. Send them to another team before retiring it.",
    );
    expect(admin.updateTeam).toHaveBeenCalledWith(NETWORK.id, { retired: true });
    expect(within(teamRow("Network")).queryByText("Retired")).toBeNull();
  });

  it("adds a team and a category routed to a team", async () => {
    admin.createTeam.mockResolvedValue({ ...DESK, id: "7c1a2b3c-4d5e-4f60-8a71-b2c3d4e5f603", name: "Field Services" });
    admin.createCategory.mockResolvedValue({ ...VPN, name: "Wi-Fi" });
    renderAdmin();
    await screen.findByText("3 open tickets · receives Printers");

    const teamForm = screen.getByRole("form", { name: "Add a support team" });
    const addTeam = within(teamForm).getByRole("button", { name: "Add team" });
    fireEvent.change(within(teamForm).getByLabelText("New team"), { target: { value: "x" } });
    expect(addTeam).toHaveProperty("disabled", true);
    fireEvent.change(within(teamForm).getByLabelText("New team"), { target: { value: " Field Services " } });
    fireEvent.click(addTeam);
    await waitFor(() => expect(admin.createTeam).toHaveBeenCalledWith("Field Services"));

    const categoryForm = screen.getByRole("form", { name: "Add a ticket category" });
    fireEvent.change(within(categoryForm).getByLabelText("New category"), { target: { value: "Wi-Fi" } });
    fireEvent.change(within(categoryForm).getByLabelText("Team"), { target: { value: NETWORK.id } });
    fireEvent.click(within(categoryForm).getByRole("button", { name: "Add category" }));
    await waitFor(() => expect(admin.createCategory).toHaveBeenCalledWith("Wi-Fi", NETWORK.id));
  });

  it("re-routes a category to no team, sending only what changed", async () => {
    admin.updateCategory.mockResolvedValue({ ...VPN, defaultTeam: null });
    renderAdmin();
    await screen.findByText("Goes to Network · 1 open ticket");

    fireEvent.click(screen.getByRole("button", { name: "Edit VPN" }));
    const form = screen.getByRole("form", { name: "Edit VPN" });
    fireEvent.change(within(form).getByLabelText("Team"), { target: { value: "" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(admin.updateCategory).toHaveBeenCalledWith(VPN.id, { defaultTeamId: null }));
  });

  it("does not offer retired teams for routing", async () => {
    admin.listTeams.mockResolvedValue([DESK, { ...NETWORK, retiredAt: "2026-12-14T09:00:00+00:00", categories: [] }]);
    admin.listCategories.mockResolvedValue([{ ...VPN, defaultTeam: { id: DESK.id, name: DESK.name } }]);
    renderAdmin();
    await screen.findByText("Goes to Service Desk · 1 open ticket");

    const options = within(screen.getByRole("form", { name: "Add a ticket category" }))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["No team: IT routes each ticket", "Service Desk"]);
    expect(within(teamRow("Network")).getByText("Retired")).toBeTruthy();
    expect(within(teamRow("Network")).getByRole("button", { name: "Bring back Network" })).toBeTruthy();
  });

  it("shows an organisation administrator the teams without any control to change them", async () => {
    signedInAs(["org_administrator"]);
    renderAdmin();
    await screen.findByText("3 open tickets · receives Printers");

    expect(screen.getByText("Only IT administrators change teams and categories.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Rename|Retire|Edit)/ })).toBeNull();
    expect(screen.queryByRole("form", { name: "Add a support team" })).toBeNull();
    expect(screen.queryByRole("form", { name: "Add a ticket category" })).toBeNull();
  });

  it("offers no control when the person's roles cannot be checked", async () => {
    currentUser.query = userQuery.failed(new ApiError({ kind: "network", message: "down" }));
    renderAdmin();

    expect(screen.getByText("Your roles could not be checked.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Rename|Retire|Edit|Add)/ })).toBeNull();
    expect(admin.listTeams).not.toHaveBeenCalled();
  });

  it("shows failed lists as failures with a retry, never as empty", async () => {
    admin.listTeams.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Server error" }));
    renderAdmin();

    expect(await screen.findByText("Support teams could not be loaded.")).toBeTruthy();
    expect(screen.queryByText("No support teams yet.")).toBeNull();
    expect(screen.queryByRole("form", { name: "Add a support team" })).toBeNull();

    admin.listTeams.mockResolvedValue([DESK]);
    fireEvent.click(within(screen.getByRole("region", { name: "Support teams" })).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("3 open tickets · receives Printers")).toBeTruthy();
  });

  it("lists people with roles and searches them", async () => {
    admin.listPeople.mockResolvedValue({
      people: [
        {
          id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
          displayName: "Kondwani Phiri",
          username: "kondwani.phiri",
          email: "kondwani.phiri@crdg.example",
          department: "Information Technology",
          roles: ["employee", "it_technician"],
          lastSeenAt: new Date().toISOString(),
        },
      ],
      total: 1,
    });
    admin.listDepartments.mockResolvedValue([
      { id: "5646cca7-7e0b-4da6-a307-a0041756ad47", name: "Information Technology", people: 1 },
    ]);
    renderAdmin();
    fireEvent.click(screen.getByRole("tab", { name: "People" }));

    expect(await screen.findByText("Information Technology · Employee, IT technician")).toBeTruthy();
    expect(screen.getByText("1 person")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "kond" } });
    await waitFor(() =>
      expect(admin.listPeople).toHaveBeenLastCalledWith({ query: "kond", role: "", limit: 50, offset: 0 }),
    );
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "it_technician" } });
    await waitFor(() =>
      expect(admin.listPeople).toHaveBeenLastCalledWith({ query: "kond", role: "it_technician", limit: 50, offset: 0 }),
    );
  });

  it("pages through people, and starts again from the first page on a new search", async () => {
    const someone = {
      id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
      displayName: "Kondwani Phiri",
      username: "kondwani.phiri",
      email: null,
      department: null,
      roles: [],
      lastSeenAt: new Date().toISOString(),
    };
    admin.listPeople.mockResolvedValue({ people: [someone], total: 120 });
    renderAdmin();
    fireEvent.click(screen.getByRole("tab", { name: "People" }));

    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(admin.listPeople).toHaveBeenLastCalledWith({ query: "", role: "", limit: 50, offset: 50 }),
    );
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "phiri" } });
    await waitFor(() =>
      expect(admin.listPeople).toHaveBeenLastCalledWith({ query: "phiri", role: "", limit: 50, offset: 0 }),
    );
  });

  it("pages through the audit log from its cursor", async () => {
    admin.listAudit
      .mockResolvedValueOnce({ entries: [entry()], nextCursor: "cursor-1" })
      .mockResolvedValueOnce({
        entries: [
          entry({
            id: "9e1a2b3c-4d5e-4f60-8a71-b2c3d4e5f602",
            action: "identity.access.denied",
            actor: { id: "1fd00385-8c73-4b1a-8079-e2ed7a92e040", name: "Chikondi Banda" },
            details: { path: "/api/v1/admin/teams" },
          }),
        ],
        nextCursor: null,
      });
    renderAdmin();
    fireEvent.click(screen.getByRole("tab", { name: "Audit log" }));

    expect(await screen.findByText("Added team “Network”")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show older entries" }));

    expect(
      await screen.findByText("Refused: /api/v1/admin/teams needs a role this person does not hold"),
    ).toBeTruthy();
    expect(admin.listAudit).toHaveBeenLastCalledWith({ area: "", before: "cursor-1" });
    expect(screen.queryByRole("button", { name: "Show older entries" })).toBeNull();
  });

  const WEB_OFF = {
    provider: null,
    depth: "basic",
    maxResults: 5,
    includeDomains: [],
    excludeDomains: [],
    blockedTerms: [],
    maxAgeDays: 365,
  };

  it("shows how the deployment is set up", async () => {
    admin.getSystem.mockResolvedValue({
      chatModel: "chat-model-x",
      embeddingModel: null,
      modelEndpointHost: "models.example",
      modelPricesConfigured: false,
      documentStorage: true,
      backgroundProcessing: false,
      webSearch: WEB_OFF,
    });
    renderAdmin();
    fireEvent.click(screen.getByRole("tab", { name: "AI and services" }));

    expect(await screen.findByText("chat-model-x")).toBeTruthy();
    expect(screen.getByText("None: search uses keywords only")).toBeTruthy();
    expect(screen.getByText("Not set: analytics shows tokens without a cost")).toBeTruthy();
    expect(screen.getByText("Off: uploads are kept but not processed")).toBeTruthy();
    expect(screen.getByText("Off: Copilot answers from the organization’s documents only")).toBeTruthy();
    expect(screen.queryByText("Never sent")).toBeNull();
  });

  it("shows where public web search looks and what it never sends", async () => {
    admin.getSystem.mockResolvedValue({
      chatModel: "chat-model-x",
      embeddingModel: null,
      modelEndpointHost: "models.example",
      modelPricesConfigured: false,
      documentStorage: true,
      backgroundProcessing: true,
      webSearch: {
        ...WEB_OFF,
        provider: "tavily",
        includeDomains: ["learn.example.com"],
        blockedTerms: ["CRDG", "Chuma Retail"],
      },
    });
    renderAdmin();
    fireEvent.click(screen.getByRole("tab", { name: "AI and services" }));

    expect(await screen.findByText("On: tavily, basic search, up to 5 results")).toBeTruthy();
    expect(screen.getByText("Only learn.example.com")).toBeTruthy();
    expect(screen.getByText(/and these words: CRDG, Chuma Retail/)).toBeTruthy();
    expect(screen.getByText(/published in the last 365 days/)).toBeTruthy();
  });
});
