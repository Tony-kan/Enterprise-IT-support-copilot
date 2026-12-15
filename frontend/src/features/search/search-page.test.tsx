import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import { HIGHLIGHT_END as E, HIGHLIGHT_START as S } from "@/lib/api/retrieval";

const services = vi.hoisted(() => ({ searchKnowledge: vi.fn() }));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/retrieval", () => services);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));

const { SearchPage } = await import("./search-page");

const RESULT = {
  documentId: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  title: "VPN connection guide",
  version: 2,
  heading: "Connecting",
  page: null,
  snippet: `Open ${S}GlobalConnect${E} and sign in with your work account.`,
  score: 0.032,
  reviewDue: false,
};

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SearchPage />
    </QueryClientProvider>,
  );
}

describe("SearchPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
  });
  afterEach(cleanup);

  it("puts the query in the URL", () => {
    renderSearch();

    fireEvent.change(screen.getByLabelText("Search for"), { target: { value: "  vpn  " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(replace).toHaveBeenCalledWith("/search?q=vpn", { scroll: false });
    expect(services.searchKnowledge).not.toHaveBeenCalled();
  });

  it("shows each passage with its matches highlighted and a link to the document", async () => {
    search = new URLSearchParams("q=GlobalConnect");
    services.searchKnowledge.mockResolvedValue({ semantic: "used", query: "GlobalConnect", results: [RESULT] });
    renderSearch();

    const mark = await screen.findByText("GlobalConnect", { selector: "mark" });
    expect(mark).toBeTruthy();
    expect(screen.getByText("Connecting")).toBeTruthy();
  });

  it("highlights matches in the heading too", async () => {
    search = new URLSearchParams("q=reporting share");
    services.searchKnowledge.mockResolvedValue({
      semantic: "used",
      query: "reporting share",
      results: [{ ...RESULT, heading: `Connecting to the ${S}reporting${E} ${S}share${E}`, page: 3 }],
    });
    renderSearch();

    expect(await screen.findByText("reporting", { selector: "mark" })).toBeTruthy();
    expect(screen.getByText("share", { selector: "mark" })).toBeTruthy();
    expect(screen.getByText(/page 3/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the document" }).getAttribute("href")).toBe(
      `/api/v1/knowledge/documents/${RESULT.documentId}/file`,
    );
  });

  it("never interprets document text as markup", async () => {
    search = new URLSearchParams("q=img");
    services.searchKnowledge.mockResolvedValue({
      semantic: "used",
      query: "img",
      results: [{ ...RESULT, snippet: `Paste <${S}img${E} src=x onerror=alert(1)> here` }],
    });
    const { container } = renderSearch();

    await screen.findByText("img", { selector: "mark" });
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("src=x onerror=alert(1)> here");
  });

  it("warns that a passage may be out of date", async () => {
    search = new URLSearchParams("q=vpn");
    services.searchKnowledge.mockResolvedValue({ semantic: "used", query: "vpn", results: [{ ...RESULT, reviewDue: true }] });
    renderSearch();

    expect(await screen.findByText("May be out of date")).toBeTruthy();
  });

  it("says nothing matched, in words that do not reveal hidden documents", async () => {
    search = new URLSearchParams("q=reporting share");
    services.searchKnowledge.mockResolvedValue({ semantic: "used", query: "reporting share", results: [] });
    renderSearch();

    const message = await screen.findByText(/^No approved document you can read matches/);
    expect(message.textContent).toBe(
      "No approved document you can read matches “reporting share”. Try other words, or ask IT in a ticket.",
    );
    expect(message.getAttribute("role")).toBe("status");
  });

  it("says when results match words only because meaning is unavailable", async () => {
    search = new URLSearchParams("q=vpn");
    services.searchKnowledge.mockResolvedValue({ semantic: "unavailable", query: "vpn", results: [RESULT] });
    renderSearch();

    expect(await screen.findByText(/^Matching by meaning is unavailable right now/)).toBeTruthy();
    expect(screen.getByText("GlobalConnect", { selector: "mark" })).toBeTruthy();
  });

  it("says so when nothing matched while meaning was unavailable", async () => {
    search = new URLSearchParams("q=vpn");
    services.searchKnowledge.mockResolvedValue({ semantic: "unavailable", query: "vpn", results: [] });
    renderSearch();

    expect(await screen.findByText(/^Matching by meaning is unavailable right now/)).toBeTruthy();
    expect(screen.getByText(/^No approved document you can read matches/)).toBeTruthy();
  });

  it.each(["used", "not_configured"])("adds no notice when meaning is %s", async (semantic) => {
    search = new URLSearchParams("q=vpn");
    services.searchKnowledge.mockResolvedValue({ semantic, query: "vpn", results: [RESULT] });
    renderSearch();

    await screen.findByText("GlobalConnect", { selector: "mark" });
    expect(screen.queryByText(/Matching by meaning is unavailable/)).toBeNull();
  });

  it("tells a failed search apart from finding nothing", async () => {
    search = new URLSearchParams("q=vpn");
    services.searchKnowledge.mockRejectedValue(new ApiError({ kind: "http", status: 503, message: "Down" }));
    renderSearch();

    expect((await screen.findByRole("alert")).textContent).toContain("This is not the same as finding nothing");
    expect(screen.queryByText(/No approved document/)).toBeNull();
  });

  it("does not search for a single character", () => {
    search = new URLSearchParams("q=v");
    renderSearch();

    expect(screen.getByText("Type at least 2 characters.")).toBeTruthy();
    expect(services.searchKnowledge).not.toHaveBeenCalled();
  });
});
