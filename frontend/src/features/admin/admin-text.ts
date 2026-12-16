import type { AuditArea, AuditEntry } from "@/lib/api/admin";
import { isRole, ROLE_LABELS } from "@/lib/roles";

export const AUDIT_AREA_LABEL: Record<AuditArea, string> = {
  identity: "Sign-in and access",
  knowledge: "Knowledge library",
  agent: "Copilot",
  admin: "Administration",
};

/** "IT technician" for a known role, the raw value for one this build does not know. */
export function roleLabel(role: string): string {
  return isRole(role) ? ROLE_LABELS[role] : role;
}

function text(details: Record<string, unknown>, key: string): string | null {
  const value = details[key];
  return typeof value === "string" && value.trim() ? value : null;
}

function quoted(value: string | null): string {
  return value ? `“${value}”` : "";
}

type Change = { from?: unknown; to?: unknown };

function changeList(details: Record<string, unknown>): string {
  const changes = details.changes;
  if (!changes || typeof changes !== "object") return "";
  const parts = Object.entries(changes as Record<string, Change>).map(([field, change]) => {
    if (field === "retired") return change.to ? "retired" : "brought back";
    if (field === "name") return `renamed from ${quoted(String(change.from))}`;
    if (field === "team") return change.to ? `now routed to ${change.to}` : "now routed to no team";
    return `${field} changed`;
  });
  return parts.join(", ");
}

/** One plain sentence for an audit entry. Unknown actions fall back to their name. */
/** Why a public web search was withheld, as the audit log records it; never the text itself. */
export const WITHHELD_REASON: Record<string, string> = {
  email_address: "an e-mail address",
  network_address: "a network address",
  internal_host: "an internal host name",
  secret: "something that looks like a secret",
  long_number: "a long number",
  ticket_reference: "a ticket reference",
  person_name: "a person’s name",
  blocked_term: "a word the organization keeps inside",
};

export function auditSummary(entry: AuditEntry): string {
  const { details } = entry;
  const name = text(details, "name");
  const title = text(details, "title");
  switch (entry.action) {
    case "identity.user.provisioned":
      return `First sign-in recorded${text(details, "username") ? ` for ${text(details, "username")}` : ""}`;
    case "identity.user.updated":
      return "Details from the sign-in provider changed";
    case "identity.department.created":
      return `Department ${quoted(name)} first seen`;
    case "identity.access.denied": {
      const path = text(details, "path");
      return `Refused: ${path ?? "a request"} needs a role this person does not hold`;
    }
    case "knowledge.document.created":
      return `Uploaded ${quoted(title)}`;
    case "knowledge.document.updated":
      return `Changed the details of ${title ? quoted(title) : "a document"}`;
    case "knowledge.document.version_added":
      return typeof details.version === "number"
        ? `Added version ${details.version} of a document`
        : "Added a new version of a document";
    case "knowledge.document.archived":
      return `Archived ${quoted(title)}`;
    case "knowledge.document.restored":
      return `Restored ${title ? quoted(title) : "a document"}`;
    case "agent.ticket.raised":
      return "Copilot raised a ticket on the employee’s confirmation";
    case "agent.ticket.updated":
      return "Copilot added to a ticket on the employee’s confirmation";
    case "agent.web_search.sent": {
      // The exact text that left, so a reviewer can check nothing internal did (ADR 0021).
      const query = text(details, "query");
      const provider = text(details, "provider");
      return `Searched the public web${provider ? ` (${provider})` : ""} for ${quoted(query)}`;
    }
    case "agent.web_search.withheld": {
      const reason = text(details, "reason");
      if (reason === "nothing_left_to_search") return "Did not search the public web: too little of the question to search";
      return `Did not search the public web: the question held ${WITHHELD_REASON[reason ?? ""] ?? "internal details"}`;
    }
    case "admin.team.created":
      return `Added team ${quoted(name)}`;
    case "admin.team.updated":
      return `Team ${quoted(name)}: ${changeList(details) || "changed"}`;
    case "admin.category.created": {
      const team = text(details, "team");
      return `Added category ${quoted(name)}${team ? `, routed to ${team}` : ""}`;
    }
    case "admin.category.updated":
      return `Category ${quoted(name)}: ${changeList(details) || "changed"}`;
    default:
      return entry.action;
  }
}

/** Who did it: a person, or the application on its own behalf. */
export function auditActor(entry: AuditEntry): string {
  return entry.actor?.name ?? "The application";
}
