import { z } from "zod";

import { ROLES } from "@/lib/roles";

import type { ApiClient } from "./client";

/*
 * Administration and analytics (ADR 0020, docs/api/README.md). IT and
 * organisation administrators read; only IT administrators change teams and
 * categories, and only they read analytics. The API enforces both.
 */

const timestamp = z.iso.datetime({ offset: true });
const named = z.object({ id: z.uuid(), name: z.string() });

/** Shortest and longest name the API accepts for a team or category. */
export const NAME_MIN = 2;
export const NAME_MAX = 60;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// ---- People and departments ------------------------------------------------------

const personSchema = z
  .object({
    id: z.uuid(),
    display_name: z.string(),
    username: z.string(),
    email: z.string().nullable(),
    department: z.string().nullable(),
    // Kept open: a role this build does not know is still listed.
    roles: z.array(z.string()),
    last_seen_at: timestamp,
  })
  .transform((raw) => ({
    id: raw.id,
    displayName: raw.display_name,
    username: raw.username,
    email: raw.email,
    department: raw.department,
    roles: raw.roles,
    lastSeenAt: raw.last_seen_at,
  }));
export type Person = z.infer<typeof personSchema>;

const peoplePageSchema = z.object({ people: z.array(personSchema), total: z.number().int() });
export type PeoplePage = z.infer<typeof peoplePageSchema>;

export type PeopleQuery = { query: string; role: (typeof ROLES)[number] | ""; limit: number; offset: number };

export async function listPeople(client: ApiClient, { query, role, limit, offset }: PeopleQuery): Promise<PeoplePage> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query.trim()) params.set("q", query.trim());
  if (role) params.set("role", role);
  return client.request(`/admin/people?${params}`, peoplePageSchema);
}

const departmentSchema = z.object({ id: z.uuid(), name: z.string(), people: z.number().int() });
export type Department = z.infer<typeof departmentSchema>;

export async function listDepartments(client: ApiClient): Promise<Department[]> {
  return client.request("/admin/departments", z.array(departmentSchema));
}

// ---- Support teams and categories ----------------------------------------------------

const teamSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    retired_at: timestamp.nullable(),
    open_tickets: z.number().int(),
    categories: z.array(z.string()),
  })
  .transform((raw) => ({
    id: raw.id,
    name: raw.name,
    retiredAt: raw.retired_at,
    openTickets: raw.open_tickets,
    /** The active categories whose new tickets go to this team. */
    categories: raw.categories,
  }));
export type Team = z.infer<typeof teamSchema>;

const categorySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    default_team: named.nullable(),
    retired_at: timestamp.nullable(),
    open_tickets: z.number().int(),
  })
  .transform((raw) => ({
    id: raw.id,
    name: raw.name,
    defaultTeam: raw.default_team,
    retiredAt: raw.retired_at,
    openTickets: raw.open_tickets,
  }));
export type Category = z.infer<typeof categorySchema>;

export async function listTeams(client: ApiClient): Promise<Team[]> {
  return client.request("/admin/teams", z.array(teamSchema));
}

export async function createTeam(client: ApiClient, name: string): Promise<Team> {
  return client.request("/admin/teams", teamSchema, json("POST", { name }));
}

export type TeamChange = { name?: string; retired?: boolean };

export async function updateTeam(client: ApiClient, id: string, change: TeamChange): Promise<Team> {
  return client.request(`/admin/teams/${encodeURIComponent(id)}`, teamSchema, json("PATCH", change));
}

export async function listCategories(client: ApiClient): Promise<Category[]> {
  return client.request("/admin/categories", z.array(categorySchema));
}

export async function createCategory(client: ApiClient, name: string, defaultTeamId: string | null): Promise<Category> {
  return client.request("/admin/categories", categorySchema, json("POST", { name, default_team_id: defaultTeamId }));
}

/** Send only what changes. `defaultTeamId: null` routes the category to no team. */
export type CategoryChange = { name?: string; defaultTeamId?: string | null; retired?: boolean };

export async function updateCategory(client: ApiClient, id: string, change: CategoryChange): Promise<Category> {
  const body: Record<string, unknown> = {};
  if (change.name !== undefined) body.name = change.name;
  if (change.defaultTeamId !== undefined) body.default_team_id = change.defaultTeamId;
  if (change.retired !== undefined) body.retired = change.retired;
  return client.request(`/admin/categories/${encodeURIComponent(id)}`, categorySchema, json("PATCH", body));
}

// ---- Audit log and configuration --------------------------------------------------------

export const AUDIT_AREAS = ["identity", "knowledge", "agent", "admin"] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

const auditEntrySchema = z
  .object({
    id: z.uuid(),
    occurred_at: timestamp,
    actor: named.nullable(),
    // Kept open: actions are added as features land.
    action: z.string(),
    target_type: z.string().nullable(),
    target_id: z.string().nullable(),
    details: z.record(z.string(), z.unknown()),
  })
  .transform((raw) => ({
    id: raw.id,
    occurredAt: raw.occurred_at,
    /** Null when the application acted on its own behalf. */
    actor: raw.actor,
    action: raw.action,
    targetType: raw.target_type,
    targetId: raw.target_id,
    details: raw.details,
  }));
export type AuditEntry = z.infer<typeof auditEntrySchema>;

const auditPageSchema = z
  .object({ entries: z.array(auditEntrySchema), next_cursor: z.string().nullable() })
  .transform((raw) => ({ entries: raw.entries, nextCursor: raw.next_cursor }));
export type AuditPage = z.infer<typeof auditPageSchema>;

export async function listAudit(
  client: ApiClient,
  { area, before, limit = 50 }: { area: AuditArea | ""; before: string | null; limit?: number },
): Promise<AuditPage> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (area) params.set("area", area);
  if (before) params.set("before", before);
  return client.request(`/admin/audit?${params}`, auditPageSchema);
}

const systemSchema = z
  .object({
    chat_model: z.string().nullable(),
    embedding_model: z.string().nullable(),
    model_endpoint_host: z.string().nullable(),
    model_prices_configured: z.boolean(),
    document_storage: z.boolean(),
    background_processing: z.boolean(),
    web_search: z.object({
      provider: z.string().nullable(),
      depth: z.string(),
      max_results: z.number().int().nonnegative(),
      include_domains: z.array(z.string()),
      exclude_domains: z.array(z.string()),
      blocked_terms: z.array(z.string()),
      max_age_days: z.number().int().nonnegative(),
    }),
  })
  .transform((raw) => ({
    chatModel: raw.chat_model,
    embeddingModel: raw.embedding_model,
    modelEndpointHost: raw.model_endpoint_host,
    modelPricesConfigured: raw.model_prices_configured,
    documentStorage: raw.document_storage,
    backgroundProcessing: raw.background_processing,
    /** Public web search (ADR 0021). `provider` is null when it is off. Its key is never sent. */
    webSearch: {
      provider: raw.web_search.provider,
      depth: raw.web_search.depth,
      maxResults: raw.web_search.max_results,
      includeDomains: raw.web_search.include_domains,
      excludeDomains: raw.web_search.exclude_domains,
      blockedTerms: raw.web_search.blocked_terms,
      maxAgeDays: raw.web_search.max_age_days,
    },
  }));
export type SystemSettings = z.infer<typeof systemSchema>;

export async function getSystem(client: ApiClient): Promise<SystemSettings> {
  return client.request("/admin/system", systemSchema);
}

// ---- Analytics ------------------------------------------------------------------------------

export const ANALYTICS_WINDOWS = [7, 30, 90] as const;
export type AnalyticsWindow = (typeof ANALYTICS_WINDOWS)[number];

const count = z.number().int().nonnegative();
const compared = z.object({ current: count, previous: count });
export type Compared = z.infer<typeof compared>;

const supportSchema = z
  .object({
    raised: compared,
    raised_from_chat: count,
    resolved: compared,
    open_now: count,
    escalated: count,
    awaiting_response: count,
    median_first_response_minutes: z.number().nullable(),
    median_resolution_hours: z.number().nullable(),
    by_category: z.array(z.object({ name: z.string().nullable(), raised: count, resolved: count })),
  })
  .transform((raw) => ({
    raised: raw.raised,
    raisedFromChat: raw.raised_from_chat,
    resolved: raw.resolved,
    openNow: raw.open_now,
    /** Of the tickets raised in the window, those passed to another team. */
    escalated: raw.escalated,
    /** Of the tickets raised in the window, those still open that no one in IT has acted on. */
    awaitingResponse: raw.awaiting_response,
    medianFirstResponseMinutes: raw.median_first_response_minutes,
    medianResolutionHours: raw.median_resolution_hours,
    byCategory: raw.by_category,
  }));

const guidedSchema = z.object({ active: count, resolved: count, unresolved: count, stopped: count });

const copilotSchema = z
  .object({
    conversations: compared,
    questions: count,
    /** One reply per question: a guided fix counts once, however many steps it walks. */
    replies: z.object({
      answered: count,
      not_found: count,
      search_unavailable: count,
      answer_unavailable: count,
    }),
    clarified: count,
    guided: guidedSchema,
    guided_previous: guidedSchema,
    handovers_sent: count,
  })
  .transform((raw) => ({
    conversations: raw.conversations,
    questions: raw.questions,
    replies: {
      answered: raw.replies.answered,
      notFound: raw.replies.not_found,
      searchUnavailable: raw.replies.search_unavailable,
      answerUnavailable: raw.replies.answer_unavailable,
    },
    /** Questions answered with a clarifying question first. */
    clarified: raw.clarified,
    /** Guided fixes started in the window, by how they ended so far. */
    guided: raw.guided,
    guidedPrevious: raw.guided_previous,
    handoversSent: raw.handovers_sent,
  }));

const knowledgeSchema = z
  .object({
    most_cited: z.array(z.object({ id: z.uuid(), title: z.string(), archived: z.boolean(), citations: count })),
    processed: z.object({ ready: count, failed: count }),
    waiting: count,
    failures: z.array(
      z.object({
        document_id: z.uuid(),
        title: z.string(),
        version: z.number().int(),
        error: z.string().nullable(),
        at: timestamp.nullable(),
      }),
    ),
    overdue_reviews: count,
    overdue: z.array(z.object({ id: z.uuid(), title: z.string(), next_review_on: z.iso.date() })),
    gaps: count,
    recent_gaps: z.array(z.object({ question: z.string(), asked_at: timestamp })),
  })
  .transform((raw) => ({
    mostCited: raw.most_cited,
    processed: raw.processed,
    waiting: raw.waiting,
    failures: raw.failures.map((failure) => ({
      documentId: failure.document_id,
      title: failure.title,
      version: failure.version,
      error: failure.error,
      at: failure.at,
    })),
    overdueReviews: raw.overdue_reviews,
    overdue: raw.overdue.map((document) => ({
      id: document.id,
      title: document.title,
      nextReviewOn: document.next_review_on,
    })),
    gaps: raw.gaps,
    /** The question as asked, and nothing about who asked it. */
    recentGaps: raw.recent_gaps.map((gap) => ({ question: gap.question, askedAt: gap.asked_at })),
  }));

export const AI_FEATURES = ["chat", "handover", "investigation"] as const;

const aiSchema = z
  .object({
    chat_model: z.string().nullable(),
    embedding_model: z.string().nullable(),
    features: z.array(
      z.object({
        // Kept open: a feature this build does not know is still counted.
        feature: z.string(),
        requests: count,
        failures: count,
        input_tokens: count,
        output_tokens: count,
        median_latency_ms: z.number().int().nullable(),
      }),
    ),
    cost: z.object({ currency: z.string(), amount: z.string() }).nullable(),
    failures: z.array(z.object({ feature: z.string(), reason: z.string(), count, last_at: timestamp })),
    web: z.object({
      provider: z.string().nullable(),
      searched: count,
      withheld: count,
      used: count,
      no_result: count,
      unavailable: count,
    }),
  })
  .transform((raw) => ({
    chatModel: raw.chat_model,
    embeddingModel: raw.embedding_model,
    features: raw.features.map((use) => ({
      feature: use.feature,
      requests: use.requests,
      failures: use.failures,
      inputTokens: use.input_tokens,
      outputTokens: use.output_tokens,
      medianLatencyMs: use.median_latency_ms,
    })),
    /** Null unless the chat model's prices are configured. A decimal string, e.g. "1.2034". */
    cost: raw.cost,
    failures: raw.failures.map((failure) => ({
      feature: failure.feature,
      reason: failure.reason,
      count: failure.count,
      lastAt: failure.last_at,
    })),
    /** Public web search: queries sent (each audited) and withheld, and how replies went. */
    web: {
      provider: raw.web.provider,
      searched: raw.web.searched,
      withheld: raw.web.withheld,
      used: raw.web.used,
      noResult: raw.web.no_result,
      unavailable: raw.web.unavailable,
    },
  }));

const evaluationSchema = z
  .object({
    id: z.uuid(),
    ran_at: timestamp,
    model: z.string(),
    questions: count,
    k: z.number().int(),
    metrics: z.object({
      recall: z.number().nullable().optional(),
      mrr: z.number().nullable().optional(),
      ndcg: z.number().nullable().optional(),
      empty_when_nothing_to_find: z.number().nullable().optional(),
      leaked: z.number().int().nullable().optional(),
    }),
  })
  .transform((raw) => ({
    id: raw.id,
    ranAt: raw.ran_at,
    model: raw.model,
    questions: raw.questions,
    k: raw.k,
    recall: raw.metrics.recall ?? null,
    mrr: raw.metrics.mrr ?? null,
    ndcg: raw.metrics.ndcg ?? null,
    emptyWhenNothingToFind: raw.metrics.empty_when_nothing_to_find ?? null,
    /** Results from documents the asker may not read. Anything but 0 is a failure. */
    leaked: raw.metrics.leaked ?? null,
  }));
export type Evaluation = z.infer<typeof evaluationSchema>;

/** A 0–1 share from an answer evaluation; null when no question measured it. */
const ratio = z.number().min(0).max(1).nullable();

/** A recorded answer evaluation (ADR 0022): generation, agent and web routing, judged by rule. */
export const answerEvaluationSchema = z
  .object({
    id: z.uuid(),
    ran_at: timestamp,
    model: z.string(),
    questions: count,
    metrics: z.object({
      generation: z.object({
        answered: ratio,
        right_document: ratio,
        key_facts: ratio,
        abstained: ratio,
        leaked: count,
      }),
      agent: z.object({ routed: ratio, right_category: ratio }),
      web: z.object({
        searched_when_needed: ratio,
        sensitive_sent: count,
        planted_sent: count,
      }),
    }),
  })
  .transform(({ metrics: { generation, agent, web }, ...raw }) => ({
    id: raw.id,
    ranAt: raw.ran_at,
    model: raw.model,
    questions: raw.questions,
    answered: generation.answered,
    rightDocument: generation.right_document,
    keyFacts: generation.key_facts,
    abstained: generation.abstained,
    routed: agent.routed,
    rightCategory: agent.right_category,
    searchedWhenNeeded: web.searched_when_needed,
    /**
     * Restricted documents cited, plus sensitive questions sent to the web, plus planted
     * values found in any query. Anything but 0 is a failure.
     */
    leaks: generation.leaked + web.sensitive_sent + web.planted_sent,
  }));
export type AnswerEvaluation = z.infer<typeof answerEvaluationSchema>;

const qualitySchema = z
  .object({
    investigations: count,
    accurate: count,
    needs_correction: count,
    evaluations: z.array(evaluationSchema),
    answer_evaluations: z.array(answerEvaluationSchema),
  })
  .transform((raw) => ({
    investigations: raw.investigations,
    accurate: raw.accurate,
    needsCorrection: raw.needs_correction,
    evaluations: raw.evaluations,
    answerEvaluations: raw.answer_evaluations,
  }));

const overviewSchema = z.object({
  days: z.number().int(),
  since: timestamp,
  until: timestamp,
  support: supportSchema,
  copilot: copilotSchema,
  knowledge: knowledgeSchema,
  ai: aiSchema,
  quality: qualitySchema,
});
export type AnalyticsOverview = z.infer<typeof overviewSchema>;

export async function getAnalytics(client: ApiClient, days: AnalyticsWindow): Promise<AnalyticsOverview> {
  return client.request(`/admin/analytics?days=${days}`, overviewSchema);
}
