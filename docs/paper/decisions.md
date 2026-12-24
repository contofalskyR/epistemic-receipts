# Decisions log for the Data Descriptor

What was decided, by whom, when, and why. The owner's decisions are quoted or paraphrased closely and dated. A
decision the agent took is marked **agent**, with the option it chose, the reason, and how to undo it; the owner
can overrule any of them. Numbers are in `figures-for-paper.md`, not here.

## 0. How the work is run (owner, 2026-12-23)

- **Five sequential builds.** The agent stops after each build with a short report: decisions taken, files, the
  number of `DRAFT` paragraphs, `[UNVERIFIED]` citations, `[ROBERT WRITES]` markers. The owner answers "Build N" to
  continue. This replaces the six-part STOP report of the handoff.
- The agent does not wait for a review of draft prose between builds. The owner reads the whole manuscript once
  after Build 3.
- The agent stops in the middle of a build only for a decision that changes what the paper claims. Otherwise it
  takes its recommended option and logs it here.
- Commit and push after each build.
- **After a context compaction, re-read:** `docs/handoffs/scientific-data-writing.md`,
  `docs/paper/figures-for-paper.md`, `docs/paper/outline.md` and this file.
- Every rule of the handoff holds: one agent, no database write, no Zenodo call without the owner's yes in that
  session, citations fetched and checked or marked `[UNVERIFIED — Robert to check]`, figures from committed
  scripts, every draft paragraph marked `<!-- DRAFT: agent -->`, never "first", never "hand-curated", T2 always
  with T1.
- **Zenodo first.** Every statement about where a reader can see the data points to the Zenodo version first and to
  the live explorer second, so the paper stays correct if the site is offline.

| Build | Contents |
|---|---|
| 1 | `outline.md`, this file, the annotation kit for one annotator |
| 2 | Methods, Data Records, Data Availability, Code Availability, AI Declaration draft, Funding statement, templates for Author contributions and Competing interests |
| 3 | Technical Validation (Table of validation results and the sentences citing it as marked placeholders), Usage Notes (load snippets run against the export), Background & Summary, abstract last, `references.bib` |
| 4 | Figures and tables from committed scripts, captions, `manuscript.docx` and `.pdf`, `CITATION.cff`, the tag plan (`v1.0-paper`) |
| 5 | Submission package: Zenodo metadata diff and file plan (dry run), cover letter draft, journal checklist, `reviewer-questions.md`, reviewer expertise areas, the plan for the paper PR, `enquiry.md` flagged ready |

## 1. Owner's answers to the Phase 1 report (2026-12-23)

| # | Question | Answer | Where it lands |
|---|---|---|---|
| 1 | The December liveness run sent a client name that names no project; keep its figures or run again? | Keep the December figures and state the client name in the paper | Technical Validation, liveness paragraph: the exact `User-Agent` string (`link-check/1.0 (research link-rot audit; one request per host at a time)`), the date and the request rule. URL-A*, URL-B* stand |
| 2 | Change the data dictionary's wording for `enrichedTrajectory`? | Yes | `docs/paper/data-dictionary.md` changed in Build 1. `DATA_DICTIONARY.md` in the export folder is rendered again, and its size and checksum in `MANIFEST.json` updated, in the step that writes the version DOI into the README (Build 5 prepares it; the data files do not change) |
| 3 | `enquiry.md`, item 3 (the 603 claims) | Keep it | No change. Build 5 flags the enquiry ready to send; sending is the owner's |
| 4 | The five `/corrections` entries that `main` does not have | Own PR, `main` only, `app/corrections/page.tsx` only; the owner merges | PR #46 (branch `corrections/2026-12`, one file). See 2.1 |
| 5 | The Vercel changes of `LATER.md` §4 | Prepare changes 1 to 7 on a branch `vercel/hobby-limits` for review; no deployment; the owner decides when the account is back | Branch made from `main`; see 2.9 |
| 6 | The 17 `courtlistener_scotus_v1` claims with no label and no history row | Release as is | Stated in Technical Validation (REC-AXIS-none, REC-6) and in the release README |
| — | Annotation | One annotator (the owner), one pass; no labmate | See 2.2 and `annotation/guidelines.md` D6 |

Earlier owner decisions that still bind (Phase 0 and Phase 1 answers, recorded in the corrections log of
`figures-for-paper.md` and in `before-submission.md`): committed outputs win over the handoff; the journal's own
section list; the 182 DEPRECATED claims left out of the release; corrections policy Option A; CC BY 4.0; sole
authorship; `enrichedTrajectory` derived at export time; 350 of 850 annotation items from the curated set; D1 to D5
of the guidelines.

## 2. Decisions taken by the agent in Build 1

### 2.1 Links on the corrections page name a commit (agent)

The two entries of 2026-12-24 link to scripts, dry-run outputs and a list in `LATER.md` that exist only on
`paper/scientific-data`. On `main` a link to `blob/main/...` would be dead, so the six links name commit `797233c`.
**After the paper branch is merged, point them at `main`.** If the paper branch is squashed or rebased when it is
merged, `797233c` is no longer on any branch: tag the branch tip (`v1.0-paper`, Build 4) before merging, or merge
with a merge commit, so the commit stays reachable.

### 2.2 The annotation analysis for one annotator (agent, following the owner's decision)

- New script `scripts/paper/annotation-score.ts`, with `analyseSingle` and `renderSingle` in `annotation-lib.ts`.
  It reports, for all items, the bulk records (with, without and only the enriched claims) and the curated
  trajectories: precision and recall of the dataset's label per status value against the annotator's label,
  weighted to the release with bootstrap intervals; the count matrix; the share of claims whose listed source
  supports them and the share whose source could not be opened.
- **No inter-rater statistic of any kind.** No Cohen's κ, and none between the dataset and the annotator either.
  The report does give the overall share of claims on which the dataset's label is the annotator's label: that is
  the diagonal of the count matrix, the same comparison as precision and recall, not a measure of agreement
  between annotators. Undo: drop the `accuracy` line in `renderSingle`.
- `scripts/paper/kappa.ts` (two annotators, adjudication) stays in the repository with a header that says it is
  not the study as run. Reason: a reviewer may ask for a second annotator, and the code and its tests exist. Undo:
  delete `kappa.ts`, the two-annotator functions in `annotation-lib.ts` and their tests.
- **Scored once.** The score shows how the dataset's labels compare with the annotator's, so the labels must be
  final before it is run. `--check` validates the file and shows progress without comparing anything. A second
  scoring of a changed labels file is refused unless `--rescore` is passed, and the report then says so. The
  report records the checksums of the labels file, the key, the sample and the guidelines, the code commit, and
  whether the labels file was committed when it was scored. Reason: with the author as the only annotator, the
  order "labels final, then unblinded" is the one thing a reader can check. Undo: remove the guard in
  `annotation-score.ts`.
- The labels go into a copy, `docs/paper/annotation/labels.csv`; `sample.csv` stays as drawn (its checksum is in
  `sample-manifest.json`). The sample is not drawn again.
- `annotation/guidelines.md`: decision D6 added; section 2 rules 1, 2 and 6 and section 6 rewritten for one
  annotator. The wording of the status rules, S1 to S5 and the examples are still proposals for the owner.
- Refactor: the comparison and the source shares are now two functions used by both designs. The 47 earlier tests
  pass unchanged, and a new test shows that one annotator's analysis equals the two-annotator analysis of two
  identical files.

### 2.3 Sections, statements and files (agent)

- Section order is the journal's (`journal-requirements.md`): Title, Author list, Abstract, Background & Summary,
  Methods, Data Records, Data Overview, Technical Validation, Usage Notes, Data Availability, Code Availability,
  References, then Funding. The optional **Data Overview** section is used: it is the only place the journal
  allows descriptive statistics, limited to one paragraph and two figures or tables.
- The manuscript is one file, `docs/paper/manuscript.md`. **Author contributions, Competing interests and
  Acknowledgements are not in it**: the journal's submission system (SNAPP) takes them as form fields and says not
  to put them in the manuscript file. Their templates go to `docs/paper/statements.md` (Build 2), for the owner to
  write. The **Funding** statement and the **AI Declaration** are in the manuscript file.
- No "Ethics statement" section (the journal asks for one for human or animal studies). A short Methods
  sub-section, "Personal data", states what personal data public records carry into the dataset and what was
  redacted. Whether more is needed is the owner's call (listed in the outline §6).

### 2.4 Figures and tables under the journal's limits (agent)

Working ids; the printed numbers follow the order of first citation and are fixed in Build 4.

| Id | What | Section | Limit it has to fit |
|---|---|---|---|
| F-structure | Files and relations of the release, the two layers marked; Graphviz from a committed spec | Background & Summary (first citation), Data Records | one panel |
| F-examples | Status histories of three or four curated trajectories, chosen by a committed script with stated criteria | Data Records | panels logically connected |
| F-axis | Status label by domain | Data Overview | Data Overview: two figures or tables at most |
| F-coverage | Claims by period and domain, with the trajectory layer overlaid | Data Overview | as above |
| T-domains | Domains, kinds of record, example upstream sources | Methods | |
| T-status | The seven status values: definition and how each is assigned | Methods | |
| T-files | Files of the release: rows, size, format | Data Records | |
| T-columns | The columns that define the two layers | Data Records | |
| T-validation | Validation summary: annotation (placeholders until the labels exist), source support, URL liveness, corrections | Technical Validation | |

Four figures and five tables; the journal recommends at most eight and ten. The handoff's plan had three tables;
T-status and T-columns are added because the journal asks Data Records to define bespoke column names and Methods
to say how each value is assigned. The per-importer list of sources does not go into a table (the journal sends
tables of hundreds of rows to the repository): it is the `pipelines` file of the release.

### 2.5 Which input datasets get a reference (agent)

The journal asks that input data be described so that a reader can source the exact data, and that input
datasets with a DOI be cited as data citations. The release has 174 importers (REC-1). Rule:

1. every upstream source with 10,000 or more released claims gets a reference (30 importers, read from the
   `pipelines` file of the release on 2026-12-23; a figure row is added in Build 2 if the count is printed);
2. every upstream source that has a DOI, or whose terms ask for a citation, gets one whatever its size (for
   example V-Dem, Voteview, OpenAlex, ChEBI, the Retraction Watch data at Crossref);
3. every other source is named with its URL and licence status in the `pipelines` file, which Methods points to.

Each reference is fetched and checked in Build 3, or marked `[UNVERIFIED — Robert to check]`.

### 2.6 Wording conventions for the manuscript (agent, from the handoff §1.2 and §1.7)

- "importer" for the code that reads an upstream source; `ingestedBy` and the file name `pipelines` are kept
  where the release uses them. First person singular.
- The curated set is always "LLM-drafted, source-linked curated trajectories". A first history row is "the
  status assigned at ingest", never a transition. A same-day relabel is never a transition.
- T2 and T1 are always quoted together (TRJ-1, TRJ-2).
- A sentence with a number carries `<!-- fig: ID -->` with a row id of `figures-for-paper.md`. A number that has
  no row gets a row first (`scripts/paper/release-figures.ts`), never a bare value.
- "first" is never used for priority. It stays as an ordinal where the data need it ("the first history
  row"); the consistency check of Build 5 prints every occurrence so the owner can see that none is a claim.
- `[ROBERT WRITES: …]` marks a sentence that is a judgement; a suggested wording, where there is one, sits in an
  HTML comment beside it. `[PENDING: annotation]` marks a value that waits for the labels. No placeholder looks
  like a result.

### 2.7 Examples in F-examples (agent)

The handoff asks for three or four trajectories from the curated set, chosen because their sources are open and
live. A script will choose them (Build 4) by stated criteria: a curated trajectory that meets T1, three or more
dated rows, every marker source answering HTTP 200 on the day, no BCE date, a label that agrees with its latest
row (not one of the 165 of REC-18), one per seed script. The owner confirms the choice. Open suggestion for the
owner, not taken: add one trajectory from an upstream record (a retraction notice), so the figure shows a
change that no language model drafted.

### 2.8 The data dictionary (agent, on the owner's yes)

The row for `enrichedTrajectory` in `docs/paper/data-dictionary.md` now reads: a claim of a bulk importer for
which a per-claim script, drafted with a large language model, looked up what became of the claim; the T2 and T1
counts; "not every script added a row". The export folder still holds the dictionary rendered from the earlier
wording; see answer 2 above.

### 2.9 The branch `vercel/hobby-limits` (agent)

Made from `origin/main`, committed locally as `0abc900`, **not pushed, no PR, nothing deployed**. Reason for not
pushing: the owner's standing note for site work says pushing site branches is his, and his answer said "for my
review, no deployment". The report asks whether to push it. What is on the branch and what was checked is in
the branch's own file `docs/VERCEL-HOBBY-LIMITS.md`; `LATER.md` §4 has the summary.

Two of the seven changes are not as `LATER.md` §4 listed them, both decided by the agent on what was measured:

| Change | As listed | On the branch | Why |
|---|---|---|---|
| 2 | `/settling-curve` as a cached page | The page stays rendered per request; a `?t=` request no longer loads or ships the curated list | Built as a cached page it had the phase 6 navigation bug (the nav link went back to the deep link), lost the share card of `?t=` URLs and had no grid in its HTML |
| 5 | 30 days on claim and receipt pages | The 30 days are declared, and the pages live one day | The root layout's corpus count caps every route; lifting the cap changes how stale the public count may be, which is the owner's choice |

Changes 3, 4, 6 and 7 are as listed. Change 1 is a dashboard checklist. Nothing outside the seven was changed;
what else stays expensive is listed in the branch's file for the owner to decide.

## 3. Open items that are the owner's (carried)

- Merge PR #46. Tell his advisor (sole authorship stands). Inspect the Zenodo v1.0.0 dump (the Zenodo step waits for it). Send the
  Voteview email and the presubmission enquiry. Confirm the 2027 APC and whether Rutgers covers any of it.
- Settle the wording of the guideline rules and the examples, then label (`annotation/guidelines.md`).
- Back up the export folder `~/er-export/release-2026-12-24`: it exists on one machine.
- Vercel: check the dashboard on 2026-12-26 (a paused team does not resume by itself) and deploy `main` first.
