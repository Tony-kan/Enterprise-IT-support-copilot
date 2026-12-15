import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Conversation, Message, Source } from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";

const services = vi.hoisted(() => ({
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  startConversation: vi.fn(),
  askFollowUp: vi.fn(),
}));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/agent", () => services);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));

const { ChatPage } = await import("./chat-page");

const ID = "7d2f8a1e-3b4c-4d5e-8f60-718293a4b5c6";
const DOC = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const QUESTION = "The card reader on till 3 is not found";
const AT = "2026-12-15T09:00:00+00:00";

function source(changes: Partial<Source> = {}): Source {
  return {
    number: 1,
    documentId: DOC,
    title: "POS terminal guide",
    version: 2,
    heading: "Card reader not found",
    page: null,
    lastReviewedOn: "2026-01-10",
    reviewDue: false,
    cited: true,
    available: true,
    ...changes,
  };
}

function reply(changes: Partial<Message> = {}): Message {
  return {
    id: "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
    speaker: "assistant",
    text: "1. Reseat the reader cable [1]\n2. Restart the till",
    evidence: "answered",
    semantic: "used",
    createdAt: AT,
    sources: [source()],
    ...changes,
  };
}

function conversation(assistant: Message = reply()): Conversation {
  return {
    id: ID,
    title: QUESTION,
    createdAt: AT,
    updatedAt: AT,
    messages: [
      {
        id: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
        speaker: "user",
        text: QUESTION,
        evidence: null,
        semantic: null,
        createdAt: AT,
        sources: [],
      },
      assistant,
    ],
  };
}

function renderChat() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ChatPage />
    </QueryClientProvider>,
  );
}

function ask(text: string) {
  fireEvent.change(screen.getByLabelText("Your question"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
}

describe("ChatPage, a new conversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
    services.listConversations.mockResolvedValue([]);
  });
  afterEach(cleanup);

  it("starts a conversation and opens it", async () => {
    services.startConversation.mockResolvedValue(conversation());
    renderChat();

    ask(`  ${QUESTION}  `);

    expect(await screen.findByText("Looking through the IT documents…")).toBeTruthy();
    expect(services.startConversation).toHaveBeenCalledWith(QUESTION);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(`/chat?c=${ID}`, { scroll: false }));
  });

  it("does not send a question too short to search", () => {
    renderChat();

    ask("a");

    expect(screen.getByText("Describe the problem in a few words first.")).toBeTruthy();
    expect(services.startConversation).not.toHaveBeenCalled();
  });

  it("sends on Enter but not on Shift+Enter", async () => {
    services.startConversation.mockReturnValue(new Promise(() => {}));
    renderChat();
    const box = screen.getByLabelText("Your question");
    fireEvent.change(box, { target: { value: QUESTION } });

    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(services.startConversation).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    await vi.waitFor(() => expect(services.startConversation).toHaveBeenCalledWith(QUESTION));
  });

  it("puts the question back and says so when it could not be sent", async () => {
    services.startConversation.mockRejectedValue(
      new ApiError({ kind: "network", message: "The server could not be reached." }),
    );
    renderChat();

    ask(QUESTION);

    expect((await screen.findByRole("alert")).textContent).toContain("Copilot could not reply");
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).value).toBe(QUESTION);
    expect(replace).not.toHaveBeenCalled();
  });

  it("lists earlier conversations", async () => {
    services.listConversations.mockResolvedValue([{ id: ID, title: "VPN drops at home", updatedAt: AT }]);
    renderChat();

    const link = await screen.findByRole("link", { name: /VPN drops at home/ });
    expect(link.getAttribute("href")).toBe(`/chat?c=${ID}`);
  });

  it("reports earlier conversations that failed to load, not as having none", async () => {
    services.listConversations.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Down" }));
    renderChat();

    expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");
    expect(screen.getByLabelText("Your question")).toBeTruthy();
  });
});

describe("ChatPage, an open conversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams({ c: ID });
  });
  afterEach(cleanup);

  it("shows the answer with its citations linked to the sources", async () => {
    services.getConversation.mockResolvedValue(conversation());
    renderChat();

    const cite = await screen.findByRole("link", { name: "Source 1" });
    const sources = screen.getByRole("region", { name: "Sources" });
    expect(cite.getAttribute("href")).toBe(`#${within(sources).getByText("POS terminal guide").closest("li")?.id}`);
    expect(within(sources).getByRole("link", { name: "Open the document" }).getAttribute("href")).toBe(
      `/api/v1/knowledge/documents/${DOC}/file`,
    );
    expect(screen.getByText("Reseat the reader cable", { exact: false }).closest("ol")).toBeTruthy();
    expect(services.getConversation).toHaveBeenCalledWith(ID);
  });

  it("lists only the sources the answer cites", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ sources: [source(), source({ number: 2, title: "VPN guide", cited: false })] })),
    );
    renderChat();

    await screen.findByRole("region", { name: "Sources" });
    expect(screen.queryByText("VPN guide")).toBeNull();
  });

  it("warns when a cited document is past its review date", async () => {
    services.getConversation.mockResolvedValue(conversation(reply({ sources: [source({ reviewDue: true })] })));
    renderChat();

    expect(await screen.findByText(/past its review date/)).toBeTruthy();
    expect(screen.getByText("Last reviewed 10 Jan 2026")).toBeTruthy();
  });

  it("says when a source can no longer be opened", async () => {
    services.getConversation.mockResolvedValue(conversation(reply({ sources: [source({ available: false })] })));
    renderChat();

    expect(await screen.findByText("This document is no longer available.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Open the document" })).toBeNull();
  });

  it("says nothing was found, without guessing, and offers a ticket with the question", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ evidence: "not_found", text: null, sources: [] })),
    );
    renderChat();

    expect(await screen.findByText(/couldn’t find this in the approved IT documents/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Raise a ticket" }).getAttribute("href")).toBe(
      `/tickets/new?details=${encodeURIComponent(QUESTION)}`,
    );
    expect(screen.queryByRole("button", { name: "Ask again" })).toBeNull();
  });

  it("never shows model text unless the reply is an answer", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ evidence: "not_found", text: "From memory: restart it.", sources: [] })),
    );
    renderChat();

    await screen.findByText(/couldn’t find this/);
    expect(screen.queryByText(/From memory/)).toBeNull();
  });

  it("says the documents could not be searched, and asks the same question again", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ evidence: "search_unavailable", text: null, semantic: "unavailable", sources: [] })),
    );
    services.askFollowUp.mockResolvedValue(conversation());
    renderChat();

    expect(await screen.findByText(/couldn’t search the IT documents just now/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));

    await vi.waitFor(() => expect(services.askFollowUp).toHaveBeenCalledWith(ID, QUESTION));
    expect(await screen.findByRole("link", { name: "Source 1" })).toBeTruthy();
  });

  it("shows the documents found when no answer could be written", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ evidence: "answer_unavailable", text: null, sources: [source({ cited: false })] })),
    );
    renderChat();

    const found = await screen.findByRole("region", { name: "Documents that may help" });
    expect(within(found).getByText("POS terminal guide")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ask again" })).toBeTruthy();
  });

  it("notes when the answer matched words only", async () => {
    services.getConversation.mockResolvedValue(conversation(reply({ semantic: "unavailable" })));
    renderChat();

    expect(await screen.findByText(/Matching by meaning was unavailable/)).toBeTruthy();
  });

  it("asks a follow-up in the same conversation", async () => {
    services.getConversation.mockResolvedValue(conversation());
    services.askFollowUp.mockReturnValue(new Promise(() => {}));
    renderChat();
    await screen.findByRole("link", { name: "Source 1" });

    ask("What if it still fails?");

    await vi.waitFor(() => expect(services.askFollowUp).toHaveBeenCalledWith(ID, "What if it still fails?"));
    expect(await screen.findByText("What if it still fails?")).toBeTruthy();
    expect(screen.getByText("Looking through the IT documents…")).toBeTruthy();
  });

  it("reports a conversation that failed to load with a retry, not as empty", async () => {
    services.getConversation.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Down" }));
    renderChat();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This conversation could not be loaded.");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByLabelText("Your question")).toBeNull();
  });

  it("says a conversation that is missing or someone else's cannot be shown, without telling which", async () => {
    services.getConversation.mockRejectedValue(
      new ApiError({ kind: "http", status: 404, code: "conversation_not_found", message: "Not found" }),
    );
    renderChat();

    expect((await screen.findByRole("alert")).textContent).toContain("doesn’t exist, or it isn’t yours");
  });
});
