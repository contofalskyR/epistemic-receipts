# Correction batches for the data release (December 2026)

Two corrections to `Claim.epistemicAxis`, decided by the owner on 2026-12-23 and to be applied
before the paper's export. Both follow the corrections policy ("Option A", `STATUS.md` Phase 7):
the correction lives in `Claim.metadata.corrections` and in one `/corrections` entry, never in a
new `ClaimStatusHistory` row.

| Script | Batch id | What it changes | Claims in the dry run (`out/`) |
|---|---|---|---|
| `2026-12-undated-axis.sql` | `undated-axis-2026-12` | An undated claim takes the label its pipeline's dated claims start with | A 137,706 · B 1,867 (off) · C 23,055 (off) |
| `2026-12-axis-restamp.sql` | `axis-restamp-2026-12` | The label takes the `toAxis` of the claim's latest history row | A 271 · B 60 (off) |

Each script changes `epistemicAxis`, appends one entry to `metadata.corrections` and sets
`updatedAt`. Nothing else: no `ClaimStatusHistory` row is created, changed or deleted, and the
scripts check the row count before and after inside the transaction.

## Parts and switches

`2026-12-undated-axis.sql`

- **A (always).** Label SETTLED, and the pipeline's dated claims start RECORDED: 137,706 claims
  in 11 pipelines.
- **B (`-v template_only=1`, off).** Label SETTLED, the pipeline has no dated claim at all, and
  its template in `scripts/ingest-auto-trajectories.ts` says RECORDED: `omim_v1` 1,512 and
  `pubchem_v1` 355. There is no dated sibling to follow, only the template.
- **C (`-v unlabelled=1`, off).** No label at all, and the pipeline's dated claims start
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
- **B (`-v scotus_unlabelled=1`, off).** 60 `courtlistener_scotus_v1` claims with no label and
  one SETTLED row.

Not in either script, by the owner's decision: the 165 curated trajectories whose label differs
from their latest row (`LATER.md` §6 lists them).

## 1. Dry run (anyone; cannot write)

```
scripts/paper/corrections/dry-run.sh 2026-12-undated-axis [-v template_only=1] [-v unlabelled=1]
scripts/paper/corrections/dry-run.sh 2026-12-axis-restamp [-v scotus_unlabelled=1]
```

Role `app_ro`, read-only session. Output goes to `out/<name>.dryrun.out`: the decision table
against the database, the claims to change by pipeline, and a sample.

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

## 3. After the write (agent, read-only)

- Run both dry runs again: each must report `this run: 0 claims`.
- `scripts/paper/run-sql.sh 08_corrections` : the batch ids and their claim counts.
- Add the two `/corrections` entries below with the date and the counts of the write.
- Then the export.

## Tested

`test/test-local.sh` runs both scripts, the write included, on a throwaway local PostgreSQL
cluster with synthetic rows (`test/fixture.sql`): dry run writes nothing, a wrong recorded count
stops the write, each part changes exactly its claims, metadata keys and earlier correction
entries are kept, a second run does nothing, and `ClaimStatusHistory` is byte-identical before and
after. It has never been run with `apply=1` against the production database.

## Draft `/corrections` entries

Drafts for the owner's edit, to be added to `ENTRIES` in `app/corrections/page.tsx` after the
writes, with the date of the write and the counts the scripts report. The numbers below are the
dry run's, for part A only.

```ts
{
  date: "2026-12-__",
  kind: "CORRECTED",
  source: "epistemicAxis (undated records, 11 pipelines)",
  title: "137,706 undated records were labelled SETTLED where dated records of the same kind are RECORDED: relabelled",
  description:
    "A record gets its status label from the first entry of its status history, and that entry is written only when the record has a date. Records without a date never got one and kept the label of an older blanket mapping, SETTLED. In eleven pipelines the dated records start as RECORDED (an archive catalogue entry, a chemical-ontology entry, a sanctions-list entry), so the same kind of record carried two labels depending on whether its date was known. Each undated record now carries the label its pipeline gives dated records. No record's history changed: no status-history entry was added, and each record's metadata keeps the old label, the new one and the rule.",
  details: [
    "nara_catalog_v1 68,733 · chebi_v1 36,591 · jacar_v1 30,767 · ofac_sdn_v1 1,311 · wikidata_chips_v1 132 · taiwan_archives_v1 64 · loc_collections_v1 56 · uk_national_archives_v1 34 · europeana_wwi_v1 11 · openalex_v1 6 · romania_cnsas_v1 1",
    "Checked against the database: every dated record starts RECORDED in ten of the pipelines, 99.9 % in openalex_v1",
    "Unchanged: undated records in pipelines whose dated records start SETTLED (enacted laws, standards and nomenclatures)",
    "Cause: the 2026-06-08 mapping of the retired status field (HARD_FACT to SETTLED) was the only label undated records ever received",
  ],
  recordsAffected: 137706,
  resolutionLinks: [
    { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/paper/corrections/2026-12-undated-axis.sql" },
    { label: "Dry run", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/paper/corrections/out/2026-12-undated-axis.dryrun.out" },
  ],
},
{
  date: "2026-12-__",
  kind: "CORRECTED",
  source: "openalex_v1 (status labels)",
  title: "271 papers were labelled RECORDED after their status history had moved on: labels brought in line",
  description:
    "A record's label is a copy of the last entry in its status history. For 271 research papers the copy was stale. Entries added between 15 July and 3 September 2026 say the paper's finding was later accepted, disputed or reversed, and the label stayed RECORDED. Each label now matches the last entry of the record's history. The history entries are unchanged, and each record's metadata keeps the old label, the new one and the entry it follows.",
  details: [
    "RECORDED to SETTLED 205 · RECORDED to CONTESTED 58 · RECORDED to REVERSED 8",
    "Cause: the later entries were researched and drafted by a language model, one script per paper, and those scripts insert history entries directly, without the routine that numbers each entry and copies the last one into the label",
    "Not changed: 165 curated trajectories whose label differs from their last dated entry; they are listed for review",
  ],
  recordsAffected: 271,
  resolutionLinks: [
    { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/paper/corrections/2026-12-axis-restamp.sql" },
    { label: "Dry run", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/paper/corrections/out/2026-12-axis-restamp.dryrun.out" },
  ],
},
```
