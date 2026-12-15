import {
  BarChart3,
  BookOpen,
  Inbox,
  type LucideIcon,
  MessageSquare,
  Search,
  Settings,
  Ticket,
  Wrench,
} from "lucide-react";

import { holdsAnyRole, type Role } from "@/lib/roles";

/** Who an area is for. Picks its sidebar group. */
export type Audience = "employees" | "it";

/**
 * live: built against the backend; what it shows and saves is real.
 * prototype: the screen is built and clickable over sample data; nothing
 * reaches the backend. planned: specified, not built.
 */
export type AreaStatus = "live" | "prototype" | "planned";

export type AppArea = {
  href: string;
  title: string;
  icon: LucideIcon;
  audience: Audience;
  status: AreaStatus;
  summary: string;
  /** What the area will do once it is built against the backend. */
  planned: string[];
  /** Where PROJECT_OVERVIEW.md specifies it. */
  specification: string;
  /**
   * Roles that may use the area; holding any one is enough. Presentation
   * only: the backend enforces access on every API call.
   */
  roles: Role[];
};

export const NAV_GROUPS: { audience: Audience; label: string }[] = [
  { audience: "employees", label: "For employees" },
  { audience: "it", label: "For IT" },
];

/** Where "/" goes. */
export const DEFAULT_HREF = "/chat";

/** The product's main areas, in sidebar order. */
export const APP_AREAS: AppArea[] = [
  {
    href: "/chat",
    title: "Chat with Copilot",
    icon: MessageSquare,
    audience: "employees",
    status: "prototype",
    summary: "Describe an IT problem in your own words and get guided, cited help.",
    planned: [
      "Conversational support grounded in approved IT documentation, with citations.",
      "Step-by-step troubleshooting that adapts to each answer.",
      "Clear statements when the copilot cannot find a reliable answer.",
      "Create a ticket or ask for a technician without leaving the conversation.",
    ],
    specification: "§5.1, §7.4–§7.6, §18",
    roles: ["employee"],
  },
  {
    href: "/tickets",
    title: "My tickets",
    icon: Ticket,
    audience: "employees",
    status: "live",
    summary: "Everything you’ve asked IT for, and where it’s up to.",
    planned: [
      "Tickets raised from chat, carrying the troubleshooting already done (§7.8).",
    ],
    specification: "§5.1, §7.7",
    roles: ["employee"],
  },
  {
    href: "/search",
    title: "Search knowledge",
    icon: Search,
    audience: "employees",
    status: "live",
    summary: "Find the approved IT documents you’re allowed to read.",
    planned: ["Answers written from these documents, with citations, in Chat with Copilot (§7.4)."],
    specification: "§7.4, §18.7",
    roles: ["employee", "it_technician", "it_administrator", "org_administrator"],
  },
  {
    href: "/queue",
    title: "Ticket queue",
    icon: Inbox,
    audience: "it",
    status: "live",
    summary: "Every ticket raised with IT: pick one up, sort it and see it through.",
    planned: [
      "Tickets created by Copilot with a full handover (§7.8).",
      "Links between related incidents.",
    ],
    specification: "§5.2, §7.7",
    roles: ["it_technician", "it_administrator"],
  },
  {
    href: "/workspace",
    title: "Incident workspace",
    icon: Wrench,
    audience: "it",
    status: "prototype",
    summary: "Investigate and resolve escalated incidents.",
    planned: [
      "Queue of assigned tickets and incidents.",
      "Handover packages: symptoms, steps tried and what the copilot searched.",
      "AI-generated investigation summaries and previous resolutions.",
      "Documenting resolutions so they feed back into knowledge.",
    ],
    specification: "§5.2, §7.7, §7.8",
    roles: ["it_technician"],
  },
  {
    href: "/knowledge",
    title: "Knowledge library",
    icon: BookOpen,
    audience: "it",
    status: "live",
    summary: "The documents Copilot may answer from, and who may read each one.",
    planned: [
      "Processing status and failures for each document, with reprocessing (§7.3).",
      "Knowledge gaps: questions Copilot could not answer (§18.7).",
    ],
    specification: "§4.2, §7.2, §7.3, §18.7",
    roles: ["it_administrator"],
  },
  {
    href: "/analytics",
    title: "Analytics & evaluation",
    icon: BarChart3,
    audience: "it",
    status: "prototype",
    summary: "How support is going and whether Copilot’s answers can be trusted.",
    planned: [
      "Volumes, self-resolution and resolution times.",
      "Ingestion and agent failures, and AI cost.",
      "Weekly evaluation results against release gates.",
      "Where the copilot struggles, linked to the knowledge that is missing.",
    ],
    specification: "§7.9, §15, §18.7",
    roles: ["it_administrator"],
  },
  {
    href: "/admin",
    title: "Administration",
    icon: Settings,
    audience: "it",
    status: "planned",
    summary: "Configure the organization and the copilot.",
    planned: [
      "Users, roles, departments and support teams.",
      "Support categories, priorities and escalation rules.",
      "AI provider settings and external web search.",
      "Audit records.",
    ],
    specification: "§5.3, §5.4, §7.9",
    roles: ["it_administrator", "org_administrator"],
  },
];

export function areaByHref(href: string): AppArea {
  const area = APP_AREAS.find((candidate) => candidate.href === href);
  if (!area) throw new Error(`No app area is registered for ${href}`);
  return area;
}

export function isAreaActive(pathname: string | null, href: string): boolean {
  if (pathname === null) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The area that owns `pathname`, or null outside every area. */
export function areaForPath(pathname: string | null): AppArea | null {
  return APP_AREAS.find((area) => isAreaActive(pathname, area.href)) ?? null;
}

export function canUseArea(area: AppArea, roles: readonly Role[]): boolean {
  return holdsAnyRole(roles, area.roles);
}

/** The areas a person with `roles` may use, in sidebar order. */
export function areasFor(roles: readonly Role[]): AppArea[] {
  return APP_AREAS.filter((area) => canUseArea(area, roles));
}
