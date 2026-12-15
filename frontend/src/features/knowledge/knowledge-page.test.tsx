import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

import { FINANCE, OPTIONS, THOKO, documentDetail } from "./knowledge-fixtures.test-helper";

const services = vi.hoisted(() => ({
  listDocuments: vi.fn(),
  getDocument: vi.fn(),
  uploadDocument: vi.fn(),
  updateDocument: vi.fn(),
  uploadVersion: vi.fn(),
  setDocumentStatus: vi.fn(),
  reprocessDocument: vi.fn(),
  getLibraryOptions: vi.fn(),
}));
const replace = vi.fn();
let search = new URLSearchParams();

vi.mock("@/services/knowledge", () => services);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }), useSearchParams: () => search }));
vi.mock("@/features/identity/use-current-user", () => ({ useCurrentUser: () => ({ data: { id: THOKO.id } }) }));

const { KnowledgePage } = await import("./knowledge-page");

const DOC = documentDetail();
const PDF = new File(["%PDF-1.7"], "VPN guide.pdf", { type: "application/pdf" });

function renderLibrary() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <KnowledgePage />
    </QueryClientProvider>,
  );
}

describe("KnowledgePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = new URLSearchParams();
    services.listDocuments.mockResolvedValue({ items: [DOC] });
    services.getDocument.mockResolvedValue(DOC);
    services.getLibraryOptions.mockResolvedValue(OPTIONS);
  });
  afterEach(cleanup);

  it("shows the first document, who can read it and where to download it", async () => {
    renderLibrary();

    expect(await screen.findByRole("heading", { level: 2, name: "VPN connection guide" })).toBeTruthy();
    expect(services.listDocuments).toHaveBeenCalledWith("active");
    expect(screen.getAllByText("Everyone").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Download VPN guide.pdf" }).getAttribute("href")).toBe(
      `/api/v1/knowledge/documents/${DOC.id}/file`,
    );
    expect(screen.getByRole("link", { name: "Download v1" }).getAttribute("href")).toBe(
      `/api/v1/knowledge/documents/${DOC.id}/file?version=1`,
    );
  });

  it("warns when a document is due a review", async () => {
    services.getDocument.mockResolvedValue(documentDetail({ reviewDue: true, nextReviewOn: "2026-06-01" }));
    renderLibrary();

    expect(await screen.findByText(/The next review was due on 1 Jun 2026/)).toBeTruthy();
  });

  it("reports a failed library with a retry, not as an empty one", async () => {
    services.listDocuments.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Boom" }));
    renderLibrary();

    expect((await screen.findByRole("alert")).textContent).toContain("The library could not be loaded.");
    expect(screen.queryByText("No documents yet. Add the first one.")).toBeNull();
  });

  it("adds a document for everyone, owned by the uploader by default", async () => {
    search = new URLSearchParams("view=new");
    services.uploadDocument.mockResolvedValue(DOC);
    renderLibrary();

    const form = (await screen.findByRole("heading", { name: "Add a document" })).closest("section") as HTMLElement;
    fireEvent.change(within(form).getByLabelText("File"), { target: { files: [PDF] } });
    fireEvent.change(within(form).getByLabelText("Title"), { target: { value: "VPN connection guide" } });
    fireEvent.click(within(form).getByRole("button", { name: "Add to the library" }));

    expect(await screen.findByText("Added “VPN connection guide” to the library.")).toBeTruthy();
    expect(services.uploadDocument).toHaveBeenCalledWith({
      file: PDF,
      title: "VPN connection guide",
      ownerId: THOKO.id,
      visibility: "everyone",
      departmentIds: [],
      roles: [],
      note: undefined,
    });
    expect(replace).toHaveBeenCalledWith(`/knowledge?document=${DOC.id}`, { scroll: false });
  });

  it("does not send a document without a file", async () => {
    search = new URLSearchParams("view=new");
    renderLibrary();

    fireEvent.click(await screen.findByRole("button", { name: "Add to the library" }));

    expect(screen.getByRole("alert").textContent).toBe("Choose the file to upload.");
    expect(services.uploadDocument).not.toHaveBeenCalled();
  });

  it("restricts a new document to the departments and roles ticked", async () => {
    search = new URLSearchParams("view=new");
    services.uploadDocument.mockResolvedValue(DOC);
    renderLibrary();

    fireEvent.change(await screen.findByLabelText("File"), { target: { files: [PDF] } });
    fireEvent.click(screen.getByLabelText("Only these departments and roles"));
    fireEvent.click(await screen.findByLabelText(FINANCE.name));
    fireEvent.click(screen.getByLabelText("IT technicians"));
    fireEvent.click(screen.getByRole("button", { name: "Add to the library" }));

    await screen.findByText(/to the library\./);
    expect(services.uploadDocument).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "restricted", departmentIds: [FINANCE.id], roles: ["it_technician"] }),
    );
  });

  it("keeps the form and says why when the upload is refused", async () => {
    search = new URLSearchParams("view=new");
    services.uploadDocument.mockRejectedValue(
      new ApiError({ kind: "http", status: 422, code: "file_content_mismatch", message: "This file is named .pdf but is not a PDF." }),
    );
    renderLibrary();

    fireEvent.change(await screen.findByLabelText("File"), { target: { files: [PDF] } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the library" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Not saved: This file is named .pdf but is not a PDF.");
    expect(screen.getByRole("button", { name: "Add to the library" })).toBeTruthy();
  });

  it("saves only the details that changed", async () => {
    const renamed = documentDetail({ title: "VPN guide (2027)", updatedAt: "2026-12-14T10:00:00Z" });
    services.updateDocument.mockImplementation(async () => {
      services.getDocument.mockResolvedValue(renamed);
      return renamed;
    });
    renderLibrary();

    fireEvent.click(await screen.findByRole("button", { name: "Edit details and access" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "VPN guide (2027)" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(services.updateDocument).toHaveBeenCalledWith(DOC.id, { title: "VPN guide (2027)" });
    expect(await screen.findByRole("heading", { level: 2, name: "VPN guide (2027)" })).toBeTruthy();
  });

  it("uploads a new version with a note", async () => {
    const v2 = documentDetail({ currentVersion: { ...DOC.currentVersion, number: 2 }, updatedAt: "2026-12-14T10:00:00Z" });
    services.uploadVersion.mockImplementation(async () => {
      services.getDocument.mockResolvedValue(v2);
      return v2;
    });
    renderLibrary();

    fireEvent.click(await screen.findByRole("button", { name: "Upload a new version" }));
    fireEvent.change(screen.getByLabelText("New file"), { target: { files: [PDF] } });
    fireEvent.change(screen.getByLabelText("What changed (optional)"), { target: { value: "New VPN client" } });
    fireEvent.click(screen.getByRole("button", { name: "Upload version" }));

    expect(await screen.findByText("Version 2 is now the one people get.")).toBeTruthy();
    expect(services.uploadVersion).toHaveBeenCalledWith(DOC.id, PDF, "New VPN client");
  });

  it("archives a document and says what that means", async () => {
    const archived = documentDetail({ status: "archived", updatedAt: "2026-12-14T10:00:00Z" });
    services.setDocumentStatus.mockImplementation(async () => {
      services.getDocument.mockResolvedValue(archived);
      return archived;
    });
    renderLibrary();

    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));

    expect(await screen.findByText("Archived.")).toBeTruthy();
    expect(services.setDocumentStatus).toHaveBeenCalledWith(DOC.id, "archive");
    expect(await screen.findByText(/nobody else can open it/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Restore" })).toBeTruthy();
  });

  it("makes the form unavailable, not empty, when its options fail", async () => {
    search = new URLSearchParams("view=new");
    services.getLibraryOptions.mockRejectedValue(new ApiError({ kind: "http", status: 500, message: "Boom" }));
    renderLibrary();

    expect((await screen.findByRole("alert")).textContent).toContain("this form is unavailable until they load");
  });

  it("says a document is searchable and how many passages it has", async () => {
    renderLibrary();

    const search = await screen.findByRole("region", { name: "Search" });
    expect(search.textContent).toContain("Searchable · 12 passages");
  });

  it("says when a searchable document is found by its words only, and why", async () => {
    services.getDocument.mockResolvedValue(
      documentDetail({
        currentVersion: {
          ...DOC.currentVersion,
          embeddingModel: null,
          embeddingError: "The embedding provider could not be reached.",
        },
      }),
    );
    renderLibrary();

    const search = await screen.findByRole("region", { name: "Search" });
    expect(search.textContent).toContain("Searchable · 12 passages");
    expect(search.textContent).toContain(
      "Found by its words only, not by meaning. The embedding provider could not be reached.",
    );
    expect(within(search).getByRole("button", { name: "Reprocess" })).toBeTruthy();
  });

  it("says nothing about meaning when the document was embedded", async () => {
    renderLibrary();

    const search = await screen.findByRole("region", { name: "Search" });
    expect(search.textContent).not.toContain("words only");
  });

  it("shows why processing failed and lets the administrator try again", async () => {
    const failed = documentDetail({
      currentVersion: {
        ...DOC.currentVersion,
        processingStatus: "failed",
        processingError: "No text could be found in this file. If it is a scan, it needs OCR, which is not available yet.",
        chunkCount: null,
      },
    });
    const queued = documentDetail({
      currentVersion: { ...DOC.currentVersion, processingStatus: "queued", processingError: null, chunkCount: null },
      updatedAt: "2026-12-14T10:00:00Z",
    });
    services.getDocument.mockResolvedValue(failed);
    services.reprocessDocument.mockImplementation(async () => {
      services.getDocument.mockResolvedValue(queued);
      return queued;
    });
    renderLibrary();

    const search = await screen.findByRole("region", { name: "Search" });
    expect(search.textContent).toContain("Not processed");
    expect(search.textContent).toContain("it needs OCR");
    fireEvent.click(within(search).getByRole("button", { name: "Try processing again" }));

    expect(await screen.findByText("Processing again.")).toBeTruthy();
    expect(services.reprocessDocument).toHaveBeenCalledWith(DOC.id);
    expect(await screen.findByText("Waiting to be processed")).toBeTruthy();
  });
});
