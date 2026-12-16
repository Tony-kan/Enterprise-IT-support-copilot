import { z } from "zod";

import type { ApiClient } from "./client";
import { semanticSchema } from "./retrieval";
import { IMPACTS, TICKET_STATUSES, type Impact } from "./tickets";

/* Conversations with Copilot: questions answered from approved documents (docs/api/README.md). */

const timestamp = z.iso.datetime({ offset: true });

/** Shortest and longest question the backend accepts. */
export const QUESTION_MIN = 2;
export const QUESTION_MAX = 2000;

/**
 * What stands behind an assistant message (PROJECT_OVERVIEW.md §18.7).
 * `answered`: written from the cited sources. `not_found`: no approved
 * document the asker may read covers it; a restricted document reads exactly
 * like none. `search_unavailable`: the documents could not be searched, so
 * nothing is known either way. `answer_unavailable`: documents were found but
 * no answer could be written from them just now.
 */
export const evidenceSchema = z.enum(["answered", "not_found", "search_unavailable", "answer_unavailable"]);
export type Evidence = z.infer<typeof evidenceSchema>;

export const sourceSchema = z
  .object({
    number: z.number().int(),
    document_id: z.uuid(),
    title: z.string(),
    version: z.number().int(),
    heading: z.string().nullable(),
    page: z.number().int().nullable(),
    last_reviewed_on: z.iso.date().nullable(),
    review_due: z.boolean(),
    cited: z.boolean(),
    available: z.boolean(),
  })
  .transform((s) => ({
    number: s.number,
    documentId: s.document_id,
    title: s.title,
    version: s.version,
    heading: s.heading,
    page: s.page,
    lastReviewedOn: s.last_reviewed_on,
    reviewDue: s.review_due,
    cited: s.cited,
    /** The asker may still open it: it may have been archived or restricted since. */
    available: s.available,
  }));
export type Source = z.infer<typeof sourceSchema>;

/**
 * How a public web search went for a reply (ADR 0021), when one was
 * considered. `used`: the answer comes from public web pages, cited from
 * `webSources`, not from the organization's documents. `no_result`: searched,
 * but nothing usable answered it. `unavailable`: the search could not be done
 * just now, which is never "nothing found". `withheld`: not searched, because
 * the question holds details that stay inside the organization.
 */
export const webStatusSchema = z.enum(["used", "no_result", "unavailable", "withheld"]);
export type WebStatus = z.infer<typeof webStatusSchema>;

/** Only http and https addresses are links: anything else fails validation. */
const webUrl = z.url({ protocol: /^https?$/ });

export const webSourceSchema = z
  .object({
    number: z.number().int(),
    url: webUrl,
    title: z.string(),
    site: z.string(),
    published_on: z.iso.date().nullable(),
    cited: z.boolean(),
  })
  .transform((s) => ({
    number: s.number,
    url: s.url,
    title: s.title,
    /** The page's host, without "www.". */
    site: s.site,
    publishedOn: s.published_on,
    cited: s.cited,
  }));
export type WebSource = z.infer<typeof webSourceSchema>;

/**
 * What a message is (ADR 0017). From the person: a typed `question`, or a
 * `step_result` saying whether a step worked. From Copilot: an `answer`
 * (worded from its evidence), a `clarify`ing question, a troubleshooting
 * `step`, or how the steps ended: `resolved`, or `unresolved` (it needs IT).
 * After a handover (ADR 0018): `handed_over` (a ticket was raised) or
 * `ticket_updated` (added to the open one).
 */
export const messageKindSchema = z.enum([
  "question",
  "step_result",
  "answer",
  "clarify",
  "step",
  "resolved",
  "unresolved",
  "handed_over",
  "ticket_updated",
]);
export type MessageKind = z.infer<typeof messageKindSchema>;

const stepSchema = z
  .object({
    procedure_id: z.uuid(),
    number: z.number().int(),
    total: z.number().int(),
    intro: z.string().nullable(),
    awaiting: z.boolean(),
  })
  .transform((s) => ({
    procedureId: s.procedure_id,
    /** The step shown, reported on, or the one the steps ended on. */
    number: s.number,
    total: s.total,
    /** What the problem most likely is, with citations; on step 1 only. */
    intro: s.intro,
    /** This step waits for the person to say whether it worked. */
    awaiting: s.awaiting,
  }));
export type StepInfo = z.infer<typeof stepSchema>;

export type StepResult = "fixed" | "not_fixed";

/** The ticket a handover raised or updated, as it stands now. */
const ticketLinkSchema = z.object({
  ref: z.string(),
  title: z.string(),
  status: z.enum(TICKET_STATUSES),
  team: z.string().nullable(),
});
export type TicketLink = z.infer<typeof ticketLinkSchema>;

const messageSchema = z
  .object({
    id: z.uuid(),
    speaker: z.enum(["user", "assistant"]),
    kind: messageKindSchema,
    text: z.string().nullable(),
    evidence: evidenceSchema.nullable(),
    semantic: semanticSchema.nullable(),
    created_at: timestamp,
    sources: z.array(sourceSchema),
    step: stepSchema.nullable(),
    ticket: ticketLinkSchema.nullable(),
    web: webStatusSchema.nullable(),
    web_sources: z.array(webSourceSchema),
  })
  .transform((m) => ({
    id: m.id,
    speaker: m.speaker,
    kind: m.kind,
    /** The question, or the answer with [n] citations. Null when there is no answer. */
    text: m.text,
    evidence: m.evidence,
    semantic: m.semantic,
    createdAt: m.created_at,
    sources: m.sources,
    step: m.step,
    ticket: m.ticket,
    web: m.web,
    /** Public web pages an answer came from, when `web` is `used`. Not company policy. */
    webSources: m.web_sources,
  }));
export type Message = z.infer<typeof messageSchema>;

export const conversationSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    created_at: timestamp,
    updated_at: timestamp,
    messages: z.array(messageSchema),
  })
  .transform((c) => ({
    id: c.id,
    title: c.title,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
    messages: c.messages,
  }));
export type Conversation = z.infer<typeof conversationSchema>;

export const conversationListSchema = z
  .object({
    conversations: z.array(z.object({ id: z.uuid(), title: z.string(), updated_at: timestamp })),
  })
  .transform((l) => l.conversations.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updated_at })));
export type ConversationSummary = z.infer<typeof conversationListSchema>[number];

function ask(question: string): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  };
}

export function listConversations(client: ApiClient) {
  return client.request("/agent/conversations?limit=30", conversationListSchema);
}

export function getConversation(client: ApiClient, id: string) {
  return client.request(`/agent/conversations/${encodeURIComponent(id)}`, conversationSchema);
}

/** Ask a first question; the reply comes back with the new conversation. */
export function startConversation(client: ApiClient, question: string) {
  return client.request("/agent/conversations", conversationSchema, ask(question));
}

export function askFollowUp(client: ApiClient, id: string, question: string) {
  return client.request(`/agent/conversations/${encodeURIComponent(id)}/messages`, conversationSchema, ask(question));
}

/** Say whether the waiting step worked. A step that is no longer waiting is refused (409). */
export function reportStep(client: ApiClient, id: string, step: number, result: StepResult) {
  return client.request(`/agent/conversations/${encodeURIComponent(id)}/step-results`, conversationSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ step, result }),
  });
}

/** How a step result reads in the conversation; the backend stores the same words. */
export const STEP_RESULT_LABEL: Record<StepResult, string> = {
  fixed: "That fixed it",
  not_fixed: "Still not working",
};

/**
 * Exactly what a handover would send to IT (ADR 0018). Preparing one writes
 * nothing; the ticket is raised, or the open one added to, only when the
 * person sends it.
 */
export const handoverDraftSchema = z
  .object({
    id: z.uuid(),
    update: ticketLinkSchema.nullable(),
    title: z.string(),
    impact: z.enum(IMPACTS),
    affected_service: z.string().nullable(),
    category: z.string().nullable(),
    team: z.string().nullable(),
    classified: z.boolean(),
    said: z.array(z.string()),
    steps: z.array(z.object({ text: z.string(), result: z.enum(["fixed", "not_fixed"]).nullable() })),
    next_step: z.string(),
    sources: z.array(z.object({ document_id: z.uuid(), title: z.string(), heading: z.string().nullable() })),
    web_pages: z.array(z.object({ title: z.string(), url: webUrl })),
  })
  .transform((d) => ({
    id: d.id,
    /** The open ticket this adds to; null when it raises a new one. */
    update: d.update,
    title: d.title,
    impact: d.impact,
    affectedService: d.affected_service,
    category: d.category,
    team: d.team,
    /** False when Copilot could not suggest a title, category or who is affected. */
    classified: d.classified,
    said: d.said,
    /** A null result is a step of the guide that was not tried. */
    steps: d.steps,
    nextStep: d.next_step,
    sources: d.sources.map((s) => ({ documentId: s.document_id, title: s.title, heading: s.heading })),
    /** Public web pages Copilot's latest answer came from; listed in the note IT receives. */
    webPages: d.web_pages,
  }));
export type HandoverDraft = z.infer<typeof handoverDraftSchema>;

/** What the person settled on. Only `details` applies when adding to an open ticket. */
export type HandoverChoices = {
  title: string;
  impact: Impact;
  affectedService: string;
  details: string;
};

/** Longest title, affected service and added details the backend accepts. */
export const HANDOVER_TITLE_MAX = 120;
export const HANDOVER_SERVICE_MAX = 200;
export const HANDOVER_DETAILS_MAX = 2000;

/** Prepare a handover for the person to check. Nothing new to send is refused (409). */
export function draftHandover(client: ApiClient, id: string) {
  return client.request(`/agent/conversations/${encodeURIComponent(id)}/handovers`, handoverDraftSchema, {
    method: "POST",
  });
}

/**
 * Send a prepared handover. Refused (409) when already sent, when the
 * conversation has moved on since it was prepared, or when the ticket it adds
 * to has closed meanwhile.
 */
export function sendHandover(client: ApiClient, id: string, handoverId: string, choices: HandoverChoices) {
  const optional = (value: string) => value.trim() || null;
  return client.request(
    `/agent/conversations/${encodeURIComponent(id)}/handovers/${encodeURIComponent(handoverId)}/send`,
    conversationSchema,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: optional(choices.title),
        impact: choices.impact,
        affected_service: optional(choices.affectedService),
        details: optional(choices.details),
      }),
    },
  );
}

export type AnswerPart = { text: string } | { cite: number };

/**
 * An answer's text split around its [n] citations. Plain text only: the
 * answer is model output and is never rendered as markup.
 */
export function answerParts(text: string): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let last = 0;
  for (const match of text.matchAll(/\[(\d{1,3})\]/g)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ cite: Number(match[1]) });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export type AnswerBlock =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "steps"; start: number; items: string[] }
  | { kind: "bullets"; items: string[] };

const STEP = /^(\d{1,2})[.)]\s+/;
const BULLET = /^[-*•]\s+/;

/**
 * An answer's text as paragraphs, numbered steps and bullet lists, the only
 * structure the system prompt asks for (backend/app/modules/agent/answering.py).
 */
export function answerBlocks(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    const previous = blocks.at(-1);
    if (!line) {
      // A blank line ends the block before it.
      if (previous && !(previous.kind === "paragraph" && previous.lines.length === 0)) {
        blocks.push({ kind: "paragraph", lines: [] });
      }
      continue;
    }
    const step = STEP.exec(line);
    if (step) {
      const item = line.slice(step[0].length);
      if (previous?.kind === "steps") previous.items.push(item);
      else blocks.push({ kind: "steps", start: Number(step[1]), items: [item] });
      continue;
    }
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      if (previous?.kind === "bullets") previous.items.push(item);
      else blocks.push({ kind: "bullets", items: [item] });
      continue;
    }
    if (previous?.kind === "paragraph") previous.lines.push(line);
    else blocks.push({ kind: "paragraph", lines: [line] });
  }
  return blocks.filter((block) => block.kind !== "paragraph" || block.lines.length > 0);
}
