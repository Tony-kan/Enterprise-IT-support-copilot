"use client";

import { type FormEvent, type Ref, useState } from "react";

import { Pill } from "@/components/common/pill";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button, buttonVariants } from "@/components/ui/button";
import { type KnowledgeDocumentDetail, fileHref } from "@/lib/api/knowledge";

import { DocumentForm } from "./document-form";
import { ACCEPTED_FILES, audienceSummary, dayLabel, fileSize, processingLabel } from "./knowledge-text";
import { useReprocessDocument, useSetDocumentStatus, useUpdateDocument, useUploadVersion } from "./use-knowledge";

type Editing = "none" | "details" | "version";

/**
 * One document for its administrator: what it is, who may read it, whether it
 * is due a review, its versions, and what can be done with it. Confirmations
 * are kept here, above the forms, which remount after every save.
 */
export function DocumentDetail({
  document,
  headingRef,
}: {
  document: KnowledgeDocumentDetail;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const [editing, setEditing] = useState<Editing>("none");
  const [notice, setNotice] = useState<string | null>(null);
  const update = useUpdateDocument(document.id);
  const status = useSetDocumentStatus(document.id);
  const reprocess = useReprocessDocument(document.id);
  const archived = document.status === "archived";
  const current = document.currentVersion;
  const processing = processingLabel(current.processingStatus, current.chunkCount);

  function done(message: string) {
    setEditing("none");
    setNotice(message);
  }

  return (
    <article aria-labelledby="document-title" className="flex max-w-[680px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          {document.category?.name ?? "No category"}
          {archived ? <Pill tone="neutral">Archived</Pill> : <Pill tone="ok">Active</Pill>}
          {document.reviewDue && !archived && <Pill tone="warn">Review due</Pill>}
        </p>
        <h2 id="document-title" ref={headingRef} tabIndex={-1} className="text-[28px] leading-tight font-bold text-ink outline-none">
          {document.title}
        </h2>
        {document.summary && <p className="text-[17px] text-ink-2">{document.summary}</p>}
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-ok-soft px-4 py-2 text-[15px] text-ok-ink">
          {notice}
        </p>
      )}
      {archived && (
        <p className="rounded-xl bg-sidebar px-4 py-3 text-[15px] text-ink-3">
          Archived: kept for the record, but nobody else can open it and Copilot won’t answer from it.
        </p>
      )}
      {document.reviewDue && !archived && (
        <p className="rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">
          The next review was due on {dayLabel(document.nextReviewOn)}. Answers from it will warn that it may be out of
          date until someone reviews it.
        </p>
      )}

      <section
        aria-labelledby="processing-heading"
        className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="processing-heading" className="text-[15px] font-semibold text-ink">
            Search
          </h3>
          <Pill tone={processing.tone}>{processing.text}</Pill>
        </div>
        {current.processingStatus === "failed" && current.processingError && (
          <p className="text-[15px] text-danger-ink">{current.processingError}</p>
        )}
        {current.processingStatus === "ready" && !current.embeddingModel && (
          <p className="text-[15px] text-warn-ink">
            Found by its words only, not by meaning.{current.embeddingError ? ` ${current.embeddingError}` : ""}
          </p>
        )}
        {(current.processingStatus === "queued" || current.processingStatus === "processing") && (
          <p className="text-sm text-muted-foreground">This updates by itself. It usually takes a few seconds.</p>
        )}
        {current.processingStatus !== "processing" && !archived && (
          <div>
            <Button
              variant="ghostLink"
              className="text-[15px]"
              disabled={reprocess.isPending}
              onClick={() =>
                reprocess.mutateAsync().then(
                  () => setNotice("Processing again."),
                  () => undefined,
                )
              }
            >
              {current.processingStatus === "failed" ? "Try processing again" : "Reprocess"}
            </Button>
          </div>
        )}
        {reprocess.isError && (
          <p role="alert" className="text-sm font-semibold text-danger-ink">
            Not started: {reprocess.error.message}
          </p>
        )}
      </section>

      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 rounded-xl bg-surface-2 px-4 py-3 text-[15px]">
        <dt className="text-muted-foreground">Who can read it</dt>
        <dd className="text-ink">{audienceSummary(document)}</dd>
        <dt className="text-muted-foreground">Owner</dt>
        <dd className="text-ink">{document.owner.name}</dd>
        <dt className="text-muted-foreground">Last reviewed</dt>
        <dd className="text-ink">{dayLabel(document.lastReviewedOn) ?? "Not recorded"}</dd>
        <dt className="text-muted-foreground">Next review</dt>
        <dd className="text-ink">{dayLabel(document.nextReviewOn) ?? "Not set"}</dd>
      </dl>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href={fileHref(document.id)} className={buttonVariants({ variant: "secondaryOutline", size: "touch" })}>
          Download {document.currentVersion.filename}
        </a>
        <span className="text-sm text-muted-foreground">
          v{document.currentVersion.number} · {fileSize(document.currentVersion.sizeBytes)}
        </span>
      </div>

      {editing === "none" ? (
        <div className="flex flex-wrap gap-2">
          {!archived && (
            <>
              <Button variant="secondaryOutline" size="touch" onClick={() => { setNotice(null); setEditing("details"); }}>
                Edit details and access
              </Button>
              <Button variant="secondaryOutline" size="touch" onClick={() => { setNotice(null); setEditing("version"); }}>
                Upload a new version
              </Button>
            </>
          )}
          <Button
            variant="ghostLink"
            className="text-base"
            disabled={status.isPending}
            onClick={() =>
              status
                .mutateAsync(archived ? "restore" : "archive")
                .then(() => done(archived ? "Restored. People in its audience can open it again." : "Archived."), () => undefined)
            }
          >
            {archived ? "Restore" : "Archive"}
          </Button>
        </div>
      ) : editing === "details" ? (
        <DocumentForm
          key={document.updatedAt}
          document={document}
          defaultOwnerId={null}
          submitLabel="Save changes"
          pending={update.isPending}
          error={update.error}
          onCancel={() => setEditing("none")}
          onSubmit={({ changes }) => {
            if (Object.keys(changes).length === 0) return done("Nothing to change.");
            update.mutateAsync(changes).then(() => done("Saved."), () => undefined);
          }}
        />
      ) : (
        <VersionForm documentId={document.id} onCancel={() => setEditing("none")} onDone={done} />
      )}
      {status.isError && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          Not changed: {status.error.message}
        </p>
      )}

      <section aria-labelledby="versions-heading" className="flex flex-col gap-1">
        <h3 id="versions-heading" className="text-lg font-bold text-ink">
          Versions
        </h3>
        <ol className={DIVIDER_LIST}>
          {document.versions.map((version) => (
            <li key={version.number} className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="flex flex-col gap-0.5">
                <span className="text-[15px] text-ink">
                  v{version.number} · {version.filename} · {fileSize(version.sizeBytes)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {version.uploadedBy.name}, {dayLabel(version.uploadedAt.slice(0, 10))}
                  {version.note ? ` · ${version.note}` : ""} ·{" "}
                  {processingLabel(version.processingStatus, version.chunkCount).text}
                </span>
              </span>
              <a href={fileHref(document.id, version.number)} className="text-sm text-terra-text underline underline-offset-[3px]">
                Download v{version.number}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}

function VersionForm({ documentId, onCancel, onDone }: { documentId: string; onCancel: () => void; onDone: (message: string) => void }) {
  const upload = useUploadVersion(documentId);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setProblem("Choose the file to upload.");
    setProblem(null);
    upload.mutateAsync({ file, note: note.trim() || undefined }).then(
      (detail) => onDone(`Version ${detail.currentVersion.number} is now the one people get.`),
      () => undefined,
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold text-ink">New file</span>
        <input type="file" accept={ACCEPTED_FILES} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[15px] text-ink" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold text-ink">What changed (optional)</span>
        <input
          className="min-h-11 rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink"
          value={note}
          maxLength={500}
          placeholder="e.g. Steps for the new VPN client"
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {(problem || upload.isError) && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          {problem ?? `Not uploaded: ${upload.error?.message}`}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button type="submit" size="touch" disabled={upload.isPending}>
          {upload.isPending ? "Uploading…" : "Upload version"}
        </Button>
        <Button type="button" variant="ghostLink" className="text-base" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
