import type { KnowledgeDocumentDetail, LibraryOptions } from "@/lib/api/knowledge";

/* Library documents as the API client returns them (after parsing), for tests. Invented data. */

export const THOKO = { id: "e1116f48-4358-4f30-99ad-0b00c8109c69", name: "Thoko Mwale" };
export const FINANCE = { id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", name: "Finance and Accounting" };
export const REMOTE_ACCESS = { id: "3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f", name: "Remote access" };

export const OPTIONS: LibraryOptions = {
  categories: [REMOTE_ACCESS],
  departments: [FINANCE],
  owners: [THOKO],
  roles: ["employee", "it_technician", "it_administrator", "org_administrator"],
};

const VERSION_1 = {
  number: 1,
  filename: "VPN guide.pdf",
  contentType: "application/pdf",
  sizeBytes: 320_000,
  sha256: "a".repeat(64),
  note: null,
  uploadedBy: THOKO,
  uploadedAt: "2026-12-01T09:00:00Z",
  processingStatus: "ready" as const,
  processingError: null,
  processedAt: "2026-12-01T09:00:05Z",
  chunkCount: 12,
  embeddingModel: "gemini-embedding-2",
  embeddingError: null,
};

export function documentDetail(overrides: Partial<KnowledgeDocumentDetail> = {}): KnowledgeDocumentDetail {
  return {
    id: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
    title: "VPN connection guide",
    summary: "How to install and connect the corporate VPN.",
    category: REMOTE_ACCESS,
    owner: THOKO,
    visibility: "everyone",
    departments: [],
    roles: [],
    status: "active",
    lastReviewedOn: "2026-11-01",
    nextReviewOn: "2027-05-01",
    reviewDue: false,
    currentVersion: VERSION_1,
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-01T09:00:00Z",
    versions: [VERSION_1],
    ...overrides,
  };
}
