import { api } from "@/lib/api";
import * as knowledge from "@/lib/api/knowledge";

/* The knowledge library, from the backend (roadmap step 3). */

export const listDocuments = (status?: knowledge.DocumentStatus) => knowledge.listDocuments(api, status);
export const getDocument = (id: string) => knowledge.getDocument(api, id);
export const uploadDocument = (document: knowledge.NewDocument) => knowledge.uploadDocument(api, document);
export const updateDocument = (id: string, changes: knowledge.DocumentChanges) =>
  knowledge.updateDocument(api, id, changes);
export const uploadVersion = (id: string, file: File, note?: string) => knowledge.uploadVersion(api, id, file, note);
export const setDocumentStatus = (id: string, action: "archive" | "restore") =>
  knowledge.setDocumentStatus(api, id, action);
export const reprocessDocument = (id: string) => knowledge.reprocessDocument(api, id);
export const getLibraryOptions = () => knowledge.getLibraryOptions(api);
