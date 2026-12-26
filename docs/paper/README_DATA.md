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
(`census`, `excludedPipelines`, `excludedClaims`, `excludedTables`), the two checks whose results the files carry
(`checks`) and, under `profile`, the null count of every column and the value counts of every categorical column.
Column definitions are in `DATA_DICTIONARY.md`.

## Two layers

1. **Record layer** — every claim (`claims`). A claim of a bulk importer was generated from one upstream record;
   its links to source documents are rows of `edges` (→ `sources`). Not every claim has such a row; a claim
   without one has a source only where a row of its history names one (`status_history.sourceId`). Claims carry
   an `epistemicAxis` label (RECORDED, SETTLED, CONTESTED, OPEN,
   UNRESOLVABLE, REVERSED, ABANDONED); {{nulls.claims.epistemicAxis}} claims have none. For most claims the label
   is the status assigned when the record was ingested. It is not a judgement made later.
2. **Trajectory layer** — claims whose status **changed** at a documented date. In `status_history` a claim's first
   row is its ingest status, never a change. A later row is a change if its status differs from the row before
   and its date is later, both dates cut to the coarser of the two precisions. Rows marked
   `trajectoryChange = 't1'` are changes whose row names a dated source of its own on a page the claim does not
   already use. `'t2_only'` marks every other change that names a source, and retraction or repeal changes
   documented by the claim's own source link. Claims carry `trajectoryT1` / `trajectoryT2`; always report the two
   numbers together. "A dated source of its own" means that the row carries the date of the change and names a
   document. It says nothing about the kind of document, how it was found, or whether the document bears out the
   date.

Rows that are **not** changes and should not be counted as transitions:

- `rowKind = 'same_day_relabel'`: a bulk second label (RECORDED → SETTLED) written with the same date as the first
  row. It is a schema event in the record layer.
- `placeholderDate = true`: rows whose date is a placeholder; `placeholderReason` says why (1970-01-01, or later
  than the snapshot; a retraction whose date is not known or not confirmed; a year-only date that neither the
  row's reason nor its source's name states). These are ignored when deciding `trajectoryChange`.
- `unverifiedEnrichment = true`: {{true.status_history.unverifiedEnrichment}} rows that a per-claim script
  drafted, whose source did not bear the row out when it was checked ("Two checks", below). They stay in the file
  and are set aside, with the placeholder rows, before changes are counted.

A subset of claims (`curatedTrajectory = true`) are **curated trajectories drafted with a large language model and
linked to sources** in the project's seed scripts. For {{true.claims.enrichedTrajectory}} claims of bulk importers
(`enrichedTrajectory = true`, most of them in `openalex_v1` and `openfda_labels_v1`) a script per claim, drafted
the same way, looked up what became of the claim and added later status rows with their sources where it found
any (the folder `scripts/enrichments/` of the code repository): {{figure.claims.enriched.t2}} of them have a
documented change (T2) and {{figure.claims.enriched.t1}} one whose row names a dated source of its own (T1). On
every other claim of a bulk importer the status rows were derived by rule from the upstream record. Only rows
whose `reviewedBy` names a person were reviewed by a person. The `humanReviewed` flag was also set by some
scripts; use `reviewedBy`.

**Two checks are carried in the files** (`MANIFEST.json` → `checks`; protocols and the evidence for each verdict
are in `docs/paper/enrichment-check/` and `docs/paper/list-check/` of the code repository). Both were made by a
language model reading the fetched pages, with code that confirms that every quoted span stands in the page it
is quoted from. No person has reviewed the verdicts.

- *Enrichment rows drafted without web access.* Some of the per-claim scripts were written while the model could
  not open a web page, so the sources of the rows they added came from the model's recall. Every row that names
  a source of its own on the claims of those scripts ({{nonnull.status_history.sourceCheck}} rows) was compared
  with the page the source names: `sourceCheck` gives the outcome, and `unverifiedEnrichment` is true on the
  {{true.status_history.unverifiedEnrichment}} rows the check did not support
  ({{figure.claims.withUnverifiedEnrichmentRow}} claims, of which {{figure.claims.withUnverifiedEnrichmentRow.t1}}
  keep a counted change on another row). A row that failed is not shown to be false:
  {{count.status_history.sourceCheck.full_text_unread}} of them fail only because the document could be read no
  further than its title and abstract. The rows of the other scripts, written when the model could search the
  web, were not checked in this way.
- *Lists written into importer scripts.* The records of {{nonnull.claims.listCheck}} claims (the importers
  `iau_constellations_v1`, `solar_system_v1`, `iau_v1` and `stasi_v1`) do not come from an upstream file or
  interface: a language model wrote them as a list in the importer's script. Each entry was compared with the
  page the claim cites; `listCheck` gives the result ({{count.claims.listCheck.no_page}} entries cite an address
  with no page to compare, {{count.claims.listCheck.differs}} differ from their page in a particular),
  `listCheckParticulars` the outcome for each particular, and `listCheckOtherPage` a second comparison, with a
  page the claim does not cite, for entries that have no page of their own. A fifth such list, of nuclear tests
  (`nuclear_tests_v1`), failed this check and is not in the release (see "Not included").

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
| `claim_relations_context` | a **machine-derived context link** (a name or text match; `linkKind` = name_or_text_match). Not part of the core graph; `heuristic` names the rule. Links that only pair two claims of one country and period are not released | `fromClaimId`, `toClaimId` |
| `pipelines` | an ingest pipeline: domain, claim count, the form of its claim text, upstream source and licence status | `pipeline` = claims.ingestedBy |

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
       count(*) FILTER (WHERE trajectoryT1) AS with_a_dated_source_of_its_own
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
- The label is not changed by the enrichment check. {{figure.claims.labelFromUnverifiedRow}} claims carry as
  `epistemicAxis` the status of a row marked `unverifiedEnrichment`: the label says what the script concluded,
  and the row that would document it was not borne out by its source. Find them by joining the claim to its
  latest dated row. On {{figure.history.countedAfterUnverifiedRow}} counted changes the stored `fromAxis` is the
  status that such a row recorded; the change itself was checked and stands.
- A value corrected after ingest keeps a record of the change in `metadata` → `corrections` (batch, date, value
  before, value after): {{figure.claims.withCorrectionRecord}} claims carry one. A correction is never recorded as
  a new history row.
- The `text` of {{figure.claims.textReplacedByTitle}} claims of `openalex_v1` and `openalex_journals_v1` was the
  opening of the work's abstract until 2026-12-25, when a correction replaced it with the work's title as the
  claim stored it. The former text is not in this release: the correction record of such a claim (batch
  `openalex-title-2026-12`) holds its length and no text. The titles are as OpenAlex gave them, markup included.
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

## Not included

On licence grounds: pipelines whose upstream terms do not allow redistribution in a compiled dataset (WHO GHO,
ICD-11 and the Essential Medicines List; FRED; OMIM; the UN resolution and treaty collections; Quiver
congressional-trading data), SIPRI military expenditure (permission needed above 10 % of the data set), and
Cypriot legislation from CyLaw (redistribution of the compilation reported as prohibited). They are listed, with
the terms that exclude them, in `MANIFEST.json` → `excludedPipelines` (`ground` = `licence`).

Retired records: claims labelled `verificationStatus = DEPRECATED`, the records of an ingester that was retired
after a failed audit. They stay in the project's database for the audit trail and are listed at
https://epistemic-receipts.vercel.app/corrections; the count is in `MANIFEST.json` → `excludedClaims`.

On verification grounds: the claims of `nuclear_tests_v1`, a list of nuclear tests that a language model wrote
into the importer's script. Compared entry by entry with the pages the claims cite, more than half of the entries
cite an address where there is no page to compare, and most of those entries do not match Wikipedia's lists of
the country's tests either. The whole importer is withdrawn from this release until the list has been drawn again
from a source that can be checked. Nothing was changed in the project's database for this: the claims are still
there and on the site, and https://epistemic-receipts.vercel.app/corrections records the withdrawal. The count,
the reason and the result for every entry are in `MANIFEST.json` → `excludedPipelines` (the entry with `ground` =
`verification`).

## Citation

Contofalsky, R. *Epistemic Receipts* (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>
— all versions: https://doi.org/10.5281/zenodo.23049991

Paper: <to be added on publication>
