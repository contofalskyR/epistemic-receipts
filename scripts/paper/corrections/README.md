# Correction batches for the data release (December 2026)

Two corrections to `Claim.epistemicAxis`, decided by the owner on 2026-12-23 and **applied by him
on 2026-12-24 (UTC), before the paper's export** (section 3). Both follow the corrections policy
("Option A", `STATUS.md` Phase 7): the correction lives in `Claim.metadata.corrections` and in one
`/corrections` entry, never in a new `ClaimStatusHistory` row.

| Script | Batch id | What it changes | Claims changed on 2026-12-24 |
|---|---|---|---|
| `2026-12-undated-axis.sql` | `undated-axis-2026-12` | An undated claim takes the label its pipeline's dated claims start with | 162,628: A 137,706 · B 1,867 · C 23,055 |
| `2026-12-axis-restamp.sql` | `axis-restamp-2026-12` | The label takes the `toAxis` of the claim's latest history row | 331: A 271 · B 60 |

Each script changes `epistemicAxis`, appends one entry to `metadata.corrections` and sets
`updatedAt`. Nothing else: no `ClaimStatusHistory` row is created, changed or deleted, and the
scripts check the row count before and after inside the transaction.

**A third batch, on the text of the OpenAlex claims, was applied by the owner on 2026-12-25 (UTC)**
(`2026-12-openalex-title.sql`, decided by him the same day). It has a section of its own at the
end of this file, with what was applied and the check afterwards; sections 1 to 3 and the entries
below them are about the two batches of 2026-12-24.

**Two more batches, on the dates of retractions, are prepared and not applied** (Build 7a,
2026-12-25): `2026-12-retraction-dates.ts` and `2026-12-retracted-papers.ts`, each with an undo
script. They are TypeScript and are run with `tsx`, not `psql`; the last section of this file has
the whole, with the commands of the write and of the undo.

## Parts and switches

`2026-12-undated-axis.sql`

- **A (always).** Label SETTLED, and the pipeline's dated claims start RECORDED: 137,706 claims
  in 11 pipelines.
- **B (`-v template_only=1`).** Label SETTLED, the pipeline has no dated claim at all, and
  its template in `scripts/ingest-auto-trajectories.ts` says RECORDED: `omim_v1` 1,512 and
  `pubchem_v1` 355. There is no dated sibling to follow, only the template.
- **C (`-v unlabelled=1`).** No label at all, and the pipeline's dated claims start
  RECORDED: 23,055 `nara_catalog_v1` claims created on 2026-07-02.

`2026-12-axis-restamp.sql`

- **A (always).** `openalex_v1` claims labelled RECORDED whose later rows end at SETTLED (205),
  CONTESTED (58) or REVERSED (8). The later rows were written by the per-claim scripts
  `scripts/enrichments/enrich-corpus-openalex_v1-*.ts`, which upsert `ClaimStatusHistory` rows
  directly instead of through `lib/transition-contract.ts`: the rows have no `seq` and the label
  was never stamped. One of the 271 has its two rows on the same date; the row with a `fromAxis`
  is taken as the later one. The scripts were drafted by a language model with web search, one
  claim at a time (`scripts/loop-corpus-promoter.sh`), so the labels this batch stamps are that
  model's reading of the later literature, each with the source it cites on the row. 270 of the
  271 claims are named by a committed script; one carries a row of the same form whose script is
  not in the folder.
- **B (`-v scotus_unlabelled=1`).** 60 `courtlistener_scotus_v1` claims with no label and
  one SETTLED row.

The optional parts (B and C of the first script, B of the second) are off unless their switch is
given. The owner switched all three on (2026-12-23).

Not in either script, by the owner's decision: the 165 curated trajectories whose label differs
from their latest row (`LATER.md` §6 lists them).

## 1. Dry run (anyone; cannot write)

```
scripts/paper/corrections/dry-run.sh 2026-12-undated-axis [-v template_only=1] [-v unlabelled=1]
scripts/paper/corrections/dry-run.sh 2026-12-axis-restamp [-v scotus_unlabelled=1]
```

Role `app_ro`, read-only session. Output goes to `out/<name>[.<options>].dryrun.out`: the decision
table against the database, the claims to change by pipeline, and a sample. With
`DRYRUN_LABEL=after` the output goes to `out/<name>[.<options>].after.out`, beside the dry run the
owner approved.

## 2. The write (owner only, by hand, role `app`)

From the repository root, one script at a time. The order does not matter; the two sets do not
overlap.

```
( set -a; . ./.env.local; set +a
  psql "${DATABASE_URL%%\?*}?sslmode=require" -X -v ON_ERROR_STOP=1 -v apply=1 \
       -f scripts/paper/corrections/2026-12-undated-axis.sql 2>&1 | tee logs/2026-12-undated-axis.apply.log )

( set -a; . ./.env.local; set +a
  psql "${DATABASE_URL%%\?*}?sslmode=require" -X -v ON_ERROR_STOP=1 -v apply=1 \
       -f scripts/paper/corrections/2026-12-axis-restamp.sql 2>&1 | tee logs/2026-12-axis-restamp.apply.log )
```

Add the switches for the parts you want (`-v template_only=1`, `-v unlabelled=1`,
`-v scotus_unlabelled=1`) before `-f`. `logs/` is gitignored.

A script compares the claims it would change with the counts recorded in it (`\set expected_…`),
which are the counts of the committed dry run for all the parts it names. A part applied in a
later run of its own therefore needs the recorded count of the parts already applied set to 0
first, and a new dry run: that is what happened to part B of the re-stamp (section 3).

What the script does with `apply=1`:

1. prints the same sections as the dry run;
2. stops if the decision table no longer agrees with the database, or if the number of claims
   to change differs from the dry run recorded in the script;
3. opens one transaction, updates, and checks: claims updated = expected, `ClaimStatusHistory`
   row count unchanged, claims carrying the batch id grew by the number updated, no claim still
   matches the rule;
4. commits and prints `COMMITTED.`, or rolls back and exits with an error.

Running a script again after it committed changes nothing: it prints `Nothing to do`. If a run is
interrupted, the transaction is rolled back by the server; run it again.

Each changed claim gets one entry:

```json
{ "batch": "undated-axis-2026-12", "date": "YYYY-MM-DD", "field": "epistemicAxis",
  "before": { "epistemicAxis": "SETTLED" }, "after": { "epistemicAxis": "RECORDED" },
  "rule": "an undated claim takes the label its pipeline's dated claims start with",
  "basis": "dated_siblings", "by": "scripts/paper/corrections/2026-12-undated-axis.sql" }
```

```json
{ "batch": "axis-restamp-2026-12", "date": "YYYY-MM-DD", "field": "epistemicAxis",
  "before": { "epistemicAxis": "RECORDED" }, "after": { "epistemicAxis": "SETTLED" },
  "rule": "the label takes the toAxis of the claim's latest history row",
  "evidence": { "historyRowId": "…", "occurredAt": "YYYY-MM-DD" },
  "by": "scripts/paper/corrections/2026-12-axis-restamp.sql" }
```

To undo a batch, restore `before` from the entry (a new script and a new yes).

## 3. What was applied, and the check afterwards

The owner ran the writes by hand with role `app` on 2026-12-24 (UTC); the times are the
transaction times the claims carry in `updatedAt`.

| Run | Options | Claims updated | `ClaimStatusHistory` rows before / after |
|---|---|---:|---|
| `2026-12-undated-axis.sql`, 01:34 | `template_only=1`, `unlabelled=1` | 162,628 (A 137,706 · B 1,867 · C 23,055) | 1,822,644 / 1,822,644 |
| `2026-12-axis-restamp.sql`, 01:37 | none | 271 (A) | 1,822,644 / 1,822,644 |
| `2026-12-axis-restamp.sql`, 01:39 | `scotus_unlabelled=1` | 60 (B) | 1,822,644 / 1,822,644 |

Part B of the re-stamp was not switched on in the 01:37 run. The script then refused a run for
part B alone, because its recorded count still included the 271 claims of part A. The recorded
count for part A was set to 0 (commit `1c0d46b`; no change to the rule or to the write), a dry
run showed 60 claims, and the owner ran part B.

Checked afterwards through `app_ro`, read-only (01:40 UTC):

- both dry runs find nothing left to change (`out/2026-12-undated-axis.template_only+unlabelled.after.out`,
  `out/2026-12-axis-restamp.scotus_unlabelled.after.out`: `this run: 0 claims`);
- `ClaimStatusHistory` holds 1,822,644 rows, the newest created on 2026-09-03;
- 162,628 claims carry `undated-axis-2026-12` (SETTLED to RECORDED 137,706 on the basis
  `dated_siblings` and 1,867 on `template_only`; no label to RECORDED 23,055) and 331 carry
  `axis-restamp-2026-12` (RECORDED to SETTLED 205, to CONTESTED 58, to REVERSED 8; no label to
  SETTLED 60); on every one the label equals the entry's `after` value, and no claim carries both;
- 162,959 claims were updated since 01:30 UTC, which is the two batches and nothing else.

`out/2026-12-undated-axis.dryrun.out` and `out/2026-12-axis-restamp.dryrun.out` are the dry runs
the owner approved (part A, with the 50-row samples); `out/2026-12-axis-restamp.scotus_unlabelled.dryrun.out`
is the dry run of part B, taken after part A was applied and before its recorded count was set to 0.

## Tested

`test/test-local.sh` runs the scripts, the write included, on a throwaway local PostgreSQL
cluster with synthetic rows (`test/fixture.sql`): dry run writes nothing, a wrong recorded count
stops the write, each part changes exactly its claims, metadata keys and earlier correction
entries are kept, a second run does nothing, and `ClaimStatusHistory` is byte-identical before and
after. The third script has a database and a fixture of its own in the same run
(`test/fixture-openalex-title.sql`; what is checked is listed in its section below). The agent has
never run any of the scripts with `apply=1` against the production database; the owner's runs are
in section 3.

## `/corrections` entries

The two entries are in `ENTRIES` in `app/corrections/page.tsx`, dated 2026-12-24, with the counts
of the writes. The owner read the drafts on 2026-12-23 and kept the sentence that says the later
entries of the 271 papers were drafted by a language model. They go live when this branch reaches
`main` and `main` is deployed.

---

## The third batch: `openalex-title-2026-12` (prepared and **applied by the owner on 2026-12-25**, 15:45 UTC)

| Script | Batch id | What it changes | Claims changed on 2026-12-25 |
|---|---|---|---|
| `2026-12-openalex-title.sql` | `openalex-title-2026-12` | `Claim.text` becomes the title stored in `metadata.title` | 218,771: `openalex_v1` 207,793 · `openalex_journals_v1` 10,978 |

Decided by the owner on 2026-12-25 (`docs/paper/decisions.md` §1f): "replace with the stored
title, but as a database correction, not an export special case … text := stored title; the
abstract opening is not retained anywhere; metadata records the batch".

### What is wrong

The two importers that read OpenAlex make one claim for each scholarly work, 344,462 claims. On
125,691 of them the text is the work's title. On 218,771 it is another text: the opening of the
work's abstract, 500 characters at most (on 32 of them, the opening of the title itself). An
abstract is the work's own text. OpenAlex's documentation of the work record says of the field
the abstract comes from: "OpenAlex does not ship plaintext abstracts for legal reasons;
reconstruct the abstract from the index" (`https://help.openalex.org/data/works/attributes/`,
read on 2026-12-25; `docs/paper/decisions.md` 2.66). Whether the terms under which OpenAlex
gives its records extend to the abstracts was not settled, and the licence of each work was not
looked up. Every one of the 344,462 claims stores the work's title in `metadata.title`.

The importer's script was not read for this batch: a privacy guard of the coding tool refuses it
(`docs/paper/decisions.md` 2.21). That its texts are abstract openings is therefore shown by a
comparison with OpenAlex's own records, not by a reading of the code.

### What the texts are (checked against OpenAlex on 2026-12-25)

`openalex-text-check.py` drew 100 of the 218,771 claims by a seeded order (90 of `openalex_v1`,
10 of `openalex_journals_v1`), asked OpenAlex for each work's record (one request per work, one
at a time, client `abstract-check/1.0 (research data audit; one request at a time)`; every
request answered 200), put the abstract together from the record's index and compared it with
the claim's text in memory. The result, without any text, is
`out/2026-12-openalex-title.text-check.csv`.

| The claim's text, against the abstract in the record OpenAlex serves today | Claims of 100 |
|---|---:|
| exactly its opening 500 characters | 70 |
| exactly the whole abstract, which is shorter than 500 characters | 4 |
| its opening with small differences (the two are at least 95 % alike) | 17 |
| the record holds another abstract today (less alike: from 10 % to 94 %) | 8 |
| the record holds no abstract today | 1 |

OpenAlex revises its records, and the claims were imported in May and June 2026, so a difference
can be a change of the record since then.

The other half, with `--titles 36,4`: 40 of the 125,691 claims whose text **is** the title, drawn
the same way. For 38 the record OpenAlex serves today holds no abstract; for 2 it holds one
(`out/2026-12-openalex-title.title-check.csv`). So the texts read as the importer taking the
abstract where the record had one, cut at 500 characters, and the title where it had none.

All 140 requests answered 200. The answers of OpenAlex hold the abstracts' words; they were
written outside the repository and were deleted after the write, on 2026-12-25, with the folder
that held them.

### What the script changes

- `Claim.text` takes `metadata.title`, **character for character**. Nothing is trimmed, cut or
  cleaned: 6,850 of the titles carry markup (`<i>`, `<sub>`, MathML), 918 an HTML entity, and 63
  are longer than 500 characters (the longest 2,306); in the ones looked at, the stored title
  runs on into a formula in MathML or into a footnote. 1,753 titles are shared by 4,138 of the
  claims ("Retraction" 317,
  "Statement of Retraction" 106). Whether titles should be cleaned is a separate question, for
  all 344,462 claims and not only for these.
- One entry is appended to `metadata.corrections`:

  ```json
  { "batch": "openalex-title-2026-12", "date": "YYYY-MM-DD", "field": "text",
    "before": { "text": null, "kept": false, "characters": 500, "form": "other_text" },
    "after": { "textFrom": "metadata.title" },
    "rule": "the text of a claim of the two OpenAlex importers is the work's title as stored in metadata.title",
    "by": "scripts/paper/corrections/2026-12-openalex-title.sql" }
  ```

  **The former text is not kept**: `before.text` is null and `before.kept` is false on every
  entry. `characters` is its length; `form` is `title_opening` where it was the opening of the
  title (32 claims) and `other_text` otherwise. The script copies the text nowhere: no table, no
  file, and no line of its output, in the dry run or in the write.
- `Claim."updatedAt"` is set. `Claim."searchVector"` is computed by the database from the text
  and follows by itself.
- Scope: every claim of the two importers, deleted or not, whatever its `verificationStatus`.
  None is deleted or DEPRECATED today.

Nothing else is written: no `ClaimStatusHistory` row is created, changed or deleted, and no
`Source`, `Edge` or `ClaimEmbedding` row is touched.

**This batch cannot be undone from its entry.** That is what was asked for. The title stays in
`metadata.title`, so nothing of the new text is lost if the text is changed again.

### What the write leaves (found by the dry run; none of it is changed by the script)

Section 4 of the dry run lists these while the texts still stand; they cannot be listed again
afterwards.

- **Embeddings.** All 218,771 claims have a vector in `ClaimEmbedding`, computed from the former
  text on 2026-07-15. They stay until the claims are embedded again
  (`scripts/backfill-embeddings.ts` skips a claim whose text is unchanged and computes the rest:
  about 8 million tokens, under US$0.25 at the price `lib/embeddings.ts` records). The nightly
  job `/api/cron/embed-incremental` does not do it by itself: it runs only where edits are
  allowed, and the hosting account is paused.
- **Tags of statistical methods.** 17,113 of the claims carry a non-empty `metadata.statMethods`,
  which `scripts/enrich-stat-methods.ts` derived from the title and the former text. The tags
  are names of methods, not text; they stay. That script leaves a tagged claim alone unless it
  is forced; forced, it would see the title only.
- **Quotations in reasons.** 16 `ClaimStatusHistory` rows (on 15 claims) and 3 `BookClaimMatch`
  rows hold, in their `reason`, a passage of a former text of 40 to about 240 characters. The
  dry run names the rows. The history rows were written by per-claim enrichment scripts that a
  language model drafted (each of the 15 claims is named by a committed script of
  `scripts/enrichments/`). They are left as they are: corrections never change a history row
  (Option A).
- **Email addresses.** 133 of the former texts hold an email address (160 addresses), as
  abstracts sometimes do; none of the titles holds one. They are 133 of the 134 claim texts in
  the database with an address; the one left is a `mesh_v1` claim.
- **Outside the database**, where the script cannot reach:
  - the dataset's version 1.0.0 at Zenodo, one dump of the whole database published on
    2026-09-30, after every one of these claims was imported (the file was not inspected and no
    request was made to Zenodo);
  - the two export folders on the owner's machine (`~/er-export/release-2026-12-24` and `-25`),
    until the release is exported again;
  - the server's own backups and write-ahead log, and the row versions that the write
    supersedes, which stay in the table's files until a vacuum;
  - files of this repository that quote claim texts. A scan for 40-character passages taken at
    three places of each text, over the tracked files outside `scripts/` and those of
    `scripts/paper/`, finds a passage of 211 of the claims: on `main`, an audit worksheet of
    July 2026 (55 claims), an archived prompt (37) and a search test's review file (30); on the
    paper branch, the annotation sample (46 of its 850 items show such a text), the two dry-run
    samples of December (33) and the paper's example. The same scan of the subfolders of
    `scripts/` finds a passage of 20 claims in the per-claim enrichment scripts; the top level
    of `scripts/` and `scripts/event-pipelines/` were not scanned. The annotation sample and the
    example are refreshed with the re-export; the history of the repository keeps what was
    committed.

### Dry run (anyone; cannot write)

```
scripts/paper/corrections/dry-run.sh 2026-12-openalex-title
```

`out/2026-12-openalex-title.dryrun.out` (2026-12-25, role `app_ro`, read-only session): 218,771
claims to change, nothing in the way of the write, and a sample of 50 claims with the title each
one takes. It prints lengths, counts and titles, and no present text.

**The sample with the present texts** is made for the owner by a tool of its own, outside the
repository, because it holds the texts that go:

```
scripts/paper/corrections/openalex-title-sample.sh ~/er-export/corrections-2026-12-openalex-title
```

It reads the 50 ids of the committed dry run, reads id, text and title through `app_ro`, and
writes `openalex-title-sample.pdf` there (it refuses a folder inside the repository). Delete the
folder after the write. (Done on 2026-12-25, on the owner's word: the folder with the PDF and
the 140 answers of OpenAlex is gone. The tool cannot make the sample again: the texts are gone.)

### The write (owner only, by hand, role `app`)

From the repository root, on the branch `paper/scientific-data`:

```
( set -a; . ./.env.local; set +a; mkdir -p logs
  psql "${DATABASE_URL%%\?*}?sslmode=require" -X -v ON_ERROR_STOP=1 -v apply=1 \
       -f scripts/paper/corrections/2026-12-openalex-title.sql 2>&1 | tee logs/2026-12-openalex-title.apply.log )
```

What the script does with `apply=1`:

1. prints sections 0 to 3 and 5 of the dry run (not section 4, which needs the present texts);
2. stops before writing if a claim of the two importers has no usable title, if a claim to
   change holds a `corrections` value that is not a list or already carries the batch, or if the
   number of claims to change is not the 218,771 of the recorded dry run;
3. opens one transaction, updates, and checks: claims updated = 218,771; `ClaimStatusHistory`
   row count unchanged; claims carrying the batch grew by the number updated; no claim of the
   two importers has a text other than its title; the number of claims of the two importers
   unchanged; **every other column of those claims, the rest of their metadata and their earlier
   correction entries are the same, compared as one checksum taken before and after**; every
   entry of the batch has exactly the keys above, holds no text, and sits on a claim whose text
   is its title;
4. commits and prints `COMMITTED.`, or rolls back and exits with an error.

Running it again after it committed changes nothing: it prints `Nothing to do`. If a run is
interrupted, the server rolls the transaction back; run it again. The log holds no former text.

After the write the agent checks read-only (`DRYRUN_LABEL=after`, which writes
`out/2026-12-openalex-title.after.out`): no claim left to change, 218,771 claims carrying the
batch, the row count of `ClaimStatusHistory`, and that no other claim was updated.

### What was applied, and the check afterwards

The owner ran the write by hand with role `app` on 2026-12-25 (UTC). His log of the run ends with
`COMMITTED.` and the state of section 7; the log is on his machine and holds no former text.

| Run | Claims updated | `ClaimStatusHistory` rows before / after | Checksum of everything the write must not touch, before / after |
|---|---:|---|---|
| `2026-12-openalex-title.sql`, 15:45 | 218,771 (`openalex_v1` 207,793 · `openalex_journals_v1` 10,978) | 1,822,644 / 1,822,644 | equal (`7bd87d0d…`) |

His machine lost power after the run. The transaction had committed on the server before that:
the checks below read the database, not the log.

Checked afterwards through `app_ro`, read-only (17:07 UTC), by queries of their own and not by
the script's counters:

- the dry run finds nothing left to change (`out/2026-12-openalex-title.after.out`: `this run: 0
  claims to change`, `claims carrying the batch now: 218771`);
- the text equals the stored title on all 344,462 claims of the two importers (318,775 and 25,687);
- 218,771 claims carry `openalex-title-2026-12`, every one a claim of the two importers, every
  one with exactly one entry of the batch, 204 of them beside an earlier correction entry;
- on every entry `before.text` is null and `before.kept` is false; `form` is `title_opening` on 32
  and `other_text` on 218,739; `characters` is 500 on 204,093 and fewer on 14,678; the date is
  2026-12-25 on all;
- all 218,771 carry one transaction time in `updatedAt`, 2026-12-25 15:45:04 UTC; 218,771 claims
  were updated since 2026-12-24 01:40 UTC, which is this batch and nothing else, and no claim was
  created;
- `ClaimStatusHistory` holds 1,822,644 rows, the newest created on 2026-09-03;
- one claim text in the whole table still holds an email address, the `mesh_v1` claim named in
  `LATER.md`;
- the 218,771 embeddings are still those of 2026-07-15, and 17,113 of the claims still carry
  method tags: both as the dry run said they would be left;
- the server's autovacuum ran on the table at 15:49 UTC and counts no dead row versions on it
  since. A vacuum frees the space of superseded row versions for reuse and does not overwrite it,
  so pieces of former texts can remain in the table's files until that space is used again.
  Backups and the write-ahead log are the server's and were not looked at.

### Tested

In `test/test-local.sh`, on a database of its own in the throwaway cluster (39 checks of the 85):
the dry run writes nothing and prints no text that is to be replaced; it lists the history row
and the book match that quote a text, and no other; a wrong recorded count, a claim without a
title, a title of white space and a `corrections` value that is not a list each stop the write;
a trigger that changes another column during the write, and one that adds a history row, each
make the write roll back; after the write the text is the title on every claim of the two
importers, markup included, on deleted and DEPRECATED claims too; no replaced text is left in
the table (text, metadata, search vector) or in the output; the entry holds no text and records
the length and the form; an earlier correction entry is kept; other metadata keys, labels,
identifiers and dates are as before; `updatedAt` is set on the changed claims only; history rows,
embeddings, book matches and the claims not to change are byte-identical; a second run does
nothing.

### The `/corrections` entry (in `ENTRIES` in `app/corrections/page.tsx` since 2026-12-25)

The owner read the draft below in the report of Build 6a and answered on 2026-12-25: titles are
taken as stored, with a later item on cleaning them (`LATER.md` §6); the entry in the metadata
keeps the length and the form of the former text; the 16 history reasons and the 3 book-match
reasons stay as they are; the entry goes to `main` by a pull request of one file; its last line,
on version 1.0.0 at Zenodo, is kept; the importer's fix is a later item. The entry on the page is
the draft with the date of the write (2026-12-25) and, in its three links, the commit that holds
this file as it reads now. Kept here as the record of what he read:

```ts
  {
    date: "<the UTC date of the write>",
    kind: "CORRECTED",
    source: "openalex_v1, openalex_journals_v1 (record texts)",
    title: "218,771 research-paper records carried the opening of the paper's abstract as their text: replaced with the paper's title",
    description:
      "The two importers that read OpenAlex make one record for each research paper. On 218,771 of their 344,462 records the text was not the paper's title but the opening of its abstract, 500 characters at most, as OpenAlex's record of the paper gave it when the record was imported in May and June 2026. An abstract is part of the paper, not of the catalogue entry that describes it. OpenAlex gives its own records freely, and says in its documentation that it does not ship abstracts as plain text for legal reasons. The licence of each paper was not looked up, so the texts could not be kept for those papers whose own licence allows it. Each of these records now has the paper's title as its text, taken character for character from the title the record already stored. The former texts were not kept: not in the record's metadata, not in a backup. Each record's metadata says that its text was replaced, on what day, under which rule, and how many characters the former text had. Nothing else of a record changed: its label, its dates, its source link and its status history are as they were.",
    details: [
      "By importer: openalex_v1 207,793 of 318,775 records · openalex_journals_v1 10,978 of 25,687. The other 125,691 records already had the title as their text",
      "The former texts: exactly 500 characters 204,093 · fewer 14,678. On 32 of the records the former text was the opening of the title itself",
      "Checked against OpenAlex on 25 December 2026, for 100 of the records drawn by a fixed rule: on 74 the former text was exactly the opening 500 characters of the abstract in OpenAlex's record, or the whole abstract where that is shorter; on 17 it was that opening with small differences; on 8 OpenAlex's record holds another abstract today, and on 1 it holds none. OpenAlex revises its records, so a difference can be a change since the import",
      "Cause: the importer took the abstract, where OpenAlex's record of a paper had one, as the text of the record, cut at 500 characters, and the title only where the record had none. This is read from the records and from two comparisons with OpenAlex, the one above and one of 40 records whose text was already the title, 38 of which have no abstract in OpenAlex's record. The import script has not been changed in this correction; it has to be changed before it runs again",
      "The titles were taken as stored, without cleaning: 6,850 carry markup such as <i> or MathML, 918 an HTML entity, and 63 are longer than 500 characters. 4,138 of the records share their title with another of them: 317 now read \"Retraction\" and 106 \"Statement of Retraction\"",
      "133 of the former texts held an email address, 160 addresses in all, as abstracts sometimes do. None of the titles holds one",
      "The semantic-search embeddings of these records were computed from the former texts on 15 July 2026 and have not been recomputed yet",
      "Not changed: 16 status-history entries and 3 book-match notes whose stated reason quotes a passage of a former text, between 40 and about 240 characters; and the tags of statistical methods on 17,113 of the records, which were derived from the title and the former text",
      "Copies made before this correction still hold the former texts: version 1.0.0 of the dataset in the Zenodo archive, published on 30 September 2026, is a copy of the whole database",
    ],
    recordsAffected: 218771,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/2026-12-openalex-title.sql" },
      { label: "Dry run and sample", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/out/2026-12-openalex-title.dryrun.out" },
      { label: "The check against OpenAlex, and what was applied", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/README.md" },
    ],
  },
```

The last detail line states something that the agent did not inspect (the file at Zenodo was not
opened, and no request was made to Zenodo). It stays on the owner's word ("keep", 2026-12-25).

### The entry reworded (2026-12-25, after pull request #48 was merged)

The draft above is the entry as pull request #48 put it on `main`. Two of its sentences were
reworded the same day, on the owner's word (item 7 of the page of decisions of Build 6b; his
answer: push the reworded entry "to the paper branch", because #48 was merged by then). `main`
carries the first wording until the paper pull request is merged.

- **In the description.** It said: "The former texts were not kept: not in the record's metadata,
  not in a backup." The batch kept no copy of them, and that is what the sentence was meant to
  say; but copies made before the batch exist, backups among them, so "not in a backup" read as
  more than is true. It now says: "The correction kept no copy of the former texts: not in the
  record's metadata and not in a table of its own."
- **The last detail line** named version 1.0.0 at Zenodo only. It now also names the backups of
  the database server made before the correction, and the working files of this repository, which
  "quote passages of at least 290 of them".
- **The backups** were not looked at: the agent has no access to the server's files. `STATUS.md`
  records one dump of the whole database on the server as of 2026-10-01, taken before the claims
  were corrected; which backups exist today is the owner's knowledge. Like the line on Zenodo,
  this part of the line stands on his word.
- **The 290** are counted by `scan-former-texts.py` in this folder. It reads the texts of an
  export made before the batch and of one made after it, takes from each former text the first
  passage of 80 plain characters that the new text does not hold (209,750 of the 218,771 claims
  have one), and looks for these passages in every version of every file that the branches and
  tags of the public repository reach. It prints paths and counts, and no text. A text that is
  quoted with a shorter passage, or in another spelling, is not found: hence "at least".

  ```sh
  python scripts/paper/corrections/scan-former-texts.py ~/er-export/release-2026-12-24 ~/er-export/release-2026-12-25b
  ```

  Run on 2026-12-25 (19:42 to 19:53 UTC; 6,831 files and versions of files, 5.06 GB): 214 of them
  hold a passage, of 290 distinct claims. In the files of `main` as they are now: 211 claims in 9
  files, all older than the paper: `scripts/citation-mismatches-signal.csv` (75),
  `findings/b15-error-audit/worksheet-openalex-baseline.md` (66) and
  `worksheet-openalex-enrichment.md` (1), `docs/archive/fable-cover-prompt.md` (38),
  `tests/search-eval/bootstrap-review.json` (28), three scripts of `scripts/enrichments/` and
  `scripts/seed-medicine-trajectories.ts` (1 each). In the files of the paper branch as they are
  now, 245 claims in 13 files: those nine, the outputs of the two earlier dry runs in `out/`
  (`2026-12-axis-restamp` 33, `2026-12-undated-axis` 1) and two files of
  `docs/paper/enrichment-check/` (1 each). In earlier versions only: the annotation sample before
  its texts were brought to the release (45), and one example in earlier versions of four other
  files. The dry run of this batch prints no former text and is not among them.
- Nothing was taken out of the repository for this: removing a passage from a file leaves it in
  the file's earlier versions, and rewriting those would break the links of the corrections page
  to the commits it names (`LATER.md` §6). Leaving the repository as it is was the agent's
  recommendation in item 8 of the same page; the owner has not answered that part yet.

## The batches of Build 7a: `retraction-dates-2026-12` and `retracted-papers-2026-12` (prepared; **not applied**)

| Script | Batch id | What it changes | Claims the dry run of 2026-12-26 (UTC) would write |
|---|---|---|---|
| `2026-12-retraction-dates.ts` | `retraction-dates-2026-12` | the date of a retraction wherever it is stored, on claims already labelled REVERSED because of a retraction; in group A the row's source becomes the notice | 27,652 |
| `2026-12-retracted-papers.ts` | `retracted-papers-2026-12` | one RECORDED to REVERSED row on each OpenAlex paper labelled RECORDED that is retracted with a known date | 26,695 |

Asked for by the owner on 2026-12-25 (`docs/paper/decisions.md` §1i, step 4; the decisions of the agent are in
§2i). Both read `docs/paper/retraction-check/results.csv.gz`, the check of every DOI of the three importers
against Crossref, Retraction Watch and OpenAlex (`docs/paper/retraction-check/README.md`): the group of each
claim (A, B, C, D), and in A and B the date, its precision and the notice. No date is guessed: a date is the
one that file gives, at the precision it gives.

### What is wrong

Where a publisher replaces a paper's page with a notice, Crossref lists the paper as retracting itself, often
dated to the day the paper went online. The importer of June took that as the day of the retraction. Of the
26,624 retraction records, 7,156 have a retraction that can be dated (groups A and B) and on 2,054 of them the stored
day is that date; 19,080 are retracted with no date that stands (group C). And 26,764 OpenAlex papers labelled RECORDED
are retracted with a known date: the batch of 2026-06-02 was imported with the filter `is_retracted:true`, and
the linker that labelled papers REVERSED reached only those with a retraction record.

### What the scripts change

They are TypeScript, run with `tsx` through Prisma, not SQL run with `psql` as the three earlier batches: the
owner asked for `emitTransition` and for a guarded function of `lib/transition-contract.ts`, and those are
TypeScript. `retraction-batches-lib.ts` holds what a batch decides for one claim, as functions without a
database; `retraction-batches-run.ts` reads, prints and writes.

**`retraction-dates-2026-12`**, for each claim of the three importers that is labelled REVERSED and has exactly
one REVERSED row, which is a retraction row (on a retraction record its own; on a paper the row whose source
is the retraction importer's source for the paper):

- **A and B**: the REVERSED row takes the date and the precision the check found. On a retraction record
  (`crossref_retractions_v1`) the same date also goes into `claimEmergedAt` and `claimEmergedPrecision` and
  into the last sentence of the text ("… was retracted on 2019-11-20."; "in 2019-11" or "in 2019" where the
  check has only the month or the year). On an OpenAlex paper only the row changes.
- **A**: the row's source becomes the notice, a Source `crossref_retraction_notice_<DOI>` (address
  `https://doi.org/<notice DOI>`, `ingestedBy = crossref_retraction_notices_v1`, primary, dated as Crossref's
  record of the notice dates it), made if it is not there. Named from Crossref's records, not from the
  publisher's page.
- **C**: on a retraction record the last sentence of the text becomes "… was retracted; the date of the
  retraction is not known." Its row and its `claimEmergedAt` stay; the export marks both as placeholders.
  An OpenAlex paper in C is not changed.
- **D**: nothing.
- The row is changed through `amendRetractionRow` (`lib/transition-contract.ts`, beside `amendBaseline`),
  the owner's one exception to Option A. It refuses any row that is not a REVERSED row of a claim of the
  three importers, changes the date, the precision and the source and nothing else, adds and deletes no
  row, and leaves `seq`, the reason and the row's id as they are.
- The former values go into `metadata.corrections`, one entry for the batch: `batch`, `date`, `field`
  ("retraction date"), `group`, `before` (the text, `claimEmergedAt` and its precision, the row's id, date,
  precision and source), `after`, `rule`, `by`.

**`retracted-papers-2026-12`**, for each claim of `openalex_v1` and `openalex_journals_v1` that is labelled
RECORDED, has no REVERSED row, and is in A or B:

- one row RECORDED to REVERSED through `emitTransition`, at the check's date and precision, with the reason
  the lib writes (which notice or which Retraction Watch record, and where the date is from); the claim's
  label follows the row, as `emitTransition` stamps it;
- **A**: the source is the notice, as above. **B**: the retraction importer's source for the paper where
  there is one, otherwise a Source `retraction_watch_record_<id>` (`ingestedBy =
  retraction_watch_records_v1`, derivative, with the paper's own DOI as its address, because no other page
  states the retraction);
- `metadata.corrections` gets one entry (`field` "epistemicAxis", before RECORDED, after REVERSED with the
  row's id, date, precision and source).
- C and D keep their label.

Both: one transaction a claim (timeout 30 s), eight claims at a time; a claim that carries the batch is
passed over, so a run that stops is run again and goes on where it stopped. Neither sets `humanReviewed`.

### What the batches leave (found by the dry runs; none of it is changed)

`retraction-dates-2026-12`:

| left as it is | claims |
|---|---:|
| group D (the record is itself a notice): not changed | 499 |
| group A, but Crossref holds no record of the notice: not changed | 10 |
| labelled REVERSED and nobody calls it retracted: listed, not changed | 9 |
| its REVERSED row was written by another script (a source of its own) | 5 |

`retracted-papers-2026-12`:

| left as it is | claims |
|---|---:|
| group A, but Crossref holds no record of the notice: not changed | 69 |

- **Group D** (8,236 claims: `openalex_v1` RECORDED 7,722, `openalex_v1` REVERSED 111, `openalex_journals_v1` RECORDED 14, `openalex_v1` SETTLED 1, `crossref_retractions_v1` REVERSED 388) is the owner's to decide; `docs/paper/decisions.md` 2.113 has the count
  and a recommendation.
- **Group A without a record of the notice at Crossref.** The owner said to check notices against Crossref's
  record. Where Crossref has none, there is nothing to check, and the claim is left and listed
  (`results.csv.gz`, `noticeAtCrossref = no`).
- **The reasons of the rows are not rewritten.** The exception covers the date and the source. 973 REVERSED rows of
  OpenAlex papers that the batch re-dates spell the former date in their reason, and the id of such a row
  ends with the former date. The former date is in `metadata.corrections` as well.
- **Derived tables are not refreshed**: `TrajectorySearchDoc` and `ClaimEmbedding` of the changed claims.
- The sources the batches make stay after an undo, with nothing pointing to them.

### Dry run (anyone; cannot write)

```
scripts/paper/corrections/dry-run-ts.sh 2026-12-retraction-dates
scripts/paper/corrections/dry-run-ts.sh 2026-12-retracted-papers
```

`dry-run-ts.sh` refuses `--apply`, removes `DATABASE_URL` from the environment and connects as `app_ro`
in a read-only session. `out/2026-12-retraction-dates.dryrun.out` and `out/2026-12-retracted-papers.dryrun.out`
(2026-12-26 (UTC)): what each batch would write, by importer and group; what it leaves and why; how far the dates
move; twelve examples; and the count the write is held to.

- `retraction-dates-2026-12`: 27,652 claims. REVERSED rows re-dated 6,291; rows whose source
  becomes the notice 8,013; texts of retraction records with the corrected date 5,101; texts
  that now say the date is not known 19,080; notices that become a Source 4,373.
- `retracted-papers-2026-12`: 26,695 rows to add; 26,584 with the notice as their source, 111
  with the Retraction Watch record; notices that become a Source 23,909.

The undo scripts have a dry run too (`dry-run-ts.sh 2026-12-retraction-dates.undo`): before the write they
find nothing to undo.

**The samples for the owner** are made outside the repository:

```
scripts/paper/corrections/retraction-batches-sample.sh ~/er-export/corrections-2026-12-retractions
```

It runs the two dry runs and writes `retraction-dates-sample.pdf` and `retracted-papers-sample.pdf`: 50 claims
each, one from each importer and group in turn, with the value now and the value after and the links to the
paper and the notice; what the batch leaves and why; and, in the first, every claim labelled REVERSED that
nobody calls retracted.

### The write (owner only, by hand, role `app`)

From the repository root, on the branch `paper/scientific-data`, in this order (the second batch does not
depend on the first, but the count of each was taken with the other not yet run):

```
( set -a; . ./.env.local; set +a; mkdir -p logs
  npx tsx scripts/paper/corrections/2026-12-retraction-dates.ts --apply 2>&1 | tee logs/2026-12-retraction-dates.apply.log )

( set -a; . ./.env.local; set +a; mkdir -p logs
  npx tsx scripts/paper/corrections/2026-12-retracted-papers.ts --apply 2>&1 | tee logs/2026-12-retracted-papers.apply.log )
```

What a script does with `--apply`:

1. connects with `DATABASE_URL`, prints the sections of the dry run;
2. **stops before writing (exit 3)** if the number of claims to write plus the number that already carry
   the batch is not the number recorded from the dry run
   (`2026-12-retraction-batches.expected.json`: 27,652 and 26,695). The guard covers the whole run, so
   it holds on a run that is resumed;
3. writes claim by claim, each in a transaction of its own, and prints its progress;
4. reads the database again and prints `COMPLETE` with the number of claims that carry the batch, or exits
   with 4 and says how many are left. Run it again in that case: it goes on where it stopped.

Running it again after `COMPLETE` writes nothing. Expect about 15 to 30 minutes for the first and 30 to 45 for the second
(27,652 and 26,695 transactions, eight at a time; the time depends on the connection).

After the writes the agent checks read-only (`DRYRUN_LABEL=after scripts/paper/corrections/dry-run-ts.sh …`):
nothing left to write, the number of claims carrying each batch, and the row count of `ClaimStatusHistory`
(unchanged by the first batch, larger by 26,695 after the second).

### Undo (owner only, by hand, role `app`)

```
( set -a; . ./.env.local; set +a; mkdir -p logs
  npx tsx scripts/paper/corrections/2026-12-retraction-dates.undo.ts --apply 2>&1 | tee logs/2026-12-retraction-dates.undo.log )

( set -a; . ./.env.local; set +a; mkdir -p logs
  npx tsx scripts/paper/corrections/2026-12-retracted-papers.undo.ts --apply 2>&1 | tee logs/2026-12-retracted-papers.undo.log )
```

- The undo of `retraction-dates-2026-12` puts back, from each claim's own `metadata.corrections` entry, the
  text, `claimEmergedAt` and its precision, and the row's date, precision and source (through
  `amendRetractionRow` with the former source), and takes the entry out. It refuses a claim whose values
  are no longer the ones the batch wrote.
- The undo of `retracted-papers-2026-12` deletes the one row the batch added (by the id in the entry),
  sets the label back to RECORDED and takes the entry out. It refuses a claim that got a later row.
  **This is the one place where a history row is deleted**, and only a row that the batch itself added and
  that its entry names.
- Either can be run without the count file; each prints how many claims carry the batch and how many it put
  back. The sources the batches made are left.

### Tested

`test/test-retraction-batches.sh`, on a database of its own in a throwaway local cluster built from the
Prisma schema (53 checks): the dry run writes nothing and its session is read-only; without a recorded
count, and with a wrong one, the write stops with exit 3 and nothing is written; after the write every group
has the values above (A: row date, precision and source, text, `claimEmergedAt`; B: no change of source; C:
the text only; D, a claim nobody calls retracted, a claim with a REVERSED row of another script, and a group-A
claim whose notice has no record: untouched); a second run writes nothing; the second batch adds its rows
and stamps the label; the undo of both brings every claim and every history row back to the starting state,
compared as checksums; the sources made by the batches stay. `tests/unit/transition-contract-retraction.test.ts`
(12 tests) holds `amendRetractionRow` to its guards. `retraction-check.py selftest` (28 checks) holds the
groups to their rules.

### The `/corrections` entries (drafts; they go on the page after the writes, with the date of the write)

```ts
  {
    date: "<the UTC date of the write>",
    kind: "CORRECTED",
    source: "crossref_retractions_v1, openalex_v1, openalex_journals_v1 (retraction dates)",
    title: "27,652 records of retracted papers: the day of the retraction is corrected or newly sourced where it is known, and said to be unknown where it is not",
    description:
      "The importer of retraction records read Crossref's list of retracted works in 2026 and took the date in Crossref's record of the retracted paper as the day of the retraction. Where a publisher retracts a paper by replacing its page, Crossref lists the paper as retracting itself, and the date it gives is often the day the paper first went online. Many records therefore stated the paper's day of publication as the day it was retracted. On 25 December 2026 every DOI of the retraction records and of the research-paper records was looked up again at Crossref and in the data file of Retraction Watch, and each retracted paper was put in one of four groups. A: Crossref lists a separate retraction notice, dated after the paper. B: no separate notice, but Retraction Watch records the retraction with a date after the paper's publication. C: retracted, with no date that stands. D: the record is itself a retraction notice. In A the date of the retraction is now Retraction Watch's date for the notice or, where it has none, the notice's own date of publication; in B it is Retraction Watch's date for the retraction. The date is corrected wherever the record stored it: in its text, in its date field and in its status-history entry. In A the history entry now cites the notice. In C the text of a retraction record now says that the date of the retraction is not known. No date was guessed. The former values of every changed record are kept in its metadata, and the correction can be undone from them.",
    details: [
      "Records of the three importers labelled REVERSED, by group: A 8,025 · B 3,841 · C 25,506 · D 499. Of the 26,624 retraction records: A 4,851 · B 2,305 · C 19,080 · D 388",
      "Changed: 6,291 status-history entries re-dated · 8,013 entries that now cite the retraction notice (4,373 notices) · 5,101 retraction records whose text states the corrected date · 19,080 whose text now says that the date is not known",
      "How far the date moved on the retraction records that were re-dated: later by more than a year on 4,025 · later by a year or less on 1,053 · earlier on 22",
      "In group C the status-history entry and the date field of a retraction record keep the former date, because neither can be empty. The data release marks both as placeholders and does not count such an entry as a dated change",
      "Not changed: the 499 records in group D, which by Crossref's record are themselves retraction notices; 10 records in group A whose notice Crossref has no record of; and the stated reason of the history entries, 973 of which still spell the former date",
      "Cause: read from the records and from Crossref's answers; the import script was not changed in this correction and has to be changed before it runs again",
      "The comparison was made by code against the records of Crossref and Retraction Watch as they were on 25 December 2026. A language model wrote the code and drafted this entry. No person has read the notices one by one",
    ],
    recordsAffected: 27652,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/2026-12-retraction-dates.ts" },
      { label: "Dry run", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/out/2026-12-retraction-dates.dryrun.out" },
      { label: "The check of every retraction, and its results", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/docs/paper/retraction-check/README.md" },
    ],
  },
  {
    date: "<the UTC date of the write>",
    kind: "CORRECTED",
    source: "openalex_v1, openalex_journals_v1 (retracted papers)",
    title: "26,695 records of retracted research papers were labelled as never challenged: they are now labelled as retracted, with the date and the notice",
    description:
      "On 2 June 2026 the largest research-paper importer added 50,372 papers with a filter for papers that OpenAlex flags as retracted, about one in six of its records. A paper was then labelled REVERSED only where the project also held a retraction record for it, so 39,152 of those papers kept the label RECORDED, which says that nothing has challenged the paper. The check of 25 December 2026 (see the entry on retraction dates) found that 26,764 research-paper records labelled RECORDED are of papers retracted with a date that stands: Crossref lists a separate retraction notice dated after the paper (group A), or Retraction Watch records the retraction with a date after the paper's publication (group B). 26,695 of them now carry one more status-history entry, from RECORDED to REVERSED, dated to the retraction and citing the notice or the Retraction Watch record, and their label is REVERSED. The date is Retraction Watch's date for the notice or, where it has none, the notice's own date of publication; in group B it is Retraction Watch's date for the retraction. No date was guessed. Nothing else of a record changed.",
    details: [
      "By importer: openalex_v1 26,682 · openalex_journals_v1 13. 26,584 entries cite the retraction notice (23,909 notices) and 111 the Retraction Watch record",
      "Still labelled RECORDED: 4,644 papers that are retracted with no date that stands (group C), 7,736 records that are themselves retraction notices (group D), and 69 papers whose notice Crossref has no record of",
      "The notices were checked against Crossref's record of each notice, not against the publishers' pages, which refuse automated requests",
      "The semantic-search embeddings and the search documents of these records have not been recomputed",
      "Cause: read from the records; the import script was not opened or changed in this correction",
      "The comparison was made by code against the records of Crossref, Retraction Watch and OpenAlex as they were on 25 December 2026. A language model wrote the code and drafted this entry. No person has read the notices one by one",
    ],
    recordsAffected: 26695,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/2026-12-retracted-papers.ts" },
      { label: "Dry run", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/scripts/paper/corrections/out/2026-12-retracted-papers.dryrun.out" },
      { label: "The check of every retraction, and its results", href: "https://github.com/contofalskyR/epistemic-receipts/blob/<commit>/docs/paper/retraction-check/README.md" },
    ],
  },
```

As on the earlier entries, the detail lines say that the rows were drafted by a language model's code.
