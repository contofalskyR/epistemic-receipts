# Data dictionary (exported columns)

One row per column of the five exported tables. Types are the PostgreSQL types Prisma generates
(`String` → `text`, `DateTime` → `timestamp(3)` without time zone, values in UTC; `Json` → `jsonb`; `Int` →
`integer`). Every count on this page (rows, nulls, the values present in a column) was taken from the files of
this release when they were written, and is stored in `MANIFEST.json` → `profile`; "Nullable" gives the number
of nulls where it matters. Paths such as `docs/paper/…` and `scripts/…` refer to the code repository at the
commit named in `MANIFEST.json`.

<!-- template-note: in the code repository this file is a template. Counts are written as double-brace
     placeholders; scripts/paper/export.ts fills them from the exported files and writes DATA_DICTIONARY.md
     (scripts/paper/export-profile.ts lists the placeholder forms and removes this note). Do not type a count
     into this file. -->

Examples are real rows (`docs/paper/sql/12_examples.sql`): the 1998 Senate cloture vote
`cmq5l0zit5oyfsal83wd26glu`, one of its Source/Edge rows, a curated transition, and a REVERSED relation. Text
examples are truncated with "…". In the Parquet/CSV export (`scripts/paper/export.ts`), timestamps are ISO 8601 UTC,
`jsonb` columns are JSON strings, and file and column names are as below: legacy columns get a `legacy_` prefix,
the always-false `deleted` columns are dropped, and derived columns are marked **derived**. Email addresses inside
exported text are replaced by `[email removed]` (counts in `MANIFEST.json`).

## Claim (`claims`: {{rows.claims}} rows)

Released claims: `deleted = false`, `verificationStatus` not DEPRECATED, and the pipeline not excluded on licence
grounds (`MANIFEST.json` → `rules`, `census`, `excludedPipelines`, `excludedClaims`).

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text (cuid) | Primary key | no | `cmq5l0zit5oyfsal83wd26glu` |
| `text` | text | The claim, in English, generated from the upstream record by the ingester's code template (curated trajectories: written in the seed script) | no | `The U.S. Senate voted 59-41 on "(THREE-FIFTHS OF THOSE SENATORS … REJECTED THE MOTION TO INVOKE …` |
| `epistemicAxis` | text | Current status. Vocabulary: RECORDED, SETTLED, CONTESTED, OPEN, UNRESOLVABLE, REVERSED, ABANDONED (Prisma enum `FactStatus`). Stored on the claim, apart from its history rows: it is not the `toAxis` of the latest dated row on {{figure.claims.labelDiffersFromLatestRow}} claims (README, Caveats) | yes ({{nulls.claims.epistemicAxis}}) | `SETTLED` |
| `claimEmergedAt` | timestamp | Date of the upstream event the claim records (vote, enactment, publication, retraction …). Values on 1970-01-01 or later than the snapshot are placeholders, flagged by `claimEmergedPlaceholder` ({{true.claims.claimEmergedPlaceholder}} claims). No date before the common era is stored: a claim about a BCE event carries that year as a CE year (README, caveats) | yes ({{nulls.claims.claimEmergedAt}}) | `1998-09-09 00:00:00` |
| `claimEmergedPrecision` | text | Precision of `claimEmergedAt`: {{values.claims.claimEmergedPrecision}} | yes ({{nulls.claims.claimEmergedPrecision}}) | `DAY` |
| `ingestedBy` | text | Pipeline tag that created the claim ({{rows.pipelines}} values, one row each in `pipelines`) | no | `voteview_v1` |
| `externalId` | text, unique | Pipeline's stable key for the upstream record; curated trajectories use `trajectory:<slug>` | yes ({{nulls.claims.externalId}}) | `voteview_claim_cmppuv3je3q0xsapm0pg1nub2` |
| `verificationStatus` | text | Pipeline quality-gate label set by code (not a human review): {{values.claims.verificationStatus}}. Claims labelled DEPRECATED (records retired after a failed audit) are not in the release (`MANIFEST.json` → `excludedClaims`; `docs/paper/numbers.md` §1.1) | yes ({{nulls.claims.verificationStatus}}) | `VERIFIED` |
| `claimType` | text | {{values.claims.claimType}} | no | `EMPIRICAL` |
| `metadata` | jsonb | Pipeline-specific fields; `metadata.corrections` holds correction records (before, after, batch, date). Common keys below | yes ({{nulls.claims.metadata}}) | `{"result": "failed", "noCount": 41, "congress": 105, "yesCount": 59, "dataSource": "voteview_v1", "rollNumber": 560, …}` |
| `parentClaimId` | text → `Claim.id` | Parent claim, where a pipeline nests claims | yes ({{nonnull.claims.parentClaimId}} non-null) | null |
| `openAlexId` | text | OpenAlex work id, for scholarly claims | yes ({{nonnull.claims.openAlexId}} non-null) | null |
| `autoApproved` | boolean | The pipeline's own quality gates passed at ingest | no | `true` |
| `humanReviewed` | boolean | Intended: a person reviewed the record. **Set by scripts on {{figure.claims.humanReviewed.scriptTag}} of the {{true.claims.humanReviewed}} rows where it is true**; use `reviewedBy` (`docs/paper/numbers.md` §1.1) | no | `false` |
| `reviewedBy` | text | Reviewer: a person (`robert`, {{count.claims.reviewedBy.robert}} claims) or a script tag ending `_auto` | yes ({{nonnull.claims.reviewedBy}} non-null) | null |
| `reviewedAt` | timestamp | When `reviewedBy` reviewed it | yes ({{nonnull.claims.reviewedAt}} non-null) | null |
| `reviewConfidence` | enum ReviewConfidence | HIGH, MEDIUM, LOW (present: {{values.claims.reviewConfidence}}) | yes ({{nonnull.claims.reviewConfidence}} non-null) | null |
| `legacy_currentStatus` | text | **Legacy** (DB column `currentStatus`) status ({{values.claims.legacy_currentStatus}}), superseded by `epistemicAxis`; kept for audit | no | `HARD_FACT` |
| `legacy_epistemicStatus` | text | **Legacy** (DB column `epistemicStatus`) pipeline status ({{values.claims.legacy_epistemicStatus}}), superseded by `epistemicAxis` | yes ({{nulls.claims.legacy_epistemicStatus}}) | null |
| `createdAt` | timestamp | When the row was written (ingest time, not the event date) | no | `2026-06-08 19:06:39.699` |
| `updatedAt` | timestamp | Last modification of the row | no | `2026-10-13 03:26:39.708` |
| `claimEmergedPlaceholder` | boolean | **derived**: `claimEmergedAt` is on 1970-01-01 or after the snapshot (a placeholder, not a date) | no | `false` |
| `domain` | text | **derived**: editorial pipeline → domain grouping (`docs/paper/domain-map.csv`): {{values.claims.domain}} | no | `legislative_votes` |
| `curatedTrajectory` | boolean | **derived**: `externalId` starts `trajectory:` (LLM-drafted, source-linked curated trajectory) | no | `false` |
| `enrichedTrajectory` | boolean | **derived**: a claim of a bulk importer for which a per-claim script, drafted with a large language model, looked up what became of the claim. True when a script in the folder `scripts/enrichments/` of the code repository names the claim, or when one of its history rows has a source whose `ingestedBy` begins `enrich` or ends `enrichment` (`MANIFEST.json` → `enrichment` counts both). Never true together with `curatedTrajectory`. {{true.claims.enrichedTrajectory}} claims; {{figure.claims.enriched.t2}} of them have a documented change (T2) and {{figure.claims.enriched.t1}} one with an independent dated source (T1). Where such a claim has status rows after the first other than a same-day relabel, those rows are the model's reading of later sources, not an upstream record; not every script added a row. The database has no such column | no | `false` |
| `trajectoryT1` | boolean | **derived**: the claim has ≥1 status change with an independent dated source (`status_history.trajectoryChange = 't1'`) | no | `false` |
| `trajectoryT2` | boolean | **derived**: the claim has ≥1 documented status change (`t1` or `t2_only`). Always report with `trajectoryT1` | no | `false` |
| `upstreamLicence` | text | **derived**: what the upstream provider's terms say (`docs/paper/upstream-licences.csv`) | yes | `No licence stated on voteview.com/about …` |
| `upstreamLicenceStatus` | text | **derived**: status of the upstream terms. Present in this release: {{values.claims.upstreamLicenceStatus}} | yes ({{nulls.claims.upstreamLicenceStatus}}) | `unclear` |

Not exported: `searchVector` (generated full-text column), `deleted` (always false).

### Most common `Claim.metadata` keys (key, claims that carry it / pipelines that write it)

{{metadataKeys}}

## ClaimStatusHistory (`status_history`: {{rows.status_history}} rows, the history of the released claims)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text | Primary key (cuid or a deterministic slug; opaque) | no | `cmq5l0zit5oyfsal83wd26glu-SETTLED-1998-09-09` |
| `claimId` | text → `Claim.id` | The claim | no | `cmq5l0zit5oyfsal83wd26glu` |
| `seq` | integer | Position in the claim's history, 1..n. Order rows by `seq`, then `occurredAt`, then `createdAt`, rows without `seq` last. Null on rows added after the claim's other rows were numbered ({{figure.history.claimsWithUnnumberedRows}} claims) | yes ({{nulls.status_history.seq}}) | `2` |
| `fromAxis` | text | Status before this row (FactStatus vocabulary); null on a claim's first row | yes | `RECORDED` |
| `toAxis` | text | Status this row records (FactStatus vocabulary, including REVERSED and ABANDONED) | no | `SETTLED` |
| `occurredAt` | timestamp | Historical date of the status (not ingest time). Values on 1970-01-01 or later than the snapshot are placeholders ({{true.status_history.placeholderDate}} rows, flagged by `placeholderDate`), excluded from trajectory counts | no | `1998-09-09 00:00:00` |
| `datePrecision` | text | {{values.status_history.datePrecision}} | no (in practice) | `DAY` |
| `community` | enum RatifyingCommunity | Community that ratified (or failed to ratify) the status: {{values.status_history.community}} | no | `INSTITUTIONAL` |
| `reason` | text | Why the status holds at that date | yes in schema; non-null on every row | `Roll-call result certified in the official congressional record …` |
| `sourceId` | text → `Source.id` | The document that marks this status ("marker" source). Non-null on {{nonnull.status_history.sourceId}} rows | yes | null (curated example: `cmqzmncxb000p8odsri514rxd`) |
| `createdAt` | timestamp | When the row was written | no | `2026-07-03 14:49:38.895` |
| `rowKind` | text | **derived**: `first` (the ingest status, never a transition), `row_sourced`, `same_day_relabel` (bulk RECORDED→SETTLED on the first row's date: a schema event, not a transition), `retraction_repeal_entry`, `other` | no | `same_day_relabel` |
| `placeholderDate` | boolean | **derived**: `occurredAt` on 1970-01-01 or after the snapshot. Ignored when deciding `trajectoryChange` | no | `false` |
| `trajectoryChange` | text | **derived**: `t1` = axis change, row-sourced, dated after the previous real-dated row; `t2_only` = retraction/repeal change documented by the claim's own URL-bearing Edge; null = not a counted change | yes | null |

Row semantics: the first row per claim is the ingest status, not a transition. A later row with the same timestamp as
the row before it, written by the wave-1 bulk rule, is a same-day relabel, not a transition (`docs/paper/numbers.md` §3.3).

## Source (`sources`: {{rows.sources}} rows; only the Sources referenced by an exported edge or history row)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text (cuid) | Primary key | no | `cmppuv35n3p8xsapmeu1cpya2` |
| `name` | text | Document title or description | no | `(THREE-FIFTHS OF THOSE SENATORS DULY CHOSEN AND SWORN NOT HAVING VOTED IN THE AFFIRMATIVE, SENATE REJECTED …` |
| `url` | text | Where the document can be read | yes ({{nulls.sources.url}}) | `https://voteview.com/rollcall/RS1050560` |
| `publishedAt` | timestamp | Publication or event date of the document | yes ({{nulls.sources.publishedAt}}) | `1998-09-09 00:00:00` |
| `methodologyType` | text | primary, derivative, opinion, plus {{figure.sources.methodologyType.otherValues}} rare ad-hoc values (all values with counts: `MANIFEST.json` → `profile.tables.sources.values.methodologyType`) | no | `primary` |
| `ingestedBy` | text | Process that wrote the Source (a claim pipeline, `claude_sourcing_v1`, `event:*`, `enrich*` …) | no | `voteview_v1` |
| `externalId` | text, unique | Pipeline's stable key for the document | yes ({{nulls.sources.externalId}}) | `voteview_source_105_s_560` |
| `autoApproved` | boolean | Quality gates passed (pipeline gates, or the `claude_sourcing_v1` excerpt check) | no | `true` |
| `humanReviewed` | boolean | As for Claim; check `reviewedBy` | no | `false` |
| `reviewedBy` | text | Reviewer (person or `_auto` script tag) | yes ({{nonnull.sources.reviewedBy}} non-null) | null |
| `reviewedAt` | timestamp | Review time | yes | null |
| `reviewConfidence` | enum ReviewConfidence | HIGH, MEDIUM, LOW | yes | null |
| `createdAt` | timestamp | When the row was written | no | `2026-05-28 18:57:41.808` |


## Edge (`edges`: {{rows.edges}} rows)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text (cuid) | Primary key | no | `cmq5l0zpo5pcbsal83uy3gxua` |
| `claimId` | text → `Claim.id` | The claim | no | `cmq5l0zit5oyfsal83wd26glu` |
| `sourceId` | text → `Source.id` | The document | no | `cmppuv35n3p8xsapmeu1cpya2` |
| `type` | text | How the document bears on the claim: {{values.edges.type}} | no | `FOR` |
| `evidenceType` | text | {{values.edges.evidenceType}} | no | `EVIDENTIARY` |
| `ingestedBy` | text | Process that wrote the link | no | `voteview_v1` |
| `autoApproved` | boolean | Quality gates passed | no | `true` |
| `humanReviewed` | boolean | As for Claim | no | `false` |
| `reviewedBy` | text | Reviewer | yes | null |
| `reviewedAt` | timestamp | Review time | yes | null |
| `reviewConfidence` | enum ReviewConfidence | HIGH, MEDIUM, LOW | yes | null |
| `createdAt` | timestamp | When the row was written | no | `2026-06-08 19:06:39.947` |


## ClaimRelation (`claim_relations`: {{rows.claim_relations}} rows; `claim_relations_context`: {{rows.claim_relations_context}} rows; both ends exported, split by `linkKind`)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text (cuid) | Primary key | no | `cmpvyc08p0001saej0hkaldyh` |
| `fromClaimId` | text → `Claim.id` | Origin claim | no | `cmpm8jwd73kbvsadn7z9dv611` |
| `toClaimId` | text → `Claim.id` | Target claim | no | `cmp9to1fv2s5dploskmizwuyu` |
| `relationType` | text | One of {{figure.relations.types}} types. In `claim_relations`: {{values.claim_relations.relationType}}. In `claim_relations_context`: {{values.claim_relations_context.relationType}} | no | `REVERSED` |
| `year` | integer | Year the link refers to, for time-windowed context links | yes | null |
| `followUpContext` | jsonb | How the link was made: `heuristic` (on {{figure.relations.withHeuristic}} of the {{figure.relations.rows}} rows), `method`, `confidence`, matched keys, batch | yes ({{figure.relations.followUpContext.nulls}} null) | `{"doi": "10.1016/j.bbr.2009.03.026", "via": "db_doi_match", "note": "Original paper linked to its CrossRef retraction record via DOI", "source": "crossref_api", …}` |
| `linkKind` | text | **derived**: `upstream_record` (CITES/RELATED from OpenAlex records) and `identifier_match` (DOI, NCT id, bill number, award id) → `claim_relations`; `name_or_text_match` and `time_window` (country × year windows) → `claim_relations_context`, machine-derived context links, not core graph (`docs/paper/sql/14_relation_heuristics.sql`) | no | `identifier_match` |
| `heuristic` | text | **derived**: `followUpContext.heuristic`, the matching rule | yes | `doi_exact_match` |
| `createdAt` | timestamp | When the row was written | no | `2026-06-02 01:21:27.097` |

## pipelines (one row per `claims.ingestedBy`)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `pipeline` | text | `claims.ingestedBy` | no | `voteview_v1` |
| `domain` | text | Domain grouping (`docs/paper/domain-map.csv`) | no | `legislative_votes` |
| `claims` | integer | Released claims from this pipeline | no | (a count) |
| `upstreamName`, `upstreamUrl` | text | Upstream provider (`lib/pipelines/registry.ts`) | yes | `Voteview / Lewis et al.`, `https://voteview.com/data` |
| `upstreamLicence`, `upstreamLicenceStatus`, `upstreamLicenceUrl` | text | Upstream terms, status, and the page they come from (`docs/paper/upstream-licences.csv`) | yes | `unclear` |
