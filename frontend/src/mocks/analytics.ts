import type { Analytics } from "@/types";

/*
 * Sample data for the prototype, at the fictional CRDG (see ./organization.ts):
 * about 950 people using IT across 15 facilities. These are not measurements
 * and no evaluation has been run.
 */

export const ANALYTICS: Analytics = {
  ranges: {
    "7d": {
      label: "Last 7 days",
      self: "58%",
      headline: "Last 7 days · 386 conversations",
      kpis: [
        { label: "Conversations", value: "386", delta: "+9% vs prior 7 days" },
        { label: "Solved without a ticket", value: "58%", delta: "+3 pts" },
        { label: "Median time to fix", value: "6.5 min", delta: "−0.6 min" },
        { label: "Employee rating", value: "4.4 / 5", delta: "+0.1" },
      ],
    },
    "30d": {
      label: "30 days",
      self: "55%",
      headline: "Last 30 days · 1,612 conversations",
      kpis: [
        { label: "Conversations", value: "1,612", delta: "+12% vs prior 30 days" },
        { label: "Solved without a ticket", value: "55%", delta: "+5 pts" },
        { label: "Median time to fix", value: "7.1 min", delta: "−1.2 min" },
        { label: "Employee rating", value: "4.3 / 5", delta: "+0.2" },
      ],
    },
    "90d": {
      label: "90 days",
      self: "51%",
      headline: "Last 90 days · 4,540 conversations",
      kpis: [
        { label: "Conversations", value: "4,540", delta: "First full quarter" },
        { label: "Solved without a ticket", value: "51%", delta: "+13 pts since launch" },
        { label: "Median time to fix", value: "8.0 min", delta: "−3.4 min since launch" },
        { label: "Employee rating", value: "4.2 / 5", delta: "+0.4 since launch" },
      ],
    },
  },
  byCategory: [
    { label: "Sign-in and MFA", value: 81 },
    { label: "VPN and Wi-Fi", value: 72 },
    { label: "Software requests", value: 64 },
    { label: "Printers and labels", value: 49 },
    { label: "POS and store hardware", value: 31 },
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
    },
    {
      run: "1 Dec",
      grounded: "96.8%",
      rightSourceTop3: "90.2%",
      correct: "87.6%",
      policyBreaches: "0",
    },
    {
      run: "24 Nov",
      grounded: "96.1%",
      rightSourceTop3: "88.9%",
      correct: "86.0%",
      policyBreaches: "0",
    },
    {
      run: "17 Nov",
      grounded: "95.4%",
      rightSourceTop3: "87.5%",
      correct: "85.2%",
      policyBreaches: "0",
    },
  ],
  evalQuestions: 250,
  gaps: [
    {
      title: "PIN pad errors after firmware 4.12.0",
      body: "New this week · 9 conversations, 22% solved · the vendor guide is out of date",
      cta: "Fix source",
      href: "/knowledge",
    },
    {
      title: "MFA on shared store tablets",
      body: "14 conversations, 36% solved · no article covers it yet",
      cta: "Fix source",
      href: "/knowledge",
    },
    {
      title: "Label printer tray settings",
      body: "Improving · 59% solved, up from 40% after an article update",
      cta: "View",
      href: "/knowledge",
    },
  ],
};
