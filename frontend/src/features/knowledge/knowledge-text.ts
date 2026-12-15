import type { KnowledgeDocument } from "@/lib/api/knowledge";
import type { Role } from "@/lib/roles";

/* How library documents read on screen. Pure functions. */

export const ROLE_AUDIENCE: Record<Role, string> = {
  employee: "Employees",
  it_technician: "IT technicians",
  it_administrator: "IT administrators",
  org_administrator: "Organization administrators",
};

/** Who may read a document, in words: "Everyone", or the departments and roles listed. */
export function audienceSummary(document: Pick<KnowledgeDocument, "visibility" | "departments" | "roles">): string {
  if (document.visibility === "everyone") return "Everyone";
  const parts = [...document.departments.map((d) => d.name), ...document.roles.map((r) => ROLE_AUDIENCE[r])];
  return parts.length ? parts.join(", ") : "IT administrators only";
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "30 Jun 2027" from "2027-06-30". */
export function dayLabel(isoDate: string | null): string | null {
  if (!isoDate) return null;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

/** The file types the backend accepts (backend/app/modules/knowledge/files.py). */
export const ACCEPTED_FILES = ".pdf,.docx,.txt,.md";

export type ProcessingStatus = "queued" | "processing" | "ready" | "failed";

/** How a version's processing for search reads, and its tone. */
export function processingLabel(status: ProcessingStatus, chunkCount: number | null): { text: string; tone: "ok" | "warn" | "info" | "danger" } {
  switch (status) {
    case "queued":
      return { text: "Waiting to be processed", tone: "info" };
    case "processing":
      return { text: "Processing…", tone: "info" };
    case "ready":
      return { text: `Searchable · ${chunkCount ?? 0} ${chunkCount === 1 ? "passage" : "passages"}`, tone: "ok" };
    case "failed":
      return { text: "Not processed", tone: "danger" };
  }
}
