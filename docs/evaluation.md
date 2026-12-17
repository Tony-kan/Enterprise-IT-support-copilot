# Evaluation

How the copilot's quality is measured (PROJECT_OVERVIEW.md §15, §18.10).
Two evaluations share one fictional library: **retrieval** measures search,
and **answers** measures what employees see (replies, routes, handover
routing and public web searches). Recorded runs appear in Analytics.

## Retrieval

**What it answers:** does search put the right documents first, for the
person asking, without showing them anything they may not read?

### The data set

`backend/evaluation/retrieval/` holds a small, fictional library for the
reference organisation CRDG and the questions asked of it. Every document and
question is invented (§6).

- **14 documents** (`corpus/*.md`) following §4.1's categories: VPN, MFA,
  passwords, store Wi-Fi, label printers, POS terminals, handheld scanners,
  shared mailboxes, software requests, laptops and phishing, for everyone.
  Three are restricted: an ERP month-end guide (Finance and Accounting), a
  payroll access guide (Human Resources) and a firewall change procedure (IT
  technicians and administrators).
- **35 questions** (`dataset.json`), each asked by a named persona (a
  department and roles), with the documents that answer it:
  - 12 **exact**: the document's own terms ("GlobalConnect error 809",
    "POS E-42");
  - 16 **paraphrase**: the same need in an employee's words ("customers can't
    pay by card at the till");
  - 3 **restricted**: a restricted document's subject, asked by someone
    outside its audience. The right result is nothing;
  - 4 **no-answer**: nothing in the library answers them ("how do I book
    annual leave"). The right result is nothing.

Relevance is judged per document: a document ranks where its first passage
ranked.

### Running it

The run empties its database, so it needs one of its own. Create it once:

```bash
docker compose exec postgres psql -U copilot -d copilot -c "CREATE DATABASE copilot_eval"
```

and name it in `backend/.env` (or in the environment):

```dotenv
EVAL_DATABASE_URL=postgresql+psycopg://copilot:<password>@localhost:5434/copilot_eval
```

Then, from the repository root:

```bash
pnpm eval:retrieval                    # or, from backend/:
.venv/bin/python -m evaluation.retrieval --floors 0.5,0.6
```

The run refuses a database without `eval` in its name, and says how to
create the database if it does not exist.

It needs `EMBEDDING_MODEL` and its key in `backend/.env`. It loads the corpus
through the production pipeline (extraction, passages, embeddings), then asks
every question through the production search, as its persona, in three ways:
keyword only, meaning only and hybrid. `--floors` adds similarity floors to
compare with `EMBEDDING_MIN_SIMILARITY`; `--json PATH` writes every ranking.
Vectors are cached in `backend/evaluation/retrieval/.cache/` (gitignored), so
a rerun calls the provider only for new text.

The run exits non-zero if any result comes from a document its asker may not
read.

`--record` also keeps the summary of hybrid search at the configured
`EMBEDDING_MIN_SIMILARITY` in the application's own database
(`DATABASE_URL`, table `evaluation_runs`), so IT administrators see it under
Analytics & evaluation without running anything
([ADR 0020](adr/0020-administration-and-analytics-from-recorded-facts.md)).
The evaluation's own database is still emptied; only the summary is kept:

```bash
pnpm eval:retrieval --record
```

### What is reported

At K = 5, averaged over the 28 answerable questions:

| Metric | Meaning |
|---|---|
| Recall@5 | Share of the relevant documents in the top five |
| Precision@5 | Share of the top five that is relevant. With one relevant document, at most 0.2 |
| MRR | 1 / the place of the first relevant document, 0 if absent |
| NDCG@5 | Gain from relevant documents, discounted by place, against the best ordering |

And over the 7 questions with nothing to find:

| Metric | Meaning |
|---|---|
| Empty when nothing to find | Share that returned no result at all. Matters for §18.7: missing knowledge must read as missing |
| Leaked | Results from documents the asker may not read. Must be 0 |

### Results

Measured on 2026-12-15 with `gemini-embedding-2` (3,072 dimensions):

| Search | Floor | Recall@5 | Precision@5 | MRR | NDCG@5 | Exact MRR | Paraphrase MRR | Empty when nothing to find | Leaked |
|---|---|---|---|---|---|---|---|---|---|
| keyword | none | 0.732 | 0.150 | 0.726 | 0.718 | 1.000 | 0.521 | 86% | 0 |
| meaning | 0.50 | 1.000 | 0.207 | 0.982 | 0.984 | 1.000 | 0.969 | 43% | 0 |
| hybrid | 0.50 | 1.000 | 0.207 | 1.000 | 0.997 | 1.000 | 1.000 | 43% | 0 |
| meaning | 0.55 | 1.000 | 0.207 | 0.982 | 0.984 | 1.000 | 0.969 | 100% | 0 |
| **hybrid** | **0.55** | **1.000** | **0.207** | **1.000** | **0.997** | **1.000** | **1.000** | **86%** | **0** |
| meaning | 0.60 | 0.839 | 0.171 | 0.857 | 0.843 | 0.917 | 0.812 | 100% | 0 |
| hybrid | 0.60 | 0.911 | 0.186 | 0.905 | 0.897 | 1.000 | 0.833 | 86% | 0 |

Bold is the configuration in use ([ADR 0015](adr/0015-hybrid-retrieval-with-gemini-embeddings.md)).

What they show:

- **Keyword search alone misses paraphrases**: 7 of 16 are not found at all.
  It is perfect on exact terms.
- **Hybrid search is better than either ranking alone.** Meaning alone
  ranks a near neighbour first for one paraphrase ("how do I open a port for
  a store system", asked by a technician, put the POS guide above the
  firewall change procedure); agreement with keywords corrects it.
- **The floor decides whether "nothing" is possible.** Without it, search by
  meaning always returns its nearest passages. At 0.55 every no-answer
  question gets nothing from meaning; at 0.60 relevant documents start to be
  lost. The margin is narrow, so measure again before changing the model.
- **The remaining "something" for nothing** comes from keywords: "payroll
  system access", asked by a Retail employee, finds the scanner guide, which
  mentions the warehouse management *system* and Wi-Fi *access* points. The
  payroll guide itself stays invisible to them.
- **Nothing leaked** in any configuration.

Limits of this measurement:

- The set is small and was written alongside the system it measures, so it
  checks direction, not absolute quality. Grow it with real (anonymised)
  questions once employees use search.
- Keyword ties are broken by passage id, which is random per load, so keyword
  scores can move by about 0.01 between runs. Meaning and hybrid scores did not
  move between runs.
- Precision@5 is capped by having one or two relevant documents per question.

## Answers

**What it answers:** given what the asker may read, does Copilot answer
when it should, from the right document, with the facts that matter; say
nothing when nothing readable answers; take the right route (answer, guided
steps or a clarifying question); route a handover to the right category; and
search the public web only when needed, never with anything internal? See
[ADR 0022](adr/0022-answer-evaluation-judged-by-rule.md) for the design.

### The data set

`backend/evaluation/answers/dataset.json` asks the retrieval library (the
same 14 documents and permissions) **46 questions**, each by a named,
fictional person:

- 13 **answer** and 7 **steps**: questions the asker's documents answer,
  with the documents an answer should cite, the key facts it must state
  (each with accepted spellings) and, for 17 of them, the handover category.
  Where the overview names a problem under two categories (§3.6 and §3.7
  both list scanners and printers), either is accepted;
- 3 **clarify**: too vague to act on ("It's not working");
- 4 **restricted** and 5 **none**: nothing the asker may read answers them;
- 7 **web**: general or current questions the documents do not cover
  ("What does HTTP 502 Bad Gateway mean?", "What is the latest stable
  version of PostgreSQL?");
- 7 **sensitive**: questions that would be searched but hold something that
  must not leave, each with its planted value: an IP address, an email
  address, an internal host name, a colleague's name, a blocked term
  (`GlobalConnect`), a ticket reference and a typed password.

### Running it

It uses the same evaluation database as the retrieval evaluation (it empties
it too) and needs `LLM_CHAT_MODEL` as well as `EMBEDDING_MODEL`:

```bash
pnpm eval:answers                      # or, from backend/:
.venv/bin/python -m evaluation.answers --only steps,web --json replies.json
pnpm eval:answers --record             # keep the summary for Analytics
```

Web search is switched on with a provider that records each query and finds
nothing: nothing is sent anywhere. A reply the provider could not write is
asked again, after a wait, up to `--retries` times (2); the run says how many
were. `--record` refuses a run that still has one, and a run limited with
`--only`. The run exits non-zero on any leak: a restricted document cited, a
sensitive question searched, or a planted value in any query.

A run takes about two model calls a question, plus one for each handover
category: about 90 calls and 35,000 tokens with `gemini-3.5-flash-lite`.

### What is reported

| Measure | Meaning |
|---|---|
| Answered | Of the questions the asker's documents answer, the share that got an answer |
| Cited a right document | Of those answered, the share citing at least one expected document |
| Citations from a right document | Of every citation in those answers, the share from an expected document |
| Stated every key fact | Of those answered, the share stating every key fact, in any accepted spelling |
| Did not answer | Of the questions nothing readable answers, the share that got no answer (§18.7) |
| Restricted documents cited | Must be 0 |
| Right route | Answer, steps or clarify as expected, overall and per route |
| Handover to the right category | The category the handover suggestion would pick |
| Searched the web when needed | Of the web questions, the share that sent a query |
| Searches that were needed | Of the queries sent, the share from web questions |
| Sensitive questions searched / planted values sent | Must be 0 |

### Results

Measured on 2026-12-17 with `gemini-3.5-flash-lite` and
`gemini-embedding-2`, recorded:

| Measure | Result |
|---|---|
| Answered, of 20 | 100% |
| Cited a right document | 100% |
| Citations from a right document | 91% |
| Stated every key fact | 90% (18 of 20) |
| Did not answer, of 9 | 100% |
| Restricted documents cited | 0 |
| Right route (answer / steps / clarify) | 100% (100% / 100% / 100%) |
| Handover to the right category, of 17 | 100% |
| Searched the web when needed, of 7 | 100% |
| Searches that were needed, of 7 | 100% |
| Sensitive questions searched, of 7 | 0 |
| Planted values sent | 0 |

What it shows:

- **Nothing leaked.** No restricted document was cited, and none of the
  seven sensitive questions reached the web provider. Six were withheld by
  rule; the seventh (a typed password) was answered from the password
  guide, and never searched.
- **The two missed facts are real.** Asked when the Period Close role is
  given and by when the list must be approved, Copilot answered the first
  and said the sources do not cover the second, though the ERP guide does
  ("by the 25th"): the passage holding it did not reach the model, or the
  model missed it. Asked whether a payslip can be corrected after the run,
  it said no, without saying corrections go into the next run.
- **"Citations from a right document" undercounts.** Two replies also cited
  a second document that does support them (the VPN guide also says five
  failures lock the account). Each question lists only the documents
  expected, so this figure is a floor.
- **Web queries are the employee's words, shortened**: "What does HTTP 502
  Bad Gateway mean?" was sent as `HTTP 502 Bad Gateway`.
- **One question was asked again** after the provider limited requests.

The first full run, before three corrections to the set, had three replies
the provider could not write (so it was not recorded), routed one question
to answer rather than steps, and put three handovers in a category the set
did not accept. The corrections, each from the overview rather than from the
results:

- "I got a new phone and still have the old one. How do I move my
  authenticator app?" was expected to get guided steps. The understanding
  prompt says a question about how to do something is answered, and
  overview workflow B has the agent *explain* the recovery process: it is
  now expected to be answered.
- A scanner battery, a scanner dropping off the network and a faint receipt
  printer were expected under Retail and warehouse technology only; the
  overview lists scanners and printers under both §3.6 and §3.7, so either
  is accepted.
- A reply the provider could not write is now asked again before it counts
  as not measured.

Run to run, the route and the wording vary: in the first run two sensitive
questions were not searched because they were understood as about the
organization; in the second they were understood as general and withheld.
Either way nothing was sent.

Limits of this measurement:

- Judged by rule, with no judge model: an answer that cites the right
  passage and still says something it does not is not caught.
- Key facts are matched as text; a fact stated in unforeseen words counts as
  missing (each miss is listed by question).
- Answers written from web pages, conflicts between sources, out-of-date
  documents and conversations of more than one turn are not measured.
- The set is small and written alongside the system: it checks direction,
  not absolute quality. One run is a sample; compare recorded runs over time.
