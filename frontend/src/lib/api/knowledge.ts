import { z } from "zod";

import { ROLES, type Role } from "@/lib/roles";

import type { ApiClient } from "./client";

/* Knowledge library API (docs/api/README.md). Responses are validated and turned into camelCase. */

const named = z.object({ id: z.uuid(), name: z.string() });
export type Named = z.infer<typeof named>;

const timestamp = z.iso.datetime({ offset: true });
const day = z.iso.date();
// Unknown roles from a newer backend are dropped, never shown as granting access.
const roles = z.array(z.string()).transform((values) => values.filter((v): v is Role => (ROLES as readonly string[]).includes(v)));

const versionSchema = z
  .object({
    number: z.number().int(),
    filename: z.string(),
    content_type: z.string(),
    size_bytes: z.number().int(),
    sha256: z.string(),
    note: z.string().nullable(),
    uploaded_by: named,
    uploaded_at: timestamp,
    processing_status: z.enum(["queued", "processing", "ready", "failed"]),
    processing_error: z.string().nullable(),
    processed_at: timestamp.nullable(),
    chunk_count: z.number().int().nullable(),
    // Null when the passages have no vectors: found by keyword only, and why.
    embedding_model: z.string().nullable(),
    embedding_error: z.string().nullable(),
  })
  .transform((v) => ({
    number: v.number,
    filename: v.filename,
    contentType: v.content_type,
    sizeBytes: v.size_bytes,
    sha256: v.sha256,
    note: v.note,
    uploadedBy: v.uploaded_by,
    uploadedAt: v.uploaded_at,
    processingStatus: v.processing_status,
    processingError: v.processing_error,
    processedAt: v.processed_at,
    chunkCount: v.chunk_count,
    embeddingModel: v.embedding_model,
    embeddingError: v.embedding_error,
  }));
export type DocumentVersion = z.infer<typeof versionSchema>;

const documentFields = {
  id: z.uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  category: named.nullable(),
  owner: named,
  visibility: z.enum(["everyone", "restricted"]),
  departments: z.array(named),
  roles,
  status: z.enum(["active", "archived"]),
  last_reviewed_on: day.nullable(),
  next_review_on: day.nullable(),
  review_due: z.boolean(),
  current_version: versionSchema,
  created_at: timestamp,
  updated_at: timestamp,
};

type DocumentInput = z.infer<z.ZodObject<typeof documentFields>>;

function documentOf(raw: DocumentInput) {
  return {
    id: raw.id,
    title: raw.title,
    summary: raw.summary,
    category: raw.category,
    owner: raw.owner,
    visibility: raw.visibility,
    departments: raw.departments,
    roles: raw.roles,
    status: raw.status,
    lastReviewedOn: raw.last_reviewed_on,
    nextReviewOn: raw.next_review_on,
    reviewDue: raw.review_due,
    currentVersion: raw.current_version,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

export const documentSchema = z.object(documentFields).transform(documentOf);
export type KnowledgeDocument = z.infer<typeof documentSchema>;

export const documentDetailSchema = z
  .object({ ...documentFields, versions: z.array(versionSchema) })
  .transform((raw) => ({ ...documentOf(raw), versions: raw.versions }));
export type KnowledgeDocumentDetail = z.infer<typeof documentDetailSchema>;

export const documentListSchema = z.object({ items: z.array(documentSchema) });

export const libraryOptionsSchema = z.object({
  categories: z.array(named),
  departments: z.array(named),
  owners: z.array(named),
  roles,
});
export type LibraryOptions = z.infer<typeof libraryOptionsSchema>;

export type Visibility = "everyone" | "restricted";
export type DocumentStatus = "active" | "archived";

/** Metadata and audience. On update, send only what changes. */
export type DocumentChanges = Partial<{
  title: string;
  summary: string | null;
  categoryId: string | null;
  ownerId: string;
  visibility: Visibility;
  departmentIds: string[];
  roles: Role[];
  lastReviewedOn: string | null;
  nextReviewOn: string | null;
}>;

export type NewDocument = DocumentChanges & { file: File; note?: string };

const FIELD_NAMES: Record<keyof DocumentChanges, string> = {
  title: "title",
  summary: "summary",
  categoryId: "category_id",
  ownerId: "owner_id",
  visibility: "visibility",
  departmentIds: "department_ids",
  roles: "roles",
  lastReviewedOn: "last_reviewed_on",
  nextReviewOn: "next_review_on",
};

function changesBody(changes: DocumentChanges): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    body[FIELD_NAMES[key as keyof DocumentChanges]] = value;
  }
  return body;
}

export function listDocuments(client: ApiClient, status: DocumentStatus = "active") {
  return client.request(`/knowledge/documents?status=${status}`, documentListSchema);
}

export function getDocument(client: ApiClient, id: string) {
  return client.request(`/knowledge/documents/${encodeURIComponent(id)}`, documentDetailSchema);
}

/** Multipart: the browser sets the content type with its boundary. */
export function uploadDocument(client: ApiClient, document: NewDocument) {
  const form = new FormData();
  form.set("file", document.file);
  if (document.note) form.set("note", document.note);
  for (const [key, value] of Object.entries(changesBody(document))) {
    if (value === null || value === undefined || key === "file") continue;
    if (Array.isArray(value)) value.forEach((item) => form.append(key, String(item)));
    else form.set(key, String(value));
  }
  return client.request("/knowledge/documents", documentDetailSchema, { method: "POST", body: form });
}

export function updateDocument(client: ApiClient, id: string, changes: DocumentChanges) {
  return client.request(`/knowledge/documents/${encodeURIComponent(id)}`, documentDetailSchema, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changesBody(changes)),
  });
}

export function uploadVersion(client: ApiClient, id: string, file: File, note?: string) {
  const form = new FormData();
  form.set("file", file);
  if (note) form.set("note", note);
  return client.request(`/knowledge/documents/${encodeURIComponent(id)}/versions`, documentDetailSchema, {
    method: "POST",
    body: form,
  });
}

export function setDocumentStatus(client: ApiClient, id: string, action: "archive" | "restore") {
  return client.request(`/knowledge/documents/${encodeURIComponent(id)}/${action}`, documentDetailSchema, {
    method: "POST",
  });
}

/** Process the current version again, e.g. after a failure. */
export function reprocessDocument(client: ApiClient, id: string) {
  return client.request(`/knowledge/documents/${encodeURIComponent(id)}/reprocess`, documentDetailSchema, {
    method: "POST",
  });
}

export function getLibraryOptions(client: ApiClient) {
  return client.request("/knowledge/options", libraryOptionsSchema);
}

/** Where the browser downloads a file (through this app's server, with the session). */
export function fileHref(id: string, version?: number): string {
  const base = `/api/v1/knowledge/documents/${encodeURIComponent(id)}/file`;
  return version === undefined ? base : `${base}?version=${version}`;
}
