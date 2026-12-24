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

`test/test-local.sh` runs both scripts, the write included, on a throwaway local PostgreSQL
cluster with synthetic rows (`test/fixture.sql`): dry run writes nothing, a wrong recorded count
stops the write, each part changes exactly its claims, metadata keys and earlier correction
entries are kept, a second run does nothing, and `ClaimStatusHistory` is byte-identical before and
after. The agent has never run either script with `apply=1` against the production database; the owner's runs are in section 3.

## `/corrections` entries

The two entries are in `ENTRIES` in `app/corrections/page.tsx`, dated 2026-12-24, with the counts
of the writes. The owner read the drafts on 2026-12-23 and kept the sentence that says the later
entries of the 271 papers were drafted by a language model. They go live when this branch reaches
`main` and `main` is deployed.
