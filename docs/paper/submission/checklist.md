# Checklist

Every requirement of the journal that binds this submission, the status of the presubmission enquiry, what has to
be true before the Zenodo version, and the final consistency pass as printed. Written in Build 5 (2026-12-25);
brought to the second export of that day in Build 6b, and the rows that changed say so.

**done**: holds now, and the cell says what shows it. **Robert**: his to write, decide or do. **blocked**: waits
for something that the cell names. An item can be done as a draft and still be Robert's: every paragraph of the
manuscript is a proposal until he replaces its `DRAFT` marker.

## 1. The journal's requirements

Source: `../journal-requirements.md` (pages of nature.com and springernature.com, read on 2026-10-24 and again on
2026-12-23, quoted there word for word). One page was asked for again on 2026-12-25, to read which figure file
formats the journal takes at revision: `https://www.nature.com/sdata/publish/submission-guidelines` answered 503
and was not asked a second time or another way. That point is not verified (row 20).

| # | Requirement | State | What shows it, and what is left |
|---:|---|---|---|
| 1 | Title: at most 110 characters, no colon, no parenthesis, no brand name, none of "novel, first, AI-ready, open", only the first word capitalised | done | 97 characters (pass: `title`). Robert: the title can be read as promising a dated transition for every claim (`../outline.md` §6); it is the wording he approved |
| 2 | Author list, affiliation, address for correspondence | Robert | the address is a `[ROBERT WRITES]` marker under the title |
| 3 | Abstract: at most 170 words, no claim of findings, no address of a download, no sub-headings | done; one clause blocked | 162 words (pass: `abstract`). The clause on the label check stands only once the annotation has a result (ANN-6: none yet) |
| 4 | Sections in the journal's order | done | pass: `sections` |
| 5 | Background & Summary: no subjective claim of novelty, impact or utility; related datasets cited | done as a draft; Robert | two `[ROBERT WRITES]` markers: the sentence that places the dataset among related resources, and the intended use, if any |
| 6 | Methods: input data described so that a reader can source the exact data; "please do not use non-specific URLs or just homepages"; the version or the search terms of inputs that are updated continuously; input datasets with DOIs cited as data; no results | done in part | Each claim keeps the identifier of its record and, where the source gives one, a link to the record's own page; Methods gives the dates of import; Supplementary Table 1 names the provider and the script of every importer. **Left:** the reference list cites many sources by the address of the service, which the journal calls too general. The endpoints and queries are in the scripts, not in the paper. A reviewer may ask for them |
| 7 | Use of language models documented in Methods | done as a draft; Robert | four sub-sections of Methods and the AI Declaration; his markers in the declaration (row 22) |
| 8 | Data Records: repository, files, formats; every column of the files defined; no summary statistics | done as a draft; blocked | Tables 3 and 4, held to the manifest and the data dictionary by tests. Waits for the version DOI |
| 9 | Data Overview: one paragraph and one or two figures or tables | done | one paragraph, Figures 3 and 4 |
| 10 | Technical Validation: the checks that support the technical quality of the data | done as a draft; blocked; Robert | 3,643 words (3,532 after Build 5); he said to keep it at its length. Blocked: the results of the label check (two rows of Table 5 and one sub-section). Robert: the limitation of a check by one annotator who is the author; the closing sentence of the limits |
| 11 | Usage Notes: technical notes only, no conclusions, selling points or case studies | done as a draft; blocked | the statements are those of `../usage-notes/`, run on the release. Waits for the version DOI in the sentence on citing |
| 12 | Data Availability: required, repeats identifiers and addresses | done as a draft; blocked | waits for the version DOI. Robert: one sentence on later versions, if he wants it |
| 13 | Code Availability: immediately before the references; how to get the code, versions, parameters | done as a draft; blocked | waits for the tag `v1.0-paper`, which is set at submission (`../tag-plan.md`), and for his decision on archiving the code with a DOI |
| 14 | References: each with a DOI or a stable address; each fetched and confirmed | 39 of 47 done; 8 Robert | pass: `citations` holds, `references` is open. The eight carry `[UNVERIFIED — Robert to check]` in the rendered list: `src_worldbank`, `src_romania_legislatie`, `src_planalto`, `src_pravo_gov_ru`, `src_officialgazette_ph`, `src_europeana`, `src_federal_register`, `src_constitution_annotated` |
| 15 | Data citations: authors, title, repository, address, year; DOIs written as `https://doi.org/…` | done; one blocked | the rendered list prints dataset entries so. The dataset's own entry carries the title and year of version 1.0.0 until version 2.0.0 is published |
| 16 | Funding: required | Robert | the draft names the assistantship and the traineeship; the award number and the programme's exact name are his |
| 17 | Author contributions, Competing interests, Acknowledgements: entered on the submission form, not in the manuscript file | done for the file; Robert | none of the three is a section of the file (pass: `sections`). He writes them from `../statements.md` |
| 18 | Ethics statement, where relevant; posts from social media count as human data | Robert | No human-subjects study. Methods has a sub-section "Personal data" (names in public records, a sanctions list, email addresses replaced). No importer reads a social-media source; 3 source rows are at youtube.com (MTH-12). Whether the paper needs a statement beyond that is his call |
| 19 | Covering letter: a file must be uploaded; no specific content | draft; Robert | `cover-letter.md`, 223 words with two values pending and one sentence of his |
| 20 | Figures: at most 8; legends of at most 350 words; sans-serif; white background; thousands with commas; one panel unless the parts belong together | done; one blocked; one not verified | 4 figures, legends of 219, 342, 141 and 209 words (pass: `figures`; tests hold the legends and the scripts). Blocked: the three examples of Figure 2 wait for his pick from six. **Not verified:** the file formats the journal takes at revision (the 503 above); the folder holds SVG and PNG at 600 dpi |
| 21 | Tables: at most 10 | done | 5 |
| 22 | Figures made by code written with an AI assistant: disclosed in each legend and in an AI Declaration, and the code "has been subject to appropriate human review and validation" | done as a draft; Robert | each legend names its script and the assistant (a test holds it). **His:** read and verify the code (`../before-submission.md` lists it, with what Build 5 added), then the accountability sentence of the declaration, the orchestrating agent, and which sections he rewrote |
| 23 | Supplementary information: discouraged; a PDF of at most 10 MB | done | none goes to the journal. `Supplement.pdf` (141,022 bytes, 25 pages, as rendered in Build 6b) is a document of the Zenodo record, by his decision, and the manuscript cites it through the dataset's reference. A referee may ask for it as a file of the submission |
| 24 | Data licence: CC0 or CC BY; share-alike or non-commercial terms only where inherited from the input data; not possible where an input carries a no-derivatives clause | **Robert: open** | CC BY 4.0, with a status of the upstream terms on every row. Open: the terms are unclear for 17 importers and were not checked for 74 (REC-13). Since the second export `worldbank_v1` and `nobel_v1` are among the 17 (owner, 2026-12-25), each with a check that is his (`../before-submission.md`, Licences); three importers marked open were read through a search summary (item 9 of the decisions page of the review packet). `reviewer-questions.md`, question 8 |
| 25 | Compiled data: text of primary works "cannot typically be re-shared without permission unless the primary work is under a permissive licence"; the source of each record visible at the data level | done in the release; one point Robert | Found in Build 5: for 218,771 claims of the two OpenAlex importers the text was the opening of the work's abstract, and OpenAlex's documentation says it "does not ship plaintext abstracts for legal reasons" (`../decisions.md` 2.66). The owner had the text replaced in the database by the work's stored title (batch `openalex-title-2026-12`, his write of 2026-12-25), and the second export has the titles (MTH-29). His: where copies of the former texts still are, outside the database (`../decisions.md` 2.95; item 8 of the decisions page). The source of a record is visible at the data level: 97.25 % of claims link to one (SRC-4) |
| 26 | Repository: persistent, a DOI, direct download over https, public access, an open licence | blocked | Zenodo meets these on its face. Version 2.0.0 does not exist yet (`zenodo-plan.md`) |
| 27 | First round: the data can be downloaded without registration | blocked | given once the Zenodo version is published, which the plan does before the submission |
| 28 | Files: a single PDF in the first round; Word or TeX at revision | done for the text at the handover; open for the LaTeX text | `manuscript.pdf` (28 pages) and `manuscript.docx` in this folder, each a copy of the last render (pass: `rendered`, `package`). Since 2026-12-25 the text is the owner's, in his Overleaf project (the standard `article` class with his preamble; `../decisions.md` §1h, 2.105, 2.106): the PDF of the first round is compiled there, and a revision takes its TeX files. `../latex/manuscript.tex` holds the sections as the agent drafted them; it was compiled here with XeTeX, not with pdfLaTeX (`README.md`) |
| 29 | A language model is not an author | done | one author |
| 30 | AI use in writing the manuscript: drafts "based on author input", labelled, declared, the argument led by the author | Robert | 100 `DRAFT` blocks in the manuscript and 65 in the supplement, each a proposal until he replaces the marker; the last bullet of the AI Declaration says what the assistant drafted and has his markers |
| 31 | No rule exists for dataset records drafted by a language model | Robert | the presubmission enquiry (section 2) |
| 32 | Article processing charge: US$2,790 for acceptance in 2027; a request for a waiver is made on the submission system, not in the letter | Robert | confirm the price on the acceptance date and whether Rutgers covers any of it (`../external-facts.md`). The draft letter asks for nothing |
| 33 | Review by two or more referees; areas of expertise without names | draft | one sentence of the letter; a list in `reviewer-questions.md` |

## 2. The presubmission enquiry

**Ready to send; not sent.** `../enquiry.md`, 183 words from salutation to signature. It asks whether disclosure
in Methods and marks in the data files are enough for three uses of language models: the curated trajectories,
the source search, and the per-claim enrichment. Robert sends it and may change any word. In Build 5 one sentence
was made exact ("Each status change counted in the paper cites a source"). Under the letter the file lists two
facts that are not in it and that he may want the editors to know first: the 161 rows that the check of the
enrichment rows did not find supported, and the importer of 202 claims that was withdrawn.

The outcome belongs in the covering letter, which has a marker for it.

## 3. Before the Zenodo version

`zenodo-plan.md` has the seven things, a to g, that come before the first yes. One is done since Build 6b: the
question of abstract text (f). Four are from the
writing handoff (the dump of version 1.0.0 inspected; the annotation results in; Feldman told; every section read
and every `DRAFT` marker replaced), and three from the work since (the corrections entry live; the question of
abstract text decided; the two texts of the record read).

## 4. The final consistency pass

The writing handoff asks for it as the last step (Phase 5, item 3), with the results printed. It is code, so it
can be run again on any later state:

```sh
npx tsx scripts/paper/submission-check.ts            # exit 1 if an item fails
npx tsx scripts/paper/submission-check.ts --final    # exit 1 unless every item holds: for the commit to be tagged
```

**holds**: true now. **open**: has to be true at submission and waits for Robert. **fails**: wrong now. A unit
test fails if any item fails on the committed files (`tests/unit/paper-submission.test.ts`).

As printed on 2026-12-25 at the end of Build 6b (the manuscript and the supplement as they are in the commit that
closes that build; the print of Build 5 had 13 items, and the item `export-commit` is new). The pass reads
`manuscript.md`, which is the text at the handover of the review packet:

| Item | What has to hold | Found | State |
|---|---|---|---|
| numbers | every number of the manuscript and of the supplement stands in a row of figures-for-paper.md that its sentence cites | manuscript: 0 not in a cited row, 219 rows cited · supplement: 0, 138 rows cited | **holds** |
| export-commit | the commit that the manuscript names as the code of the export is the one the manifest of the release records (MTH-33) | named: 58b2f59 · MTH-33: 58b2f59 · yes | **holds** |
| title | title: at most 110 characters, no colon, no parenthesis, none of the words the journal bars (novel, first, AI-ready, open), not the dataset's name, not "settling curves" | "A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status transitions" · 97 characters · no colon, no parenthesis · none of those words | **holds** |
| abstract | abstract: at most 170 words, no address of a download, no marker left in it | 162 words · no address · 0 markers | **holds** |
| methods | Methods under 3,000 words (owner, 2026-12-24) | 2,993 words | **holds** |
| phrases-manuscript | manuscript: none of the words and phrases the handoff keeps out of the paper (hand-curated; human-curated; 1.82M / 1.82 million; 241,501; settling curve; novel; robust; straightforward; genuinely; honestly; AI-ready; independent; ER-Community; a source of its own without "dated"; first person plural) | hand-curated 0 · human-curated 0 · 1.82M / 1.82 million 0 · 241,501 0 · settling curve 0 · novel 0 · robust 0 · straightforward 0 · genuinely 0 · honestly 0 · AI-ready 0 · independent 0 · ER-Community 0 · a source of its own without "dated" 0 · first person plural 0 | **holds** |
| phrases-supplement | supplement: none of the words and phrases the handoff keeps out of the paper (hand-curated; human-curated; 1.82M / 1.82 million; 241,501; settling curve; novel; robust; straightforward; genuinely; honestly; AI-ready; independent; ER-Community; a source of its own without "dated"; first person plural) | hand-curated 0 · human-curated 0 · 1.82M / 1.82 million 0 · 241,501 0 · settling curve 0 · novel 0 · robust 0 · straightforward 0 · genuinely 0 · honestly 0 · AI-ready 0 · independent 0 · ER-Community 0 · a source of its own without "dated" 0 · first person plural 0 — in tables, as data: settling curve 1 (line 54) | **holds** |
| first | "first" never as a claim of priority; as an ordinal it stays (the author decides any such sentence) | manuscript 28 occurrences, supplement 28; in a phrase of priority (first dataset, first corpus, first to …): 0. manuscript-check.ts prints every occurrence for a reader's eye | **holds** |
| rules | every block carries a status marker; T2 is never named without T1 in a block; no other error of manuscript-check.ts | manuscript: 0 errors · supplement: 0 errors | **holds** |
| sections | sections in the journal's order; Author contributions, Competing interests and Acknowledgements are not in the file (they are entered on the submission form) | Abstract · Background & Summary · Methods · Data Records · Data Overview · Technical Validation · Usage Notes · Data Availability · Code Availability · References · Funding · AI Declaration · Figure legends | **holds** |
| figures | at most 8 figures and 10 tables; each legend at most 350 words | 4 figures (legends of 219, 342, 141, 209 words) · 5 tables | **holds** |
| citations | every citation key of the manuscript has an entry in references.bib, and every entry is cited | 47 keys cited · 47 entries · without an entry: none · not cited: none | **holds** |
| references | every reference was fetched and confirmed (references-check.csv); none is marked [UNVERIFIED] | 39 of 47 confirmed · not confirmed: src_worldbank, src_romania_legislatie, src_planalto, src_pravo_gov_ru, src_officialgazette_ph, src_europeana, src_federal_register, src_constitution_annotated | **open** |
| draft | every DRAFT marker replaced by the author's OK | manuscript: 100 DRAFT, 0 OK, 1 STUB (the note under References, which the renderer replaces with the list) · supplement: 65 DRAFT, 0 OK | **open** |
| robert-writes | no [ROBERT WRITES] marker left | manuscript 12 (lines 30, 56, 59, 98, 373, 425, 516, 531, 531, 539, 539, 548) · supplement 0 | **open** |
| pending | no [PENDING] marker left (the version DOI, the annotation results, the choice of examples for Figure 2, the tag) | manuscript 11 (lines 227, 245, 291, 309, 309, 309, 373, 511, 516, 521, 556) · supplement 0 | **open** |
| rendered | manuscript.docx, manuscript.pdf and Supplement.pdf are what their sources give now (rendered.json) | manuscript.docx: in step with its sources · manuscript.pdf: in step with its sources · Supplement.pdf: in step with its sources | **holds** |
| package | the copies in docs/paper/submission/ are the rendered files and the figure files as they stand | every copy is its source, and the list in the README is current | **holds** |

**14 hold · 4 open · 0 fail**

### What the handoff's list asks for, item by item

| The handoff asks | Found |
|---|---|
| every number in the manuscript matches `figures-for-paper.md` | 0 numbers outside a cited row, in the manuscript and in the supplement (`numbers`) |
| every citation resolves | 47 keys, 47 entries, none missing and none unused (`citations`); 39 of the 47 references confirmed by a fetch, 8 marked for Robert (`references`) |
| every `DRAFT` marker is gone | **not yet**: 100 in the manuscript, 65 in the supplement (`draft`) |
| title of at most 110 characters, no colon | 97 characters, no colon (`title`) |
| abstract of at most 170 words | 162 (`abstract`) |
| no "hand-curated", "human-curated", "first", "1.82M transitions", "241,501 curves", "settling curves" in the title | none of them in the title (`title`) |
| the same phrases anywhere in the text | none in the running text of the manuscript or the supplement (`phrases-manuscript`, `phrases-supplement`). "settling curve" stands twice in the supplement as data: the registry's name of the importer `law-settler` in Supplementary Table 1, and the name of a script in a code span |

A plain `grep -c -i` over the two Markdown files, comments and code included, gives the same: 0 lines for
hand-curated, human-curated, "1.82 M", "1.82 million", "241,501", novel, AI-ready, "independen", ER-Community,
robust, straightforward, genuine and honest in both files; "settling curve" on 0 lines of the manuscript and on
the 2 lines of the supplement named above.

### Every "first" in the manuscript

The checker lists each occurrence so that a reader can see that none is a claim of priority. All 28 are ordinals
(the first history row, the first statement, the first two days).

```
"first": 28 occurrence(s)
  line 47 (Background & Summary): … ole importer, and the claim's first history row records it; a first ro …
  line 47 (Background & Summary): … rst history row records it; a first row is the status assigned at inge …
  line 115 (Methods / The status vocabulary and the status assigned at ingest): … he other eleven set their own first rows. The same script writes the …
  line 115 (Methods / The status vocabulary and the status assigned at ingest): … ame script writes the claim's first history row, with that status, on …
  line 118 (Methods / The status vocabulary and the status assigned at ingest): … The first history row records the status ass …
  line 118 (Methods / The status vocabulary and the status assigned at ingest): … one. 1,513,994 claims have a first row, and for 1,273,011 it is the o …
  line 121 (Methods / The status vocabulary and the status assigned at ingest): … Two later scripts changed the first rows of whole importers (Supplemen …
  line 121 (Methods / The status vocabulary and the status assigned at ingest): … to SETTLED on the date of its first row (205,182 rows, ). Such a ro …
  line 144 (Methods / Status history and the trajectory layer): … entary Note 3). Besides the first rows and the same-day relabels des …
  line 150 (Methods / Status history and the trajectory layer): … nds of row are set aside. The first has a placeholder date, left where …
  line 175 (Methods / Per-claim enrichment of bulk claims by a language model): … f them through scripts of the first two days. …
  line 199 (Methods / Quality gates, review and corrections): … ast two patent numbers of its first run pointed to unrelated patents. …
  line 253 (Data Records): … row records; is empty on a first row | | , | | The date of the …
  line 288 (Data Records): … with a value in . A claim's first row ( ) is the status assigned at …
  line 291 (Data Records): … It has two history rows: its first row, RECORDED on 9 September 1998, …
  line 342 (Technical Validation / Consistency of labels, history and dates): … them count towards T1. The first row of a claim carries the status …
  line 342 (Technical Validation / Consistency of labels, history and dates): … n all but 19,085 of 1,508,206 first rows: 18,722 are the retraction no …
  line 342 (Technical Validation / Consistency of labels, history and dates): … tices and repealed acts whose first row a later script put in front, 2 …
  line 347 (Technical Validation / Do the source links resolve?): … history rows after a claim's first (sample B). They were drawn from t …
  line 370 (Technical Validation / The label check by one annotator): … n a nested order, so that the first n items are a stratified sample fo …
  line 370 (Technical Validation / The label check by one annotator): … argin for each size: with the first 400 items labelled, the half-width …
  line 378 (Technical Validation / The enrichment rows drafted without web access): … four tests in order, and the first that fails decides: the address re …
  line 410 (Technical Validation / Limits of the release): … ule: for 1,273,011 claims the first row is the only row, and 176,276 c …
  line 468 (Usage Notes): … The first statement returns 1,690,270 claims …
  line 539 (AI Declaration): … eb for the 189 scripts of the first two days, and with web search and …
  line 553 (Figure legends): … or the T1 claims. In , the first row of a claim is the status assig …
  line 556 (Figure legends): … the row as a change ( ). The first row of a claim is the status assig …
  line 556 (Figure legends): … ts. The AI assistant read the first six of the 13, in a fixed pseudo-r …
```

### Every "first" in the supplement

All 28 are ordinals or orders ("largest first", "most cited first"); one is in a prompt's wording ("the first
published clinical evidence").

```
"first": 28 occurrence(s)
  line 44 (Supplementary Note 1. Sources, and the form of the claim text): … itten by a bulk importer. The first is the 5,697 LLM-drafted, source-l …
  line 47 (Supplementary Note 1. Sources, and the form of the claim text): … rters of the release, largest first. "Text of a claim" is the form a …
  line 256 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … ame script writes the claim's first history row, with that status, on …
  line 256 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … writers, which set their own first rows. …
  line 259 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … The first history row records the status ass …
  line 259 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … one. 1,513,994 claims have a first row, and for 1,273,011 of them it …
  line 265 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … For nine importers the first of those scripts also added a row …
  line 265 (Supplementary Note 2. The status vocabulary and the status assigned at ingest): … ETTLED on the date of its own first row; six of the nine have claims i …
  line 273 (Supplementary Note 3. The kinds of history row, and the event scripts): … om-status (empty on a claim's first row), a to-status, a date with a p …
  line 276 (Supplementary Note 3. The kinds of history row, and the event scripts): … to one of five kinds ( ). The first row of a claim (1,513,994 rows) an …
  line 276 (Supplementary Note 3. The kinds of history row, and the event scripts): … nt of the act) is the claim's first row and the later (retraction, rep …
  line 279 (Supplementary Note 3. The kinds of history row, and the event scripts): … e from two procedures. In the first, a script reads a dated upstream r …
  line 287 (Supplementary Note 4. The loops that drafted the curated trajectories): … te and ran the entry, and the first then reviewed what had been commit …
  line 287 (Supplementary Note 4. The loops that drafted the curated trajectories): … he two history loops used the first model for every step. …
  line 301 (Supplementary Note 5. The per-claim enrichment loop): … drug the prompt asked for the first published clinical evidence, adopt …
  line 304 (Supplementary Note 5. The per-claim enrichment loop): … ecorded citations, most cited first. …
  line 307 (Supplementary Note 5. The per-claim enrichment loop): … f them through scripts of the first two days. Outside the curated se …
  line 312 (Supplementary Note 6. The source search for curated transitions): … or was missing. It asked first and only where the first answer …
  line 312 (Supplementary Note 6. The source search for curated transitions): … first and only where the first answer could not be used: no sourc …
  line 340 (Supplementary Note 8. Quality gates, corrections and the retired importer): … ast two patent numbers of its first run were found to point to unrelat …
  line 359 (Supplementary Note 10. The check of the enrichment rows drafted without web access): … sts in a fixed order, and the first that fails decides the outcome. Fi …
  line 359 (Supplementary Note 10. The check of the enrichment rows drafted without web access): … at fails decides the outcome. First, the address resolves: a request f …
  line 399 (Supplementary Note 11. The lists held in scripts, compared with their pages): … ive, 325 claims in all. The first of the five was withdrawn from the …
  line 399 (Supplementary Note 11. The lists held in scripts, compared with their pages): … The two scripts that hold the first four lists were committed with a c …
  line 408 (Supplementary Note 11. The lists held in scripts, compared with their pages): … In the first part each claim was compared with …
  line 422 (Supplementary Note 11. The lists held in scripts, compared with their pages): … **Supplementary Table 4.** First part: each claim against the page …
  line 422 (Supplementary Note 11. The lists held in scripts, compared with their pages): … me among its particulars. The first row is the importer that was withd …
  line 449 (Supplementary Note 11. The lists held in scripts, compared with their pages): … , each with the result of the first part in the column and, particul …
```
