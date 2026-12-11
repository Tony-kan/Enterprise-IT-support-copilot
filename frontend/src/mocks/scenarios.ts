import type { Scenario, ScenarioId, StepOption } from "@/types";

/*
 * Sample conversations for the prototype: workflows A–D of PROJECT_OVERVIEW.md
 * §8, set at the fictional CRDG (see ./organization.ts). Relay's replies are
 * scripted here; no model produces them.
 */

const FIX: StepOption = { label: "That fixed it", kind: "resolved" };
const MORE: StepOption = { label: "Done, still not working", kind: "next", primary: true };
const LAST: StepOption = { label: "Still not working", kind: "ticket", primary: true };

/** Troubleshooting steps: every step can fix it; the last one hands off. */
function troubleshooting(
  steps: { title: string; body: string; src: string }[],
): Scenario["steps"] {
  return steps.map((step, index) => ({
    ...step,
    options: index === steps.length - 1 ? [FIX, LAST] : [FIX, MORE],
  }));
}

export const SCENARIOS: Scenario[] = [
  {
    id: "A",
    pill: "A · VPN failure",
    ask: "My VPN won’t connect from home. It keeps saying “Gateway unreachable”, and I need the stock system before 10.",
    intro:
      "Sorry about that. Let’s get you connected. This looks like a gateway problem, not your account. I’ll take you through five quick checks; most people are back online by step 3.",
    category: "Network › Remote access (VPN)",
    priority: "P3 · One person affected",
    confidence: 94,
    guard: "Read-only checks. Relay never changes your network settings for you.",
    finalStage: "Fix it, or hand to IT",
    sources: [
      { id: "KB-0412", title: "VPN “Gateway unreachable”: troubleshooting" },
      { id: "KB-0198", title: "Choosing a VPN gateway (LLW-01, BLZ-01, MZU-01)" },
      { id: "STATUS", title: "Service status: all gateways healthy at 08:15" },
    ],
    steps: troubleshooting([
      {
        title: "Check your home internet",
        body: "Open any website. If it doesn’t load, restart your router first: the VPN needs a working connection underneath it.",
        src: "KB-0412 §1",
      },
      {
        title: "Sign out of the VPN app and back in",
        body: "Click the VPN icon in the taskbar, choose Sign out, wait 10 seconds, then sign in again with your CRDG email.",
        src: "KB-0412 §2",
      },
      {
        title: "Switch to the Blantyre gateway",
        body: "In the VPN app, open Gateway and choose BLZ-01. LLW-01 gets busy during morning stock counts.",
        src: "KB-0198",
      },
      {
        title: "Check your computer’s clock",
        body: "Settings › Time & language › Sync now. If the clock is more than 5 minutes out, the secure connection fails.",
        src: "KB-0412 §4",
      },
      {
        title: "Reset the network adapter",
        body: "Settings › Network › Advanced › Network reset. Your laptop restarts, so save your work first.",
        src: "KB-0412 §5",
      },
    ]),
    resolved:
      "You’re connected through BLZ-01. I’ve logged this as self-resolved, so there’s no ticket. If LLW-01 keeps failing, tell me and I’ll flag it to Network Operations.",
    ticket: {
      heading: "Ticket created for Network Operations",
      id: "INC-48221",
      team: "Network Operations",
      priority: "P3 · One person affected",
      next: "Reply within 4 business hours",
      note: "You’ve done every self-service check, so a network engineer will take it from here. You won’t need to explain it again.",
    },
  },
  {
    id: "B",
    pill: "B · MFA new phone",
    ask: "I got a new phone and now I can’t approve sign-ins. The old phone was traded in.",
    intro:
      "I can move your sign-in approvals to your new phone. Because this changes how you prove who you are, I’ll check it’s really you first. That’s a security rule, not a sign anything is wrong.",
    category: "Identity › MFA device replacement",
    priority: "P3 · Blocks sign-in",
    confidence: 97,
    guard:
      "Identity changes need verification first (POL-07). Every step is written to the Identity audit log.",
    finalStage: "Fix it, or hand to IT",
    sources: [
      { id: "KB-0233", title: "Replacing your sign-in (MFA) device" },
      { id: "POL-07", title: "Identity verification for credential changes" },
      { id: "KB-0240", title: "Temporary Access Pass: how it works" },
    ],
    steps: [
      {
        title: "Confirm it’s you",
        body: "I’ve sent a 6-digit code to the personal mobile number in your HR record, ending ••47. Enter it in the box below.",
        src: "POL-07 §2",
        options: [
          { label: "I’ve entered the code", kind: "next", primary: true },
          { label: "I don’t have that number", kind: "ticket" },
        ],
      },
      {
        title: "Remove the old phone",
        body: "Your traded-in phone will be removed from your account, so nobody can approve sign-ins with it.",
        src: "KB-0233 §1",
        options: [{ label: "Remove it", kind: "next", primary: true }],
      },
      {
        title: "Sign in with a one-time pass",
        body: "Your Temporary Access Pass is ready. It works once, for 60 minutes. Use it instead of your password on the sign-in page.",
        src: "KB-0240",
        options: [
          { label: "I’m signed in", kind: "next", primary: true },
          { label: "The pass didn’t work", kind: "ticket" },
        ],
      },
      {
        title: "Add your new phone",
        body: "On the new phone, open the Authenticator app › Add account › Work or school, then scan the QR code on the page you’re signed in to.",
        src: "KB-0233 §3",
        options: [{ label: "Phone added", kind: "next", primary: true }],
      },
      {
        title: "Test a sign-in",
        body: "Open Outlook on the web in a private window and approve the request on your new phone.",
        src: "KB-0233 §4",
        options: [
          { label: "It worked", kind: "resolved", primary: true },
          { label: "No request arrived", kind: "ticket" },
        ],
      },
    ],
    resolved:
      "Your new phone is now your only sign-in device and the old one is removed. A security notice has gone to your work email, and the change is in the Identity audit log.",
    ticket: {
      heading: "Ticket created for Identity & Access",
      id: "INC-48224",
      team: "Identity & Access",
      priority: "P2 · Can’t sign in",
      next: "A call back within 1 hour",
      note: "An identity specialist will call you to finish this safely. Your verification is already on the ticket.",
    },
  },
  {
    id: "C",
    pill: "C · Software request",
    ask: "Can I get Power BI Desktop installed? I need it for the regional sales report.",
    intro:
      "Power BI Desktop is in the approved software catalogue. It needs a licence and your manager’s OK, so this is a request rather than a fault. I’ll set it up in three steps.",
    category: "Request › Software installation",
    priority: "P4 · Standard request",
    confidence: 91,
    guard: "Licensed software always needs manager approval (POL-12). Relay can’t skip it.",
    finalStage: "Submit the request",
    sources: [
      { id: "CAT-PBI", title: "Software catalogue: Power BI Desktop" },
      { id: "POL-12", title: "Licensed software approval" },
      { id: "KB-0310", title: "Installing apps from Company Portal" },
    ],
    steps: [
      {
        title: "Check your laptop",
        body: "Your laptop (CRDG-LT-0931, Windows 11, 16 GB) meets the requirements. Nothing to do here.",
        src: "CAT-PBI",
        options: [{ label: "Continue", kind: "next", primary: true }],
      },
      {
        title: "Confirm why you need it",
        body: "I drafted this from what you told me: “To build the monthly regional sales report for Central Region outlets.” Change it if you like.",
        src: "POL-12 §3",
        options: [
          { label: "Looks right", kind: "next", primary: true },
          { label: "Edit the reason", kind: "next" },
        ],
      },
      {
        title: "Send to your manager",
        body: "Tiwonge Mwale gets an approval request by Teams and email. The licence is charged to your cost centre.",
        src: "POL-12 §4",
        options: [{ label: "Send request", kind: "ticket", primary: true }],
      },
    ],
    resolved: "",
    ticket: {
      heading: "Request submitted",
      id: "REQ-20417",
      team: "Workplace Apps",
      priority: "P4 · Standard",
      next: "Installs itself within 30 min of approval",
      note: "Waiting for Tiwonge Mwale to approve. Once they do, Power BI Desktop installs through Company Portal. You don’t need to do anything.",
    },
  },
  {
    id: "D",
    pill: "D · POS terminal down",
    ask: "Till 3 at Store 04 (Old Town) is frozen on “Card reader not found”. We have a queue.",
    intro:
      "A till down while you’re trading is urgent. Let’s try the fast fixes. If they don’t work in a few minutes, Store Systems gets it straight away. Meanwhile, Tills 2 and 4 can take cards.",
    category: "Store systems › POS card reader",
    priority: "P2 · Trading impact",
    confidence: 96,
    guard: "3 other outlets reported this error today. Relay will link your ticket to theirs.",
    finalStage: "Fix it, or hand to IT",
    sources: [
      { id: "KB-0520", title: "POS: “Card reader not found”" },
      { id: "KB-0522", title: "Restarting the PIN pad safely" },
      { id: "ALERT", title: "Same error reported by 3 outlets since 07:50" },
    ],
    steps: troubleshooting([
      {
        title: "Check the reader cable",
        body: "Unplug the grey USB cable from the back of the PIN pad and plug it back in firmly. Wait for the beep.",
        src: "KB-0520 §1",
      },
      {
        title: "Restart the PIN pad",
        body: "Hold the red Cancel and yellow Clear keys together for 10 seconds, until the screen goes dark.",
        src: "KB-0522",
      },
      {
        title: "Restart the till app",
        body: "On the till: Manager menu › System › Restart POS. You’ll need your manager PIN. Open sales are saved.",
        src: "KB-0520 §3",
      },
      {
        title: "Swap in the spare reader",
        body: "The spare PIN pad is in the cash office safe, labelled SPARE-04. Plug it into Till 3.",
        src: "KB-0520 §4",
      },
    ]),
    resolved:
      "Till 3 is trading again. I’ve noted which step fixed it so Store Systems can spot a pattern across outlets.",
    ticket: {
      heading: "Store Systems is on it",
      id: "INC-48213",
      team: "Store Systems",
      priority: "P2 · Trading impact",
      next: "Technician response within 30 min",
      note: "Linked to 3 similar reports from other outlets today. Keep using Tills 2 and 4 for card payments.",
    },
  },
];

/** The scenario the chat opens with. */
export const DEFAULT_SCENARIO_ID: ScenarioId = "D";
