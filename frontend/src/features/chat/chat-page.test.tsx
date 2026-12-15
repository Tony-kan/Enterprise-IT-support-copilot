import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Conversation, Message, Source, StepInfo } from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";

const services = vi.hoisted(() => ({
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  startConversation: vi.fn(),
  askFollowUp: vi.fn(),
  reportStep: vi.fn(),
}));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/agent", () => services);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));

const { ChatPage } = await import("./chat-page");

const ID = "7d2f8a1e-3b4c-4d5e-8f60-718293a4b5c6";
const OTHER_ID = "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9";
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
    kind: "answer",
    text: "1. Reseat the reader cable [1]\n2. Restart the till",
    evidence: "answered",
    semantic: "used",
    createdAt: AT,
    sources: [source()],
    step: null,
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
        kind: "question",
        text: QUESTION,
        evidence: null,
        semantic: null,
        createdAt: AT,
        sources: [],
        step: null,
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

// Every screen shows the person's conversations; tests that care set their own.
beforeEach(() => {
  services.listConversations.mockResolvedValue([]);
});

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

  it("lists the person's conversations under day headings", async () => {
    services.listConversations.mockResolvedValue([
      { id: ID, title: "VPN drops at home", updatedAt: new Date().toISOString() },
      { id: OTHER_ID, title: "Printer jams", updatedAt: "2020-01-01T09:00:00Z" },
    ]);
    renderChat();

    const list = await screen.findByRole("navigation", { name: "Your conversations" });
    const today = within(list).getByRole("region", { name: "Today" });
    expect(within(today).getByRole("link", { name: "VPN drops at home" }).getAttribute("href")).toBe(`/chat?c=${ID}`);
    expect(within(list).getByRole("region", { name: "Older" }).textContent).toContain("Printer jams");
  });

  it("says when there are no conversations yet", async () => {
    renderChat();

    expect(await screen.findByText("Your conversations will appear here.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports conversations that failed to load, not as having none, and loads them again on request", async () => {
    services.listConversations.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Down" }));
    renderChat();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("could not be loaded");
    expect(screen.queryByText("Your conversations will appear here.")).toBeNull();
    expect(screen.getByLabelText("Your question")).toBeTruthy();

    services.listConversations.mockResolvedValue([{ id: ID, title: "VPN drops at home", updatedAt: AT }]);
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "VPN drops at home" })).toBeTruthy();
  });

  it("opens the conversations in a drawer, which closes once one is chosen", async () => {
    services.listConversations.mockResolvedValue([{ id: ID, title: "VPN drops at home", updatedAt: AT }]);
    renderChat();

    fireEvent.click(screen.getByRole("button", { name: "Conversations" }));
    const drawer = await screen.findByRole("dialog", { name: "Your conversations" });
    fireEvent.click(await within(drawer).findByRole("link", { name: "VPN drops at home" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("ChatPage, an open conversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams({ c: ID });
  });
  afterEach(cleanup);

  it("marks the open conversation in the list beside it", async () => {
    services.getConversation.mockResolvedValue(conversation());
    services.listConversations.mockResolvedValue([
      { id: OTHER_ID, title: "Printer jams", updatedAt: AT },
      { id: ID, title: "VPN drops at home", updatedAt: AT },
    ]);
    renderChat();

    const list = await screen.findByRole("navigation", { name: "Your conversations" });
    expect(within(list).getByRole("link", { name: "VPN drops at home" }).getAttribute("aria-current")).toBe("page");
    expect(within(list).getByRole("link", { name: "Printer jams" }).getAttribute("aria-current")).toBeNull();
  });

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

const PROCEDURE = "c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f";

function stepInfo(changes: Partial<StepInfo> = {}): StepInfo {
  return { procedureId: PROCEDURE, number: 1, total: 3, intro: null, awaiting: true, ...changes };
}

function step(changes: Partial<Message> = {}): Message {
  return reply({ kind: "step", text: "Reseat the reader cable [1]", step: stepInfo(), ...changes });
}

function withMessages(...more: Message[]): Conversation {
  const base = conversation(more[0]);
  return { ...base, messages: [...base.messages, ...more.slice(1)] };
}

function userSaid(text: string, number: number): Message {
  return {
    id: `d4e5f6a7-b8c9-4d0e-8f1a-3b4c5d6e7f8${number}`,
    speaker: "user",
    kind: "step_result",
    text,
    evidence: null,
    semantic: null,
    createdAt: AT,
    sources: [],
    step: stepInfo({ number, awaiting: false }),
  };
}

describe("ChatPage, guided troubleshooting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams({ c: ID });
  });
  afterEach(cleanup);

  it("shows the waiting step with what the problem likely is", async () => {
    services.getConversation.mockResolvedValue(
      conversation(step({ step: stepInfo({ intro: "The terminal has lost the card reader [1]." }) })),
    );
    renderChat();

    const card = await screen.findByRole("region", { name: "Step 1 of 3" });
    expect(within(card).getByText("Reseat the reader cable", { exact: false })).toBeTruthy();
    expect(screen.getByText("The terminal has lost the card reader", { exact: false })).toBeTruthy();
    expect(within(card).getByRole("button", { name: "That fixed it" })).toBeTruthy();
    const sources = within(card).getByRole("list", { name: "Sources" });
    expect(within(sources).getByRole("link", { name: "Open the document" }).getAttribute("href")).toBe(
      `/api/v1/knowledge/documents/${DOC}/file`,
    );
  });

  it("says a step did not work, and shows that at once", async () => {
    services.getConversation.mockResolvedValue(conversation(step()));
    services.reportStep.mockReturnValue(new Promise(() => {}));
    renderChat();

    fireEvent.click(await screen.findByRole("button", { name: "Still not working" }));

    await vi.waitFor(() => expect(services.reportStep).toHaveBeenCalledWith(ID, 1, "not_fixed"));
    expect(await screen.findByText("One moment…")).toBeTruthy();
    expect(screen.getAllByText("Still not working").length).toBeGreaterThan(0);
  });

  it("offers no result buttons on a step that is not waiting", async () => {
    services.getConversation.mockResolvedValue(
      withMessages(step({ step: stepInfo({ awaiting: false }) }), userSaid("That fixed it", 1)),
    );
    renderChat();

    await screen.findByRole("region", { name: "Step 1 of 3" });
    expect(screen.queryByRole("button", { name: "That fixed it" })).toBeNull();
  });

  it("explains when a step result was not recorded, without touching the question box", async () => {
    services.getConversation.mockResolvedValue(conversation(step()));
    services.reportStep.mockRejectedValue(
      new ApiError({ kind: "http", status: 409, code: "step_not_current", message: "Not waiting." }),
    );
    renderChat();

    fireEvent.click(await screen.findByRole("button", { name: "That fixed it" }));

    expect((await screen.findByRole("alert")).textContent).toContain("That was not recorded");
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).value).toBe("");
  });

  it("asks a clarifying question as a plain question", async () => {
    services.getConversation.mockResolvedValue(
      conversation(reply({ kind: "clarify", evidence: null, text: "Which till is it?", sources: [] })),
    );
    renderChat();

    expect(await screen.findByText("Which till is it?")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Raise a ticket" })).toBeNull();
  });

  it("says when a step fixed it", async () => {
    services.getConversation.mockResolvedValue(
      withMessages(
        step({ step: stepInfo({ awaiting: false }) }),
        userSaid("That fixed it", 1),
        reply({ id: "e5f6a7b8-c9d0-4e1f-8a2b-4c5d6e7f8a9b", kind: "resolved", evidence: null, text: null, sources: [], step: stepInfo({ awaiting: false }) }),
      ),
    );
    renderChat();

    expect(await screen.findByText(/Good, that sorted it/)).toBeTruthy();
  });

  it("hands over to IT after the last step, with what was tried", async () => {
    const last = stepInfo({ number: 1, total: 1, awaiting: false });
    services.getConversation.mockResolvedValue(
      withMessages(
        step({ step: last }),
        userSaid("Still not working", 1),
        reply({ id: "e5f6a7b8-c9d0-4e1f-8a2b-4c5d6e7f8a9b", kind: "unresolved", evidence: null, text: null, sources: [], step: last }),
      ),
    );
    renderChat();

    expect(await screen.findByText(/That was the last step in the approved guide/)).toBeTruthy();
    const href = screen.getByRole("link", { name: "Raise a ticket" }).getAttribute("href") ?? "";
    expect(decodeURIComponent(href.split("details=")[1] ?? "")).toBe(
      `${QUESTION}\n\nTried in chat, without fixing it:\n1. Reseat the reader cable`,
    );
  });

  it("says when the steps could not go on because the guide changed", async () => {
    const early = stepInfo({ number: 1, total: 3, awaiting: false });
    services.getConversation.mockResolvedValue(
      withMessages(
        step({ step: early }),
        userSaid("Still not working", 1),
        reply({ id: "e5f6a7b8-c9d0-4e1f-8a2b-4c5d6e7f8a9b", kind: "unresolved", evidence: null, text: null, sources: [], step: early }),
      ),
    );
    renderChat();

    expect(await screen.findByText(/guide they come from has changed/)).toBeTruthy();
  });
});
