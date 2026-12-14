"use client";

import { type FormEvent, useState } from "react";

import { LoadError } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import type { DocumentChanges, KnowledgeDocument, Visibility } from "@/lib/api/knowledge";
import type { Role } from "@/lib/roles";

import { ACCEPTED_FILES, ROLE_AUDIENCE } from "./knowledge-text";
import { useLibraryOptions } from "./use-knowledge";

const FIELD = "min-h-11 w-full rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink";
const LABEL = "text-[15px] font-semibold text-ink";

type Values = {
  title: string;
  summary: string;
  categoryId: string;
  ownerId: string;
  lastReviewedOn: string;
  nextReviewOn: string;
  visibility: Visibility;
  departmentIds: string[];
  roles: Role[];
};

function initialValues(document: KnowledgeDocument | null, defaultOwnerId: string | null): Values {
  return {
    title: document?.title ?? "",
    summary: document?.summary ?? "",
    categoryId: document?.category?.id ?? "",
    ownerId: document?.owner.id ?? defaultOwnerId ?? "",
    lastReviewedOn: document?.lastReviewedOn ?? "",
    nextReviewOn: document?.nextReviewOn ?? "",
    visibility: document?.visibility ?? "everyone",
    departmentIds: document?.departments.map((d) => d.id) ?? [],
    roles: document?.roles ?? [],
  };
}

function sameSet(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value) => b.includes(value));
}

/** What changed against the document as loaded. */
export function diff(document: KnowledgeDocument, values: Values): DocumentChanges {
  const before = initialValues(document, null);
  const changes: DocumentChanges = {};
  if (values.title.trim() !== before.title) changes.title = values.title.trim();
  if (values.summary.trim() !== before.summary) changes.summary = values.summary.trim() || null;
  if (values.categoryId !== before.categoryId) changes.categoryId = values.categoryId || null;
  if (values.ownerId !== before.ownerId && values.ownerId) changes.ownerId = values.ownerId;
  if (values.lastReviewedOn !== before.lastReviewedOn) changes.lastReviewedOn = values.lastReviewedOn || null;
  if (values.nextReviewOn !== before.nextReviewOn) changes.nextReviewOn = values.nextReviewOn || null;
  if (values.visibility !== before.visibility) changes.visibility = values.visibility;
  if (!sameSet(values.departmentIds, before.departmentIds)) changes.departmentIds = values.departmentIds;
  if (!sameSet(values.roles, before.roles)) changes.roles = values.roles;
  return changes;
}

/**
 * The document's details and who may read it. Adding (`document` null) also
 * takes the file. Editing sends only what changed. Key it by the document's
 * `updatedAt`, so it starts again from the server's state after a save.
 */
export function DocumentForm({
  document,
  defaultOwnerId,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  document: KnowledgeDocument | null;
  defaultOwnerId: string | null;
  submitLabel: string;
  pending: boolean;
  error: Error | null;
  onSubmit: (payload: { changes: DocumentChanges; file: File | null; note: string }) => void;
  onCancel: () => void;
}) {
  const options = useLibraryOptions();
  const [values, setValues] = useState<Values>(() => initialValues(document, defaultOwnerId));
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const adding = document === null;

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function toggle<T extends string>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (adding && !file) return setProblem("Choose the file to upload.");
    if (!adding && !values.title.trim()) return setProblem("A document needs a title.");
    if (values.lastReviewedOn && values.nextReviewOn && values.nextReviewOn < values.lastReviewedOn) {
      return setProblem("The next review can’t be before the last one.");
    }
    setProblem(null);
    const changes: DocumentChanges = adding
      ? {
          ...(values.title.trim() ? { title: values.title.trim() } : {}),
          ...(values.summary.trim() ? { summary: values.summary.trim() } : {}),
          ...(values.categoryId ? { categoryId: values.categoryId } : {}),
          ...(values.ownerId ? { ownerId: values.ownerId } : {}),
          ...(values.lastReviewedOn ? { lastReviewedOn: values.lastReviewedOn } : {}),
          ...(values.nextReviewOn ? { nextReviewOn: values.nextReviewOn } : {}),
          visibility: values.visibility,
          departmentIds: values.visibility === "restricted" ? values.departmentIds : [],
          roles: values.visibility === "restricted" ? values.roles : [],
        }
      : diff(document, values);
    onSubmit({ changes, file, note });
  }

  if (options.isError) {
    return (
      <LoadError onRetry={() => void options.refetch()} retrying={options.isFetching}>
        Categories, departments and owners could not be loaded, so this form is unavailable until they load.
      </LoadError>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      {adding && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="document-file" className={LABEL}>
            File
          </label>
          <input
            id="document-file"
            type="file"
            accept={ACCEPTED_FILES}
            aria-describedby="document-file-hint"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-[15px] text-ink file:mr-3 file:rounded-[10px] file:border file:border-line-button file:bg-surface file:px-3 file:py-2"
          />
          <span id="document-file-hint" className="text-sm text-muted-foreground">
            PDF, Word (.docx), text or Markdown, up to 25 MB.
          </span>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={LABEL}>Title</span>
          <input
            className={FIELD}
            value={values.title}
            maxLength={200}
            placeholder={adding ? "Taken from the file name if left empty" : undefined}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={LABEL}>Summary</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={values.summary}
            placeholder="What it covers, in a sentence"
            onChange={(e) => set("summary", e.target.value)}
            className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Category</span>
          <select className={FIELD} value={values.categoryId} disabled={!options.data} onChange={(e) => set("categoryId", e.target.value)}>
            <option value="">Not set</option>
            {options.data?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Owner</span>
          <select className={FIELD} value={values.ownerId} disabled={!options.data} onChange={(e) => set("ownerId", e.target.value)}>
            {options.data?.owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Last reviewed</span>
          <input type="date" className={FIELD} value={values.lastReviewedOn} onChange={(e) => set("lastReviewedOn", e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Next review</span>
          <input type="date" className={FIELD} value={values.nextReviewOn} onChange={(e) => set("nextReviewOn", e.target.value)} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={LABEL}>Who can read it</legend>
        <label className="flex items-center gap-2 text-[15px] text-ink">
          <input type="radio" name="visibility" checked={values.visibility === "everyone"} onChange={() => set("visibility", "everyone")} />
          Everyone who uses IT Support Copilot
        </label>
        <label className="flex items-center gap-2 text-[15px] text-ink">
          <input type="radio" name="visibility" checked={values.visibility === "restricted"} onChange={() => set("visibility", "restricted")} />
          Only these departments and roles
        </label>
        {values.visibility === "restricted" && (
          <div className="ml-6 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-ink-3">Departments</span>
              {options.data?.departments.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-[15px] text-ink">
                  <input
                    type="checkbox"
                    checked={values.departmentIds.includes(d.id)}
                    onChange={() => set("departmentIds", toggle(values.departmentIds, d.id))}
                  />
                  {d.name}
                </label>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-ink-3">Roles</span>
              {options.data?.roles.map((r) => (
                <label key={r} className="flex items-center gap-2 text-[15px] text-ink">
                  <input type="checkbox" checked={values.roles.includes(r)} onChange={() => set("roles", toggle(values.roles, r))} />
                  {ROLE_AUDIENCE[r]}
                </label>
              ))}
            </div>
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Nothing ticked means only IT administrators can read it. Departments appear once someone from them has
              signed in.
            </p>
          </div>
        )}
      </fieldset>

      {adding && (
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Note (optional)</span>
          <input className={FIELD} value={note} maxLength={500} placeholder="e.g. Imported from the IT share" onChange={(e) => setNote(e.target.value)} />
        </label>
      )}

      {(problem || error) && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {problem ?? `Not saved: ${error?.message}`}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button type="submit" size="touch" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="ghostLink" className="text-base" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

