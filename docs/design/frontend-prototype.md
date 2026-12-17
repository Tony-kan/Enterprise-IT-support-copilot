# IT Support Copilot (ITSC) frontend prototype: design and build spec

The clickable prototype of the employee and IT screens. IT Support Copilot
(ITSC) is the product name shown in the UI, and the assistant is called
Copilot in running text (it was called Copilot until 2026-12-14); CRDG, the fictional reference customer of
[PROJECT_OVERVIEW.md §6](../../PROJECT_OVERVIEW.md#6-fictional-reference-customer),
is the organization it runs for.

**Status:** a prototype, being replaced screen by screen. Chat, my tickets,
the ticket queue, the knowledge library and search now run on the backend,
and a model writes Copilot's answers (roadmap step 6). The other screens run
on typed sample data in `frontend/src/mocks`, read through
`frontend/src/services`, and save nothing. The UI says so in its header. Each
screen is replaced, service by service, as the backend gains the endpoints.

This document adapts a design handed over as a standalone build spec. Where
the two differ, this one reflects the repository; the
[overview](../../PROJECT_OVERVIEW.md) wins over both.

## 0. How the original spec was adapted

| Original spec | In this repository | Why |
|---|---|---|
| React 18 + Vite + React Router, plain CSS tokens | Next.js 16 App Router, Tailwind 4, shadcn/ui (Base UI), TanStack Query, Motion | Existing stack (CLAUDE.md) |
| Custom `SideNav`, stacks above content when narrow | shadcn `Sidebar`, restyled to the tokens; collapses to icons, slides in as a sheet on small screens | Keeps the scaffolded shell and gives a better small-screen pattern |
| "Tenant" chip | "Organization" chip | Single-organization deployment ([ADR 0008](../adr/0008-single-organisation-deployment.md)) |
| CRDG in South Africa, 186 stores, 4 DCs (Rosebank, Menlyn, Umhlanga, Stellenbosch; JNB/CPT/DBN gateways) | CRDG in Malawi: 11 outlets, 3 warehouses, head office (Old Town, Limbe, Mzuzu, Zomba, Mangochi, Kanengo; LLW/BLZ/MZU gateways). Volumes scaled to ~950 IT users | Overview §6 is authoritative |
| Lerato Mokoena, Sipho Dlamini, Thandiwe Nkosi, Naledi Khumalo, Pieter van Wyk | Chikondi Banda, Kondwani Phiri, Tiwonge Mwale, Mphatso Chirwa, Yamikani Gondwe | Fictional names that fit the setting |
| Store 214, 118, 207, 331, 090 | Store 04, 07, 09, 11, 12 | Two-digit codes for 15 facilities |
| `/it/workspace/:id`, `/it/knowledge`, `/it/analytics` | `/workspace/[incidentId]`, `/knowledge`, `/analytics` | Flat routes, as already scaffolded; the sidebar groups areas by audience |
| `/chat` is the default route | `/` redirects to `/chat` | Same |
| — | `/admin` was a planned area until roadmap step 10 (§5.7) | Specified in overview §5.3; not part of the original design |
| Sample data unlabelled outside footers | A prototype notice in the header on every screen | Overview §20.11: keep built and shown apart |

## 1. Product summary

IT Support Copilot is an AI support copilot for a retail group's IT team.

| Audience | Screens |
|---|---|
| Employees (store staff, office, warehouse staff) | Chat with guided troubleshooting, My tickets, mobile chat |
| IT team (technicians, knowledge owners, leads) | Incident workspace + handover, Knowledge sources, Analytics & evaluation |

Principles:

- **Moderate agent visibility.** Always show what Copilot is doing
  (classifying → finding sources → guiding step N of M → resolved / handed
  off), never raw model internals.
- **Every answer cites a source** (KB article, policy, catalogue item, alert).
- **Copilot suggests, humans decide.** Technician actions need an explicit Accept.
- **Neutral product brand.** CRDG appears in the organization chip, not the skin.
- **Warm and approachable** for non-technical staff: plain language, large
  targets, soft tones.

## 2. Design tokens

Defined in `frontend/src/app/globals.css`. shadcn's semantic variables map onto
the palette (`--primary` is terracotta, `--sidebar` is the warm grey), and the
palette itself is exposed as Tailwind colours. The terracotta accent is named
`terra` because shadcn already uses `accent` for a neutral hover colour.

| Token (original) | Tailwind | Value |
|---|---|---|
| `--bg` | `bg-background` | `#F7F4EF` |
| `--surface`, `--surface-2` | `bg-surface`, `bg-surface-2` | `#FFFFFF`, `#FBF9F5` |
| `--sidebar` | `bg-sidebar` | `#EFEAE2` |
| `--bubble-user` | `bg-bubble-user` | `#EADFD3` |
| `--line`, `--line-soft`, `--line-input`, `--line-strong` | `border-line`, … | `#E5DED3`, `#ECE6DC`, `#CFC4B6`, `#DCD3C6` |
| `--ink`, `--ink-2`, `--ink-3` | `text-ink`, `text-ink-2`, `text-ink-3` | `#2B2622`, `#3B3430`, `#4A423B` |
| `--muted` | `text-muted-foreground` | `#6B625A` |
| `--accent` | `bg-terra` | `#B5562F` (fills, white text) |
| `--accent-text` | `text-terra-text` | `#9E4826` (terracotta text) |
| `--accent-ink`, `--accent-soft`, `--accent-border` | `text-terra-ink`, `bg-terra-soft`, `border-terra-border` | `#7E3819`, `#F4E3D9`, `#E8C9B8` |
| ok | `ok`, `ok-ink`, `ok-soft`, `ok-border` | `#2F6B4A`, `#1F4A33`, `#E3EFE6`, `#C3DCC9` |
| warn | `warn-ink`, `warn-soft`, `warn-border`, `warn-dot` | `#6E4300`, `#FBEBCF`, `#F0D7A8`, `#B07A12` |
| info | `info`, `info-ink`, `info-soft`, `info-border` | `#2D5B8A`, `#1E3F61`, `#E2ECF5`, `#C3D6E8` |
| danger | `danger-ink`, `danger-soft` | `#7F231E`, `#F7E1DE` |

Rules:

- Terracotta text uses `text-terra-text`, never `bg-terra`'s value.
- Status pills: `*-soft` background with `*-ink` text (`<Pill tone>`).
- Priority pills: P2 danger, P3 warn, P4 neutral.

Typography: **Source Sans 3** for UI and **Source Code Pro** for IDs, codes,
versions and log timestamps (`.mono` / `font-mono`), both via `next/font`.

| Role | Size / line-height / weight |
|---|---|
| Page title (h1) | 30px / 1.1 / 700 |
| Card title (h2) | 22px / 1.2 / 700 (18–20px for section headings) |
| Body | 16px / 1.5 / 400 |
| Secondary | 15px |
| Meta and labels | 13–14px, muted |
| KPI value | 28–30px / 1.15 / 700 |

Text is at least 13px, except 12px inside pills. Labels are sentence case.

Spacing 4–40px; page padding `28px clamp(16px, 3vw, 40px)`. Radius: pills
999px, buttons and inputs 10px, list rows 12–14px, cards 16px. Card shadow
(active or important cards only): `shadow-card`. **Touch targets are at least
44px** (`size="touch"` / `"icon-touch"` on `Button`).

Icons: Lucide, stroke, `currentColor`; decorative icons are `aria-hidden`. No
emoji. Product mark: `<ProductMark />`.

## 3. Shell and routes

| Route | Screen | Sidebar group |
|---|---|---|
| `/` | Redirects to `/chat` | — |
| `/chat` | Chat with Copilot (live since roadmap step 6; `?c=` opens a conversation) | For employees |
| `/tickets` | My tickets | For employees |
| `/tickets/new` | Raise a ticket | For employees |
| `/search` | Search knowledge (live since roadmap step 4) | For employees |
| `/queue` | Ticket queue (live since roadmap step 2) | For IT |
| `/workspace` | Redirects to `/workspace/INC-48213` | For IT |
| `/workspace/[incidentId]` | Incident workspace | For IT |
| `/knowledge` | Knowledge sources | For IT |
| `/analytics` | Analytics & evaluation (live since roadmap step 10) | For IT |
| `/admin` | Administration (live since roadmap step 10) | For IT |
| `/auth/error` | Sign-in failed (outside the shell; `?error=` gives the reason) | — |
| `/auth/signed-out` | Signed out (outside the shell) | — |

Sidebar (`frontend/src/components/app-shell`): product mark, "IT Support Copilot" / the
organization's name, the two groups (items 44px, active item
white, semibold, `aria-current="page"`; an unbuilt area's page says "Planned"), and the
signed-in person at the bottom, with a sign-out button. Since roadmap step 1
the person is the real signed-in user (name, most specific role, department),
and each group lists only the areas their roles allow. The header carries the
prototype notice.

Signed-out pages use a split layout modelled on BidMind's sign-in page. The
app's own (`frontend/src/components/auth`: sign-in failed, signed out) and the
local identity provider's sign-in, MFA and error pages (Keycloak theme in
`infrastructure/keycloak/themes/itsc`) share it, so signing in looks like one
product throughout:

- **Brand panel (left, `lg` and up):** Copilot's mark, a decorative picture of a
  guided fix ending either fixed or handed to IT (bars stand in for text, so
  nothing is invented), a one-line tagline, a short description and three
  feature pills. It sits on a faded grid with a terracotta glow, and ends with
  the organization's name and the prototype notice.
- **Action column (right):** at most 384px wide, holding the heading, an error
  alert when something failed, and the form or one dark full-width button. On
  the provider's page it holds Keycloak's own forms (username and password,
  MFA code, MFA setup with its QR code) restyled with the app's tokens and
  self-hosted Source Sans 3.
- **Small screens:** the brand panel collapses to the mark above the action
  column, and the prototype notice moves below it.

Passwords and MFA are entered only on the identity provider's page, never on
the app's ([ADR 0011](../adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).
In a deployment that page is the organization's own (Entra ID, Okta, ...),
styled by its IT team; the theme is for local development and demos.

## 4. Shared components

> Changed by the minimal UI pass: see [§11](#11-minimal-ui-pass), which wins
> where they differ.

In `frontend/src/components/common` unless noted. Add each with the first
screen that needs it.

| Component | Notes |
|---|---|
| `Button` (`components/ui`) | `default` (terracotta), `secondaryOutline` (white, input border; `aria-pressed` turns it terracotta-soft), `dark`, `ghostLink`; sizes `touch`, `icon-touch` |
| `Pill` | tones `ok`, `warn`, `info`, `danger`, `neutral`, `accent`; 13px/600 |
| `Mono`, `IdBadge` | Source Code Pro span; IdBadge is mono on terra-soft, 8px radius |
| `Segmented` | toggle group with `aria-pressed` (scenario pills, date ranges, impact) |
| `Tabs` | `role="tablist"`, arrow keys, active tab bold with a 3px terracotta underline |
| `ProgressDots` | N bars 22×6px: done ok, current terracotta, upcoming line |
| `StageTimeline` | vertical: dot (done filled ok, active white with 3px terracotta ring, pending white with border), connector, label, detail, tag (Done / Now / Next) |
| `StepperBar` | horizontal 4-stage progress for tickets |
| `KpiCard` | label, value, delta (ok-ink) |
| `BarRow` | label / % bar / value, HTML not canvas |
| `ChatBubble` | user (right, bubble-user, radius 16 16 4 16) and assistant (left, white, border, radius 4 16 16 16, product mark avatar) |
| `PageHeader` | h1, subtitle, actions |
| Card surface | white, 1px `border-line`, 16px radius |

## 5. Screens

> The minimal UI pass in [§11](#11-minimal-ui-pass) changes every screen
> below. Where the two differ, §11 wins.

### 5.1 Chat with Copilot (`/chat`): workflows A–D

**Live since roadmap step 6** ([ADR 0016](../adr/0016-grounded-answers-with-cited-sources.md)).
The scenario prototype described below was removed: the switcher, sample
scenarios, step cards, outcome cards, the state machine and `/m/chat`. Chat
now answers from the approved documents the person may read and, since
roadmap step 7, guides a problem one step at a time
([ADR 0017](../adr/0017-guided-troubleshooting-as-a-langgraph-workflow.md)).
and, since step 8, hands it to IT with what was said and tried
([ADR 0018](../adr/0018-handover-to-it-drafted-then-confirmed.md)).
What remains below is the original scenario design, kept for reference.
The built screen:

- The page fills the window and never scrolls as a whole. The conversation
  scrolls inside its own area, with the composer fixed below it.
- One centred column of at most 720px. The header is "Chat with Copilot",
  with the conversation's title (one line) once one is open, and "Hand to IT"
  once there is something to hand over.
- The person's conversations sit in a 256px rail to the left of the column
  when the content area is at least 1040px wide (a container query, so the
  navigation's state does not matter): "New conversation" at the top, then
  titles under Today, Yesterday, Previous 7 days and Older, the open one
  marked (`aria-current="page"`). The rail's list scrolls on its own.
  Narrower, the header offers two icon buttons, "Your conversations", which
  opens the same list in a drawer from the left, and "New conversation"
  once one is open. A list
  that fails to load says so and offers a retry; it does not show the person
  as having none.
- Composer: a textarea of 2-2000 characters. Enter sends and Shift+Enter
  starts a new line. The hint says never to type a password. A question that
  fails to send goes back in the box, with an alert.
- While Copilot works, the question shows at once with "Looking through the
  IT documents…" (`role="status"`).
- Each reply is worded from its evidence state; only `answered` shows model
  text. Citations `[n]` link to the numbered sources below the answer. Each
  source shows its title, its section and page, and "Open the document", or
  that it is no longer available. A warning appears when a cited document is
  past its review date. A note appears when matching by meaning was
  unavailable.
- `not_found` offers "Hand this to IT" on the latest reply.
  `search_unavailable` and `answer_unavailable` offer "Ask again".
  `answer_unavailable` lists the documents found.
- Public web search (step 11, ADR 0021), when the backend has it on:
  - An answer from the web opens with an info-coloured note: no approved
    document covers this, it comes from public web pages and not company
    procedure, and to check with IT before changing settings or installing
    anything. "Public web sources" lists each cited page with its site, its
    date ("Date unknown" when there is none) and "Open the page", which
    opens a new tab. The answer offers "Hand this to IT".
  - Under any other reply where the web was considered, one muted line says
    how it went: searched with nothing reliable; could not check (with "Ask
    again" when nothing was found); or not searched because the question
    holds details that stay inside the organization.
  - The handover review lists the public pages an answer came from.
- Guided troubleshooting (step 7):
  - A problem gets one step at a time. What the problem most likely is
    (cited) comes first. Then a card shows "Step N of M" with progress
    dots, the step with its citations, and one "From {document} · {section}"
    line per source with "Open the document". The waiting step
    has a terracotta border and two equal buttons, **That fixed it** and
    **Still not working**, with "Or tell Copilot what happened, in the box
    below."
  - The person's choice appears at once as their bubble, with "One
    moment…", and the next step replaces the buttons. A choice that could
    not be recorded raises an alert and reloads the conversation; the
    question box is left alone.
  - A vague message gets one clarifying question, shown as plain text.
  - When a step fixes it: "Good, that sorted it." When every step fails,
    or the guide changed part-way, the reply says which and offers "Hand
    this to IT".
- Handing over to IT (step 8):
  - "Hand to IT" (header) or "Hand this to IT" (latest reply) opens a panel
    in place of the composer: "Hand this to IT", or "Add this to INC-n"
    when the conversation's earlier ticket is still open. While Copilot
    prepares it: "Preparing what IT will see…".
  - For a new ticket the person checks the title, "Who is affected?" (Just
    me, My team, Customers are waiting), the affected system or device, and
    can add anything else. An update shows only the last of these.
  - "What IT will see" lists where it goes (team and category), what they
    said, what they tried and how each step went, steps not tried, the
    documents Copilot used and the suggested next step. A note says when
    Copilot could not suggest the title, impact or team.
  - "Send to IT" (or "Add to INC-n") and Cancel. Nothing is sent before
    that. If the conversation moved on meanwhile, the panel offers "Prepare
    it again"; if it was already sent, Close.
  - The conversation then shows "Sent to {team} as INC-n, with what you
    said and tried. They'll reply on the ticket." (or "Added to INC-n…"),
    with the ticket's title and current status, linking to it.
  - On the ticket, the handover note lists the documents Copilot used that
    the reader may open.

Two columns that wrap: conversation (`flex: 999 1 520px`) and the "What Copilot
is doing" rail (`flex: 1 1 300px`, `bg-surface-2`, left border).

Conversation, top to bottom:

1. Header: "Chat with Copilot", subtitle "Describe the problem in your own
   words. Copilot finds the fix or gets the right person on it." Right: a
   status pill with `role="status"`: guiding (accent) "Guiding you · step N of
   M", resolved (ok) "Resolved", ticket (info) "Handed to {team}".
2. **Prototype scenario switcher**: dashed box labelled "Prototype scenario",
   pills A–D. Selecting one resets the conversation. Shown in development
   builds or with `?demo=1`.
3. User bubble (`ask`).
4. Assistant bubble (`intro`) and "Based on N CRDG sources · see the panel on
   the right".
5. Completed steps, indented 44px: check icon, "Step n · {title}", "You said:
   {answer}".
6. Current step card: "Step N of M" (terra text) and ProgressDots, h2 title,
   body, "From {src}" (mono), option buttons.
7. Outcome card, replacing the step card:
   - Resolved: ok-soft card, "Sorted. You're back up and running.", the
     scenario's `resolved` text, "Was this helpful?" Yes / Not really.
   - Ticket: white card with terracotta border, heading, IdBadge, note, a
     two-column `<dl>` (Team, Priority, What happens next, Sent with the
     ticket = "Your words + N steps you tried"), primary link "View in My
     tickets" → `/tickets`.
8. "Start this scenario again" ghost link, only once there is an outcome.
9. Composer: input (visually hidden label "Message Copilot", placeholder
   "Reply, or describe a different problem…"), attach button
   (`aria-label="Attach a screenshot"`), Send. **Visual only**: Send is a TODO.

Rail:

- "What Copilot is doing": StageTimeline with four stages:
  1. Understand the problem: "Classified as {category}" (done)
  2. Find trusted answers: "{n} approved sources matched" (done)
  3. Guide you through it: "Step N of M: {title}" (active), then "{k} of M
     steps tried" (done) once there is an outcome
  4. `finalStage` ("Fix it, or hand to IT"; C: "Submit the request"): pending,
     then "Resolved, no ticket needed" or "{ticketId} sent to {team}"
- "How I read this": Category, Priority, Confidence % with a thin meter.
- "Sources I'm using": `{id (mono, terra text), title}`.
- Guardrail note (shield icon, sidebar background): the scenario's `guard`.

State machine (pure, unit-tested):

```ts
type Outcome = null | "resolved" | "ticket";
type ChatState = { scenarioId; step: number; done: DoneStep[]; outcome: Outcome };

choose(option):
  done.push({ n: step + 1, title: steps[step].title, result: option.label })
  next     → step += 1
  resolved → outcome = "resolved"
  ticket   → outcome = "ticket"
```

A and D: every step offers "That fixed it" (resolved) and "Done, still not
working" (next); the last step offers "That fixed it" and "Still not
working" (ticket). B and C have their own options (see `src/mocks/scenarios.ts`).
The chat opens on **D**.

Below 600px `/chat` takes the mobile layout of §5.3: the status strip under
the header, quick replies pinned to the bottom, and the rail behind a "What
Copilot is doing" disclosure.

### 5.2 My tickets (`/tickets`, `/tickets/new`)

**Live since roadmap step 2.** The screen now runs on the tickets API, and
what follows was the prototype's starting point. Differences:

- **New ticket** keeps the two inputs of the minimal pass: what is happening
  and who is affected. Its first line becomes the title. There is no category
  field, because IT sets category and team when triaging, and no duplicate
  hint until real matching exists. The confirmation shows the real reference
  and priority.
- **Detail** shows the priority and status pill, a one-line headline, the
  progress bar, how a ticket was resolved (when it was), Team / With / Affects,
  "What you wrote", the history in plain sentences, **Add an update** and
  **It's fixed, close this**. The two actions are offered when the API's
  `actions` allow them.

**Ticket queue (`/queue`, For IT).**

- **List:** the same two panes. A segmented filter offers Unassigned / Mine /
  All open / Resolved and closed, and the choice is kept in `?view=`. Rows
  show priority and status pills, the reference, title, requester and
  department, age, and who has the ticket.
- **Detail:** the ticket from IT's side, which adds "Raised by" and internal
  notes on a warm tint labelled "Internal note". A **Triage** panel holds:
  - quick actions: Take it, Start work, Resolve… (asks how it was resolved),
    and Reopen or Close on a resolved ticket;
  - selects for With, Priority, Category and Team, and a field for the
    affected service, saved together with **Save changes**.
- **Composer:** "Reply or add a note" opens it, with a Reply / Internal note
  toggle.

- Header: "My tickets", subtitle "Everything you've asked IT for, and where
  it's up to.", primary **Raise a ticket** (→ `/tickets/new`).
- Two columns: list (`flex: 1 1 320px`) and detail or form (`flex: 999 1 520px`).
- List: filter chips "Open · 2" / "Closed · 2" (active chip dark). Rows are
  buttons (2px border, terracotta when selected, `aria-pressed`): ID (mono,
  muted) and status pill, title (16/600), "{team} · {updated}". The selected
  ticket is in the URL (`/tickets?ticket=ID`) so other screens can link to it;
  without one, the first open ticket (INC-48213) is selected.
- Detail: IdBadge, status pill and "opened" meta; h2 title; StepperBar over
  `flow` at `at` (a closed ticket shows every stage done); `<dl>` Team / With / Priority on surface-2; "What Copilot told
  IT" (summary on the page background, note "Written from your chat, so you
  don't have to repeat yourself."); "Updates" timeline (mono time, who, text);
  "Add an update" textarea, **Send update** and **It's fixed, close this**
  (visual only, and only on open tickets).
- New ticket (`/tickets/new`):
  - "Raise a ticket", and a note linking to Chat ("Most problems are quicker
    in Chat with Copilot…").
  - Duplicate banner (info): "This may already be reported — INC-48213 'Card
    reader not found' is open for 4 outlets. Add your store to it instead of a
    new ticket?"
  - Fields: What's it about? (select from `TICKET_CATEGORIES`), Where?
    (prefilled "Store 04 · Old Town, Lilongwe"), Short summary, What's
    happening? (textarea), Who's affected? (segmented: Just me / My team /
    Customers are waiting; default the last), "Add a photo or screenshot"
    (dashed button, visual only), **Submit ticket** / Cancel. What it's about
    and the summary are required; a missing one is named under its field.
  - Submit → confirmation: check icon, "Ticket INC-48230 logged", "Copilot
    sorted it to {team} as {P2 (customers affected) | P3 (team affected) |
    P4 (one person)}.", Back to my tickets. The team follows what it's about
    (`CATEGORY_TEAM`): Store Systems for tills, PIN pads and scanners.

### 5.3 Mobile chat (`/m/chat`, 390×844 reference)

**Removed in roadmap step 6**, with the scenario prototype. `/chat` works at
every width. This section is kept as a reference for step 7.

Scenario D only, full-height column, outside the app shell:

- Header (white): back button (44px, `aria-label="Back"`, → `/chat`), product
  mark, "Copilot" / "Store 04 · Old Town".
- Status strip, toned by state: "Guiding you · step N of 4 · P2" →
  "Resolved" → "Handed to Store Systems · P2".
- Scrolling thread: user bubble, assistant bubble, compact done rows
  ("{title} · still not working"), current step card (dots, title, body,
  source).
- Outcome: resolved card ("Till 3 is trading again") or ticket card
  (INC-48213, P2, "Track this ticket" → `/tickets`, "Start again").
- Fixed bottom bar: two quick replies **That fixed it** / **Still not
  working** (primary), 48px tall; composer with a dark round send button.
  Bottom padding for `env(safe-area-inset-bottom)`.

### 5.4 Incident workspace (`/workspace`): workflow E

**Live since roadmap step 9**
([ADR 0019](../adr/0019-technician-investigations-and-past-resolutions.md)).
The sample incident, its confidence figures, affected-outlet table, log and
asset evidence, accepted actions and handover tab were removed: no data
exists for them. What remains below is the original design, kept for
reference. The built screen:

- Two panes (`Panes`). The list is "Incident workspace", "N open tickets
  assigned to you" and the same rows as the queue. A failed list says so
  with a retry; with none, it says "Nothing is assigned to you." and points
  to the ticket queue. `?ticket=INC-n` opens any ticket, so the queue's
  "Investigate with Copilot" link lands here.
- The ticket reads as in the queue, with **Investigate with Copilot**
  between what the requester wrote and the triage panel:
  - A sentence on what Copilot reads (documents the technician may read,
    tickets IT has resolved), that nothing on the ticket changes, and that
    only they see it. An optional "What should Copilot look into?" and
    **Investigate** (then **Investigate again**); while it works, "Looking
    through documents and resolved tickets…" (`role="status"`).
  - The latest investigation: when, and the focus; **Most likely cause**
    (terracotta border) and **Suggested next steps**, both with `[n]`
    citations linking to numbered **Sources**. Documents read as in chat;
    past tickets show "INC-n · title", their status and "How it was
    resolved", linking to the ticket in the queue. "Copilot suggests. You
    decide what to do."
  - `not_found`, `search_unavailable` and `answer_unavailable` are worded
    as in chat, the last listing what was found. A note appears when
    matching by meaning was unavailable.
  - "Was this investigation accurate?" Accurate / Needs correction
    (`aria-pressed`), saved at once.
  - A last investigation that fails to load says so with a retry; asking
    for a new one still works.
- Triage (queue and workspace) gains **Escalate…**: "Pass it to" (every
  team but the ticket's own), "Note for them" (at least 10 characters,
  only IT sees it) and **Escalate**, then "Escalated to {team}. It's back
  in their queue, unassigned." A refusal is shown and the note kept.

The original design:

- Two columns: Queue (`flex: 1 1 260px`) and Incident (`flex: 999 1 560px`,
  left border).
- Queue "My queue · 5 open": static cards (ID mono, priority pill, title, SLA
  line). The current item has a terracotta border; "Response in 18 min" is
  warn-ink.
- Incident header: IdBadge, pills "P2 · Trading impact" (danger) and "Response
  due in 18 min" (warn), "Opened 09:42 by Copilot for Chikondi Banda"; h1 title;
  chips "Linked: …" and "Assigned to you · Store Systems L2".
- Tabs: Investigation | Handover summary.

Investigation:

1. Status strip "Copilot investigation": the four `investigation` stages, the
   last one active.
2. **Most likely cause** (terracotta border): "Confidence 82% · hypothesis 1 of
   2", explanation, citation chips (mono), and an "Also possible" row with the
   alternative, its confidence and why it is less likely.
3. **Affected outlets** table in a scroll container (min-width 560): Outlet,
   Ticket, Tills down, Firmware, Hardware, First report (right-aligned, mono).
4. **Evidence Copilot gathered**: type badge (Change / Log / Asset / Vendor),
   text, mono reference.
5. **Suggested next steps**, caption "Copilot suggests. You decide. Nothing runs
   without you." Each has an Accept ↔ Accepted toggle (`aria-pressed`,
   named "Accept: {title}");
   accepted rows turn ok-soft. The first is accepted by default.
6. "Was this investigation accurate?" Accurate / Needs correction
   (single-select) and a confirmation ("Thanks. This feeds the weekly
   evaluation." / "Thanks. Tell Copilot what was wrong in the handover notes.").

Handover summary:

- Strip: "To **Store Systems L3 · night shift** · drafted by Copilot, edited by
  you" and "Updated with your accepted steps".
- Sections: Situation · Likely cause · Already tried · **Actions in flight**
  (the accepted suggestions; empty state "None yet. Accept steps on the
  Investigation tab and they appear here.") · Open questions for L3 ·
  Contacts.
- **Send handover** → "Sent to night shift" and status "Handover added to
  INC-48213 and the 3 linked tickets." (visual only; nothing is posted).
  **Copy as text** writes a plain-text version with
  `navigator.clipboard.writeText`, and says so if the browser refuses.
- An unknown incident id shows "Incident not found". The route is
  prerendered for the sample incidents (`generateStaticParams`).

State `{ tab, accepted: Record<actionId, boolean>, feedback, sent }`, shared
between the tabs. The accepted-actions → handover mapping is a pure,
unit-tested function.

### 5.5 Knowledge sources (`/knowledge`)

**Replaced in roadmap step 3 by the live Knowledge library**, for IT
administrators. What follows was the prototype and is kept for reference:
sources, sync and ingestion stages come back with real data in step 4.

The library uses two panes:

- **List:** an In use / Archived filter. Each row shows the title, a "Review
  due" pill when overdue, "category · version · owner" and "Read by: …".
- **Detail:**
  - category, status and review pills, the title and the summary;
  - notices when a document is archived or due a review;
  - Who can read it / Owner / Last reviewed / Next review;
  - **Download** the current file;
  - **Edit details and access** (one form with the audience as Everyone, or
    departments and roles to tick), **Upload a new version** and
    Archive / Restore;
  - the Versions list, with downloads.
- **Add a document** uses the same form plus the file.
- **Since step 4:** a "Search" box in the detail shows the processing state
  (waiting, processing, "Searchable · N passages", or "Not processed" with
  the reason) and offers Reprocess. List rows carry a pill while a document
  is not searchable, and the screen refreshes itself while processing runs.
- **Since step 5:** a searchable document that could not be embedded says
  "Found by its words only, not by meaning." with the reason; Reprocess
  tries again.

**Search knowledge (`/search`, every role):** one search field and a Search
button, with the query kept in `?q=`. Each result shows the title, "May be
out of date" when due a review, heading and page, and a snippet with matches
marked (rendered as text, never HTML), then "Open the document". The
messages differ by case:

- **No match:** "No approved document you can read matches …". Hidden
  documents are never hinted at.
- **Failed search:** says plainly that this is not the same as finding
  nothing, and offers a retry.
- **Meaning unavailable** (since step 5): results still show, above them a
  warning that they match the person's words only and that passages worded
  differently may be missing. A passage found by meaning alone may have no
  highlight; the subtitle says only words that match are highlighted.

- Header: "Knowledge sources", subtitle "What Copilot may answer from. Every
  answer cites one of these.", primary **Add a source** (visual only).
- KPI row (auto-fit, min 170px): Sources connected · Items indexed · **Need
  attention** (warn card) · Last full sync.
- Two columns: source list (`flex: 999 1 480px`) and detail (`flex: 1 1 380px`).
- List rows are selectable buttons: name, "{kind} · {items} · {audience}",
  status pill, sync time.
- Detail: status pill, name, "{kind} · {path (mono)}"; **Ingestion** pipeline,
  five stages with a dot (done ok, warn amber, active terracotta, todo grey)
  and a right-aligned note; **Needs attention** issue cards (doc name mono,
  reason, fix button and Exclude); `<dl>` Who can see answers from it / Sync
  schedule / Owner / Cited this week; **Re-sync now** (→ "Re-sync queued",
  per source) and **Test a question**.
- Opens on Store Systems runbooks. Footer "Sample data for the prototype."
- Add a source, Test a question and the issue buttons are visual only;
  Re-sync only changes its label.

### 5.6 Analytics & evaluation (`/analytics`)

**Live since roadmap step 10**
([ADR 0020](../adr/0020-administration-and-analytics-from-recorded-facts.md)).
The sample figures, the weekly chart and the invented release gates are
gone: every figure is counted by the backend from what the application
recorded, for IT administrators only.

- Header: "Analytics & evaluation", the window in the subtitle, and a
  segmented range of 7, 30 or 90 days.
- Key figures, without cards: tickets raised and resolved (each against the
  window before), open now, conversations, guided fixes that worked (of
  those finished), and median first response and time to resolve.
- **What people report**: a BarRow per category, as a share of the tickets
  raised. **How tickets moved**: raised through handover, escalated, still
  waiting for IT, and handovers sent.
- **Copilot's replies**: one per question, by evidence state, with
  clarifying questions as their own row. A guided fix counts once however
  many steps it walks. The note says a restricted document reads like no
  document.
- **Knowledge gaps** is the focal card: how many questions found no
  document, and the latest as asked, never with who asked. It links to the
  knowledge library. Chat's not-found reply tells employees about this.
- **Most cited documents**, and **Document processing**: processed, failed,
  waiting and past review date, with the latest failures and the documents
  due for review.
- **AI use and cost**: a table per feature (chat, handover, investigations)
  of requests, failures, tokens and median time, and why requests failed.
  Cost shows only when the chat model's prices are configured. **Public web
  search** says it is off, or counts queries sent, answers from public
  pages, searches with nothing reliable, searches that could not be done
  (warn colour) and questions not sent because they held internal details.
- **Answer quality**: technicians' ratings of investigations, recorded
  search evaluations (Recall@k, MRR, NDCG, restricted results shown) and,
  since step 12, recorded answer evaluations
  ([ADR 0022](../adr/0022-answer-evaluation-judged-by-rule.md)): answered,
  right document, key facts, declined, right route, right category, web
  searched when needed, and leaks. A run that showed a restricted document,
  or sent anything sensitive to the web, is flagged. With none recorded,
  each says how to record one.

### 5.7 Administration (`/admin`)

**Live since roadmap step 10.** For IT and organization administrators.
Tabs:

- **Teams and categories**: each team with its open tickets and the
  categories routed to it; each category with its team. IT administrators
  rename, retire or bring back a team, edit a category's name and team,
  retire or bring back a category, and add either. Organization
  administrators see the same lists without the controls. A refused change
  (for example retiring a team that still receives a category) is shown on
  its row.
- **People**: search and a role filter, each person's department, roles and
  when they were last seen, 50 at a time; departments with their head
  count. Read only: the identity provider owns them.
- **Audit log**: newest first, filtered by area, with "Show older entries".
- **AI and services**: chat and embedding models, endpoint host, whether
  prices are set, storage and background processing, public web search (on
  or off; when on, the sites searched, what is never sent and how recent a
  page must be for a question about what is current), and the backend
  readiness card. No secret is shown.

## 6. Data

Every screen now runs on the backend. `frontend/src/mocks` keeps only the
fictional CRDG's name and the demo text for a new ticket.

## 7. Responsive behaviour

- Breakpoints come from content: `flex-wrap` rows and `auto-fit` grids, no
  fixed widths except the sidebar and the 390px mobile reference.
- Narrow screens: the chat rail goes below the conversation, the ticket list
  above the detail, the queue above the incident, the source list above the
  detail.
- Grids use `repeat(auto-fit, minmax(160–220px, 1fr))`.
- Wide tables scroll inside an `overflow-x: auto` box.

## 8. Accessibility

> Changed by the minimal UI pass: see [§11](#11-minimal-ui-pass), which wins
> where they differ.

- Real elements: `button`, `a href`, `input` with `label`, `fieldset` with
  `legend`, `table` with `th scope`.
- Toggles, segmented controls and selectable rows use `aria-pressed`; tabs use
  `role="tablist"`/`"tab"`, `aria-selected` and arrow keys.
- The chat status pill and the mobile status strip are `role="status"`; new
  assistant steps are announced.
- Icon-only buttons have `aria-label`; decorative SVG is `aria-hidden`; charts
  are `role="img"` with a summary label.
- Focus ring: 2px terracotta outline, 2px offset, on `:focus-visible`.
- Contrast: all text at least 4.5:1; no `bg-terra` colour as text on the page
  background.
- `prefers-reduced-motion`: Motion runs with `reducedMotion="user"` and CSS
  transitions are cut to nothing.

## 9. Build order

Each step is a complete screen with its sub-pages, checked and committed on
its own:

1. Foundation: tokens, fonts, shell, sample data, services, this document. **Done.**
2. Chat with Copilot, including the small-screen layout and `/m/chat`. **Done.**
3. My tickets: list, detail, new ticket and confirmation. **Done.**
4. Incident workspace: queue, investigation, handover. **Done.**
5. Knowledge sources. **Done.**
6. Analytics & evaluation. **Done.**

## 10. Acceptance checks

> Changed by the minimal UI pass: see [§11](#11-minimal-ui-pass), which wins
> where they differ.

- Every route renders; the sidebar highlights the right item with
  `aria-current="page"` and shows the right person for employee and IT routes.
- Chat (prototype, removed in roadmap step 6): every scenario reaches every
  outcome its options allow; the status pill, dots, rail stages and "N of M
  steps tried" stay in step; switching scenario resets; "Start this scenario
  again" works.
- Scenario D's ticket card links to `/tickets`, where INC-48213 is selected
  with the matching summary and log.
- New ticket: the duplicate banner shows; the impact choice changes the
  priority in the confirmation; Cancel and Back return to the detail view.
- Workspace: Accept toggles survive switching tabs; "Actions in flight" lists
  exactly the accepted actions, or the empty state; Send changes its label and
  shows the status; Copy writes plain text.
- Knowledge: selecting a source updates the detail, the pipeline dots and the
  issues; Re-sync becomes "Re-sync queued" per source.
- Analytics: the range updates the title and all five KPIs; charts fit any
  width.
- No horizontal page scroll at 360px; tables scroll inside their boxes.
- Every flow works from the keyboard with a visible focus ring.
- Lint, typecheck, tests and build pass; the chat state machine and the
  accepted-actions → handover mapping have unit tests.

## 11. Minimal UI pass

A second handover revised the design for a quieter UI. This section records
what was adopted, where the repository kept or changed something and why, and
the order it was built in. It wins over §2–§5 and §10 where they differ.

### 11.1 Principles

1. One job per screen: a single focal element, everything else secondary.
2. Detail on demand: sources, evidence, history and summaries sit behind a
   text toggle (`aria-expanded`) or `<details>`, closed by default.
3. Fewer containers: content sits on the page background. Only the focal card
   gets a surface and `shadow-focal`. Lists use hairlines or a selected-row
   tint (`shadow-row`), not bordered boxes.
4. Fewer status signals: one progress indicator per context; status as a dot
   and words rather than pills where possible.
5. Plain sentences over metadata grids.
6. At most one filled terracotta button in view.

### 11.2 Tokens and shared parts

| Change | Where |
|---|---|
| `--line-button` (#d4c9bb) on secondary buttons; `shadow-focal`, `shadow-row` | `globals.css`, `button.tsx` |
| Focal card, list row, divider list, group label classes | `components/common/surfaces.ts` |
| `Disclosure`: text toggle plus region, closed by default, controllable | `components/common/disclosure.tsx` |
| `StatusDot`: 8px dot plus words; tone ink and bold only when it needs attention | `components/common/status-dot.tsx` |
| `KpiStat` replaces `KpiCard`: no card, 2px hairline on the left | `components/common/kpi-stat.tsx` |
| `BarRow`: label and value on one line, 6px bar below at full width | `components/common/bar-row.tsx` |
| `ProgressDots` 16×4px; tabs underline in ink, 2px | shared components |
| Page titles 24px on list screens; page padding `32px clamp(16px, 4vw, 56px)` | `PageHeader`, `(app)/layout.tsx` |
| Sidebar: the organization's name under the product name; the separate chip is gone | `app-sidebar.tsx` |

### 11.3 Decisions

Adopted as revised unless listed here.

| Revision | In this repository | Why |
|---|---|---|
| Chat send button filled terracotta | Unfilled icon button inside the composer | Steps in B and C already show a filled option; a filled Send would break the one-filled-button rule the revision sets |
| Knowledge: one primary fix button per issue | Fix buttons are secondary | A source can have several issues (Store Systems runbooks has two); filled buttons would break the one-filled-button rule |
| Knowledge: lower-case the audience in "Visible to …" | Lower-cased except the pronoun I and acronyms | "IT team only" must not become "iT team only" (`lib/text.ts`) |
| Remove "Was this helpful?" from the resolved card | Kept as one quiet line ("Did this help? Yes / No") | The Employee rating on Analytics needs a source; the line does not compete with the card |
| Weekly bars `#E6C9B9`, last bar accent | Kept `--terra-tint` (#de9470) | `#E6C9B9` is about 1.5:1 against white and the bars fade out; #de9470 passed the dataviz palette checks (§5.6) |
| Weekly bars up to 28px wide | Up to 24px | The dataviz mark spec caps bar thickness at 24px |
| Weekly chart: labels on first and last bars only | Kept, plus the hover readout and "Show as a table" | Every value stays reachable without colour or hover |
| Remove the release-gates footnote | The thresholds move into "See past runs" | "All release gates passed" should say what the gates are |
| Sipho Dlamini, Thandiwe Nkosi, Naledi Khumalo; stores 214, 118, 207, 331 | Kondwani Phiri, Tiwonge Mwale, Mphatso Chirwa; stores 04, 07, 09, 11 | §0 adaptations still apply |
| 3,412 / 14,086 / 39,950 conversations | 386 / 1,612 / 4,540 | Volumes stay scaled to CRDG's size (§0) |
| `/it/...` routes | Flat routes | §0 |
| New ticket: "Sent to Store Systems" for any description | Same, marked as a prototype shortcut | Routing will come from the backend's classifier; the prototype does not guess a team from free text |
| Nav min height 900px | Not applied | The sidebar already fills the viewport |

### 11.4 Build order

1. Foundation: tokens, shared parts, sidebar, this section. **Done.**
2. Chat with Copilot and `/m/chat`. **Done.**
3. My tickets. **Done.**
4. Incident workspace. **Done.**
5. Knowledge sources. **Done.**
6. Analytics & evaluation. **Done.**

### 11.5 Acceptance checks

- Chat has no right rail: one centred column of at most 720px, one progress
  indicator (step label and dots).
- "How Copilot worked this out" toggles the details with `aria-expanded` and
  closes when the scenario changes or restarts.
- A and D troubleshooting answers have equal (secondary) weight; B and C
  primary options are filled.
- No screen shows more than one filled terracotta button at a time.
- Tickets: Open and Closed groups; a headline sentence; "What Copilot told IT"
  closed by default; the update box appears only after "Add an update";
  closed tickets show no actions.
- New ticket has exactly two inputs (description, who's affected), and the
  duplicate link opens INC-48213.
- Workspace: stores and evidence start closed and toggle independently;
  accepted actions still flow into Handover › In progress.
- Knowledge: issues above ingestion; no KPI cards; row status is dot and words.
- Analytics: four KPI stats with no cards; past runs hidden until toggled.
- List rows have no borders; only focal cards carry `shadow-focal`.
