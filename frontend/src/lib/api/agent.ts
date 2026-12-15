import { z } from "zod";

import type { ApiClient } from "./client";
import { semanticSchema } from "./retrieval";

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

const sourceSchema = z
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
 * What a message is (ADR 0017). From the person: a typed `question`, or a
 * `step_result` saying whether a step worked. From Copilot: an `answer`
 * (worded from its evidence), a `clarify`ing question, a troubleshooting
 * `step`, or how the steps ended: `resolved`, or `unresolved` (it needs IT).
 */
export const messageKindSchema = z.enum([
  "question",
  "step_result",
  "answer",
  "clarify",
  "step",
  "resolved",
  "unresolved",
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

/** Text without its [n] citations, for a ticket. */
export function withoutCitations(text: string): string {
  return text.replace(/\s*\[\d{1,3}\]/g, "").trim();
}

/**
 * What a ticket raised after troubleshooting should say: the problem as the
 * person put it, and the steps that did not fix it. Only for steps that ended
 * unresolved. Roadmap step 8 replaces this with a handover the backend writes.
 */
export function ticketDetails(messages: Message[], procedureId: string): string | null {
  const first = messages.findIndex((m) => m.kind === "step" && m.step?.procedureId === procedureId);
  if (first < 0) return null;
  const issue = messages[first - 1]?.speaker === "user" ? messages[first - 1]?.text : null;
  const tried = messages
    .filter((m) => m.kind === "step" && m.step?.procedureId === procedureId)
    .filter((step) =>
      messages.some(
        // Steps end at the first that fixes it, so in steps that need IT every
        // reported step is one that did not.
        (m) => m.kind === "step_result" && m.step?.procedureId === procedureId && m.step.number === step.step?.number,
      ),
    )
    .map((step) => `${step.step?.number}. ${withoutCitations(step.text ?? "")}`);
  const lines = [issue ?? "Troubleshooting in chat did not fix the problem."];
  if (tried.length > 0) lines.push("", "Tried in chat, without fixing it:", ...tried);
  return lines.join("\n");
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
