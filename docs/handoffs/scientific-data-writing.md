# HANDOFF — Writing the *Scientific Data* Data Descriptor for Epistemic Receipts

> **For Robert (not for the agent)**
> - Save as `docs/handoffs/scientific-data-writing.md` in the repo. Fresh session (`/clear`), `cd ~/epistemic-receipts && claude`, `/model` → Fable 5.2, effort max. First message:
>   `Read docs/handoffs/scientific-data-writing.md. Ignore the header addressed to Robert. Follow everything below the line exactly. Start with Phase 0.`
> - Max effort is worth it for Phases 2–4 (writing and reconciliation). Phases 0, 1 and 5 are mechanical; drop to high if you want to save tokens.
> - This handoff supersedes `docs/handoffs/scientific-data-paper.md` (Oct 24). That one prepared the evidence; this one writes the paper on top of it. Anything that handoff left undone gets picked up in Phase 0 here.
> - You still own: the annotation study (you + one labmate), the licence decision (already CC BY), the Feldman conversation, the Voteview email, the presubmission enquiry, the APC, the Oracle check, and final approval of every paragraph.
> - At every STOP, paste the report to me (Fable in the claude.ai chat where this handoff was written) before answering if anything in it surprises you.

---

You are a single agent. No subagents, workflows or parallel agents. One phase at a time. Stop at every **STOP** and wait for Robert's answer. Report in the format at the end of this document.

## 0. What you are writing

A **Data Descriptor** for *Scientific Data* (Nature Portfolio) describing the Epistemic Receipts dataset. A Data Descriptor is a product manual with a warranty, not an argument. It answers four questions and nothing else: what is in the dataset, how it was made, how much it can be trusted, how to use it. No hypotheses, no findings, no "we show that". The settling-curve idea is *described* as a structure the data supports; it is not defended.

Working title (97 characters, no colon, no dataset name, per journal rules):
**A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status transitions**

The dataset's name, Epistemic Receipts, appears in the first sentence of the abstract and in the Zenodo record title, not in the paper title.

Author: Robert Contofalsky, Department of Psychology, Rutgers University, New Brunswick, NJ. ORCID 0009-0005-4907-4144. Sole author unless Robert tells you otherwise after speaking with his advisor (Jacob Feldman).

## 1. Context you must hold in your head

### 1.1 What Epistemic Receipts is
A public corpus built by Robert in 2026: claims generated from structured institutional records (legislation, court opinions, regulatory actions, trial registrations, retractions, archive documents, international datasets), each with a source link and an **epistemic axis** label (`epistemicAxis`: SETTLED, RECORDED, REVERSED, CONTESTED, OPEN, ABANDONED, UNRESOLVABLE), plus a `ClaimStatusHistory` table recording status over time. Live site: epistemic-receipts.vercel.app (Next.js 16 + Prisma 6 + PostgreSQL 17 with pgvector, self-hosted on Oracle Cloud). Code: github.com/contofalskyR/epistemic-receipts. Archive: Zenodo concept DOI 10.5281/zenodo.23049991 (version record 23049992, v1.0.0, published 2026-09-30, CC BY 4.0, currently a single 12.06 GB `pg_dump` file). NLM Dataset Catalog ID 0003343544 resolves to this dataset.

### 1.2 The two-layer framing (non-negotiable)
The paper describes two layers separately, with separate numbers and separate validation:

1. **Record layer**: ~1.7M claims, each a templated natural-language rendering of a structured record, with a source link and an axis label that is, for the overwhelming majority, the one assigned at ingest. Value: coverage, provenance, one schema across domains that never otherwise share a table.
2. **Trajectory layer**: the subset of claims with at least one dated, document-backed status *change*. Value: each row says "on this date, because of this document, status went from X to Y".

Rules that follow from this:
- **Never** describe initial status assignments as transitions.
- **Never** count single-row claims as settling curves or trajectories.
- **Never** write "hand-curated" or "human-curated". The curated set is **LLM-drafted, source-linked curated trajectories**; 21 of 5,697 have `humanReviewed` set.
- Trajectory counts are **always given as a pair**: T2 (documented status change) and T1 (independent dated source for the change). Never T2 alone.
- The paper describes the **released dataset** (post-exclusions), not the live database. Census totals and exclusions go in Methods.

### 1.3 Verified numbers (from Phase 1–3 of the October handoff; re-verify in Phase 1 below, do not trust from memory)
Census (live DB, `deleted = false`, run 2026-10-24):
- Claims: 1,757,599 (live default view 1,757,417).
- `verificationStatus`: VERIFIED 1,386,306 · PROVISIONAL 220,686 · null 138,163 · DISPUTED 11,319 · HARD_FACT 943 · DEPRECATED 182. All values are set by ingest code; 139 ingesters hard-code VERIFIED. No reviewer sets any of them.
- `epistemicAxis`: 98.684 % non-null. Rare values: ABANDONED 34, UNRESOLVABLE 4, OPEN 4, CONTESTED 453 (333 curated). Full distribution is in `docs/paper/numbers.md`.
- `ClaimStatusHistory`: 1,822,644 rows; 1,579,633 are first rows per claim (status set at ingest); 241,967 rows beyond the first; of those, **205,182 are same-day bulk relabels RECORDED→SETTLED** (record-layer schema events, not transitions); 18,722 are retraction/repeal rows; 17,952 carry their own source. At most 4 rows per claim.
- Placeholder dates: 6,754 rows on 6,753 claims (6,666 on 1970-01-01, 88 after run date). Excluded from all trajectory counts; counts reported.
- **Trajectory layer after placeholder exclusion: T2 = 34,488 claims; T1 = 15,777 claims.**
- Curated: 5,697 (`externalId` starts with `trajectory:`); 398 single-row, 5,299 with ≥2 rows, 5,080 meet T1, 21 `humanReviewed`.
- `humanReviewed` overall: 833 claims, 43 with `reviewedBy = 'robert'`.
- Claims with no history row: 177,966 (177,771 have no `claimEmergedAt`; 182 are deprecated USPTO claims; 13 were written by the SCOTUS cron).
- Source linkage: 97.348 % of claims link to a Source; 96.175 % to a Source with a URL. Source table 1,688,359 rows, 1,658,927 referenced by an Edge or transition.
- Pipelines: 187 tags, 175 distinct upstream names, 2,248 URL hosts. **No bulk ingester calls an LLM.** LLMs wrote only: curated seed content, the promoter's extra history rows, the Claude-sourced transition links, and 16 book claims.
- `claude_sourcing_v1`: 1,148 transition sources promoted, every one accepted by the machine rule in `autoReviewDecision()`; no human review. 4,209 candidates pending.
- `ClaimRelation`: 4,831,149 rows, 20 relation types; 78 % are machine-derived context (3,445,737 ECONOMIC_CONTEXT linking World Bank indicators by country-year). Split into core (1,085,347) and context (3,745,802) in the export.
- Corrections: `/corrections` page sums to 6,865 records (0.391 %); database records 87,166 corrected or retired (4.959 %), or 1,578 excluding the 85,987 restored vote texts. Report both, by type, with restored texts as their own line. Three `/corrections` entries were added in the paper branch (85,987 restored texts, 921 STOCK Act source relabels, 39 retired vote results).
- URL liveness (Oct 24; HTTP 202 counted as bot-refused after manual confirmation):
  - 1,000 Edge-linked sources, 181 pipelines, weighted by claim count: resolve 72.5 % · bot-refused 20.5 % · gone (404/410) 1.3 % · unreachable 5.7 %.
  - 300 sources behind transitions: resolve 82.7 % · bot-refused 15.7 % · gone 1.7 % · unreachable 0 %.
  - Refusing hosts are publisher/government bot blocks (fda.gov, Wiley, OUP, CourtListener, NZ legislation, EUR-Lex, UN Digital Library, PubMed). Report four categories; never fold refusals into "dead".
- Licence pass: 12 pipelines excluded from the release (66,949 claims): WHO GHO 33,714 · SIPRI 8,435 · FRED 4,349 · UN SC resolutions 2,798 · OMIM 1,512 · ICD-11 1,374 · Quiver STOCK Act 921 · UN GA resolutions 501 · UN treaties 419 · WHO EML 147 · UN GA 97 · Cyprus legislation 12,682. **Released dataset ≈ 1,690,650 claims at census values**; exact figure comes from the final export MANIFEST. nc (AfricanLII ×13, ECHR ×2) and sa (V-Dem, periodic-table JSON) pipelines kept with a per-row licence column. Retraction Watch is CC0 via Crossref (3 pipelines, 26,754 claims). Unresolved above 10K claims: Voteview 113,319 (email drafted, unsent), JACAR 44,600, Argentina 25,824, Chile 15,889, Romania 13,878.
- Email redaction: 163 addresses in 134 claim texts plus 8 in metadata replaced with `[email removed]` in the export. Site-side redaction is on the before-submission list.

### 1.4 Journal requirements found (re-verify URLs in Phase 1)
- APC US$2,690; Rutgers' Springer Nature agreement covers hybrid journals only, so this is not covered. Waiver requests possible.
- Data licence must be CC0 or CC BY; -NC and -SA not allowed except when inherited from upstream.
- Title ≤110 characters, no colon, no dataset brand names.
- No summary statistics in Data Records; they go in Technical Validation or Background.
- LLM use must be documented in Methods. No page found addresses LLM-drafted dataset *records* directly; a presubmission enquiry is drafted at `docs/paper/enquiry.md`.
- Nature Portfolio AI policy: LLMs cannot be authors; use must be disclosed; AI-generated figures are not permitted (all figures must be generated by code from data).
- Section order: Background & Summary · Methods · Data Records · Technical Validation · Usage Notes · Code Availability · Acknowledgements · Author contributions · Competing interests · Figures/Tables · References.

### 1.5 The v1 draft and why it is not the starting point
`scientific_data_draft_v1_robclaw.md` was produced by Robert's OpenClaw agent on Oct 16. Treat it as a list of things to avoid: it reported 1.82M "transitions" (every history row), 241,501 "curves" (including deleted claims and 205K same-day relabels), "90 % dated" (irreproducible), "Claude generated the claims and labels" (false for bulk pipelines), a non-existent "ER-Community-1.0" licence, "CSV dumps" on Zenodo (it is one pg_dump), field names that do not exist (`claimText`, `effectiveDate`, `sourceType`, `ACTIVE`, `UNDER_REVIEW`), relation types that do not exist (only CONTRADICTS of its four), and an implied human review of every batch. Its one good section is the USPTO story (182 claims ingested from model recall, caught in audit, pipeline retired, verifiable-sources rule codified); keep that, from the code and corrections log, not from the draft.

### 1.6 Decisions already made (do not reopen)
- Corrections policy "Option A": corrections live in claim metadata and `/corrections`; never as new `ClaimStatusHistory` rows.
- Licence: CC BY 4.0 for the release.
- Zenodo record title keeps "Epistemic Receipts: a cross-domain corpus of source-linked claims with dated epistemic-status transitions"; paper title drops the name.
- Restricted pipelines excluded (list above); Cyprus excluded; nc/sa kept per-row.
- SCOTUS cron (`/api/ingest/scotus`, vercel.json, daily 12:00 UTC) removed in PR #45 so the export is a clean snapshot. It stays off until Robert re-adds it.
- Novelty is narrow: open, cross-domain, explicit epistemic-status axis with dated, source-backed transitions. Wikidata has claim-level temporal qualifiers; legal citators track overruling at the holding level; SciFact, Climate-FEVER, LIAR, MultiFC, TempLAMA, TimeQA, FReD exist. Related-work table is at `docs/paper/related-work.md` (11 entries with URLs). **You never write "first"; Robert decides that sentence.**

### 1.7 Robert's writing preferences
- Plain, direct, no padding. If a section is done in 120 words, it is done. Do not stretch to a limit.
- He dislikes "pipeline" as a word in his own voice; in the paper it is the correct technical term for the ingest code and may be used there, but prefer "ingester" or "importer" where it reads naturally.
- He writes in the first person singular (sole author).
- No "genuinely", "honestly", "straightforward", "robust", "novel" as filler.
- Every sentence with a number must be traceable to a query in `docs/paper/sql/` or a line in `docs/paper/numbers.md`. Put the reference in an HTML comment after the sentence in the draft, e.g. `<!-- numbers.md §3 -->`.

## 2. Hard constraints

- Database reads use `DATABASE_URL_RO` (role `app_ro`) from `.env.local`. **No database writes of any kind.** If something needs fixing in the DB, write it to `LATER.md` and move on.
- Never print, log or commit any connection string, token or API key. Never commit `.env.local`.
- Zenodo: no API call that creates, modifies or publishes anything without Robert's explicit "yes" in that session, after you print the exact metadata and file list.
- Branch: `paper/scientific-data` (exists; last known commit a54f008 plus whatever Phase 0 finds). Push as backup freely. PRs only with Robert's yes, via `gh pr create --head paper/scientific-data --base main`. No merge without his yes.
- **Citations**: every reference must have a DOI or stable URL that you have fetched and confirmed matches the title and authors. No citation from memory. If you cannot verify a reference, mark it `[UNVERIFIED — Robert to check]` and say so in the STOP report.
- **Figures**: generated by committed scripts from exported data, saved as SVG + PNG under `docs/paper/figures/`. No AI-generated images, no hand-drawn diagrams.
- Draft prose is a **proposal** for Robert's edit, not the final text. Mark every paragraph with `<!-- DRAFT: agent -->` until Robert replaces the marker with `<!-- OK: RC -->`. Do not remove his markers.
- Do not write the Acknowledgements, Author contributions or Competing interests sections yourself beyond a template; those are his.
- Do not contact anyone, send any email, or submit anything.

---

## Phase 0 — State audit (read-only)

Find out what actually exists before assuming anything from §1. Report, with file paths and commit hashes:

1. Branch `paper/scientific-data`: last commit, whether it is pushed, whether it is behind `main`, and what `main` has that it does not (PR #45 merged? #43/#44 are from Phase 7 and should be in).
2. `docs/paper/`: list every file with its last-modified commit. Confirm which of these exist: `numbers.md`, `sql/*`, `sources.md`, `domain-map.csv`, `data-records.md`, `data-dictionary.md`, `url-liveness/*`, `external-facts.md`, `journal-requirements.md`, `related-work.md`, `upstream-licences.csv`, `licence-review.md`, `enquiry.md`, `voteview-email.md`, `before-submission.md`, `zenodo/dry-run-rehearsal-2026-10-24.md`, `annotation/*`, `methods-facts.md`, `skeleton.md`, `figures/*`, `checklist.md`.
3. `scripts/paper/`: which of `run-sql.sh`, `export.ts`, `validate-export.ts`, `zenodo-version.ts`, `url-liveness.ts`, `annotation-sample.ts`, `kappa.ts` exist.
4. Was the **final export** ever run? Look for a MANIFEST.json with a date after 2026-10-24 and a validation report. If yes, record the released claim count and all figures from the MANIFEST. If no, say so; Phase 1 will run it.
5. Zenodo record 23049992 via the public API: current version list, files, licence, whether a v1.1 / v2 draft exists. Do not create anything.
6. Is the Oracle database reachable through `DATABASE_URL_RO`? If not, stop and report; nothing below works without it.
7. Was the SCOTUS cron removal deployed? (`vercel.json` on `main`; and `SELECT count(*) FROM "Claim" WHERE "ingestedBy"='courtlistener_scotus_v1' AND "createdAt" > '2026-10-25'`.)
8. Annotation study: do `docs/paper/annotation/sample.csv` and any filled-in annotator files exist? Has `kappa.ts` ever been run?
9. `STATUS.md` and `LATER.md`: quote the paper-related entries.
10. Diff anything you find against §1.3–1.6 above and list every discrepancy.

**STOP.** Robert answers the open questions (Oracle status, Zenodo privacy decision, whether Feldman has been told, annotation progress, Anthropic outcome if relevant to timeline).

---

## Phase 1 — Freeze the numbers

Goal: one authoritative set of figures for the paper, from the released dataset.

1. If the final export has not been run: confirm with Robert that the SCOTUS cron is off and the dump privacy check is resolved, then run `scripts/paper/export.ts` and `validate-export.ts`. Print the MANIFEST summary and the validator's side-by-side (export vs census). Do **not** upload to Zenodo in this phase.
2. If it has been run: re-run `validate-export.ts` against the existing export to confirm checksums and figures.
3. Produce `docs/paper/figures-for-paper.md`: every number that will appear in the paper, in one table, with columns: figure · value · source (MANIFEST key, numbers.md section, or SQL file) · which section of the paper uses it. This file is the single source of truth for all prose. Include at minimum: released claims; census claims and exclusions; axis distribution; T1/T2; curated counts; same-day relabels; placeholder exclusions; source-link rates; URL liveness four categories × two samples; corrections two ways; pipelines and sources counts; humanReviewed; ClaimRelation core vs context; domain coverage; coverage by decade; file list with sizes and row counts.
4. Re-fetch and re-verify the journal requirements (§1.4) and record the fetch date. If anything changed (APC, licence policy, title rules, section names, word limits, figure limits), update `journal-requirements.md` and flag it.
5. Confirm the two mandatory human items are scheduled, not done by you: annotation study (Phase 4 kit) and Feldman.

**STOP.**

---

## Phase 2 — Outline and section plan

Before any prose, write `docs/paper/outline.md`:

1. For each required section, a bullet skeleton of what it will say, each bullet tagged with the figure(s) from `figures-for-paper.md` it uses, and a target length in words that is the *minimum needed*, not the journal maximum.
2. A figure and table plan (journal norms: a small number of figures, each earning its place):
   - Fig 1: dataset structure diagram drawn as code (tables and relations, two layers labelled) — build with a plotting library or Graphviz from a committed spec, not by hand.
   - Fig 2: axis distribution by domain (released dataset).
   - Fig 3: coverage by decade by domain, with the trajectory layer overlaid.
   - Fig 4: three or four example trajectories from the curated set, chosen because their sources are open and live (not the famous textbook cases unless they are actually in the data with dated rows).
   - Table 1: files in the release (name, rows, size, format).
   - Table 2: validation summary (annotation κ and per-axis precision once available; URL liveness; corrections).
   - Table 3: domains and example sources.
3. The disclosure plan: exactly where and how the paper states (a) LLM-drafted curated trajectories, (b) machine-accepted sourcing links with the acceptance rule, (c) LLM assistance in drafting the manuscript, (d) the USPTO failure and the governance rule, (e) the SCOTUS cron freeze and the export date.
4. A list of sentences that Robert must write himself because they are judgments, not facts: the novelty sentence; the intended-use framing; the limitations paragraph's final sentence; anything about future work.

**STOP.** Robert edits the outline. Do not draft prose until he says the outline is approved.

---

## Phase 3 — Draft, section by section

Draft in `docs/paper/manuscript.md`, one section per message, in this order, **stopping after each section** for Robert's edit:

1. **Methods** first (it is the most factual and least voice-dependent). Sub-sections: source selection criteria; ingest and claim generation (templated, deterministic, per-pipeline, with the model/prompt record for the LLM-touched parts only); the epistemic axis definitions as implemented in code (quote the file); status history and the date-refusal policy as implemented; the approval protocol as it actually exists in code (dry-run → sample → approval), with the honest statement that `verificationStatus` is set by code; corrections policy (Option A) and the `/corrections` log; the USPTO event and the verifiable-sources rule; the licence pass and exclusions; the export and freeze (date, cron off, placeholder handling, email redaction); LLM use (pipeline and manuscript) in one clearly headed paragraph.
2. **Data Records**: Zenodo DOI and version; file-by-file description from the MANIFEST; the data dictionary summary; the two layers defined operationally (T1, T2, curated, record) with the SQL-level definition in one sentence each. No summary statistics here (journal rule); point to Technical Validation.
3. **Technical Validation**: coverage (axis completeness, source linkage, domain and decade coverage); URL liveness in four categories with refusing hosts named; corrections as an error-rate estimate, two ways; the annotation study results **once Robert supplies the filled CSVs** (until then, the section carries a clearly marked placeholder table and the κ script is ready); known biases and limitations, factual part only.
4. **Usage Notes**: how to load (DuckDB / pandas / R snippets that you have actually run against the export); recommended uses per layer; **explicit don'ts**: do not treat record-layer status as a judgment about truth; do not count single-row claims as trajectories; do not use T2 without T1; per-row licence column must be respected; placeholderDate flag; email redaction note.
5. **Background & Summary**: the gap (status stored as state, not process); what the dataset fills; the two-layer picture up front; the narrow novelty sentence left as `[ROBERT WRITES]`; the related-work paragraph from `related-work.md` with verified citations; the abstract last, ≤170 words, written after everything else.
6. **Code Availability**, **Data Availability** statement, and the templates for Acknowledgements / Author contributions / Competing interests.
7. **References**: build `docs/paper/references.bib` as you go; every entry verified per §2; run a check script that resolves every DOI and compares titles.

For every section: the number of words; a list of every figure used and its source; every `[ROBERT WRITES]` marker; every `[UNVERIFIED]` citation.

**STOP after each section.**

---

## Phase 4 — Figures, tables, annotation study support

1. Generate Figs 1–4 and Tables 1–3 from committed scripts under `scripts/paper/figures/`, reading only from the export. SVG + PNG, legible at single-column width, colour-blind-safe palette, no decorative elements. Captions drafted in `manuscript.md` with `<!-- DRAFT: agent -->`.
2. Annotation study: confirm `annotation/sample.csv` (800 items, ≥300 from the curated set, stratified by domain × axis, seeded), `guidelines.md` and `kappa.ts` work end to end on a synthetic pair of annotator files. When Robert supplies the two real annotator CSVs, run `kappa.ts`, insert the results into Technical Validation and Table 2, and report κ, per-axis precision/recall against adjudicated labels, and the confusion matrix. **Do not annotate anything yourself and do not fabricate placeholder values that look real.**
3. Produce `docs/paper/manuscript.docx` and `.pdf` from `manuscript.md` via pandoc (journal accepts Word or PDF at submission) with figures placed at the end and numbered. Check the PDF opens and the figures are legible.

**STOP.**

---

## Phase 5 — Zenodo version and submission package

Only after Robert confirms: (a) the dump privacy question is resolved (old v1.0.0 file removed by Zenodo support if it contained personal data, or confirmed clean), (b) the annotation results are in, (c) Feldman has been told, (d) he has read every section and replaced every `DRAFT` marker.

1. Zenodo: print the metadata diff and file plan from `zenodo-version.ts`; on Robert's yes, create the new version as a **draft**; print the draft URL; on a second yes, publish. Record the new version DOI in `figures-for-paper.md`, Data Records and the Data Availability statement.
2. Submission package in `docs/paper/submission/`: `manuscript.docx`, `manuscript.pdf`, figure files, `cover-letter.md` (draft, ≤250 words: what the dataset is, the two layers, the honest validation story, confirmation of CC BY and repository, suggested reviewer expertise areas without naming people), `checklist.md` with every journal checklist item marked done / Robert / blocked, the presubmission enquiry status, and a `reviewer-questions.md` listing the ten hardest questions a reviewer could ask with the paper's answer and where it lives.
3. Final consistency pass: every number in the manuscript matches `figures-for-paper.md`; every citation resolves; every `DRAFT` marker is gone; title ≤110 chars, no colon; abstract ≤170 words; no occurrence of "hand-curated", "human-curated", "first", "1.82M transitions", "241,501 curves", "settling curves" in the title. Print the grep results.

**STOP. Robert submits.**

---

## Out of scope (write to LATER.md, do not do)
- Any database correction, including the placeholder dates, the 177,771 missing `claimEmergedAt`, re-embedding, the 4,209 pending sourcing candidates, the 814 under-review votes, the 122 pre-1989 cloture votes.
- Site-side email redaction (before-submission list, Robert's yes needed as it is a DB write).
- The Congress concept-space project (`docs/handoffs/congress-concept-space.md`).
- The NeurIPS Datasets & Benchmarks follow-up paper (benchmark task on the trajectory layer). Note any idea that belongs there in `docs/paper/next-paper-notes.md` and keep it out of this manuscript.
- Any contact with Zenodo support, the journal, Voteview, SIPRI or the Rutgers library; Robert sends those.

## Reporting format at every STOP
1. What you did (≤10 lines).
2. Files written or changed, with paths.
3. Numbers (or the table of figures touched).
4. Discrepancies against this handoff or earlier docs.
5. Items that need Robert's hand (annotation, decisions, emails), each with a recommended answer.
6. Questions, numbered.
