import type { DuplicateHint, Impact, Ticket } from "@/types";

/* Sample data for the prototype, at the fictional CRDG (see ./organization.ts). */

const INCIDENT_FLOW = ["Logged", "Assigned", "In progress", "Resolved"];

export const TICKETS: Ticket[] = [
  {
    id: "INC-48213",
    title: "Card reader not found: Store 04, Till 3",
    status: "In progress",
    tone: "warn",
    open: true,
    headline: "Kondwani Phiri from Store Systems is working on it.",
    team: "Store Systems",
    priority: "P2 · Trading impact",
    updated: "updated 4 min ago",
    opened: "Opened today 09:42 from chat",
    flow: INCIDENT_FLOW,
    at: 2,
    summary:
      "Till 3 at Store 04 shows “Card reader not found” and can’t take card payments. Staff reseated the cable, restarted the PIN pad, restarted the POS app and tried the spare reader. None worked. Stores 07, 09 and 11 reported the same error this morning.",
    log: [
      { time: "09:42", who: "Copilot", text: "Ticket created from your chat, with the 4 steps you tried." },
      {
        time: "09:44",
        who: "Copilot",
        text: "Linked to 3 matching reports. Priority set to P2 because a till is down while trading.",
      },
      {
        time: "09:51",
        who: "Kondwani Phiri · Store Systems",
        text: "I’m on it. This looks related to last night’s PIN pad update. Keep using Tills 2 and 4 for cards for now.",
      },
    ],
  },
  {
    id: "REQ-20417",
    title: "Power BI Desktop for regional sales report",
    status: "Awaiting approval",
    tone: "info",
    open: true,
    headline: "Waiting for Tiwonge Mwale to approve.",
    team: "Workplace Apps",
    priority: "P4 · Standard",
    updated: "updated 1 h ago",
    opened: "Requested today 08:31 from chat",
    flow: ["Requested", "Manager approval", "Licence assigned", "Installed"],
    at: 1,
    summary:
      "Request for Power BI Desktop to build the monthly Central Region sales report. Laptop CRDG-LT-0931 meets requirements. Licence to be charged to the requester’s cost centre.",
    log: [
      { time: "08:31", who: "Copilot", text: "Request submitted and checked against the software catalogue." },
      { time: "08:32", who: "Copilot", text: "Approval request sent to Tiwonge Mwale by Teams and email." },
    ],
  },
  {
    id: "INC-48102",
    title: "Back-office printer jams on A4 labels",
    status: "Resolved",
    tone: "ok",
    open: false,
    headline: "Fixed by Mphatso Chirwa on 7 Dec.",
    team: "Workplace Support",
    priority: "P4 · Standard",
    updated: "Mon 7 Dec",
    opened: "Opened Fri 4 Dec by form",
    flow: INCIDENT_FLOW,
    at: 3,
    summary:
      "Back-office printer at Store 04 jams on A4 label sheets. Tray setting was on plain paper.",
    log: [
      {
        time: "Fri",
        who: "Mphatso Chirwa · Workplace Support",
        text: "Changed tray 2 to labels and sent a one-page guide to the store.",
      },
      { time: "Mon", who: "Copilot", text: "Marked resolved after 3 days with no new jams." },
    ],
  },
  {
    id: "INC-47911",
    title: "Shared mailbox not showing in Outlook",
    status: "Closed",
    tone: "ok",
    open: false,
    headline: "Fixed in chat. No technician needed.",
    team: "Workplace Support",
    priority: "P4 · Standard",
    updated: "26 Nov",
    opened: "Opened 26 Nov from chat",
    flow: INCIDENT_FLOW,
    at: 3,
    summary:
      "Store 04 shared mailbox missing in Outlook. Fixed in chat by restarting Outlook after access was confirmed.",
    log: [{ time: "26 Nov", who: "Copilot", text: "Resolved in chat in 4 minutes. No technician needed." }],
  },
];

/**
 * Where the prototype says a new ticket went. A prototype shortcut: the
 * backend's classifier will pick the team from what was written (§11.3).
 */
export const NEW_TICKET_TEAM = "Store Systems";

/** Shown on the new-ticket form: an open incident the employee may be about to report again. */
export const DUPLICATE_HINT: DuplicateHint = {
  ticketId: "INC-48213",
  title: "Card reader not found",
  scope: "4 outlets",
};

/** The id the prototype gives a newly raised ticket. */
export const NEW_TICKET_ID = "INC-48230";

/** Priority Copilot assigns from who is affected. */
export const IMPACT_PRIORITY: Record<Impact, string> = {
  customers: "P2, customers affected",
  team: "P3, team affected",
  me: "P4, one person",
};

/** Prefilled in demo mode so the new-ticket form can be shown in one click. */
export const DEMO_TICKET_TEXT = "Till 3 says card reader not found";
