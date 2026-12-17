# HTTP API

The frontend talks to the backend only through this REST API. When an
endpoint is added or changed, update this file in the same commit.

The browser never calls the backend directly. It calls `/api/v1/*` on the
Next.js server, which attaches the signed-in person's access token and
forwards the request ([ADR 0011](../adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).

## Conventions

| Topic | Convention | State |
|---|---|---|
| Base path | `/api/v1` | Decided |
| Format | JSON request and response bodies | Decided |
| Validation | Pydantic models on the backend, Zod schemas on the frontend | Decided |
| CORS | Allowed origins come from the backend `CORS_ORIGINS` setting. The app itself no longer needs it: its calls arrive from the Next.js server. | Implemented |
| Authentication | OIDC bearer access token (`Authorization: Bearer …`) on every endpoint except health. Validated against the identity provider's signing keys, issuer, audience and lifetime ([ADR 0011](../adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)) | Implemented |
| Identity | The caller's user, department and roles come from the authenticated token, never from a request parameter | Implemented |
| Roles | `employee`, `it_technician`, `it_administrator`, `org_administrator` (overview §5), assigned by the identity provider. A route that needs one depends on `require_any_role`; refusals are audited. | Implemented |
| Errors | RFC 9457 problem details (`application/problem+json`), see below and [ADR 0009](../adr/0009-rfc-9457-problem-details-for-errors.md) | Implemented |
| Pagination | Not yet needed | Open |

## Interactive documentation

Outside production the backend serves its OpenAPI schema and Swagger UI:

- http://localhost:8000/docs
- http://localhost:8000/openapi.json

Production disables both.

## Endpoints

| Method | Path | Auth | Description | State |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | None | Liveness check. Returns `{"status": "ok"}`. | Implemented |
| `GET` | `/api/v1/health/ready` | None | Readiness check. `{"status": "ok", "database": "ok"}`, or 503 when the database does not answer. | Implemented |
| `GET` | `/api/v1/identity/me` | Bearer | The signed-in person (below). The first call records them locally; later calls keep that record in step with their token. | Implemented |

| `POST` | `/api/v1/tickets` | `employee` | Raise a ticket: `{description, impact, title?}`. 201 with the ticket and a `Location` header. | Implemented |
| `GET` | `/api/v1/tickets/mine` | `employee` | The caller's tickets, most recently changed first. `state=open\|closed\|all`, `limit`, `offset`. | Implemented |
| `GET` | `/api/v1/tickets/queue` | IT | Every ticket, most urgent then oldest first. `state`, `assigned=me\|unassigned\|any`, `team_id`, `limit`, `offset`. | Implemented |
| `GET` | `/api/v1/tickets/options` | IT | Teams, categories and technicians to choose from when triaging. | Implemented |
| `GET` | `/api/v1/tickets/{ref}` | Bearer | One ticket with its history, e.g. `INC-1001`. Requesters see their own only, without internal notes. | Implemented |
| `POST` | `/api/v1/tickets/{ref}/comments` | Bearer | A reply, or `internal: true` for an IT-only note. | Implemented |
| `POST` | `/api/v1/tickets/{ref}/close` | Requester | The requester closes their own ticket ("It's fixed"). | Implemented |
| `PATCH` | `/api/v1/tickets/{ref}` | IT | Triage and progress: `status`, `priority`, `assignee_id`, `team_id`, `category_id`, `affected_service`, `resolution`. Send only what changes; `null` clears. | Implemented |
| `POST` | `/api/v1/tickets/{ref}/escalate` | IT | Pass an open ticket to another team: `{team_id, note}` (note 10-3000 characters). It becomes unassigned and logged. 409 `ticket_not_open` or `ticket_closed`; 422 `same_team` or `unknown_reference`. | Implemented |

| `GET` | `/api/v1/knowledge/documents` | IT admin | The library. `status=active` (default) or `archived`. | Implemented |
| `POST` | `/api/v1/knowledge/documents` | IT admin | Multipart: `file` plus `title`, `summary`, `category_id`, `owner_id` (defaults to the uploader), `visibility` (`everyone`\|`restricted`), repeated `department_ids` and `roles`, `last_reviewed_on`, `next_review_on`, `note`. 201 with the document. | Implemented |
| `GET` | `/api/v1/knowledge/documents/{id}` | IT admin | One document with every version. | Implemented |
| `PATCH` | `/api/v1/knowledge/documents/{id}` | IT admin | Metadata and audience; send only what changes. `department_ids` and `roles` replace the whole list. | Implemented |
| `POST` | `/api/v1/knowledge/documents/{id}/versions` | IT admin | Multipart `file` and optional `note`: a new current version. | Implemented |
| `POST` | `/api/v1/knowledge/documents/{id}/archive`, `/restore` | IT admin | Withdraw a document, or bring it back. | Implemented |
| `GET` | `/api/v1/knowledge/documents/{id}/file` | Readers | The current file for anyone allowed to read the document; `?version=n` for IT admins only. | Implemented |
| `GET` | `/api/v1/knowledge/options` | IT admin | Categories, departments, possible owners and roles for the library forms. | Implemented |
| `POST` | `/api/v1/knowledge/documents/{id}/reprocess` | IT admin | Process the current version again. | Implemented |
| `GET` | `/api/v1/retrieval/search` | Any role | Search the documents the caller may read, by keyword and by meaning. `q` (2-200 characters), `limit` (1-50, default 10). | Implemented |

| `GET` | `/api/v1/agent/conversations` | `employee` | The caller's conversations, most recent first: `{conversations: [{id, title, updated_at}]}`. `limit` (1-100, default 30). | Implemented |
| `POST` | `/api/v1/agent/conversations` | `employee` | Ask a first question: `{question}` (2-2000 characters). 201 with the conversation, answered, and a `Location` header. | Implemented |
| `GET` | `/api/v1/agent/conversations/{id}` | Owner | One conversation with its messages and sources. | Implemented |
| `POST` | `/api/v1/agent/conversations/{id}/messages` | Owner | Send a message: `{question}`. 200 with the whole conversation. Stops any troubleshooting steps in progress. | Implemented |
| `POST` | `/api/v1/agent/conversations/{id}/step-results` | Owner | Say whether the waiting step worked: `{step, result}`, `result` being `fixed` or `not_fixed`. 200 with the whole conversation; 409 `step_not_current` if that step is not waiting. No model is called. | Implemented |
| `POST` | `/api/v1/agent/conversations/{id}/handovers` | Owner | Prepare what would be sent to IT. 201 with the draft (below). Writes no ticket; 409 `nothing_to_hand_over` when nothing happened since the last handover. | Implemented |
| `POST` | `/api/v1/agent/tickets/{ref}/investigations` | IT | Ask Copilot to look into a ticket: `{focus}` (optional, at most 500 characters). 201 with the investigation (below). Changes nothing on the ticket. | Implemented |
| `GET` | `/api/v1/agent/tickets/{ref}/investigations` | IT | The caller's latest three investigations of the ticket, newest first: `{investigations: [...]}`. | Implemented |
| `PUT` | `/api/v1/agent/tickets/{ref}/investigations/{id}/verdict` | IT | `{verdict}`, `accurate` or `needs_correction`. 404 `investigation_not_found` unless it is the caller's. | Implemented |
| `POST` | `/api/v1/agent/conversations/{id}/handovers/{handover_id}/send` | Owner | Send it: `{title, impact, affected_service, details}`. Raises the ticket, or adds to the conversation's open one. 200 with the whole conversation; 404 `handover_not_found`; 409 `handover_already_sent`, `handover_out_of_date` or `ticket_closed`. | Implemented |

| `GET` | `/api/v1/admin/people` | Admins | Everyone who has signed in, by name, with department and roles as of their last sign-in: `{people, total}`. `q` (name, username or email), `role`, `limit` (1-200, default 50), `offset`. | Implemented |
| `GET` | `/api/v1/admin/departments` | Admins | Departments with how many people are in each. | Implemented |
| `GET` | `/api/v1/admin/teams` | Admins | Support teams, active first: `{id, name, retired_at, open_tickets, categories}`. | Implemented |
| `POST` | `/api/v1/admin/teams` | IT admin | `{name}` (2-60 characters). 201; 409 `name_taken`. | Implemented |
| `PATCH` | `/api/v1/admin/teams/{id}` | IT admin | `{name?, retired?}`. 404 `team_not_found`; 409 `name_taken`, or `team_in_use` while an active category still routes to it. | Implemented |
| `GET` | `/api/v1/admin/categories` | Admins | Ticket categories, active first: `{id, name, default_team, retired_at, open_tickets}`. | Implemented |
| `POST` | `/api/v1/admin/categories` | IT admin | `{name, default_team_id?}`. 201; 409 `name_taken`; 422 `unknown_reference` for a retired or unknown team. | Implemented |
| `PATCH` | `/api/v1/admin/categories/{id}` | IT admin | `{name?, default_team_id?, retired?}`. Send only what changes; `default_team_id: null` routes to no team. 404 `category_not_found`; 409 `name_taken`; 422 `unknown_reference`. | Implemented |
| `GET` | `/api/v1/admin/audit` | Admins | The audit log, newest first: `{entries, next_cursor}`. `area` (`identity`, `knowledge`, `agent`, `admin`), `actor_id`, `before` (a `next_cursor`), `limit`. 422 `invalid_cursor`. | Implemented |
| `GET` | `/api/v1/admin/system` | Admins | Models, model endpoint host, whether prices are set, storage and background processing, and `web_search` (`provider`, null when off; `depth`, `max_results`, `include_domains`, `exclude_domains`, `blocked_terms`, `max_age_days`). Never a secret. | Implemented |
| `GET` | `/api/v1/admin/analytics` | IT admin | Support, Copilot, knowledge, AI use and quality over `days` (7, 30 or 90; 422 `invalid_window`). Below. | Implemented |

"IT" means `it_technician` or `it_administrator`; "IT admin" means
`it_administrator`; "Admins" means `it_administrator` or
`org_administrator`. The module router under `/api/v1/ingestion` is
mounted, with no routes yet. "Owner" means the
person who started the conversation; anyone else, administrators included,
gets 404 `conversation_not_found`.

### Tickets

Visibility and the rules below are decided by the backend
([ADR 0012](../adr/0012-ticket-visibility-and-organisation-data.md)).

- **Visibility.** A ticket the caller may not see answers 404
  `ticket_not_found`, exactly like one that does not exist.
- **Statuses.** `logged` → `assigned` → `in_progress` → `resolved` → `closed`.
  - Assigning a logged ticket makes it `assigned`, and unassigning moves it
    back to `logged`.
  - Moving an unassigned ticket to `in_progress` assigns it to the caller.
  - A `resolved` ticket can be reopened to `in_progress`.
  - `closed` is final: changes and comments answer 409 `ticket_closed`.
  - Any other move answers 409 `invalid_status_change`.
- **Resolution.** Resolving or closing needs a `resolution`, otherwise 422
  `resolution_required`. The requester closing their own ticket is the
  exception.
- **References.** Assignees must hold `it_technician`, and teams and
  categories must exist, otherwise 422 `unknown_reference`. Setting a
  category with a default team also sets the team when none is set.
- **Starting priority** comes from `impact`: `customers` P2, `team` P3, `me` P4.
- **Each ticket response has `actions`**, what the caller may do now
  (`comment`, `add_note`, `close`, `manage`). The UI uses it to decide what to
  offer; the API enforces the same rules regardless.
- **`events`** is the ticket's history. Each event has a `kind`
  (`created`, `comment`, `note`, `status`, `assignment`, `priority`, `team`,
  `category`, `service`, `resolution`, `handover`, `escalation`), an
  `author` (null for the system), `internal`, a `body` and `data`. For example, `{from, to}` on
  changes.
  - A ticket raised from chat has `via: "copilot"`, `category` and `team` in
    its `created` event's `data`.
  - A `handover` event (system, not internal) is the handover note from chat:
    `body` lists what was tried and a suggested next step, and `data` has
    `conversation_id` and `sources: [{document_id, title, heading}]`. Sources
    are filtered for each reader: only documents the reader may open are
    listed
    ([ADR 0018](../adr/0018-handover-to-it-drafted-then-confirmed.md)).
  - An `escalation` event (internal) is a technician's note for the team the
    ticket was passed to: `data` is `{from, to}` (team names). The requester
    sees only the `team` event that comes with it.
- **Resolved tickets are searched** when a technician investigates another
  ticket ([ADR 0019](../adr/0019-technician-investigations-and-past-resolutions.md)).
  Write the resolution for the next technician, as well as for the
  requester.

### `GET /api/v1/identity/me`

```json
{
  "id": "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
  "username": "kondwani.phiri",
  "display_name": "Kondwani Phiri",
  "email": "kondwani.phiri@crdg.example",
  "department": { "id": "5646cca7-7e0b-4da6-a307-a0041756ad47", "name": "Information Technology" },
  "roles": ["employee", "it_technician"]
}
```

`department` is null when the token names none. `roles` lists only product
roles and may be empty: the person is signed in but may use nothing.

### Knowledge library

Files go to S3-compatible storage
([ADR 0013](../adr/0013-document-storage-through-the-s3-api.md)).

- **Who may download a document**
  ([`permissions.py`](../../backend/app/modules/knowledge/permissions.py),
  the rule retrieval will reuse):
  - the document must be active;
  - the caller must hold at least one product role;
  - then either the document is for `everyone`, or the caller's department
    or one of their roles is listed.

  Everyone else gets 404 `document_not_found`, exactly like a missing
  document. IT administrators can open every document and every version.
- **Uploads** must be PDF, DOCX, TXT or MD, checked by content.
  - A refused upload answers 422 with `unsupported_file_type`,
    `file_content_mismatch`, `unsafe_file` (encrypted, macros, zip bomb) or
    `upload_rejected` (empty).
  - Too large is 413 `file_too_large`; the limit is `UPLOAD_MAX_BYTES`,
    25 MB by default.
  - A document's owner must hold an IT role (422 `invalid_document`
    otherwise).
- **Storage** that is switched off or unreachable answers 503
  `storage_unavailable`, and nothing is stored.
- **Processing.** Each version has `processing_status` (`queued`,
  `processing`, `ready`, `failed`), with `processing_error`, `processed_at`
  and `chunk_count` ([ADR 0014](../adr/0014-background-processing-and-keyword-search.md)).
  A failed version says why: no text found (scans need OCR, which is not
  available), unreadable file, or processing not started.
- **Search by meaning.** `embedding_model` names the model a ready version's
  passages were embedded with. When it is null the version is found by
  keyword only, and `embedding_error` says why: no model configured, or the
  provider refused or could not be reached
  ([ADR 0015](../adr/0015-hybrid-retrieval-with-gemini-embeddings.md)).
  Reprocess tries again.
- **`review_due`** is true once `next_review_on` has passed. Answers from
  such a document will warn that it may be out of date (§18.7).
- **Audit.** Creating, updating, adding versions, archiving and restoring
  are audited. Audience changes record the audience before and after.

### Search

`GET /api/v1/retrieval/search?q=…` returns `{query, semantic, results}`. Each
result has `document_id`, `title`, `version`, `heading`, `page`, `snippet`,
`score` and `review_due`.

- **Ranking** ([ADR 0015](../adr/0015-hybrid-retrieval-with-gemini-embeddings.md)).
  Passages are ranked by keyword (at least half of the query's words) and by
  meaning (embedding similarity above a floor), and the two rankings are
  fused. `score` is the fused score: higher is better, and it is comparable
  only within one response.
- **`semantic`** says whether search by meaning took part: `used`;
  `not_configured` when the server has no embedding model; `unavailable`
  when the model could not embed the query just now. In the last two cases
  the results come from keywords only. `unavailable` is degraded, not
  failed: say so, because passages worded differently may be missing.

- **Which passages.** Only the current, processed version of active
  documents the caller may read is searched, through the same rule as
  downloads. There is no administrator exception.
- **Hidden documents.** A document outside the caller's audience never
  appears, so "restricted" reads exactly like "no match" (§18.7).
- **Highlights.** `heading` and `snippet` wrap each matching word in
  `\u0002` … `\u0003`. Render them as text, highlighting between the
  markers; they are never HTML. A passage found by meaning alone may have no
  highlight.
- **Limits.** At most two passages per document; an empty list when nothing
  matches. A query of only common words ("the and of") matches nothing by
  keyword.

### Chat

A conversation is `{id, title, created_at, updated_at, messages}`; `title`
is the first question, shortened. Each message has `id`, `speaker` (`user`
or `assistant`), `kind`, `text`, `evidence`, `semantic`, `created_at`,
`sources`, `step`, `ticket`, `web` and `web_sources`.

- **`kind`** says what the message is
  ([ADR 0017](../adr/0017-guided-troubleshooting-as-a-langgraph-workflow.md)).
  - From the person: `question` (typed) or `step_result` (`text` is "That
    fixed it" or "Still not working").
  - From Copilot: `answer`, worded from `evidence` (below); `clarify`, one
    question back to the person, in `text`; `step`, one troubleshooting
    step; `resolved`, a step fixed it; `unresolved`, the steps ended without
    fixing it and IT is needed; `handed_over`, a ticket was raised from the
    conversation; `ticket_updated`, the conversation's open ticket got a
    handover note. These last four have no `text`: word them from `kind`.
- **`ticket`** is set on `handed_over` and `ticket_updated`: `{ref, title,
  status, team}`, as the ticket stands now.
- **`step`** is set on steps, step results and how the steps ended:
  `{procedure_id, number, total, intro, awaiting}`.
  - `intro` (first step only) says what the problem most likely is, with
    citations.
  - `awaiting` is true on the one step waiting for a result; offer "That
    fixed it" and "Still not working" there only.
  - On `unresolved`, `number` is the last step tried. When it is below
    `total`, the steps were cut short because the guide behind the next
    one changed or can no longer be read by the person.
- A step's `sources` are those the steps were written from, numbered as
  every step cites them; `cited` marks the ones this step uses.
Answers are written only from documents the caller may read
([ADR 0016](../adr/0016-grounded-answers-with-cited-sources.md)).

- **`evidence`** (answers and steps) says what stands behind the reply
  (§18.7). Word an answer from it; show its `text` only for `answered`.
  Steps are always `answered`.
  - `answered`: `text` is the answer, citing its sources as `[n]`.
  - `not_found`: no approved document the caller may read answers it. A
    restricted document reads exactly like none. `text` is null.
  - `search_unavailable`: the documents could not be searched, so it is not
    known whether they cover the question. Offer to ask again.
  - `answer_unavailable`: documents were found (`sources`), but no answer
    could be written just now. Show them and offer to ask again.
- **`semantic`** is the same as in search: whether matching by meaning took
  part in finding the sources.
- **`sources`** are the passages given to the model, numbered as the answer
  cites them: `number`, `document_id`, `title`, `version`, `heading`,
  `page`, `last_reviewed_on`, `review_due`, `cited` and `available`.
  - `cited`: the answer relies on it. List only cited sources under an
    answer.
  - `review_due`: the document is past its review date, so the answer may
    be out of date.
  - `available`: the caller may still open the document; it may have been
    archived or restricted since the answer.
- **`web`** says how a public web search went for the reply
  ([ADR 0021](../adr/0021-public-web-search-from-the-employees-own-words.md)),
  or is null when none was considered (web search off, or the question is
  about the organization).
  - `used`: the answer comes from public web pages. It cites `web_sources`,
    not `sources`, and is not company procedure: label it so.
  - `no_result`: searched, but nothing usable answered it.
  - `unavailable`: the search could not be done. Never word it as nothing
    found; offer to ask again.
  - `withheld`: not searched, because the question holds details that stay
    inside the organization.
- **`web_sources`** are the public pages a `used` answer was written from:
  `number`, `url` (always http or https), `title`, `site`, `published_on`
  (may be null) and `cited`. Open them in a new tab with `noopener`.
- **Text** is plain text: paragraphs, numbered steps ("1.") and `[n]`.
  Render it as text, never as HTML or Markdown.
- **Handing over to IT**
  ([ADR 0018](../adr/0018-handover-to-it-drafted-then-confirmed.md)).
  The draft is `{id, update, title, impact, affected_service, category,
  team, classified, said, steps, next_step, sources, web_pages}`:
  - `update` is the open ticket this adds to (`{ref, title, status, team}`),
    or null for a new ticket. For an update, `title`, `impact` and
    `affected_service` are the ticket's own, and only `details` is used when
    sending.
  - `title`, `impact`, `affected_service` and `category` are Copilot's
    suggestions; `category` is always one of the organization's, and `team`
    is where it goes. `classified` is false when Copilot could not suggest
    them (the title is then the first thing the person said).
  - `said` is what the person wrote, quoted as the description. `steps` are
    `{text, result}`, `result` being `fixed`, `not_fixed` or null for a step
    not tried. `next_step` is the suggested next step for IT. `sources` are
    `{document_id, title, heading}`, documents the person may open.
    `web_pages` are `{title, url}`, the public pages Copilot's latest answer
    came from; IT's note lists them as not company procedure.
  - Show the draft, let the person change it, and send it only when they
    confirm. If anything is said in the conversation in between, sending
    answers 409 `handover_out_of_date`: prepare it again.
- **Timing.** A question waits for the whole answer (a few seconds; at most
  `LLM_TIMEOUT_SECONDS` per attempt). The question is stored first, so after
  a failed request, read the conversation again.

### Investigations

Copilot's look into a ticket, for the technician who asked
([ADR 0019](../adr/0019-technician-investigations-and-past-resolutions.md)).
It is `{id, ticket_ref, created_at, focus, evidence, semantic, cause, steps,
documents, tickets, verdict}`.

- **Whose.** Only the technician who asked sees it. It was written from the
  documents they may read; anyone else gets an empty list and 404.
- **`evidence`** as in chat. `answered`: `cause` (may be null) and `steps`,
  each citing sources as `[n]`. `not_found`: nothing the technician may
  read, and no resolved ticket, covers it. `search_unavailable`: searching
  by meaning failed and nothing was found by keyword. `answer_unavailable`:
  sources were found (listed), but nothing could be written just now.
- **Sources** are numbered together, documents first. `documents` have the
  same shape as a chat source. `tickets` are `{number, ref, title, status,
  resolution, cited}`, as each past ticket stands now. For `answered`, list
  only those with `cited`.
- **Timing.** One model call, a few seconds; none when nothing is found.

### Administration and analytics

[ADR 0020](../adr/0020-administration-and-analytics-from-recorded-facts.md).

- **People and roles are read only.** The identity provider owns them; they
  change here when the person next signs in.
- **Retired teams and categories** keep their tickets, but triage,
  escalation, category routing and Copilot's handover suggestions no longer
  offer them. Setting one on a ticket is 422 `unknown_reference`.
- **Public web searches are audited** as `agent.web_search.sent`
  (`{provider, query, recent}`: the exact text sent) and
  `agent.web_search.withheld` (`{reason}` only, never the text).
- **Admin changes are audited** as `admin.team.created`,
  `admin.team.updated`, `admin.category.created` and
  `admin.category.updated`. `details` holds the name and a `changes` object
  of `{from, to}` pairs.
- **`GET /admin/analytics?days=7`** returns:

  | Part | What it holds |
  |---|---|
  | `support` | `raised` and `resolved` as `{current, previous}` (`previous` is the window before), `raised_from_chat`, `open_now`, `escalated` and `awaiting_response` (both of the tickets raised in the window), `median_first_response_minutes`, `median_resolution_hours` (null with nothing to measure), and `by_category` (`name` null for uncategorised) |
  | `copilot` | `conversations` (`{current, previous}`), `questions`, `replies` by evidence state (one per question: a guided fix counts once, not once per step), `clarified` (questions answered with a clarifying question), `guided` and `guided_previous` by procedure status, and `handovers_sent` |
  | `knowledge` | `most_cited` documents; `processed` (`ready`, `failed`) and `waiting`; the latest `failures`; `overdue_reviews` and `overdue`; and `gaps` with `recent_gaps` (`{question, asked_at}`, never who asked) |
  | `ai` | `chat_model`, `embedding_model`, and `features` (`chat`, `handover`, `investigation`), each with `requests`, `failures`, `input_tokens`, `output_tokens` and `median_latency_ms`. `cost` is `{currency, amount}`, the amount a decimal string, or null unless `LLM_INPUT_PRICE_PER_MILLION` and `LLM_OUTPUT_PRICE_PER_MILLION` are set. `failures` is reasons with a count and the last time, including `web_search` failures. `web` is `{provider, searched, withheld, used, no_result, unavailable}`: queries sent and withheld, and replies by how the web search went |
  | `quality` | `investigations`, `accurate`, `needs_correction`, the latest recorded retrieval `evaluations` (`{ran_at, model, questions, k, metrics}`) and `answer_evaluations` (the same, with `k` null and `metrics` holding `generation`, `agent` and `web`; ADR 0022) |

## Authentication errors

| Status | `code` | When | What the client does |
|---|---|---|---|
| 401 | `unauthenticated` | No token, or an invalid one (expired, wrong issuer or audience, bad signature). `WWW-Authenticate: Bearer`, with `error="invalid_token"` when a token was sent. | Sign in again |
| 403 | `forbidden` | Signed in, but without a role the route requires. Recorded in the audit log. | Show "no access"; do not retry |
| 503 | `identity_provider_unavailable` | The provider's signing keys could not be fetched, or (from the Next.js server) a token refresh could not reach the provider | Retry later; the person is not signed out |

The Next.js server adds three of its own, in the same format:

| Status | `code` | When |
|---|---|---|
| 403 | `cross_site_request` | A state-changing request without this app's `Origin` |
| 502 | `backend_unreachable` | The backend did not answer |
| 503 | `session_unavailable` | The session store (Redis) did not answer |

## Error format

Every error response has the media type `application/problem+json` and this
shape:

```json
{
  "type": "about:blank",
  "title": "Unprocessable Content",
  "status": 422,
  "code": "validation_failed",
  "detail": "The request is not valid.",
  "errors": [
    { "location": ["body", "count"], "message": "Input should be a valid integer", "type": "int_parsing" }
  ]
}
```

- `code` is stable and machine-readable; clients branch on it, not on `title`.
- `detail` is safe to show to a user. It is omitted when there is nothing to
  add to `title`.
- `errors` appears on validation failures only. It never echoes the submitted
  value, which may be a password or other sensitive input.
- Unexpected server errors return 500 with `code: "internal_error"` and a
  generic `detail`. The cause is logged on the server, never sent to the client.
