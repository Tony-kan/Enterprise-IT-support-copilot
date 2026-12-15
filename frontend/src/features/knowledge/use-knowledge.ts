"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { DocumentChanges, DocumentStatus, KnowledgeDocumentDetail, NewDocument } from "@/lib/api/knowledge";
import {
  getDocument,
  getLibraryOptions,
  listDocuments,
  reprocessDocument,
  setDocumentStatus,
  updateDocument,
  uploadDocument,
  uploadVersion,
} from "@/services/knowledge";

/** Every library query sits under this key, so one invalidation refreshes them all. */
export const KNOWLEDGE_KEY = ["knowledge"] as const;

/** While processing is under way, check again every few seconds. */
const PROCESSING_POLL_MS = 3000;

function inProgress(status: string) {
  return status === "queued" || status === "processing";
}

export function useDocuments(status: DocumentStatus) {
  return useQuery({
    queryKey: [...KNOWLEDGE_KEY, "documents", status],
    queryFn: () => listDocuments(status),
    refetchInterval: (query) =>
      query.state.data?.items.some((d) => inProgress(d.currentVersion.processingStatus)) ? PROCESSING_POLL_MS : false,
  });
}

export function useDocument(id: string | null) {
  return useQuery({
    queryKey: [...KNOWLEDGE_KEY, "document", id],
    queryFn: () => getDocument(id as string),
    enabled: id !== null,
    refetchInterval: (query) =>
      query.state.data && inProgress(query.state.data.currentVersion.processingStatus) ? PROCESSING_POLL_MS : false,
  });
}

export function useLibraryOptions() {
  return useQuery({ queryKey: [...KNOWLEDGE_KEY, "options"], queryFn: getLibraryOptions, staleTime: 5 * 60_000 });
}

/** Writes refresh every library query when they settle, failed or not. */
function useLibraryWrite<Input>(write: (input: Input) => Promise<KnowledgeDocumentDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY }),
  });
}

export const useUploadDocument = () => useLibraryWrite((document: NewDocument) => uploadDocument(document));
export const useUpdateDocument = (id: string) => useLibraryWrite((changes: DocumentChanges) => updateDocument(id, changes));
export const useUploadVersion = (id: string) =>
  useLibraryWrite(({ file, note }: { file: File; note?: string }) => uploadVersion(id, file, note));
export const useReprocessDocument = (id: string) => useLibraryWrite(() => reprocessDocument(id));
export const useSetDocumentStatus = (id: string) =>
  useLibraryWrite((action: "archive" | "restore") => setDocumentStatus(id, action));
