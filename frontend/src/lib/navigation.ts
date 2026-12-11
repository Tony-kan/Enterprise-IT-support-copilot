import {
  BookOpen,
  LayoutDashboard,
  type LucideIcon,
  MessageSquare,
  Settings,
  Ticket,
  Wrench,
} from "lucide-react";

export type AppArea = {
  href: string;
  title: string;
  icon: LucideIcon;
  /** Who the area is for (PROJECT_OVERVIEW.md §5). */
  audience: string;
  summary: string;
  /** What the area will do once built. Planned, not implemented. */
  planned: string[];
  /** Where the overview specifies it. */
  specification: string;
};

export const HOME = { href: "/", title: "Overview", icon: LayoutDashboard } as const;

/** The product's main areas. The sidebar and the overview page both read this list. */
export const APP_AREAS: AppArea[] = [
  {
    href: "/chat",
    title: "Support chat",
    icon: MessageSquare,
    audience: "Employees",
    summary: "Describe an IT problem in your own words and get guided, cited help.",
    planned: [
      "Conversational support grounded in approved IT documentation, with citations.",
      "Step-by-step troubleshooting that adapts to each answer.",
      "Clear statements when the copilot cannot find a reliable answer.",
      "Create a ticket or ask for a technician without leaving the conversation.",
    ],
    specification: "§5.1, §7.4–§7.6, §18",
  },
  {
    href: "/tickets",
    title: "My tickets",
    icon: Ticket,
    audience: "Employees",
    summary: "Follow the support requests you have raised.",
    planned: [
      "Status, priority and history of each request.",
      "Updates from technicians.",
      "The troubleshooting already done, so it is not repeated.",
    ],
    specification: "§5.1, §7.7",
  },
  {
    href: "/workspace",
    title: "Technician workspace",
    icon: Wrench,
    audience: "IT support technicians",
    summary: "Investigate and resolve escalated incidents.",
    planned: [
      "Queue of assigned tickets and incidents.",
      "Handover packages: symptoms, steps tried and what the copilot searched.",
      "AI-generated investigation summaries and previous resolutions.",
      "Documenting resolutions so they feed back into knowledge.",
    ],
    specification: "§5.2, §7.7, §7.8",
  },
  {
    href: "/knowledge",
    title: "Knowledge",
    icon: BookOpen,
    audience: "IT administrators",
    summary: "Manage the documents the copilot answers from.",
    planned: [
      "Upload PDF, DOCX and other approved formats.",
      "Categories, departments, owners, review dates and permissions.",
      "Ingestion status and failures, with reprocessing.",
      "Knowledge gaps: questions the copilot could not answer.",
    ],
    specification: "§4.2, §7.2, §7.3, §18.7",
  },
  {
    href: "/admin",
    title: "Administration",
    icon: Settings,
    audience: "IT and organization administrators",
    summary: "Configure the organization and watch how support is going.",
    planned: [
      "Users, roles, departments and support teams.",
      "Support categories, priorities and escalation rules.",
      "AI provider settings and external web search.",
      "Analytics, evaluation results and audit records.",
    ],
    specification: "§5.3, §5.4, §7.9",
  },
];

export function areaByHref(href: string): AppArea {
  const area = APP_AREAS.find((candidate) => candidate.href === href);
  if (!area) throw new Error(`No app area is registered for ${href}`);
  return area;
}
