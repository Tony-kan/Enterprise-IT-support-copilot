"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type Ref, useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Panes } from "@/components/common/panes";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/identity/use-current-user";
import { ApiError } from "@/lib/api";
import type { DocumentStatus } from "@/lib/api/knowledge";

import { DocumentDetail } from "./document-detail";
import { DocumentForm } from "./document-form";
import { DocumentList } from "./document-list";
import { useDocument, useDocuments, useUploadDocument } from "./use-knowledge";

/**
 * The knowledge library, for IT administrators: the documents Copilot may
 * answer from and who may read each one. The filter, the selected document
 * and the add form live in the URL (?status=…&document=…&view=new).
 */
export function KnowledgePage() {
  const router = useRouter();
  const params = useSearchParams();
  const status: DocumentStatus = params.get("status") === "archived" ? "archived" : "active";
  const adding = params.get("view") === "new";
  const documents = useDocuments(status);
  const me = useCurrentUser();
  const upload = useUploadDocument();
  const [notice, setNotice] = useState<string | null>(null);
  const detailRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const selected = params.get("document") ?? documents.data?.items[0]?.id ?? null;

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    detailRef.current?.focus();
  }, [selected]);

  function navigate(next: { status?: DocumentStatus; document?: string | null; adding?: boolean }) {
    const search = new URLSearchParams();
    const nextStatus = next.status ?? status;
    if (nextStatus === "archived") search.set("status", "archived");
    const document = next.document === undefined ? params.get("document") : next.document;
    if (document) search.set("document", document);
    if (next.adding) search.set("view", "new");
    const query = search.toString();
    router.replace(query ? `/knowledge?${query}` : "/knowledge", { scroll: false });
  }

  return (
    <Panes
      list={
        <>
          <PageHeader
            title="Knowledge library"
            subtitle="The documents Copilot may answer from, and who may read each one."
            actions={
              <Button variant="secondaryOutline" size="touch" onClick={() => { setNotice(null); navigate({ adding: true }); }}>
                Add a document
              </Button>
            }
          />
          <Segmented
            label="Which documents"
            size="compact"
            options={[
              { value: "active" as const, label: "In use" },
              { value: "archived" as const, label: "Archived" },
            ]}
            value={status}
            onChange={(value) => { setNotice(null); navigate({ status: value, document: null }); }}
          />
          {documents.isPending ? (
            <LoadingBlock label="Loading the library" />
          ) : documents.isError ? (
            <LoadError onRetry={() => void documents.refetch()} retrying={documents.isFetching}>
              The library could not be loaded.
            </LoadError>
          ) : (
            <DocumentList
              documents={documents.data.items}
              selectedId={adding ? null : selected}
              empty={status === "active" ? "No documents yet. Add the first one." : "Nothing archived."}
              onSelect={(id) => {
                moveFocus.current = true;
                setNotice(null);
                navigate({ document: id });
              }}
            />
          )}
        </>
      }
      detail={
        <div className="flex flex-col gap-3">
          {notice && (
            <p role="status" className="rounded-xl bg-ok-soft px-4 py-2 text-[15px] text-ok-ink">
              {notice}
            </p>
          )}
          {adding ? (
            <section aria-labelledby="add-heading" className="flex max-w-[680px] flex-col gap-4">
              <h2 id="add-heading" className="text-[28px] leading-tight font-bold text-ink">
                Add a document
              </h2>
              <DocumentForm
                document={null}
                defaultOwnerId={me.data?.id ?? null}
                submitLabel="Add to the library"
                pending={upload.isPending}
                error={upload.error}
                onCancel={() => navigate({ adding: false })}
                onSubmit={({ changes, file, note }) => {
                  if (!file) return;
                  upload.mutateAsync({ ...changes, file, note: note.trim() || undefined }).then(
                    (document) => {
                      setNotice(`Added “${document.title}” to the library.`);
                      navigate({ status: "active", document: document.id, adding: false });
                    },
                    () => undefined,
                  );
                }}
              />
            </section>
          ) : selected ? (
            <DocumentPanel id={selected} headingRef={detailRef} />
          ) : documents.isSuccess ? (
            <p className="text-base text-muted-foreground">Choose a document to see it here.</p>
          ) : null}
        </div>
      }
    />
  );
}

function DocumentPanel({ id, headingRef }: { id: string; headingRef: Ref<HTMLHeadingElement> }) {
  const document = useDocument(id);
  if (document.isPending) return <LoadingBlock label="Loading the document" />;
  if (document.isError) {
    if (document.error instanceof ApiError && document.error.status === 404) {
      return <p className="text-base text-muted-foreground">There is no such document.</p>;
    }
    return (
      <LoadError onRetry={() => void document.refetch()} retrying={document.isFetching}>
        The document could not be loaded.
      </LoadError>
    );
  }
  return <DocumentDetail key={document.data.id} document={document.data} headingRef={headingRef} />;
}
