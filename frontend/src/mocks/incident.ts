import type { Incident, QueueItem } from "@/types";

/* Sample data for the prototype: workflow E of PROJECT_OVERVIEW.md §8, at the
   fictional CRDG (see ./organization.ts). */

export const QUEUE: QueueItem[] = [
  {
    id: "INC-48213",
    priority: "P2",
    title: "Card reader not found: Store 04, Till 3",
    sla: "Response in 18 min",
    urgent: true,
  },
  {
    id: "INC-48209",
    priority: "P2",
    title: "Card reader not found: Store 11, Till 1",
    sla: "Linked to INC-48213",
  },
  {
    id: "INC-48188",
    priority: "P3",
    title: "Scanner drops Wi-Fi in Kanengo warehouse bay 7",
    sla: "Response in 2 h 10 min",
  },
  {
    id: "INC-48170",
    priority: "P3",
    title: "Price labels print off-centre, Store 12",
    sla: "Waiting on store",
  },
  {
    id: "INC-48151",
    priority: "P4",
    title: "Back-office PC slow at startup, Store 07",
    sla: "Response tomorrow",
  },
];

export const INCIDENTS: Incident[] = [
  {
    id: "INC-48213",
    title: "Card reader not found: Store 04, Till 3",
    priority: "P2 · Trading impact",
    responseDue: "Response due in 18 min",
    opened: "Opened 09:42 by Relay for Chikondi Banda",
    linked: ["INC-48197", "INC-48204", "INC-48209"],
    assignment: "Assigned to you · Store Systems L2",
    investigation: [
      { label: "Gathered 14 signals", done: true },
      { label: "Linked 4 incidents", done: true },
      { label: "Ranked 2 causes", done: true },
      { label: "Waiting for your review", done: false },
    ],
    cause: {
      confidence: 82,
      summary:
        "PIN pad firmware 4.12.0, pushed to all 11 outlets at 22:00 last night, stops the reader being detected on hardware revision B tills. All 4 affected tills are rev B on 4.12.0; rev C tills on the same firmware are fine.",
      citations: ["CHG-3391", "LOG-PinPadSvc", "KB-0520", "VEND-PP-412"],
      alternative: {
        summary: "USB power saving re-enabled by Windows update KB-W-1209",
        confidence: 31,
        whyLessLikely: "Ruled less likely: rev C tills got the same update and work.",
      },
    },
    affected: [
      {
        site: "04 · Old Town",
        ticket: "INC-48213",
        tills: "Till 3",
        firmware: "4.12.0",
        hardware: "Rev B",
        firstReport: "09:40",
      },
      {
        site: "07 · Limbe",
        ticket: "INC-48197",
        tills: "Tills 1, 5",
        firmware: "4.12.0",
        hardware: "Rev B",
        firstReport: "07:52",
      },
      {
        site: "09 · Mzuzu",
        ticket: "INC-48204",
        tills: "Till 2",
        firmware: "4.12.0",
        hardware: "Rev B",
        firstReport: "08:36",
      },
      {
        site: "11 · Zomba",
        ticket: "INC-48209",
        tills: "Till 1",
        firmware: "4.12.0",
        hardware: "Rev B",
        firstReport: "09:05",
      },
    ],
    evidence: [
      {
        type: "Change",
        text: "PIN pad firmware 4.12.0 rolled out to all 11 outlets, 22:00–23:10 last night.",
        ref: "CHG-3391 · POS Platform",
      },
      {
        type: "Log",
        text: "All 4 tills log “device enumeration failed” within 2 min of the 06:00 startup.",
        ref: "LOG-PinPadSvc · 04-T3 · 06:01:14",
      },
      {
        type: "Asset",
        text: "All 4 affected tills are hardware rev B. 26 rev C tills on 4.12.0 show no errors.",
        ref: "CMDB query · 11 outlets",
      },
      {
        type: "Vendor",
        text: "Vendor release notes mention a USB descriptor change in 4.12.0. Case opened 09:58.",
        ref: "VEND-PP-412",
      },
    ],
    actions: [
      {
        id: "a1",
        title: "Roll back the 4 affected PIN pads to 4.11.3",
        detail: "Emergency change needed. About 6 min per till, done remotely.",
        acceptedByDefault: true,
      },
      {
        id: "a2",
        title: "Pause the 4.12.0 rollout for the other 7 outlets",
        detail: "Ask POS Platform (change owner) to hold.",
        acceptedByDefault: false,
      },
      {
        id: "a3",
        title: "Message the 4 store managers",
        detail: "Draft ready: use other tills; fix expected within 2 hours.",
        acceptedByDefault: false,
      },
      {
        id: "a4",
        title: "Flag KB-0520 for update",
        detail: "Add the firmware check before the store-level steps.",
        acceptedByDefault: false,
      },
    ],
    handover: {
      to: "Store Systems L3 · night shift",
      situation:
        "4 tills in 4 outlets can’t detect their card reader since this morning (Stores 04, 07, 09, 11). Each outlet is trading on its other tills. No data loss; open sales were saved.",
      likelyCause:
        "PIN pad firmware 4.12.0 (CHG-3391, pushed 22:00) on hardware rev B. Confidence 82%. Alternative: USB power-saving from a Windows update (31%).",
      alreadyTried:
        "Store staff, guided by Relay: reseated cable, restarted PIN pad, restarted POS app, swapped in spare reader. No change. Remote diagnostic confirms the reader fails USB detection.",
      openQuestions: [
        "Has the vendor confirmed 4.12.0 is unsafe on rev B? Case VEND-PP-412 is open.",
        "7 other outlets got 4.12.0. Any rev B tills there that haven’t reported yet?",
      ],
      contacts:
        "Store 04: Chikondi Banda (store manager) · Change owner: Yamikani Gondwe, POS Platform",
      sentStatus: "Handover added to INC-48213 and the 3 linked tickets.",
    },
  },
];

/** The incident the workspace opens when none is named. */
export const DEFAULT_INCIDENT_ID = "INC-48213";
