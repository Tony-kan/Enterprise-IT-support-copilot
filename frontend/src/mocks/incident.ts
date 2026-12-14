import type { Incident, QueueItem } from "@/types";

/* Sample data for the prototype: workflow E of PROJECT_OVERVIEW.md §8, at the
   fictional CRDG (see ./organization.ts). */

export const QUEUE: QueueItem[] = [
  {
    id: "INC-48213",
    priority: "P2",
    title: "Card reader not found: Store 04, Till 3",
    sla: "due in 18 min",
    urgent: true,
  },
  { id: "INC-48209", priority: "P2", title: "Card reader not found: Store 11, Till 1", sla: "linked" },
  { id: "INC-48188", priority: "P3", title: "Scanner drops Wi-Fi in Kanengo warehouse bay 7", sla: "due in 2 h" },
  { id: "INC-48170", priority: "P3", title: "Price labels print off-centre, Store 12", sla: "waiting on store" },
  { id: "INC-48151", priority: "P4", title: "Back-office PC slow at startup, Store 07", sla: "due tomorrow" },
];

export const INCIDENTS: Incident[] = [
  {
    id: "INC-48213",
    title: "Card reader not found: Store 04, Till 3",
    priority: "P2 · Trading impact",
    responseDue: "Response due in 18 min",
    opened: "Opened 09:42 by Copilot for Chikondi Banda",
    linked: ["INC-48197", "INC-48204", "INC-48209"],
    cause: {
      confidence: 82,
      summary:
        "PIN pad firmware 4.12.0, pushed to all 11 outlets at 22:00 last night, stops the reader being detected on hardware revision B tills. All 4 affected tills are rev B on 4.12.0; rev C tills on the same firmware are fine.",
      alternative: {
        summary: "USB power saving re-enabled by Windows update KB-W-1209",
        confidence: 31,
        whyLessLikely: "Rev C tills got the same update and work.",
      },
    },
    affected: [
      { site: "04 · Old Town", ticket: "INC-48213", tills: "Till 3", firstReport: "09:40" },
      { site: "07 · Limbe", ticket: "INC-48197", tills: "Till 5", firstReport: "07:52" },
      { site: "09 · Mzuzu", ticket: "INC-48204", tills: "Till 2", firstReport: "08:36" },
      { site: "11 · Zomba", ticket: "INC-48209", tills: "Till 1", firstReport: "09:05" },
    ],
    evidence: [
      { text: "Firmware 4.12.0 rolled out to all 11 outlets, 22:00–23:10 last night.", ref: "CHG-3391" },
      {
        text: "All 4 tills log “device enumeration failed” at the 06:00 startup.",
        ref: "LOG-PinPadSvc · 04-T3 · 06:01:14",
      },
      { text: "All 4 are rev B. 26 rev C tills on 4.12.0 show no errors.", ref: "CMDB · 11 outlets" },
      { text: "Vendor notes mention a USB change in 4.12.0. Case opened 09:58.", ref: "VEND-PP-412" },
    ],
    actions: [
      {
        id: "a1",
        title: "Roll back the 4 PIN pads to 4.11.3",
        detail: "Emergency change · about 6 min per till, remote",
        acceptedByDefault: true,
      },
      {
        id: "a2",
        title: "Pause 4.12.0 for the other 7 outlets",
        detail: "Ask POS Platform to hold the rollout",
        acceptedByDefault: false,
      },
      {
        id: "a3",
        title: "Message the 4 store managers",
        detail: "Draft ready · use other tills, fix within 2 hours",
        acceptedByDefault: false,
      },
      {
        id: "a4",
        title: "Flag KB-0520 for update",
        detail: "Add a firmware check before store-level steps",
        acceptedByDefault: false,
      },
    ],
    handover: {
      to: "Store Systems L3, night shift",
      situation:
        "4 tills in 4 outlets (04, 07, 09, 11) can’t detect their card reader. The outlets are trading on other tills. No sales lost.",
      cause:
        "Firmware 4.12.0 on rev B hardware (CHG-3391), 82% confident. Store-level fixes already tried, none worked.",
      stillOpen:
        "Vendor hasn’t confirmed the fault yet (VEND-PP-412). 7 other outlets have 4.12.0 and may be affected.",
    },
  },
];

/** The incident the workspace opens when none is named. */
export const DEFAULT_INCIDENT_ID = "INC-48213";
