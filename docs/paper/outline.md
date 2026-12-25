# Outline of the Data Descriptor

<!-- DRAFT: agent. A plan, not prose. Robert edits it; the builds follow it. -->

Target journal: *Scientific Data* (Data Descriptor). Sole author: Robert Contofalsky. Rules that bind every
section are in `journal-requirements.md`; decisions are in `decisions.md`; every number is a row of
`figures-for-paper.md` and is cited by its id (ACC-8, TRJ-1 …). A bullet without an id carries no number.

**Title** (JNL-1, ACC-9): A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status
transitions

Conventions for all sections:

- The paper describes the **release** (Zenodo version 2.0.0, snapshot ACC-10), not the live database. Corpus
  totals and exclusions appear once, in Methods.
- **Two layers, described and validated separately.** Record layer: every released claim with its source link and
  the status assigned at ingest. Trajectory layer: the claims with a dated, document-backed status change, always
  as the pair T2 and T1 (TRJ-1, TRJ-2).
- **Zenodo first, the site second.** Wherever the paper says where something can be inspected, it names the
  release file or column first; the live explorer may follow and never stands alone.
- No "first", no "novel", no "hand-curated" or "human-curated". Judgements are Robert's (§5).
- Length targets are the least a section needs, in words of running text without tables, captions and references.

| Section | Target (words) | Drafted in Build 2 | After Build 3 | After Build 4 | After Build 5 | After Build 6b |
|---|---:|---:|---:|---:|---:|---:|
| Abstract | 150 to 170 | | 162 | 162 | 162 | 162 |
| Background & Summary | 500 | | 629 | 629 | 629 | 629 |
| Methods | 1,950; under 3,000 (owner, 2026-12-24) | 5,231 | 2,966 | 2,991 | 2,990 | 2,993 |
| Data Records | 650 | 556 | 558 | 627 | 623 | 623 |
| Data Overview | 150 | | 180 | 180 | 180 | 180 |
| Technical Validation | 1,100 | | 2,163 | 3,074 | 3,501 | 3,643 |
| Usage Notes | 400 | | 542 | 719 | 719 | 730 |
| Data Availability | 90 | 97 | 97 | 122 | 122 | 122 |
| Code Availability | 110 | 151 | 178 | 199 | 199 | 199 |
| Funding, AI Declaration | 60 + 180 | 24 + 327 | 24 + 425 | 24 + 452 | 24 + 482 | 24 + 482 |
| **Total** | **about 5,400** | | **7,924** | **9,179** | **9,631** | **9,787** |
| Figure legends (four; at most 350 words each) | | | | 911 | 894 | 894 |
| Supplementary Information (`supplement.md`), eleven notes | | | about 5,550 | about 6,620 | about 6,620 | about 7,020 |

Build 2 left Methods at 5,231 words. On the owner's decision of 2026-12-24 the detail moved to the Supplementary
Information and Methods is 2,966 words; nothing was cut, and a test fails at 3,000 (`decisions.md` 1c item 5,
2.27). Technical Validation is twice its target: the two checks the owner asked for in Build 3 are about 600 of
its words (`decisions.md` 2.30). The counts are those of `scripts/paper/manuscript-check.ts`, which leaves out
tables, headings, markers and comments.

Build 4 added about 1,260 words to the main text, none of them to Methods beyond the 25 that were made room for
(`decisions.md` 2.43). Technical Validation grew by 910: what the release does with the rows and entries that
failed the two checks, the 87 labels that rest on a marked row, the correction of the link check, its unit and
what a resolved answer shows (`decisions.md` 2.36, 2.46), and the limits that follow. Usage Notes grew with the two
filters a reader needs for the marked rows and the list entries; Data Records with the six new columns and the
example row. The journal sets no limit for the main sections; if the owner wants Technical Validation shorter,
the two checks (896 words) can move to the supplement as the per-importer detail of Methods did, with a
paragraph left in place.

Build 5 added 427 words to Technical Validation and none to Methods (one sentence of Methods lost a word:
`decisions.md` 2.60). The owner had answered that Technical
Validation keeps its length ("validation is the paper", `decisions.md` 1e), so nothing was cut. The growth is
the link check as he asked for it again: the run of 2026-12-25 with page titles, what a resolved answer shows
and does not show, the paragraph on how the outcome depends on the request, and the count of rows whose page
gives their date (`decisions.md` 2.56, 2.58). "Do the source links resolve?" is 935 words. The supplement did
not change in Build 5.

Build 6 (6a and 6b) added 123 words to the main text and 290 to the supplement. They follow from the owner's
answers of 2026-12-25: the text of the OpenAlex claims is now the stored title (the forms of the text in
Methods, the correction among the corrections, and what titles that were not cleaned carry, in the limits and in
Usage Notes), and two importers went to `unclear` (`decisions.md` 2.90, 2.91). One sentence ties the samples of
the link check to the second export (2.87). Methods is 2,993 words. The column "After Build 5" was written before
the last commit of that build: at its end (`f0cd1f1`) Methods was 2,992 words, Technical Validation 3,532 and
the total 9,664, as item 27 of §6 and `submission/checklist.md` say, and the supplement was 6,727. The column
"After Build 6b" is counted on the text that the review packet was made from. **From the packet on the prose is
the owner's in `docs/paper/latex/manuscript.tex`, and these counts are not those of the text he edits**
(`decisions.md` 2.94).

## 1. Section skeletons

### 1.1 Abstract (written last, Build 3; JNL-2: at most 170 words, no URL, no claim of a finding)

- What it is: Epistemic Receipts, a corpus of claims, each standing for one structured institutional record (a
  law, a vote, a court opinion, a drug label, a paper, an archive entry), with a link to its source and a status
  label from a seven-value vocabulary. Not "a templated sentence": the text is a built sentence for about a
  third of the claims and otherwise the record's title or the opening of an abstract (MTH-27; `decisions.md`
  2.12). (ACC-8, REC-1, REC-4, SRC-4)
- The two layers in one sentence each: the record layer; the trajectory layer as the pair. (TRJ-1, TRJ-2)
- How it was made, with the disclosure in the same sentence: importers whose scripts compute each claim from
  its record without a language model; a curated subset of LLM-drafted, source-linked trajectories. Not "no
  language model" without the qualifier: one importer has no script in the repository and five small ones hold
  lists written with a coding assistant (MTH-30, MTH-32). (TRJ-5, LLM-7)
- How it was checked: structural validation of the export, source-link coverage and liveness, a label check of a
  stratified sample by one annotator, and a corrections record. (SRC-4; annotation values `[PENDING: annotation]`)
- Where it is: files and formats, archive, licence (no URL in the abstract).

### 1.2 Background & Summary (Build 3; no subjective claim of novelty, impact or utility)

1. The gap, stated as a description of how named record systems store standing, not as a generalisation: a
   register holds the current state of an entry; the retraction, repeal, overruling or withdrawal is a separate
   record, often in another system, with its own date and document. Each statement about a named system carries
   a citation checked in Build 3. (no number)
2. What the dataset holds: one schema over records from legislatures, courts, regulators, archives, the
   scholarly literature and international bodies. (ACC-8, REC-1, REC-4, SRC-1; F-structure)
3. The two-layer picture, up front, with the sizes of the layers as the pair and what a row of each layer says.
   A first history row is the status assigned at ingest, not a transition. (TRJ-1, TRJ-2)
4. Where a recorded change comes from, in one sentence and without numbers here (the counts are in Methods M4 to
   M6), because it is the first thing a reader must know about the trajectory layer: an upstream record read by
   an importer, a per-claim script drafted by a language model, or an LLM-drafted curated trajectory.
5. Related resources, one sentence each on what they cover, from `related-work.md` with every citation checked in
   Build 3: the Retraction Watch data at Crossref; Wikidata ranks and temporal qualifiers; legal citators
   (Shepard's, KeyCite); SciFact, CLIMATE-FEVER, LIAR, MultiFC, ClaimsKG; TempLAMA, TimeQA; FReD. Candidates not
   yet read: AVeriTeC, FEVER, SituatedQA, StreamingQA, Scite, PubPeer, OpenAlex `is_retracted`, the CourtListener
   citation graph, the Caselaw Access Project.
6. `[ROBERT WRITES: the sentence that places this dataset among them]` (§5, sentence 1).
7. What the rest of the paper gives: how the records were made, what is in the files, what was checked, how to
   read the files. `[ROBERT WRITES: intended-use framing, if any]` (§5, sentence 2).

### 1.3 Methods (Build 2; no results; inputs described so a reader can source them)

**M1. Sources and what was taken from them** (150 words; drafted 451). (REC-1, REC-2, REC-3, REC-4, COV-7, SRC-9, SRC-10; T-domains)
- The unit: one upstream record, one claim. Sources are public registers and datasets of institutions.
- The selection rules as written in the repository (`AGENTS.md`): a source is ingested in bulk only if single
  records of it would be cited directly; a curated list must trace to a verifiable external record; an importer
  whose records cost more to audit than they are worth is retired.
- T-domains: ten domains, the kind of record in each, example sources with their identifiers; the full list of
  importers, sources, URLs and licence status is the `pipelines` file of the release.
- Access dates and versions: the period of ingest (from the repository history), the snapshot date (ACC-10), and
  for continuously updated sources the query or version where the importer records it.

**M2. From record to claim** (120 words; drafted 727). (MTH-24, MTH-27 to MTH-30, MTH-32, EX-1, EX-3 to EX-5, LLM-7, LLM-8)
- What the text of a claim is, by importer: a sentence or labelled statement built from fields of the record;
  the record's own title or name, alone or with other fields; for OpenAlex the opening of the abstract or the
  title. One example of each. How the importers were sorted, and by whom (`decisions.md` 2.12).
- The claim keeps the upstream identifier (`externalId`), the importer's tag (`ingestedBy`) and the record's
  date (`claimEmergedAt`, with a precision).
- No script of a bulk importer in the repository calls a language model; one importer has no script there.
- Where the records come from: downloaded when the importer runs; fetched one by one from a list of
  identifiers in the script; or, for five small importers, held as a list in the script (MTH-32).
- The claims that no bulk importer wrote, with their sizes: the curated trajectories, the earliest case
  studies (tag `manual`), the book extraction (MTH-24).
- `[ROBERT WRITES: in what sense a title is a claim]`.
- `claimType` and the editorial domain map (`domain-map.csv`): what they are and who assigned them.

**M3. The status vocabulary and the status assigned at ingest** (200 words; drafted 540). (T-status; REC-5, REC-6, REC-7, HIS-2, HIS-3)
- The seven values with their definitions, quoted from the code: the enum `FactStatus` in `prisma/schema.prisma`
  and the definitions the site prints (`components/EpistemicLegend.tsx`, `app/glossary/page.tsx`). Build 2 quotes
  one and says where the two differ.
- How a bulk importer's claim gets its label: a fixed rule per importer, with no language model
  (`PIPELINE_TEMPLATES` in `scripts/ingest-auto-trajectories.ts`: status, community and reason). An enacted law,
  an issued opinion or a granted approval starts SETTLED; a record that an item exists (a catalogue entry, a
  vote, an indicator value, a published paper) starts RECORDED; a retraction notice starts REVERSED. The rule
  writes the first history row on the record's date.
- Undated claims get no history row (the date rule of the writer of first rows); they carry the label their
  importer's dated claims start with. (REC-6, REC-14)
- The same-day relabel: a bulk second row on the date of the first, a schema event of the record layer, never
  counted as a change. (HIS-3)
- The earlier row that a later script put in front for retraction notices and repealed acts. (MTH-17, HIS-4)
- The label is a statement about the record in its community of record. It is not a judgement that the sentence
  is true.

**M4. Status history and the trajectory layer** (220 words; drafted 755). (HIS-1, HIS-4, HIS-5, HIS-6, HIS-7, TRJ-1 to TRJ-4, TRJ-11, TRJ-14)
- A history row: claim, from-status, to-status, date and precision, community, optional source of its own.
- Where later rows of bulk claims come from: retraction notices matched to papers, repeals, withdrawals of
  approval, delistings, overrulings, each from an upstream record, with the script that writes them; and how
  the changes outside the curated set divide between upstream records and the enrichment of M6.
  (TRJ-10, TRJ-13, TRJ-14)
- The two definitions, in words and as the export computes them: T2, a documented status change; T1, a change
  whose row carries its own dated source, later than the row before it. T2 without T1 is a retraction or repeal
  documented by the claim's own source link. (TRJ-1, TRJ-2, TRJ-3)
- Placeholder dates (1970-01-01, or later than the snapshot) are flagged and dropped before changes are counted.
  (HIS-7)
- What the two counts do not say: T1 says a document is attached to the row, not what kind or how it was found;
  both count claims, so a retraction with a notice claim and a paper claim is counted on two; the later rows
  without a source that are in neither set. (TRJ-23, HIS-6, HIS-11)

**M5. LLM-drafted, source-linked curated trajectories** (150 words; drafted 419). (TRJ-5 to TRJ-9, TRJ-12, TRJ-17, TRJ-19, LLM-1, LLM-2, MTH-19 to MTH-23)
- What they are: claims and their status histories written into seed scripts by large language models in seven
  unattended loops; the model chose the events and checked the sources itself; the models are named in the
  loop scripts and in commit trailers. When the instruction to check a source entered the prompt.
- What "source-linked" means here and what it does not: a source is attached to the row; the link was not checked
  by a person except where `reviewedBy` names one. (TRJ-8)
- How many meet T1, in all and by seed script. (TRJ-7, TRJ-4, TRJ-9)

**M6. Per-claim enrichment of bulk claims by a language model** (130 words; drafted 474). (TRJ-13, TRJ-15, TRJ-16, SRC-13, MTH-8, MTH-9, MTH-25, MTH-26)
- A loop gave a model one bulk claim at a time and committed one script per claim; the default model and where
  it is set; the model is not stored per row.
- The three states of the loop and the scripts written in each: no web access and no check of an address on
  the first two days; web tools from 5 July; a check in code from 12 July (`decisions.md` 2.13).
- What the scripts left in the release, including the claims for which they added no row; the derived column
  `enrichedTrajectory` that marks all of them.

**M7. Source search for curated transitions by a language model** (170 words; drafted 348). (LLM-3 to LLM-6, SRC-12)
- Targets: curated transitions whose source was an encyclopaedia page or missing.
- The acceptance rule, as coded (`scripts/lib/transition-sourcing.ts`, `autoReviewDecision`): the URL answers
  2xx, the quoted excerpt matches the page text above a threshold, the excerpt is not catalogue metadata, the
  model's own confidence is above a threshold; only dead links are rejected; everything else stays a candidate
  and is not in the release.
- Every accepted source was accepted by that rule and none by a person; the rows carry the tag
  `claude_sourcing_v1` and the model name.

**M8. Source links and relations between claims** (120 words; drafted 246). (SRC-3, SRC-11, REL-1, REL-2, REL-4, REL-5, REL-6, REL-7)
- An edge links a claim to a source document. Edge types and who writes them.
- Relations between claims come in two kinds, shipped as two files: links taken from upstream records or
  identifier matches, and machine-derived context links (name or text matches, time windows). How each kind is
  made, by script.

**M9. Quality gates, review and corrections** (220 words; drafted 487). (REC-8, REC-10 to REC-12, ACC-7, COR-2)
- The approval procedure as it exists: what the code enforces (dry-run modes, count guards, read-only checks
  after a run) and what is a written working rule (`specs/OPENCLAW-DATA-DOCTRINE.md`: probe, dry run, census,
  pilot, approval, execution, audit), each with the date it was adopted, from the repository history. No claim
  that every batch was reviewed by a person.
- `verificationStatus` is written by importer code. It is a gate label, not a review. `humanReviewed` was also
  set by scripts; `reviewedBy` names a person on few claims. (REC-8, REC-10, REC-11, REC-12)
- Corrections: a correction changes the claim and leaves a record in `metadata.corrections` (before, after,
  batch, date); it never adds a history row. The batches and what each changed, including the two applied on the
  day of the export. (COR-2)
- The patent importer: claims written from a model's recall with fabricated metadata, found in an audit, all
  retired and left out of the release; the rule adopted after it (curated lists need a verifiable external
  record). (ACC-7)

**M10. Licence review and exclusions** (120 words; drafted 177). (ACC-4, ACC-5, ACC-6, REC-13)
- Each importer's upstream terms were read and recorded (`upstream-licences.csv`, `licence-review.md`). Importers
  whose terms bar redistribution are left out. Importers with share-alike or non-commercial upstream terms are
  kept and marked per row; so are those whose terms are unclear or not yet checked.

**M11. Export and freeze** (150 words; drafted 235). (ACC-1, ACC-2, ACC-3, ACC-8, ACC-10, RED-1)
- One read-only transaction at the snapshot; the scheduled importer was switched off before it; what is left out
  (deleted claims, the excluded importers, the retired patent claims) and what that leaves. (ACC-1 to ACC-8)
- Derived columns are computed at export time from the rules of M3 to M6. Email addresses in claim text and
  metadata are replaced. (RED-1)
- The validator: referential integrity, row counts against a census of the same day, checksums.

**M12. Personal data** (70 words; drafted 89). (RED-1, MTH-12, MTH-14)
- Public records name people (authors, office-holders, sanctioned persons, parties to cases). What the release
  carries, what was redacted, and that no data were collected from participants. Build 2 also checks that no
  importer carries social-media text (the journal treats it as human data).

**M13. Use of large language models** (130 words; drafted 172). (LLM-1 to LLM-8, TRJ-5, TRJ-15, SRC-12)
- One headed paragraph that gathers M5, M6 and M7, adds the use of coding assistants to write the importers, the
  census and the figure code, and the use of an assistant in drafting this manuscript; it points to the AI
  Declaration.

### 1.4 Data Records (Build 2; no summary statistics)

1. Where the data are: the Zenodo record and version DOI (placeholder until published), CC BY 4.0, the per-row
   upstream licence status. The live explorer second. (ACC-10)
2. The files (T-files): seven tables, each as Parquet and as gzipped CSV, with `MANIFEST.json` (checksums,
   snapshot, exclusions, counts), `DATA_DICTIONARY.md` and `README_DATA.md`. (FIL)
3. Table by table, what a row is and how tables join (F-structure): `claims`, `status_history`, `sources`,
   `edges`, `claim_relations`, `claim_relations_context`, `pipelines`.
4. T-columns, the bespoke names a reader needs: `epistemicAxis`; `claimEmergedAt`, `claimEmergedPrecision`,
   `claimEmergedPlaceholder`; `ingestedBy`, `domain`, `externalId`; `verificationStatus`, `humanReviewed`,
   `reviewedBy`; `upstreamLicenceStatus`; `trajectoryT1`, `trajectoryT2`, `curatedTrajectory`,
   `enrichedTrajectory`; in `status_history`: `fromAxis`, `toAxis`, `occurredAt`, `datePrecision`, `seq`,
   `sourceId`, `rowKind`, `placeholderDate`, `trajectoryChange`; in the relation files: `relationType`,
   `linkKind`. The full dictionary ships with the data.
5. The two layers defined operationally, one sentence each with the filter a reader types: record layer = all
   rows of `claims`; trajectory layer = `trajectoryT2`, and within it `trajectoryT1`; curated and enriched claims
   by their flags.
6. F-examples: the stored history rows of three curated trajectories, as an illustration of the row
   structure (date, from, to, source). The owner picks the three from the six candidates of the second draw
   (`figure2-candidates.md`; `decisions.md` 1e answer 4, 2.54).
7. What is not in the release and why: tables of the site (accounts, feedback, candidates of the source search),
   the excluded importers, deleted and retired claims.

### 1.5 Data Overview (Build 3; one paragraph, F-axis and F-coverage)

- Labels: most claims carry one of two labels; the other five are rare and sit mostly in the curated set.
  (REC-AXIS-RECORDED, REC-AXIS-SETTLED, REC-AXIS-REVERSED, REC-AXIS-CONTESTED, TRJ-12, TRJ-16)
- Layers by domain. (COV-D, TRJ-1, TRJ-2, TRJ-4)
- Time: dated and undated claims, the range, the weight of recent decades. (COV-1, COV-2, COV-3, COV-4, COV-5, COV-E)
- Concentration: the largest domain and the share of the five largest importers. (COV-6, COV-7, COV-8)

### 1.6 Technical Validation (Build 3)

**V1. Structure of the export** (80 words). The validator's checks and their outcome: every foreign key resolves, row counts
equal the census of the same day, checksums match the manifest, no email-like string remains. (ACC-8, RED-1)

**V2. Completeness** (100 words). Labels and source links. (REC-AXIS-none, REC-6, SRC-2, SRC-4, SRC-5, SRC-6, SRC-7, SRC-8)

**V3. Consistency of labels, history and dates** (170 words). (REC-14 to REC-22, HIS-7, HIS-8, COV-9, COV-10)
- Label against the latest history row: where they differ and why. (REC-18, REC-19, REC-21)
- Undated claims and their labels after the correction. (REC-14, REC-15, REC-16)
- Rows without a sequence number; placeholder dates; BCE years stored as CE years. (REC-22, HIS-7, HIS-8, COV-9)
- First rows whose status is not the importer's rule and that no prepended row explains: 343 single-row
  retracted works and 20 on enriched claims. (MTH-17)

**V4. Do the source links resolve?** (170 words; 935 as it stands after Build 5). Two samples drawn from the
release and requested on 2026-12-25 with one GET per source, the title of the page kept; four outcomes; sample A
unweighted and weighted by claims, sample B unweighted only (owner, 2026-12-25); a refusal of the automated
client is not a dead link; the refusing hosts are named, and so are the pages for blocked clients that come
with a status of success; the client name, date and request rule are stated; what a resolved answer shows and
does not show; that the outcome depends on the request, with the run of the day before; the count of rows
whose page gives their date, from the draw of Figure 2. (URL-A0 to URL-A4, URL-A-RUN, URL-A-UNIT, URL-A-202,
URL-A-403, URL-A-BLK, URL-A-TTL, URL-A-CMP, URL-B0 to URL-B4, URL-B-RUN, URL-B-UNIT, URL-B-W, URL-B-BLK,
URL-B-TTL, URL-B-UNR, URL-B-CMP, URL-UA, URL-CAT, URL-RULE, FIG-2, FIG-2A; `decisions.md` 2.51 to 2.58)

*As drafted in Build 3 the sub-sections stand in this order: V1 to V5, then V9 and V10 (the two checks of Build
3, below), then V6 to V8. The design of the annotation sample is cited from rows ANN-1 to ANN-6, the validator's
run from VAL-1 to VAL-5, the link check's client and outcomes from URL-UA and URL-CAT.*

**V5. Do the labels hold, and do the sources support the claims? The annotation study** (220 words and T-validation).
- Design: a stratified sample of the release, the two parts and their strata, the minimum per rare value; the
  instrument (`annotation/guidelines.md`); one annotator, the author, one pass, blind to the dataset's label, the
  importer and the stratum; the items numbered in a nested order, so that the first n are a stratified sample
  for every n; the annotator labelled the first n and stopped at a size chosen from the margins the design
  allows, before any scoring; labels fixed before scoring. (the size of the draw and of the labelled sample from
  `annotation/sample-manifest.json` and `annotation/results.json`; a figure row is added for each number
  printed; the labelled n is `[PENDING: annotation]`)
- Results: T-validation and the sentences that cite it are placeholders, `[PENDING: annotation]`, until the
  labels file exists: precision and recall per status value, for the bulk records (with and without the enriched
  claims) and for the curated trajectories; the share of claims whose listed source supports them; the share
  whose source could not be opened.
- `[ROBERT WRITES: the limitation of validation by a single annotator who is the author]` (§5, sentence 3).

**V6. Corrections as a record of error, counted two ways and never summed** (170 words). (COR-1 to COR-11)
- In the release: claims that carry a correction record, by batch, with and without the restored texts.
  (COR-1, COR-2, COR-3, COR-4)
- In the census of the export day: all claims a correction touched, and where they are. (COR-9, COR-10, COR-11)
- On the public list of corrections: entries and records. (COR-5, COR-6, COR-7, COR-8)

**V7. What the review flags do and do not show** (70 words). (REC-8, REC-10, REC-11, REC-12, TRJ-8, LLM-4)

**V9. The enrichment rows drafted without web access** (added in Build 3 on the owner's decision; `decisions.md`
1c item 1, 2.22). The rows checked, the four steps, who judged and what the code checks; the outcome by row and
by claim; the recount of the pair T1 and T2 with the unsupported rows set aside; what the next export marks
(`[PENDING: Build 4 re-export]`). (CHK-1 to CHK-12; detail in Supplementary Note 10)

**V10. The lists held in scripts** (added in Build 3 on the owner's decision; `decisions.md` 1c item 2, 2.25).
The claims and particulars compared with the pages they cite; the claims that have no page; a second comparison
with pages the claims do not cite, reported apart and never added to the first; the statement that the two
largest lists do not meet the project's own rule at the addresses they name; the owner's decision pending.
(LST-1 to LST-15; detail in Supplementary Note 11)

**V8. Limits a user should know, as facts** (120 words). (COV-8, REC-13, SRC-7, SRC-8, TRJ-3, TRJ-13, TRJ-16, REL-3)
- Coverage follows what institutions publish as structured records; five importers hold half of the claims.
- Most labels are the status assigned at ingest by rule.
- T2 without T1 rests on the claim's own source link.
- Outside the curated set, labels other than RECORDED, SETTLED and REVERSED are almost all on enriched claims.
- What the rows of the trajectory layer rest on, by origin: an upstream record; a model's draft with or without
  web access and with or without a check of the address (MTH-25); a Wikipedia article on every counted change
  of 2,390 T1 claims (TRJ-17 to TRJ-21; the owner's decision of 2026-12-24 puts the count here). The check of
  the enrichment rows is V9.
- A retraction can be counted on two claims. (TRJ-23)
- The text of a claim is a title or an abstract opening for most claims, in the source's language; texts seen
  that do not state their record are listed in `LATER.md` §6 and are not counted. The sorting of importers by
  text form was done by the assistant; one count from the data bears on it. (MTH-27, MTH-31)
- The entries of the five lists held in scripts were compared with their pages in Build 3: V10. (MTH-32)
- Licence status is unresolved for part of the release.
- `[ROBERT WRITES: the closing sentence of the limitations paragraph]` (§5, sentence 4).

### 1.7 Usage Notes (Build 3; technical notes only, no conclusions, no selling points, no worked case study)

- Loading: DuckDB and pandas statements, each run against the export before it is printed (USE-1; the files
  are in `usage-notes/`). No R statement (owner, 2026-12-24: "No R."). The README of the release loses its own
  statement in R in the step that writes the version DOI (owner, 2026-12-25; `decisions.md` 2.59), and its two
  other statements were run as printed (USE-2).
- Selecting a layer: the filters of Data Records, item 5.
- What not to do, each with the column that prevents it:
  - do not read a status label as a judgement that the claim is true;
  - do not count claims with one history row, or same-day relabels, as trajectories (`rowKind`, HIS-3);
  - do not quote T2 without T1 (TRJ-1, TRJ-2, TRJ-3);
  - do not treat curated or enriched trajectories as reviewed by a person (`curatedTrajectory`,
    `enrichedTrajectory`, `reviewedBy`; TRJ-8, TRJ-15);
  - do not use `verificationStatus` or `humanReviewed` as evidence of review (REC-8, REC-11);
  - respect `upstreamLicenceStatus` per row (REC-13);
  - drop `placeholderDate` rows and mind `claimEmergedPlaceholder` (HIS-7, HIS-8);
  - a claim has at most four history rows, and 761 rows have no sequence number, so order rows by date
    (HIS-10, REC-22);
  - undated claims have no history row (REC-6, COV-2); BCE events carry CE years (COV-9);
  - the context relations are machine-derived and are most of the relation rows (REL-2, REL-3, REL-7);
  - 814 roll-call results are listed as under review (COR-8);
  - email addresses were replaced by a marker (RED-1);
  - `text` is not always a sentence and not always English: for most claims it is a title or the opening of an
    abstract cut at 500 characters (MTH-27, MTH-29);
  - the rows of an enriched claim may rest on a model's recall: `enrichment-states.csv` in the repository
    gives the state of each script (MTH-25).
- Citing: the version DOI for a result, the concept DOI for the dataset.

### 1.8 Data Availability (Build 2)

The Zenodo record: concept DOI, the version DOI of 2.0.0 (placeholder until published), CC BY 4.0, direct
download without registration. The NLM Dataset Catalog identifier. The live explorer second.
`[ROBERT WRITES, if he wants it: whether later versions are planned]` (§5, sentence 5).

### 1.9 Code Availability (Build 2)

The repository and the tag that the paper's figures were made at (`v1.0-paper`, planned in Build 4); the scripts a
reader needs (`scripts/paper/`: export, validator, figures, liveness, annotation); versions (PostgreSQL, Node,
DuckDB); seeds and parameters. The code is under the MIT License (`LICENSE`; owner, 2026-12-23).

### 1.10 Funding, AI Declaration, and the statements kept out of the file (Build 2)

- **Funding** (in the manuscript): Rutgers teaching assistantship; SOCRATES NSF NRT with
  `[ROBERT WRITES: NSF award number]`.
- **AI Declaration** (in the manuscript): system, purpose and extent for each use (§4), and the author's statement
  of review and accountability, which only he can make. `[ROBERT WRITES: the accountability sentence]`
  (§5, sentence 6).
- **Author contributions, Competing interests, Acknowledgements**: templates in `docs/paper/statements.md` for
  the submission form; not in the manuscript file.

## 2. Figures and tables

Working ids; printed numbers follow first citation (Build 4). Four figures and five tables, inside the journal's
recommended limits (JNL-3). In the draft after Build 3 the tables are printed as Tables 1 to 5 in the order
T-domains, T-status, T-files, T-columns, T-validation; T-domains names the sources of the importers with 10,000
or more released claims, and the row for every importer is Supplementary Table 1. The Supplementary Information
has five tables of its own (the importers; the form of the claim text by domain; the enrichment check by row;
the two comparisons of the lists). Every figure is made by a committed script from the
export, saved as SVG and PNG under `docs/paper/figures/`, with its data beside it as CSV. Sans-serif, white
background, a colour-blind-safe palette, thousands separated by commas, legends under 350 words. Each legend of a
code-made figure carries the AI disclosure line.

| Id | Content | Data | Section |
|---|---|---|---|
| **F-structure** | The files of the release as boxes with their join keys; the record layer and the trajectory layer marked; the three origins of a recorded change. Graphviz from a committed spec | the dictionary and the manifest | Background & Summary; Data Records |
| **F-axis** | Share of each status label by domain, with the number of claims per domain | `claims.domain`, `epistemicAxis` (COV-D, REC-AXIS-*) | Data Overview |
| **F-coverage** | Claims by period of `claimEmergedAt` and domain, with the claims of T2 and T1 overlaid | `claims.claimEmergedAt`, `domain`, `trajectoryT1`, `trajectoryT2` (COV-E, COV-Y) | Data Overview |
| **F-examples** | Three curated trajectories as stored: one line per history row with date, from-status, to-status and source host | `status_history` joined to `sources`; six candidates drawn by script in the second draw, each row with a quoted passage that gives its date; the owner picks three (`decisions.md` 2.54; FIG-2, FIG-2A, FIG-2R) | Data Records |
| **T-domains** | Domain; kind of record; example upstream sources with identifiers; importers | `pipelines` file, `domain-map.csv` (REC-1, REC-4) | Methods M1 |
| **T-status** | The seven status values: definition as coded; how a bulk importer assigns it; where it occurs | code (M3) | Methods M3 |
| **T-files** | File; rows; size; format; what a row is | `MANIFEST.json` (FIL) | Data Records |
| **T-columns** | Column; file; meaning; values | `data-dictionary.md` | Data Records |
| **T-validation** | Check; sample; result. Annotation rows (precision and recall per status value, source support) are `[PENDING: annotation]`; no κ, because there is one annotator; liveness (URL-*); source links (SRC-4, SRC-5); corrections (COR-1, COR-4, COR-9, COR-10) | as cited | Technical Validation |

## 3. Where each number may appear

| Section | Rule |
|---|---|
| Abstract, Background & Summary | Only ACC-8 or ACC-9, REC-1, REC-4, SRC-1, SRC-4, TRJ-1 with TRJ-2, TRJ-5 |
| Methods | Counts that describe a procedure or an input (exclusions, importers, what a script wrote). No outcome of a check |
| Data Records | Rows and sizes of files in T-files only. No distribution, no share |
| Data Overview | The descriptive statistics, in one paragraph and two figures |
| Technical Validation | The outcome of every check |
| Usage Notes | A count only where it tells a user how much a caveat touches |

Rows of `figures-for-paper.md` that the outline does not use: REC-9 (`claimType` counts: the values are listed
in T-columns without counts), HIS-9 (history rows that name a source: HIS-5 carries the point) and JNL-4 (the
article processing charge, not a matter for the manuscript).

## 4. Disclosure plan

Each item is stated where a reader first needs it and again where it affects use. "Abstract" means one clause.

| # | What is disclosed | Where | How | Rows |
|---|---|---|---|---|
| a | The curated trajectories were drafted with a large language model | Abstract; Background & Summary item 4; Methods M5; Data Records (`curatedTrajectory`); Technical Validation V5 (their own results) and V7; Usage Notes; AI Declaration | Always by the full phrase "LLM-drafted, source-linked curated trajectories"; the model names from commit trailers; human review recorded on 21 | TRJ-5, TRJ-7, TRJ-8, LLM-1, LLM-2 |
| b | Sources found by a language model were accepted by a machine rule, none by a person | Methods M7 (the rule, condition by condition); Data Records (tag `claude_sourcing_v1` on `sources` and `edges`); Technical Validation V7; AI Declaration | The rule quoted from the code; accepted, rejected and pending counts; pending candidates are not in the release | LLM-3, LLM-4, LLM-5, LLM-6, SRC-12 |
| c | A language model drafted later status rows for claims of bulk importers | Background & Summary item 4; Methods M6; Data Records (`enrichedTrajectory`); Technical Validation V5 (bulk part with and without them) and V8; Usage Notes; AI Declaration | The count, what the scripts left, the flag; outside the curated set the rare labels are almost all theirs | TRJ-13, TRJ-15, TRJ-16, SRC-13 |
| d | A language model assisted in drafting the manuscript and wrote code for the importers, the census and the figures | Methods M13; AI Declaration; each figure legend | System, purpose, extent; drafts were marked and edited by the author; the author reviewed and verified the figure code | — |
| e | The patent importer failed: metadata from a model's recall, fabricated in part | Methods M9; Technical Validation V6 (as a retirement) | What happened, how it was found, that all its claims are retired and not released, the rule adopted | ACC-7 |
| f | The export is a frozen snapshot; the one scheduled importer (new Supreme Court opinions, daily) was taken off the schedule before it | Methods M11; Data Records item 1 | Snapshot time, one transaction, what is excluded; the live database may differ from the release | ACC-1 to ACC-10 |
| g | Labels were corrected on the day of the export | Methods M9; Technical Validation V3 and V6 | The two batches, what each changed, that no history row was written; the correction record on each claim | COR-1, COR-2, REC-14, REC-15 |
| h | Validation of labels is by one annotator, the author | Abstract (the design, as a fact); Technical Validation V5 | The design stated plainly; the limitation sentence is Robert's | `[PENDING: annotation]` |
| i | Most labels are a rule's output at ingest, and two values dominate | Background & Summary item 3; Methods M3; Data Overview; Usage Notes | "the status assigned at ingest"; the distribution | REC-5, REC-7, REC-AXIS-* |
| j | Licence status is unresolved for part of the release; some rows inherit share-alike or non-commercial terms | Methods M10; Data Records item 1; Usage Notes; Data Availability | The per-row column and the counts by status | REC-13, ACC-4, ACC-5, ACC-6 |
| k | `verificationStatus` and `humanReviewed` are set by code | Methods M9; Data Records (T-columns); Technical Validation V7; Usage Notes | What sets each value; who reviewed what | REC-8, REC-10, REC-11, REC-12 |
| l | Known inconsistencies released as they are | Technical Validation V3; Usage Notes; the release README | 165 curated labels that differ from their latest row; BCE years; placeholder dates; 17 claims with no label | REC-18, COV-9, HIS-7, REC-AXIS-none |
| m | The liveness check used an automated client | Technical Validation V4 and V8 | The client name as sent, the date, the request rule; refusals reported apart from dead links; pages for blocked clients that come with a status of success counted as refusals; the resolved shares called upper limits that hold for this client and this kind of request | URL-A*, URL-B*, URL-UA, URL-CAT, URL-RULE |

## 5. Sentences Robert writes

They are judgements, not facts. Each gets a `[ROBERT WRITES: …]` marker in the manuscript; where a wording is
suggested it sits in an HTML comment beside the marker and is only a suggestion.

1. **The sentence that places the dataset among related resources** (Background & Summary). The journal bars
   "novel" and "first" in the title and subjective claims of novelty in this section. The agent never writes
   "first".
2. **Intended-use framing**, if he wants one (Background & Summary or Usage Notes). The journal bars claims of
   utility and selling points; a factual statement of what the layers support may stand.
3. **The limitation of validation by one annotator who is the author** (Technical Validation V5). Build 3 puts a
   suggested wording in a comment.
4. **The closing sentence of the limitations paragraph** (Technical Validation V8).
5. **Anything about future work or later versions** (Data Availability or Usage Notes): whether the scheduled
   importer returns, whether versions will follow, the second annotator.
6. **The accountability sentence of the AI Declaration**: that he reviewed, verified and takes responsibility for
   the text, the code and the figures.
7. **Any sentence that says why a pattern exists** (for example why old statutes labelled SETTLED may score low in
   the annotation, decision D2). The agent states the rule and the count; the reading is his.
8. **Acknowledgements, Author contributions, Competing interests** (templates only, `statements.md`).
9. **The NSF award number** in the Funding statement.
10. **The choice of examples for F-examples**: he picks three of the six candidates of the second draw by
    opening the pages himself (`figure2-candidates.md`). In the manuscript this is a `[PENDING]` marker, not a
    `[ROBERT WRITES]` one: what is missing is his choice, not a sentence.
11. **The covering letter** (Build 5 gives a draft).
12. **In what sense a title is a claim** (Methods, "From record to claim"; added in Build 2). A suggestion sits
    beside the marker.

## 6. Open points found while outlining (owner)

1. **The site's licence page contradicted the release.** *Settled by the owner on 2026-12-23:* the page now
   states CC BY 4.0, on the paper branch, live when that branch is merged and deployed (`decisions.md` 1b, 2.10).
   Until then the public page still shows the old terms.
2. **No licence for the code.** *Settled by the owner on 2026-12-23:* MIT; `LICENSE` is at the repository root
   and Code Availability cites it (`decisions.md` 1b, 2.10).
3. **The code is cited by a tag on GitHub, which is not an archive.** Recommended: archive the tagged code with a
   DOI (Zenodo can do it from a GitHub release) or add a code snapshot to the data record; either is a Zenodo
   action and needs his yes.
4. **The title can be read as promising transitions on all 1.7 million claims.** The abstract's second sentence
   gives the pair T2 and T1, which corrects that reading. A reviewer may still raise it
   (`reviewer-questions.md`, Build 5). The title is the owner's approved wording; no change proposed.
5. **Personal data.** The release carries names from public records, among them persons on a sanctions list
   (`ofac_sdn_v1`). M12 states the facts; whether the paper needs more than that is his call.
6. **One annotator.** A reviewer may ask for a second annotator or for inter-rater agreement. The two-annotator
   analysis is kept ready (`scripts/paper/kappa.ts`).

Found in Build 2 (`decisions.md` 2b):

7. **The word "claims".** For about two thirds of the rows the text is a title, a title with catalogue fields,
   or the opening of an abstract (MTH-27). Methods defines a claim operationally and leaves one sentence to
   the owner. The title's wording is his and stays; a reviewer may ask in what sense a title is a claim.
8. **189 enrichment scripts were drafted without web access**, and 154 T1 claims rest on them (MTH-25).
   *Settled by the owner on 2026-12-24:* each row's source was fetched in Build 3; the rows that fail are marked
   in the Build 4 re-export and leave T1 and T2 (`decisions.md` 1c item 1, 2.22, 2.24).
9. **"Independent dated source."** *Settled by the owner on 2026-12-24:* "a dated source of its own" everywhere;
   the data dictionary and the README of the release change in the Build 4 re-export (`decisions.md` 1c item 3,
   2.32).
10. **Methods is 5,231 words.** *Settled by the owner on 2026-12-24:* under 3,000, the detail in a Supplementary
    Information file (`decisions.md` 1c item 5, 2.27).
11. **The table of text forms was sorted by the assistant** and has not been checked by the owner
    (`claim-text-forms.csv`; `before-submission.md`).
12. **Five small importers hold their records as lists in the script** (325 claims), written with a coding
    assistant. *Settled by the owner on 2026-12-24:* compared with their pages in Build 3 (`decisions.md` 1c
    item 2, 2.25); what it found is item 15.
13. **Who worded the 23 claims of the earliest case studies** is not on record (MTH-24). If the owner wrote
    them, he says so in one sentence.
14. **The AI Declaration does not yet name the orchestrating agent** of the working rule; a marker asks him.

Found in Build 3 (`decisions.md` 2c):

15. **The list of nuclear tests does not hold up against its own sources.** 113 of the 202 claims of
    `nuclear_tests_v1` name no page that can be compared (106 an address that answers 404, 7 a disambiguation
    page), and 70 of those 113 do not match Wikipedia's tables of the country's tests; of the 89 that have a
    page, 10 differ from it (LST-3, LST-5, LST-8, LST-11). `AGENTS.md` describes the list as sourced entry by
    entry to Wikipedia's test pages. The draft discloses the result and changes nothing. His decision before
    the Build 4 re-export: disclose only; ship the results with the files; or deprecate the entries that fail,
    or retire the importer, in the database (`decisions.md` 2.25).
16. **The 88 constellations cite one address that answers 404** (LST-3, LST-13). Against Wikipedia's two tables
    78 agree in every particular and 10 have a particular the tables do not give (LST-9). Same decision as 15,
    with less at stake.
17. **Supplementary Information is discouraged by the journal, and its guide sets no word limit for Methods**
    (`journal-requirements.md`: "Supplementary information: discouraged"; main sections "have no word length
    limits"). The detail moved out of Methods on his decision has to stand somewhere: as Supplementary
    Information with a sentence in the covering letter, as a document of the Zenodo record cited from Methods,
    or back in Methods (`decisions.md` 2.27). A column `textForm` in the `pipelines` file would carry the
    per-importer form of the text in the data itself.
18. **Rule 13 of the enrichment check** lets four rows pass on the day their DOI was registered, and was not
    written blind (`decisions.md` 2.22, 2.23). Striking it moves four rows to `date_differs`.
19. **31 enrichment rows fail because their document could not be read**, not because it says otherwise
    (CHK-9). He can read the 27 documents and decide them before the re-export.
20. **Nine references could not be confirmed** by the check, two of them cited in Background & Summary (REF-2;
    `decisions.md` 2.26). Each is marked `[UNVERIFIED — Robert to check]`; he opens the nine pages in a browser.
21. **No R statement in Usage Notes** (`decisions.md` 2.29). If he wants one, R has to be installed or allowed.
22. **Technical Validation is 2,163 words**, twice its target, and Background & Summary 629 against 500. The
    journal's guide says the main sections "have no word length limits" (`journal-requirements.md`), so the
    targets are this outline's own. He may want V9 and V10 shortened once the re-export has turned their
    pending markers into columns of the files.

Items 15 to 22 were decided by the owner on 2026-12-24 and 2026-12-25 (`decisions.md` 1d, 1e): the importer of
the nuclear tests is withdrawn from the release, the other four lists stay with their results in columns, rule
13 stays, the 31 unread rows fail under a value of their own, the supplement is a document of the Zenodo
record, there is no R statement, and Technical Validation keeps its length.

Found in Build 5 (`decisions.md` 2e):

23. **The three examples of Figure 2 are his to pick** from six candidates (`figure2-candidates.md`). Until he
    has, the figure shows the first three and two `[PENDING]` markers say so. Seven more candidates pass the two
    tests by code and were not read; they are next in line if he sets a listed one aside (`decisions.md` 2.54).
24. **PubMed's answers of status 203 are sorted as refusals**, by an entry of the rule that was added after the
    answers of the run had been seen: 16 answers, in the cautious direction. He confirms or reverses it
    (`decisions.md` 2.55; corrections log 72).
25. **Answers of status 503 that come with a publisher's page stay unreachable** (27 of the 28 unreachable
    answers of sample B). They may be refusals. Leave it, or sort them as refusals (`decisions.md` 2.57).
26. **A statement the outline did not plan:** for 102 of the 193 rows whose page could be read, among the 119
    curated trajectories asked for in the draw of Figure 2, the page writes the row's date to the day; for 91 it
    does not, by a test in code. It stands in V4 and in the limits. Whether it stands there, and so worded, is
    his (`decisions.md` 2.58; corrections log 76).
27. **Technical Validation is 3,532 words**, 458 more than after Build 4: the link check he asked to be run
    again, the count of item 26, and one sentence of the limits on the notes of the licence table
    (`decisions.md` 2.56, 2.67).
28. **The README of the release still prints a statement in R** until the step that writes the version DOI
    renders it again from its template; the dry run of that step shows the lines that go and come
    (`decisions.md` 2.59). *Settled in Build 6b:* the second export rendered the README from the template as it
    is now, without the statement; the dry run shows no change for either document.
29. **The description of the record and the README said that each claim is linked to its source and
    labelled.** Both now say what the files hold; he reads the two texts before any yes at Zenodo
    (`decisions.md` 2.60; corrections log 78; `submission/zenodo-plan.md`). Three sentences of the manuscript
    said the same of labels and were made exact: the abstract ("A claim stands for …"), Methods and
    Supplementary Note 2.
30. **Abstract text in the release.** For 218,771 claims of the two OpenAlex importers the text is the
    opening of the work's abstract, and OpenAlex says that it does not distribute abstracts as plain text "for
    legal reasons". The licence table marks both importers open. Nothing was changed. He decides before any
    yes at Zenodo; the recommended option releases the stored title in place of the abstract's opening and
    means another export (`decisions.md` 2.66; `submission/reviewer-questions.md`, question 8). *Settled by the
    owner on 2026-12-25 (`decisions.md` 1f, 1g):* not an export rule but a correction of the database, which he
    ran (218,771 claims); the second export of that day has the stored title (2.81 to 2.92). What is left is
    where copies of the former texts still are (2.95; item 36).
31. **Entries of the licence table marked open with a caveat in their note.** Methods and Supplementary Note 9
    said that the terms "were read … with the page each statement came from"; for some importers the table's
    note says otherwise, and the two sentences were made exact. Whether any status changes is his: the World
    Bank entry has a check that was noted and not done, and the Nobel Prize entry records the condition "do
    not alter data" (`decisions.md` 2.67; corrections log 79). *Answered on 2026-12-25:* `worldbank_v1` and
    `nobel_v1` are `unclear` in the second export, each with an item of `before-submission.md` that is his; the
    three importers read through a search summary stay `open` and are item 9 of the decisions page.
32. **Inputs cited by the address of the service.** The journal asks that input data be described so that a
    reader can source the exact data, and not by "non-specific URLs or just homepages". The reference list
    cites many sources by the address of the service; the identifier and the link of each record are in the
    data, and the endpoints and queries in the scripts. A reviewer may ask for more in the paper
    (`submission/checklist.md`, row 6).
33. **The submission package** is in `submission/`: the covering letter is his to rewrite, the reviewer
    questions are for his reading, and the Zenodo plan and the plan for the paper PR each wait for his yes
    (`decisions.md` 2.61 to 2.65).

Found in Build 6b (2026-12-25; the decisions page of the review packet has the choices among them, each with a
recommendation):

34. **From the review packet on, the prose is the owner's in LaTeX** (his message of 2026-12-25).
    `docs/paper/latex/manuscript.tex` was written once from `manuscript.md`; every number is a macro of
    `numbers.tex`, and the markers are notes in the margin. The skeletons of §1 and the lengths above describe
    `manuscript.md`, which stays as it was at the handover. The checks of the text (numbers, lengths, the words
    kept out, the markers) still read `manuscript.md` and have to read the `.tex` before they gate anything
    (`decisions.md` 2.94; `before-submission.md`, The review packet). *Changed on 2026-12-25
    (`decisions.md` §1h, 2.105, 2.106):* his Overleaf project is the source of truth. `manuscript.tex` was
    written a second time, for the standard article class with his preamble; six short notes stand in the
    margin and eighteen under their paragraph. The checks have to read the `.tex` he sends back.
35. **The journal's LaTeX class is not in the zip, and the files were compiled with a stand-in class only**
    (`decisions.md` 2.94). How the journal's reference style prints the entries of kind online, dataset and
    report is not known until the files are compiled with it. *Superseded on 2026-12-25:* he dropped the
    journal's class. In its place: the files were compiled here with XeTeX and not with pdfLaTeX; and the
    style he named, `unsrtnat`, prints those 31 entries as `misc`, without publisher, version or day of
    access, prints a DOI twice on 13 entries, and prints the note of the eight unconfirmed references
    (`decisions.md` 2.105).
36. **Former abstract openings outside the database**: version 1.0.0 at Zenodo, the server's backups, the two
    older export folders, and working files of the public repository (`decisions.md` 2.95). The corrections
    entry says "not in a backup", which is true of the batch and not of copies made before it. *After Build 6b
    (`decisions.md` 2.99 to 2.102):* the entry is reworded on the paper branch and names the copies; one of
    the older export folders is deleted; a third folder, the rehearsal export of October, holds all the former
    texts, and the cache of the enrichment check passages of 35; a scan of what the public repository serves
    finds passages of 290 claims. What becomes of the repository's files is still his.
37. **The link check was not run again on the second export**: its 1,300 sampled source rows are the same rows
    in the new files (`decisions.md` 2.87).
38. **The paper branch conflicts with `main` until PR #48 is merged** (`decisions.md` 2.98). *Closed on
    2026-12-25:* PR #48 is merged, `main` was merged into the branch, and the paper pull request is #49:
    open, its checks passed, not merged (`decisions.md` 2.103, 2.104).
