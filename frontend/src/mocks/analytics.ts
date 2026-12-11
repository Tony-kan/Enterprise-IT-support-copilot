import type { Analytics } from "@/types";

/*
 * Sample data for the prototype, at the fictional CRDG (see ./organization.ts):
 * about 950 people using IT across 15 facilities. These are not measurements
 * and no evaluation has been run.
 */

const SCOPE = "across 11 outlets, 3 warehouses and head office";

export const ANALYTICS: Analytics = {
  ranges: {
    "7d": {
      label: "Last 7 days",
      self: "58%",
      headline: `Last 7 days · 386 conversations ${SCOPE}`,
      kpis: [
        { label: "Conversations", value: "386", delta: "+9% vs prior 7 days" },
        { label: "Solved without a ticket", value: "58%", delta: "+3 pts" },
        { label: "Handoffs with a full summary", value: "96%", delta: "+2 pts" },
        { label: "Median time to fix in chat", value: "6.5 min", delta: "−0.6 min" },
        { label: "Employee rating", value: "4.4 / 5", delta: "+0.1" },
      ],
    },
    "30d": {
      label: "30 days",
      self: "55%",
      headline: `Last 30 days · 1,612 conversations ${SCOPE}`,
      kpis: [
        { label: "Conversations", value: "1,612", delta: "+12% vs prior 30 days" },
        { label: "Solved without a ticket", value: "55%", delta: "+5 pts" },
        { label: "Handoffs with a full summary", value: "94%", delta: "+4 pts" },
        { label: "Median time to fix in chat", value: "7.1 min", delta: "−1.2 min" },
        { label: "Employee rating", value: "4.3 / 5", delta: "+0.2" },
      ],
    },
    "90d": {
      label: "90 days",
      self: "51%",
      headline: `Last 90 days · 4,540 conversations ${SCOPE}`,
      kpis: [
        { label: "Conversations", value: "4,540", delta: "First full quarter" },
        { label: "Solved without a ticket", value: "51%", delta: "+13 pts since launch" },
        { label: "Handoffs with a full summary", value: "92%", delta: "+15 pts since launch" },
        { label: "Median time to fix in chat", value: "8.0 min", delta: "−3.4 min since launch" },
        { label: "Employee rating", value: "4.2 / 5", delta: "+0.4 since launch" },
      ],
    },
  },
  byCategory: [
    { label: "Sign-in and MFA", value: 81 },
    { label: "VPN and Wi-Fi", value: 72 },
    { label: "Software requests", value: 64 },
    { label: "Printers and labels", value: 49 },
    {
      label: "POS and store hardware",
      value: 31,
      lagging:
        "POS and store hardware lags because most fixes need a technician on site or a firmware change.",
    },
    { label: "Laptops", value: 22 },
  ],
  weekly: [
    { week: "21 Sep", value: 38 },
    { week: "28 Sep", value: 40 },
    { week: "5 Oct", value: 41 },
    { week: "12 Oct", value: 44 },
    { week: "19 Oct", value: 45 },
    { week: "26 Oct", value: 47 },
    { week: "2 Nov", value: 49 },
    { week: "9 Nov", value: 50 },
    { week: "16 Nov", value: 52 },
    { week: "23 Nov", value: 54 },
    { week: "30 Nov", value: 55 },
    { week: "This week", value: 58 },
  ],
  evalRuns: [
    {
      run: "8 Dec",
      grounded: "97.2%",
      rightSourceTop3: "91.0%",
      correct: "88.4%",
      policyBreaches: "0",
      riskyBlocked: "3",
    },
    {
      run: "1 Dec",
      grounded: "96.8%",
      rightSourceTop3: "90.2%",
      correct: "87.6%",
      policyBreaches: "0",
      riskyBlocked: "2",
    },
    {
      run: "24 Nov",
      grounded: "96.1%",
      rightSourceTop3: "88.9%",
      correct: "86.0%",
      policyBreaches: "0",
      riskyBlocked: "4",
    },
    {
      run: "17 Nov",
      grounded: "95.4%",
      rightSourceTop3: "87.5%",
      correct: "85.2%",
      policyBreaches: "0",
      riskyBlocked: "1",
    },
  ],
  gates: "Release gates: grounded ≥ 95%, correct ≥ 85%, policy breaches 0.",
  gaps: [
    {
      tag: "New this week",
      tone: "danger",
      title: "PIN pad errors after firmware 4.12.0",
      body: "9 conversations, 22% solved. The vendor guide in the index still covers 4.11.",
      cta: "Open knowledge source",
      href: "/knowledge",
    },
    {
      tag: "Ongoing",
      tone: "warn",
      title: "MFA on shared store tablets",
      body: "14 conversations, 36% solved. No article covers shared devices yet.",
      cta: "Open knowledge source",
      href: "/knowledge",
    },
    {
      tag: "Improving",
      tone: "ok",
      title: "Label printer tray settings",
      body: "17 conversations, 59% solved, up from 40% after last week’s article update.",
      cta: "See linked incidents",
      href: "/workspace/INC-48213",
    },
  ],
};
