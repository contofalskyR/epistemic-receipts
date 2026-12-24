# Epistemic Receipts — data release

A cross-domain corpus of source-linked claims with dated epistemic-status transitions, generated from public
institutional records (legislatures, courts, regulators, archives, scholarly indexes). Code:
https://github.com/contofalskyR/epistemic-receipts · Browse: https://epistemic-receipts.vercel.app

<!-- template-note: in the code repository this file is a template. Counts are written as double-brace
     placeholders; scripts/paper/export.ts fills them from the exported files (scripts/paper/export-profile.ts
     lists the placeholder forms and removes this note). The citation placeholders in angle brackets are filled
     by scripts/paper/zenodo-version.ts when Zenodo reserves the version DOI. Do not type a count into this file. -->

This release holds {{rows.claims}} claims from {{rows.pipelines}} ingest pipelines. Row counts, checksums, the
database snapshot and the exact git commit are in `MANIFEST.json`, which also records what was left out
(`census`, `excludedPipelines`, `excludedClaims`, `excludedTables`) and, under `profile`, the null count of every
column and the value counts of every categorical column. Column definitions are in `DATA_DICTIONARY.md`.

## Two layers

1. **Record layer** — every claim (`claims`), generated from one upstream record and linked to the document it
   came from (`edges` → `sources`). Claims carry an `epistemicAxis` label (RECORDED, SETTLED, CONTESTED, OPEN,
   UNRESOLVABLE, REVERSED, ABANDONED); {{nulls.claims.epistemicAxis}} claims have none. For most claims the label
   is the status assigned when the record was ingested. It is not a judgement made later.
2. **Trajectory layer** — claims whose status **changed** at a documented date. In `status_history` a claim's first
   row is its ingest status, never a change. Later rows marked `trajectoryChange = 't1'` are changes with an
   independent dated source on the row. `'t2_only'` marks retraction or repeal changes documented by the claim's own
   source link. Claims carry `trajectoryT1` / `trajectoryT2`; always report the two numbers together.

Rows that are **not** changes and should not be counted as transitions:

- `rowKind = 'same_day_relabel'`: a bulk second label (RECORDED → SETTLED) written with the same date as the first
  row. It is a schema event in the record layer.
- `placeholderDate = true`: rows whose date is a placeholder (1970-01-01, or later than the snapshot). These are
  ignored when deciding `trajectoryChange`.

A subset of claims (`curatedTrajectory = true`) are **curated trajectories drafted with a large language model and
linked to sources** in the project's seed scripts. For {{true.claims.enrichedTrajectory}} claims of bulk importers
(`enrichedTrajectory = true`, most of them in `openalex_v1` and `openfda_labels_v1`) a script per claim, drafted
the same way, looked up what became of the claim and added later status rows with their sources where it found
any (the folder `scripts/enrichments/` of the code repository): {{figure.claims.enriched.t2}} of them have a
documented change (T2) and {{figure.claims.enriched.t1}} one with an independent dated source (T1). On every other
claim of a bulk importer the status rows were derived by rule from the upstream record. Only rows whose
`reviewedBy` names a person were reviewed by a person. The `humanReviewed` flag was also set by some scripts; use
`reviewedBy`.

## Files

Each table ships as `<name>.parquet` (zstd) and `<name>.csv.gz` (UTF-8, header row, RFC 4180 quoting; empty
unquoted field = null, `""` = empty string; timestamps ISO 8601 UTC).

| File | One row is | Joins |
|---|---|---|
| `claims` | a claim | `id` |
| `status_history` | a dated status of a claim | `claimId` → claims.id; `sourceId` → sources.id |
| `sources` | a cited document (only those referenced by an edge or a history row) | `id` |
| `edges` | a claim → source link | `claimId`, `sourceId` |
| `claim_relations` | a claim → claim link taken from an upstream record or an exact identifier match (`linkKind` = upstream_record, identifier_match) | `fromClaimId`, `toClaimId` |
| `claim_relations_context` | a **machine-derived context link** (name/text match or country × year window; `linkKind` = name_or_text_match, time_window). Not part of the core graph; `heuristic` names the rule | `fromClaimId`, `toClaimId` |
| `pipelines` | an ingest pipeline: domain, claim count, upstream source and licence status | `pipeline` = claims.ingestedBy |

`claims.metadata` and `claim_relations*.followUpContext` are JSON strings with pipeline-specific keys. Email addresses inside exported text were replaced with `[email removed]`
(counts in `MANIFEST.json`). No table holding user accounts, sessions, keys, feedback or any other non-corpus data
is included; the excluded tables are listed in `MANIFEST.json`.

## Loading

**DuckDB**

```sql
CREATE VIEW claims  AS SELECT * FROM 'claims.parquet';
CREATE VIEW history AS SELECT * FROM 'status_history.parquet';
-- trajectory layer, both numbers
SELECT count(*) FILTER (WHERE trajectoryT2) AS documented_change,
       count(*) FILTER (WHERE trajectoryT1) AS with_independent_dated_source
FROM claims;
-- one claim's history in order
SELECT seq, fromAxis, toAxis, occurredAt, rowKind, trajectoryChange FROM history
WHERE claimId = 'cmq5l0zit5oyfsal83wd26glu' ORDER BY seq;
```

**Python (pandas / pyarrow)**

```python
import pandas as pd
claims  = pd.read_parquet("claims.parquet")
history = pd.read_parquet("status_history.parquet")
changes = history[history["trajectoryChange"].notna()]          # real dated changes only
t1 = claims["trajectoryT1"].sum(); t2 = claims["trajectoryT2"].sum()
# CSV instead: pd.read_csv("claims.csv.gz", keep_default_na=False, na_values=[""])  # see quoting note above
```

**R (arrow)**

```r
library(arrow); library(dplyr)
claims  <- read_parquet("claims.parquet")
history <- read_parquet("status_history.parquet")
history |> filter(!is.na(trajectoryChange)) |> count(toAxis)
```

Order a claim's history by `seq`, then `occurredAt`, then `createdAt`, rows without `seq` last: `rowKind` and
`trajectoryChange` were derived in that order. `seq` is null on {{nulls.status_history.seq}} rows of
{{figure.history.claimsWithUnnumberedRows}} claims, rows that were added after the claim's other rows were numbered.
On a curated trajectory such a row can be dated between the numbered rows; read it by its date.

## Caveats

- `epistemicAxis` and `verificationStatus` are set by pipeline code. `verificationStatus` is a pipeline quality-gate
  label, not a review outcome.
- `claimEmergedAt` is null where the upstream record has no usable date ({{nulls.claims.claimEmergedAt}} claims).
  {{figure.claims.withoutHistory}} claims have no history row: {{figure.claims.withoutHistory.undated}} undated
  claims, and {{figure.claims.withoutHistory.dated}} dated claims that were ingested after history rows were last
  written.
- A claim's label and its history are stored separately and can disagree. For
  {{figure.claims.labelDiffersFromLatestRow}} claims `epistemicAxis` is not the `toAxis` of the latest dated row
  (placeholder dates left out); {{figure.claims.labelDiffersFromLatestRow.curated}} of them are curated
  trajectories, whose label is a "current status" field drafted alongside the list of status rows. The commonest
  cases: a label of SETTLED on a history that ends REVERSED; two rows stored in swapped order (a date known only
  to the year is stored as 1 January and sorts before a day of the same year, and BCE years are stored as CE
  years); a last row that carries a placeholder date; a single RECORDED row under another label. For these claims
  read the label and the history as two statements and check the sources. `trajectoryT1` and `trajectoryT2` are
  computed from the history rows, not from the label; where two rows are stored in swapped order, the change that
  `trajectoryChange` marks reads backwards (SETTLED to RECORDED).
- A value corrected after ingest keeps a record of the change in `metadata` → `corrections` (batch, date, value
  before, value after): {{figure.claims.withCorrectionRecord}} claims carry one. A correction is never recorded as
  a new history row.
- {{figure.claims.cookieNoticeText}} `openalex_v1` claims have a publisher's cookie notice as their `text` where
  the abstract should be.
- Dates before the common era are not represented. A claim about a BCE event carries that year as a CE year
  (an event of 7 BCE is dated 0007-…): {{figure.claims.bceYearStoredAsCe}} claims name a BC(E) year in their text
  that equals the year of `claimEmergedAt`, all among the curated trajectories. Their history rows are dated the
  same way. Read dates before 1000 CE on curated trajectories against the claim text.
- Some source URLs refuse automated clients (HTTP 403/429) though they open in a browser; a few are gone.
- The corpus covers some jurisdictions and institutions far more than others; `pipelines` gives counts per source.
- Records of public officials, sanctioned parties and registrants appear as they do in the public source records.

## Licence

Creative Commons Attribution 4.0 International (CC BY 4.0) for the dataset as a whole. Where a pipeline's upstream
terms add a condition, each claim says so: `upstreamLicenceStatus` = `nc` (records inherit a non-commercial condition),
`sa` (records inherit a share-alike condition), or `unclear` / `not_checked` (upstream terms not established); the
terms and their source are in `pipelines`. Upstream data remain subject to their providers' terms.

Not included: pipelines whose upstream terms do not allow redistribution in a compiled dataset (WHO GHO, ICD-11 and
the Essential Medicines List; FRED; OMIM; the UN resolution and treaty collections; Quiver congressional-trading
data), SIPRI military expenditure (permission needed above 10 % of the data set), and Cypriot legislation from
CyLaw (redistribution of the compilation reported as prohibited). They are listed, with the terms
that exclude them, in `MANIFEST.json` → `excludedPipelines`.

Also not included: claims labelled `verificationStatus = DEPRECATED`, the records of an ingester that was retired
after a failed audit. They stay in the project's database for the audit trail and are listed at
https://epistemic-receipts.vercel.app/corrections; the count is in `MANIFEST.json` → `excludedClaims`.

## Citation

Contofalsky, R. *Epistemic Receipts* (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>
— all versions: https://doi.org/10.5281/zenodo.23049991

Paper: <to be added on publication>
