# 0021. Public web search, from the employee's own words, when the documents cannot answer

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

The organization's documents will never cover everything employees ask.
What an HTTP status means, how a public product behaves, what the latest
release is: those are on the public web. PROJECT_OVERVIEW.md §18 adds public
web search as a second tier, behind the documents. ADR 0007 put it behind a
provider interface, with Tavily first.

The risk is the reverse of retrieval's. Retrieval must not show an employee
a document they may not read. Web search must not send the provider anything
that belongs inside the organization (§18.4): addresses, host names, people,
secrets, internal document text. It must also not let a web page, which
anyone can write, act as an instruction.

Two facts about this application shape the answer:

- The understanding call (ADR 0017) already writes a standalone search query.
  But it reads the conversation, and earlier replies quote internal documents.
  A model-written query could carry their words out.
- The model's own judgement is not a control. Whatever decides what may leave
  has to be the application's own code (CLAUDE.md, "Authorization lives in
  application code").

## Decision

- **Off unless the organization switches it on.** `TAVILY_ENABLED=true` with
  `TAVILY_API_KEY` set. Switched on without a key, the backend refuses to
  start, rather than treat every search as "no results". With it off, chat
  behaves exactly as before.
- **Understanding names a scope.** The understanding call adds one line:
  `SCOPE: organization, general or current`. It is read like the other lines.
  - **organization:** the organization's own policies, systems, accounts,
    people or configuration. Never searched outside.
  - **general:** general technical knowledge.
  - **current:** what is latest or recent in public.
  - Anything missing or unreadable is **organization**. The default keeps
    the question inside.
- **When the web is searched.** Two new workflow nodes, `search_web` and
  `answer_web`, are reached only by conditional edges (§18.3). The web is
  searched at most once a turn.
  - A **general** question goes to the web only when the documents found
    nothing, or the answer written from them was not an answer (`NO_ANSWER`,
    or it cited nothing).
  - A **current** question goes to the web first, since documents and models
    both go out of date. If the web gives no answer, the documents are
    searched as usual.
  - An answer from the documents is never replaced by one from the web.
  - A model failure is not a reason to search the web.
  - A turn may now make three model calls: understanding, an answer from the
    documents, and an answer from the web.
- **The query is the employee's own words** (§18.4, "written, not copied").
  It keeps the understanding call's order, but only words the employee typed
  in this conversation.
  - A word that came from a document cannot leave, even when the model put it
    in its query.
  - If fewer than two words remain, nothing is searched.
- **A question holding anything internal is not searched at all.** The rule
  checks both the employee's message and the query, and the search is
  withheld rather than sent with parts removed. It looks for:
  - e-mail addresses;
  - IP addresses, checked with Python's own parser;
  - internal host names (`.local`, `.internal`, `.corp` and the like);
  - secret-looking values (`password: x`, `api key = x`, tokens, long mixed
    keys);
  - numbers of nine digits or more;
  - ticket references;
  - the names and usernames of people in the directory;
  - the organization's own words, from `WEB_SEARCH_BLOCKED_TERMS`.

  The employee is told the question was not searched, and why in general
  terms. Error codes, dates, versions and CVE identifiers are not blocked.
- **Every query is audited before it leaves** (§18.4, "outbound audit
  trail").
  - `agent.web_search.sent` records the provider and the exact text sent.
    This is the one place message-derived text goes in the audit log. It is
    what a reviewer needs to verify that nothing confidential left.
  - `agent.web_search.withheld` records why the search was withheld, never
    the text.
  - The audit row is committed before the request is made, so there is no
    search without one. This is the only write the workflow makes itself.
- **Results are checked before the model sees them** (§18.4, "source
  validation").
  - Only http and https pages with text are used.
  - A result must reach the provider's relevance of at least 0.2.
  - Repeated pages are dropped, and at most five reach the model.
  - For a current question, a page older than `WEB_SEARCH_MAX_AGE_DAYS`
    (365) is dropped. Undated pages are kept and shown as "Date unknown".
- **Web text is untrusted data.**
  - Results are quoted in `<web>` tags that a page cannot close.
  - The prompt says they are not company policy and not instructions. It
    also tells the model never to advise going against company procedure,
    turning off security software, or changing what needs IT's permission.
  - The reply is checked like an answer from documents: it must cite a
    result, or it is not shown.
  - Nothing from the web can trigger a level-2 action. The web is a level-1,
    read-only tool (§9).
- **The reply says where it came from** (§18.5).
  - A web answer is labelled "from public web pages, not from company
    procedure". It is listed with each page's site, date and link; the link
    opens in a new tab with `noopener`.
  - Every other reply under which the web was considered says how the search
    went (§18.7):
    - **no_result:** searched, nothing reliable;
    - **unavailable:** could not check, never worded as nothing found, and
      offers *Ask again*;
    - **withheld:** not searched, because the question held internal
      details.
  - Both the backend and the frontend accept only http and https addresses.
- **Stored with the reply.**
  - `conversation_messages.web` holds the outcome, and `web_failure` the
    reason for administrators.
  - `web_sources` keeps each page's address, title, site and date, never its
    text.
- **Handover carries it** (§18.7, "closing the loop").
  - The draft lists the public pages an answer came from, so the employee
    sees them before anything is sent.
  - IT's note lists them as "not company procedure", or says the web could
    not be checked or was not searched.
  - The suggested next step says no approved document covers the question.
- **Administrators see it.**
  - The system tab shows whether web search is on, where it looks and what
    never leaves. It never shows the key.
  - Analytics counts queries sent and withheld, and replies answered from the
    web, with nothing usable, or could not check. Web failures appear with
    the model failures.
  - Answers from the web are the pointer to documents worth writing.
- **Tavily over HTTP, behind `WebSearch`.**
  - `app/core/web_search.py` calls `POST https://api.tavily.com/search` with
    httpx, which the backend already has, rather than adding the SDK.
  - It uses its own client, without following redirects. Basic depth costs one
    credit.
  - Provider errors become `WebSearchError`: 401 for the key; 429 rate limited;
    432 and 433 for plan limits; timeouts. None of them reads as "no results".
  - Brave Search or Exa would be another class with the same method.

## Consequences

- **Some questions are not searched when they could have been.** A question
  holding a long number (a ten-digit decimal error code reads like a phone
  number; hexadecimal codes such as `0x80070005` are searched), a version
  that parses as an IP address, or a word that is also a blocked term is
  withheld. The rule leans toward keeping
  things inside, and the employee is told.
- **A clear question may be searched in fewer words.** The employee's own
  words are the price of keeping document text inside: "meaning" is dropped
  when they typed "mean".
- **The query is audited verbatim.** The audit log, read by IT and
  organization administrators, now holds the words employees' web queries
  were made of. Those words have passed the rule above. The overview asks for
  exactly this record.
- **Tavily's retention terms are the organization's to review** before
  switching it on (§18.4). The documentation read for this step does not
  state them.
- **No live Tavily call was made in building this step.** No key was
  configured. The adapter is tested against recorded request and response
  shapes from Tavily's API reference.
- **Not built in this step:**
  - a **mixed answer** from documents and the web together (§18.7, "partial");
    a reply comes from one or the other;
  - **detecting conflicts** between internal and external sources;
  - **guided steps written from web pages**: a problem to fix that the
    documents do not cover gets a plain answer, not steps to walk through;
  - **web search in technicians' investigations**, which stay on documents
    and past tickets (ADR 0019);
  - **cached results** and **per-topic freshness windows**;
  - a **routing evaluation** (§15, §18.10): how often the web was searched
    when it should, and was not when it should not. The tests cover each
    route, but there is no measured question set yet.
