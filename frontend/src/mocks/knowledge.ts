import type { KnowledgeSource, KnowledgeSummary } from "@/types";

/*
 * Sample data for the prototype, at the fictional CRDG (see ./organization.ts).
 * The source kinds (SharePoint, ITSM export, vendor portal...) describe CRDG's
 * imagined environment. No connector to any of them exists.
 */

export const INGESTION_STAGES = [
  "Fetch",
  "Read and parse",
  "Split into passages",
  "Embed and index",
  "Quality and privacy checks",
];

export const KNOWLEDGE_SOURCES: KnowledgeSource[] = [
  {
    id: "kb",
    name: "IT knowledge base",
    kind: "SharePoint site",
    path: "it.crdg/kb",
    items: "412 articles",
    audience: "All staff",
    status: "Healthy",
    tone: "ok",
    synced: "Synced 08:00",
    schedule: "Every 2 hours",
    owner: "Service Desk",
    cited: "242 times",
    stages: ["done", "done", "done", "done", "done"],
    stageNotes: ["412", "412", "3,906 chunks", "Done", "Passed"],
    issues: [],
  },
  {
    id: "tix",
    name: "Resolved tickets, last 24 months",
    kind: "ITSM export",
    path: "itsm/resolved",
    items: "9,860 tickets",
    audience: "IT team only",
    status: "Healthy",
    tone: "ok",
    synced: "Synced 07:30",
    schedule: "Nightly",
    owner: "Service Desk",
    cited: "146 times (IT)",
    stages: ["done", "done", "done", "done", "done"],
    stageNotes: ["9,860", "9,860", "22,340 chunks", "Done", "Personal data removed"],
    issues: [],
  },
  {
    id: "run",
    name: "Store Systems runbooks",
    kind: "PDF folder",
    path: "shares/storesys/runbooks",
    items: "96 documents",
    audience: "Store managers and IT",
    status: "2 failed",
    tone: "warn",
    synced: "Synced 06:00",
    schedule: "Nightly",
    owner: "Store Systems",
    cited: "69 times",
    stages: ["done", "warn", "done", "done", "done"],
    stageNotes: ["96", "94 of 96", "1,120 chunks", "Done", "Passed"],
    issues: [
      {
        doc: "POS-Till-Rebuild-v3.pdf",
        why: "Scanned pages with no text layer. Relay can’t read it yet.",
        fix: "Retry with OCR",
      },
      {
        doc: "PINpad-Swap-Procedure.pdf",
        why: "Password protected. Ask the owner for an open copy.",
        fix: "Request a copy",
      },
    ],
  },
  {
    id: "ven",
    name: "PIN pad vendor manuals",
    kind: "Vendor portal",
    path: "vendor/pinpad",
    items: "34 documents",
    audience: "IT team only",
    status: "Out of date",
    tone: "warn",
    synced: "Synced yesterday",
    schedule: "Weekly",
    owner: "POS Platform",
    cited: "11 times",
    stages: ["done", "done", "done", "done", "warn"],
    stageNotes: ["34", "34", "402 chunks", "Done", "1 stale"],
    issues: [
      {
        doc: "Firmware-Guide-4.11.pdf",
        why: "Covers firmware 4.11. Outlets now run 4.12.0, and 9 conversations this week hit this gap.",
        fix: "Fetch 4.12 guide",
      },
    ],
  },
  {
    id: "pol",
    name: "Identity and security policies",
    kind: "Policy library",
    path: "policy/security",
    items: "58 policies",
    audience: "All staff",
    status: "Healthy",
    tone: "ok",
    synced: "Synced 06:00",
    schedule: "Daily",
    owner: "Information Security",
    cited: "91 times",
    stages: ["done", "done", "done", "done", "done"],
    stageNotes: ["58", "58", "611 chunks", "Done", "Passed"],
    issues: [],
  },
  {
    id: "cat",
    name: "Software catalogue",
    kind: "Catalogue API",
    path: "catalogue/v2",
    items: "212 apps",
    audience: "All staff",
    status: "Syncing 64%",
    tone: "info",
    synced: "Started 09:52",
    schedule: "Hourly",
    owner: "Workplace Apps",
    cited: "40 times",
    stages: ["done", "done", "active", "todo", "todo"],
    stageNotes: ["212", "212", "136 of 212", "Waiting", "Waiting"],
    issues: [],
  },
];

export const KNOWLEDGE_SUMMARY: KnowledgeSummary = {
  connected: KNOWLEDGE_SOURCES.length,
  // 412 + 9,860 + 96 + 34 + 58 + 212
  itemsIndexed: "10,672",
  needAttention: KNOWLEDGE_SOURCES.filter((source) => source.issues.length > 0).length,
  lastFullSync: "06:00",
};

/** The source the page opens with. */
export const DEFAULT_SOURCE_ID = "run";
