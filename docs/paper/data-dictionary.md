# Data dictionary (exported columns)

One row per column of the exported tables. Types are the PostgreSQL types Prisma generates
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

Released claims: `deleted = false`, `verificationStatus` not DEPRECATED, and the pipeline not excluded, on licence
grounds or because its entries failed a check against their own sources (`MANIFEST.json` → `rules`, `census`,
`excludedPipelines` with the `ground` of each, `excludedClaims`).

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `id` | text (cuid) | Primary key | no | `cmq5l0zit5oyfsal83wd26glu` |
| `text` | text | The claim. What it is depends on the pipeline (`pipelines.textForm`): a sentence that the ingester builds from fields of the upstream record, the record's own title or name in the language of the source, or the title with other fields of the record; on curated trajectories a sentence written in the seed script | no | `The U.S. Senate voted 59-41 on "(THREE-FIFTHS OF THOSE SENATORS … REJECTED THE MOTION TO INVOKE …` |
| `epistemicAxis` | text | Current status. Vocabulary: RECORDED, SETTLED, CONTESTED, OPEN, UNRESOLVABLE, REVERSED, ABANDONED (Prisma enum `FactStatus`). Stored on the claim, apart from its history rows: it is not the `toAxis` of the latest dated row on {{figure.claims.labelDiffersFromLatestRow}} claims (README, Caveats) | yes ({{nulls.claims.epistemicAxis}}) | `SETTLED` |
| `claimEmergedAt` | timestamp | Date of the upstream event the claim records (vote, enactment, publication, retraction …). Values on 1970-01-01 or later than the snapshot are placeholders, flagged by `claimEmergedPlaceholder` ({{true.claims.claimEmergedPlaceholder}} claims). No date before the common era is stored: a claim about a BCE event carries that year as a CE year (README, caveats) | yes ({{nulls.claims.claimEmergedAt}}) | `1998-09-09 00:00:00` |
| `claimEmergedPrecision` | text | Precision of `claimEmergedAt`: {{values.claims.claimEmergedPrecision}} | yes ({{nulls.claims.claimEmergedPrecision}}) | `DAY` |
| `ingestedBy` | text | Pipeline tag that created the claim ({{rows.pipelines}} values, one row each in `pipelines`) | no | `voteview_v1` |
| `externalId` | text, unique | Pipeline's stable key for the upstream record; curated trajectories use `trajectory:<slug>` | yes ({{nulls.claims.externalId}}) | `voteview_claim_cmppuv3je3q0xsapm0pg1nub2` |
| `verificationStatus` | text | Pipeline quality-gate label set by code (not a human review): {{values.claims.verificationStatus}}. Claims labelled DEPRECATED (records retired after a failed audit) are not in the release (`MANIFEST.json` → `excludedClaims`; `docs/paper/numbers.md` §1.1) | yes ({{nulls.claims.verificationStatus}}) | `VERIFIED` |
| `claimType` | text | {{values.claims.claimType}} | no | `EMPIRICAL` |
| `metadata` | jsonb | Pipeline-specific fields; `metadata.corrections` holds correction records (before, after, batch, date; the batch `openalex-title-2026-12`, which replaced an abstract opening with the work's title, keeps the length of the former text and no text). Common keys below | yes ({{nulls.claims.metadata}}) | `{"result": "failed", "noCount": 41, "congress": 105, "yesCount": 59, "dataSource": "voteview_v1", "rollNumber": 560, …}` |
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
| `claimEmergedPlaceholder` | boolean | **derived**: `claimEmergedAt` is on 1970-01-01 or after the snapshot (a placeholder, not a date). Also true on a retraction record (`crossref_retractions_v1`) in group C of `retractionCheck`, whose date is the imported one and not a known date of retraction, and in A or B where the stored date is not the one the check found | no | `false` |
| `domain` | text | **derived**: editorial pipeline → domain grouping (`docs/paper/domain-map.csv`): {{values.claims.domain}} | no | `legislative_votes` |
| `curatedTrajectory` | boolean | **derived**: `externalId` starts `trajectory:` (LLM-drafted, source-linked curated trajectory) | no | `false` |
| `enrichedTrajectory` | boolean | **derived**: a claim of a bulk importer for which a per-claim script, drafted with a large language model, looked up what became of the claim. True when a script in the folder `scripts/enrichments/` of the code repository names the claim, or when one of its history rows has a source whose `ingestedBy` begins `enrich` or ends `enrichment` (`MANIFEST.json` → `enrichment` counts both). Never true together with `curatedTrajectory`. {{true.claims.enrichedTrajectory}} claims; {{figure.claims.enriched.t2}} of them have a documented change (T2) and {{figure.claims.enriched.t1}} one whose row names a dated source of its own (T1). Where such a claim has status rows after the first other than a same-day relabel, those rows are the model's reading of later sources, not an upstream record; not every script added a row. The rows of the scripts written without web access were checked against their sources (`status_history.sourceCheck`, `unverifiedEnrichment`). The database has no such column | no | `false` |
| `trajectoryT1` | boolean | **derived**: the claim has ≥1 status change whose row names a dated source of its own on a page the claim does not already use (`status_history.trajectoryChange = 't1'`): the row carries the date of the change and names a document whose address is neither that of another source linked to the claim nor that of a source named by an earlier row. Nothing is said about the kind of document, how it was found, or whether it bears out the date | no | `false` |
| `trajectoryT2` | boolean | **derived**: the claim has ≥1 documented status change (`t1` or `t2_only`). Always report with `trajectoryT1` | no | `false` |
| `listCheck` | text | **derived**: for a claim of an importer whose records are a list that a language model wrote into the script ({{nonnull.claims.listCheck}} claims), the result of comparing the entry with the page the claim cites, particular by particular. Present: {{values.claims.listCheck}}. `agrees`: every particular is on the page; `agrees_when_rounded`: so too, one or more at another precision; `not_given`: the page does not give a particular; `differs`: the page gives another value for a particular; `no_page`: the address answers 404 or is a disambiguation page; `no_address`: the claim names no address. An entry's result is the worst of its particulars. Pages as served on the day given in `MANIFEST.json` → `checks.lists`. The database has no such column | yes ({{nulls.claims.listCheck}}) | null |
| `listCheckOtherPage` | text | **derived**: for an entry with no page of its own, where a list on another page should hold it, the result of comparing the entry with that list (present: {{values.claims.listCheckOtherPage}}; `not_found`: a particular is not in the entry's row). It does not say whether the claim is supported by the source it cites; report it apart from `listCheck` | yes ({{nonnull.claims.listCheckOtherPage}} non-null) | null |
| `listCheckParticulars` | text (JSON) | **derived**: the outcome for each particular of the entry against the page the claim cites, as an object of particular → outcome (the values of `listCheck`). No text of a page is reproduced | yes ({{nonnull.claims.listCheckParticulars}} non-null) | null (a constellation: `{"name":"no_page","abbreviation":"no_page",…}`) |
| `retractionCheck` | text | **derived**: for a paper or a retraction record of `crossref_retractions_v1`, `openalex_v1` or `openalex_journals_v1` that Crossref, Retraction Watch or OpenAlex calls retracted, the group the retraction check put it in (`MANIFEST.json` → `checks.retractions`). `A`: Crossref lists a separate notice, with a DOI of its own, dated after the paper; `B`: no separate notice, and a dated Retraction Watch record of nature Retraction; `C`: retracted, date unknown; `D`: the record is itself a notice. In A and B the REVERSED row carries the date the check found; in C and D that row is a placeholder (`status_history.placeholderReason`). The database has no such column | yes | null |
| `inForce` | text | **derived**: for an act of `hungary_legislation_v1`, `israel_knesset_v1`, `latvia_legislation_v1`, `malaysia_legislation_v1` or `malta_legislation_v1`, what the act's own `metadata` says: `in_force`, `not_in_force`, `not_yet_in_force`. The `epistemicAxis` of these claims is the status at ingest and does not follow it: an act that is no longer in force is labelled SETTLED like the others. Null for every other importer | yes | null |
| `eventGroup` | text | **derived**: curated trajectories that record the same event carry the same value, the smallest claim id of the group. Two claims are joined when their first history rows have the same date and the words (three letters or more) their texts share are at least 60 % of those of the shorter text. No claim is removed; count a group as one event | yes | null |
| `draftedBeforeSourceCheck` | boolean | **derived**: true on a curated trajectory whose row was created before 2026-06-17 07:23 UTC, when the prompt that drafts curated trajectories first told the language model to check its sources | no | `false` |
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
| `fromAxis` | text | Status before this row (FactStatus vocabulary), as the script that wrote the row stored it; null on a claim's first row. It is not recomputed over the rows that are kept: on {{figure.history.countedAfterUnverifiedRow}} counted changes it is the status recorded by a row marked `unverifiedEnrichment` | yes | `RECORDED` |
| `toAxis` | text | Status this row records (FactStatus vocabulary, including REVERSED and ABANDONED) | no | `SETTLED` |
| `occurredAt` | timestamp | Historical date of the status (not ingest time). Values on 1970-01-01 or later than the snapshot are placeholders ({{true.status_history.placeholderDate}} rows, flagged by `placeholderDate`), excluded from trajectory counts | no | `1998-09-09 00:00:00` |
| `datePrecision` | text | {{values.status_history.datePrecision}} | no (in practice) | `DAY` |
| `community` | enum RatifyingCommunity | Community that ratified (or failed to ratify) the status: {{values.status_history.community}} | no | `INSTITUTIONAL` |
| `reason` | text | Why the status holds at that date | yes in schema; non-null on every row | `Roll-call result certified in the official congressional record …` |
| `sourceId` | text → `Source.id` | The document that marks this status ("marker" source). Non-null on {{nonnull.status_history.sourceId}} rows | yes | null (curated example: `cmqzmncxb000p8odsri514rxd`) |
| `createdAt` | timestamp | When the row was written | no | `2026-07-03 14:49:38.895` |
| `rowKind` | text | **derived**: `first` (the ingest status, never a transition), `row_sourced`, `same_day_relabel` (bulk RECORDED→SETTLED on the first row's date: a schema event, not a transition), `retraction_repeal_entry`, `other` | no | `same_day_relabel` |
| `placeholderDate` | boolean | **derived**: true where `placeholderReason` is set. Ignored when deciding `trajectoryChange` | no | `false` |
| `unverifiedEnrichment` | boolean | **derived**: true on a row that a per-claim enrichment script drafted without web access and that the check of its source did not support (`sourceCheck` other than `supported`; {{true.status_history.unverifiedEnrichment}} rows on {{figure.claims.withUnverifiedEnrichmentRow}} claims). The row stays in the file with its text and source and is ignored when deciding `trajectoryChange`. It is not shown to be false. The claim's `epistemicAxis` is not changed: on {{figure.claims.labelFromUnverifiedRow}} claims the label is the status of such a row. The database has no such column | no | `false` |
| `sourceCheck` | text | **derived**: the outcome of that check for each row it covered ({{nonnull.status_history.sourceCheck}} rows; scope, rule and dates in `MANIFEST.json` → `checks.enrichmentSources`). Present: {{values.status_history.sourceCheck}}. `supported`: the address resolves, the page is the document the source names, the text states the event the row's `reason` gives, and a date of the document or the event agrees with the row's; `dead`: no page at the address; `unreachable`: no answer, twice; `refused_unread`: the host refused the check's client and the record could be read nowhere else; `other_document`: the page is another document; `event_not_on_page`: the whole text was read and does not state the event; `full_text_unread`: only the title and abstract could be read, and they do not state the event; `date_differs`: the page states the event with another date or with none. Null on every row outside the check | yes ({{nulls.status_history.sourceCheck}}) | null |
| `trajectoryChange` | text | **derived**: decided over the rows that are kept (not `placeholderDate`, not `unverifiedEnrichment`), each compared with the kept row before it. A change is a row whose status differs and whose date is later, both dates cut to the coarser of the two rows' `datePrecision`. `t1` = the row of the change names a dated source of its own on a page the claim does not already use (addresses compared without letter case, scheme, `www.`, fragment and closing slash; "already used" = the address of another source linked to the claim, or of the source of an earlier row); `t2_only` = any other change whose row names a source, and a retraction or repeal row without a source of its own where the claim's own Edge carries a URL; null = not a counted change | yes | null |
| `placeholderReason` | text | **derived**: why the row's date is a placeholder. `date_1970`, `date_after_snapshot`: the date itself; `retraction_date_unknown`: the REVERSED row of a retraction in group C of `claims.retractionCheck`; `record_is_a_notice`: the same in group D; `retraction_date_unconfirmed`: the REVERSED row of a retraction in group A or B whose stored date is not the one the check found; `year_not_stated`: a year-only date on a curated or enriched claim, after its first row, whose year is in neither the row's `reason` nor the name of its source | yes | null |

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
| `opensWikipedia` | boolean | **derived**: the address is on a host of wikipedia.org. | no | `false` |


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
| `year` | integer | Year the link refers to, where the rule that made it used one | yes | null |
| `followUpContext` | jsonb | How the link was made: `heuristic` (on {{figure.relations.withHeuristic}} of the {{figure.relations.rows}} rows), `method`, `confidence`, matched keys, batch | yes ({{figure.relations.followUpContext.nulls}} null) | `{"doi": "10.1016/j.bbr.2009.03.026", "via": "db_doi_match", "note": "Original paper linked to its CrossRef retraction record via DOI", "source": "crossref_api", …}` |
| `linkKind` | text | **derived**: `upstream_record` (CITES/RELATED from OpenAlex records) and `identifier_match` (DOI, NCT id, bill number, award id) → `claim_relations`; `name_or_text_match` → `claim_relations_context`, machine-derived context links, not core graph (`docs/paper/sql/14_relation_heuristics.sql`). Links that only say that two claims share a country and a period (`time_window`) are in the project's database and not in the release; `MANIFEST.json` → `census.timeWindowLinksLeftOut` counts them | no | `identifier_match` |
| `heuristic` | text | **derived**: `followUpContext.heuristic`, the matching rule | yes | `doi_exact_match` |
| `createdAt` | timestamp | When the row was written | no | `2026-06-02 01:21:27.097` |

## pipelines (`pipelines`: {{rows.pipelines}} rows, one per `claims.ingestedBy`)

| Column | Type | Meaning | Nullable | Example |
|---|---|---|---|---|
| `pipeline` | text | `claims.ingestedBy` | no | `voteview_v1` |
| `domain` | text | Domain grouping (`docs/paper/domain-map.csv`) | no | `legislative_votes` |
| `claims` | integer | Released claims from this pipeline | no | (a count) |
| `textForm` | text | What `claims.text` is for this pipeline: `sentence` (a sentence or labelled statement that the importer builds from fields of the record), `title` (the record's own title or name, alone), `title_with_fields` (the record's title with other fields of the record before or after it: an archive, a creator, a number, a date), `mixed` (claims of both kinds: a title; a built sentence), `drafted` (a sentence written for the claim: curated trajectories, the book extraction, the earliest case studies). No database column says this: the pipelines were sorted by reading two sampled claims of each and the line of its script that builds the text, by the AI assistant that prepared the release (`docs/paper/claim-text-forms.csv`). Present: {{values.pipelines.textForm}} | no | `sentence` |
| `upstreamName`, `upstreamUrl` | text | Upstream provider as the site's registry names it (`lib/pipelines/registry.ts`). The registry is a description written for the site, not a record of where each claim was fetched: for `hungary_legislation_v1` it names the National Assembly (`mkogy.hu`), while the claims link to the Nemzeti Jogszabálytár, the national database of legislation (`njt.jog.gov.hu`). A claim's own source link is the authority | yes | `Voteview / Lewis et al.`, `https://voteview.com/data` |
| `upstreamLicence`, `upstreamLicenceStatus`, `upstreamLicenceUrl` | text | Upstream terms, status, and the page they come from (`docs/paper/upstream-licences.csv`) | yes | `unclear` |
| `siteRead` | text | **derived**: the site the pipeline's claims link to: the hosts that at least a tenth of its linked claims name in a source address, the most common first, three at most. It can differ from `upstreamUrl`, the publisher of record. `not recorded` where the claims link no address | no | `voteview.com` |
| `dateMeans` | text | Which field of the upstream record the pipeline uses as the claim's date (`docs/paper/importer-notes.csv` of the code repository, each entry with its basis); `not recorded` where that could not be told | no | `not recorded` |
| `selection` | text | How the pipeline chose its records: the query, the filter and any cap (same file); `not recorded` where that could not be told | no | `not recorded` |
