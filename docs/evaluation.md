# Evaluation

How the copilot's quality is measured (PROJECT_OVERVIEW.md §15). Only
retrieval is evaluated so far; recorded runs appear in Analytics.
Generation, agent and routing evaluation arrive with the features they
measure.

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
