# Questions a reviewer could ask

<!--
  DRAFT: agent. For Robert's reading before he submits; not a file for the journal.
  The ten hardest questions I can find against the paper as it stands at the end of Build 5, each with the
  paper's answer, where the answer stands, and what is still open. An answer here is what the paper says, not
  an argument for it: where the paper has no answer, "What is open" says so.
  Held to the manuscript's rules by a test (tests/unit/paper-submission.test.ts): every number stands in a row
  of figures-for-paper.md that its sentence cites, T2 is never named without T1, and the words the handoff keeps
  out of the paper are kept out of this file. That is why it prints no date and no number of a pull request.
-->

## The ten questions

### 1. The title promises 1.7 million claims with dated transitions. How many claims have one?

<!-- DRAFT: agent -->
**The paper's answer.** 34,434 claims (2.04 %) have a documented change of status (T2), and for 15,723 of them (0.93 %) the row of a change names a dated source of its own (T1). <!-- fig: TRJ-1, TRJ-2 --> For 1,273,011 claims (75.3 %) the first history row, which is the status assigned at ingest, is the only row, and 176,276 claims have no history row. <!-- fig: REC-7, REC-6 --> The 205,182 same-day relabels are not counted as changes. <!-- fig: HIS-3 --> Within T2, 18,711 claims are retraction notices and repealed acts whose change rests on the claim's own source link. A retraction can also be counted on two claims, the notice and the retracted work: T2 less the 6,403 notices of works that are themselves in T1 is 28,031. <!-- fig: TRJ-3, TRJ-23 -->

<!-- DRAFT: agent -->
**Where it stands.** The abstract, in the sentence on the second layer; Background & Summary; Methods, "Status history and the trajectory layer"; Data Overview; Figure 1; Usage Notes ("Quote T2 together with T1"); Technical Validation, "Limits of the release".

<!-- DRAFT: agent -->
**What is open.** The title is the wording Robert approved, and the outline records that it can be read as a promise for every claim (`outline.md`, the open points). A reviewer may ask for a title that names the layer. No change is proposed here.

### 2. In what sense is a row a claim? For most rows the text is a title.

<!-- DRAFT: agent -->
**The paper's answer.** Methods defines a claim operationally: one row of the `claims` file, which stands for one upstream record. It then says what the text is. An importer builds a sentence or a labelled statement for 35.4 % of the claims; the text is the record's title alone for 41.9 % and the title with other fields of the record for 22.4 %. <!-- fig: MTH-27 --> Until 25 December 2026 the text of 218,771 claims of the two OpenAlex importers was the opening of the work's abstract; a correction of that day put the stored title in its place, and Methods says so in one sentence. <!-- fig: MTH-29 --> The `pipelines` file gives the form for each importer (`textForm`). The importers were sorted by form by the AI assistant, from two sampled claims of each and the line of code that builds the text. The paper says so and gives the one count from the data that bears on the sorting: among the importers sorted as building a sentence, 103,434 claims store a title of their record, and for none of them is the text that title alone. <!-- fig: MTH-31 -->

<!-- DRAFT: agent -->
**Where it stands.** Methods, "From record to claim", with one example of each form; Table 1, which gives the form by domain; Table 4 (`text`, `textForm`); Supplementary Note 1 and Supplementary Table 1, which gives the form for every importer; Technical Validation, "Limits of the release"; the last point of Usage Notes.

<!-- DRAFT: agent -->
**What is open.** The sentence that says in what sense a title is a claim is Robert's: a marker in Methods asks for it, with a suggestion beside it. He has not yet looked at the table of forms (`docs/paper/claim-text-forms.csv`). The word "claims" in the title is his approved wording.

### 3. What does a status label mean, and who assigned it?

<!-- DRAFT: agent -->
**The paper's answer.** A label states the standing of a record in the community that keeps it. It is not a judgement that the text is true, and the first point of Usage Notes says so. For most claims the label is the status assigned at ingest by a fixed rule of the importer: 162 importers of the release have such a rule, which gives SETTLED for 109 of them, RECORDED for 50 and REVERSED for 3. <!-- fig: MTH-4 --> Two labels cover nearly all claims, RECORDED with 55.83 % and SETTLED with 41.58 %. <!-- fig: REC-AXIS-RECORDED, REC-AXIS-SETTLED --> Outside the curated set, 174 of the 178 CONTESTED claims are claims whose later rows a language model drafted. <!-- fig: TRJ-16 -->

<!-- DRAFT: agent -->
**Where it stands.** Methods, "The status vocabulary and the status assigned at ingest", and Table 2; Supplementary Note 2, which also says where the site's glossary differs from the importers' rules (the glossary gives an enacted law as an example of RECORDED, and the importers label it SETTLED); Data Overview and Figure 3; Usage Notes.

<!-- DRAFT: agent -->
**What is open.** Whether the labels hold is what the label check measures, and it has no result yet (the next question). A reviewer may ask why an enacted law starts as SETTLED and a published paper as RECORDED. The paper states each rule and where it is coded and gives no argument for it; a sentence of that kind would be Robert's.

### 4. The labels are checked by one annotator, who is the author. Where are the results, and what are they worth?

<!-- DRAFT: agent -->
**The paper's answer.** It states the design as it is and claims no more for it. The sample is stratified: 850 claims, 500 of the bulk importers and 350 curated trajectories, in 56 strata. <!-- fig: ANN-1, ANN-3 --> There is one annotator, the author, and one pass; the annotator sees neither the dataset's label nor the importer nor the stratum. The items stand in a nested order, so that the first n are a stratified sample for every n. The size at which the annotator stops is chosen from the margins that the design allows, before any scoring; the labels are fixed and committed before the scoring script runs, and the script scores once. With all 850 items labelled, the half-width of a 95 % interval for a share of 50 % is 5.8 percentage points for the bulk records and 8.6 for the curated trajectories. <!-- fig: ANN-5 --> The paper reports no measure of agreement between annotators, because there is one annotator.

<!-- DRAFT: agent -->
**Where it stands.** Technical Validation, "The label check by one annotator"; Table 5, whose two rows on the label check are placeholders; `docs/paper/annotation/` (the guidelines, the sample, the manifest of the design).

<!-- DRAFT: agent -->
**What is open.** Everything that is a result. No item was labelled when this was written, and the manuscript carries a pending marker wherever a value belongs. The sentence on the limitation of a check by one annotator who is the author is Robert's. A reviewer may ask for a second annotator: the analysis for two annotators with adjudication is kept ready (`scripts/paper/kappa.ts`), and because of the nested order a second annotator can label the same items from the top down to any size.

### 5. Language models drafted the curated trajectories. Who checked them?

<!-- DRAFT: agent -->
**The paper's answer.** No person did, except where the files say so, and the paper never calls the set reviewed. The 5,697 curated trajectories were written by language models in unattended loops: the model chose the events, wrote the texts, drafted the histories and checked the sources itself. `reviewedBy` names a person on 21 of them. <!-- fig: TRJ-5, TRJ-8 --> 490 were written before the instruction to fetch and confirm a source entered the loop's prompt. <!-- fig: MTH-20 --> On 2,612 of their 5,645 counted changes the source on the row is a Wikipedia article, and for 2,385 of the trajectories no counted change names a source outside Wikipedia. <!-- fig: TRJ-17, TRJ-19 --> On 165 the current label differs from the latest row of the claim's own history. <!-- fig: REC-18 --> One count bears on whether the page that a row names gives the row's date: among the 119 trajectories whose pages were asked for in the draw of Figure 2, a test in code found the date, written to the day, for 102 of the 193 rows whose page could be read. <!-- fig: FIG-2, FIG-2A -->

<!-- DRAFT: agent -->
**Where it stands.** Methods, "LLM-drafted, source-linked curated trajectories"; Supplementary Note 4; Technical Validation, "What the review flags show", the last paragraph of "Do the source links resolve?" and "Limits of the release"; Usage Notes; the AI Declaration; the column `curatedTrajectory`.

<!-- DRAFT: agent -->
**What is open.** The rows of the curated trajectories were not compared with their sources row by row. The label check holds 350 of them and reports them apart, and it has no result yet. <!-- fig: ANN-1 --> The three examples of Figure 2 wait for Robert's pick from six candidates, each row with a quoted passage that gives its date. A reviewer may ask that the curated set be released apart from the bulk records, or left out; the column lets a reader do either.

### 6. T1 asks for "a dated source of its own". What does that guarantee?

<!-- DRAFT: agent -->
**The paper's answer.** Only what is on the row. The row carries the date of the change and names a document. The phrase says nothing about the kind of document, how it was found, or whether the document bears out the date, and Methods says this where it defines T1. The counted changes with a source of their own have three origins: 10,279 come from an upstream record that an importer read, 434 from an enrichment script drafted by a language model, and 5,645 from a curated trajectory. <!-- fig: TRJ-17 --> One set of model-drafted rows was compared with its sources row by row: the 289 rows of the 189 enrichment scripts that were drafted without web access. 128 were supported and 161 (55.7 %) were not. The release marks the 161, keeps them in the file and does not count them, so that T1 is 15,723 claims where it would be 15,777, and T2 is 34,434 where it would be 34,488. <!-- fig: CHK-1, CHK-3, CHK-5, CHK-7 --> An AI assistant read the pages and wrote the verdicts, a program confirmed that each quoted passage stands in the text that was fetched, and no person repeated the judgements.

<!-- DRAFT: agent -->
**Where it stands.** Methods, "Status history and the trajectory layer" and "Per-claim enrichment of bulk claims by a language model"; Technical Validation, "The enrichment rows drafted without web access" and "Limits of the release"; Supplementary Note 10; the columns `sourceCheck` and `unverifiedEnrichment`.

<!-- DRAFT: agent -->
**What is open.** The same comparison was not made for the rows of the enrichment scripts that were drafted with web access (2 and 411 scripts), nor for the curated trajectories. <!-- fig: MTH-25 --> The sources that the source search of a language model proposed were accepted by a rule in code, 1,148 of them, and by no person. <!-- fig: LLM-4 --> With 55.7 % of the rows unsupported in the one set that was checked, a reviewer may ask for the same check on the rest. <!-- fig: CHK-5 --> The method and its code exist (`scripts/paper/enrichment-check.ts`). Running it on the other rows is Robert's decision, and rows that fail would mean another export.

### 7. Two thirds of the sampled links resolve. Is a third of the sources dead?

<!-- DRAFT: agent -->
**The paper's answer.** No, and the paper keeps four outcomes apart. Of 1,000 sampled sources of claims, 676 (67.6 %) resolved, 260 (26.0 %) refused the automated client, 52 (5.2 %) could not be reached and 12 (1.2 %) were gone. <!-- fig: URL-A0, URL-A1, URL-A2, URL-A4, URL-A3 --> A refusal says that the server would not serve this client, not that the document is gone. The paper also says what a resolved answer does not show. The check reads the title of a page and nothing more. 18 answers with a status of success were a site's page for blocked clients and are counted as refusals; 38 resolved answers stopped at one publisher's redirect page; and 68 of the 997 sources that are in both runs had another outcome a day earlier, under another kind of request. <!-- fig: URL-A-BLK, URL-A-TTL, URL-A-CMP --> The resolved shares are therefore called upper limits that hold for this client and this kind of request. Of 300 sampled sources that later history rows name, 202 (67.3 %) resolved and 65 (21.7 %) refused the client. <!-- fig: URL-B0, URL-B1, URL-B2 --> 46,030 claims (2.72 %) have no source at all. <!-- fig: SRC-7 -->

<!-- DRAFT: agent -->
**Where it stands.** Technical Validation, "Do the source links resolve?" and "Limits of the release"; Table 5; `docs/paper/url-liveness/`, which holds the stored answers of every run, the summaries and the comparison of the two runs.

<!-- DRAFT: agent -->
**What is open.** Two points of the sorting rule wait for Robert's word. The answers of PubMed that come with a status of success and are its page asking for cookies are sorted as refusals, by an entry of the rule that was added after the answers had been seen. And 27 of the 28 unreachable answers of the second sample are server errors that came with a publisher's page and may be refusals. <!-- fig: URL-B4, URL-B-UNR --> No link was opened in a browser or by hand. The label check asks, for each sampled claim, whether the listed source supports it and whether it could be opened; that is the closest the paper comes to a check of the sources by a person, and it has no result yet.

### 8. The release is under CC BY 4.0. Do the upstream terms allow that?

<!-- DRAFT: agent -->
**The paper's answer.** The terms of the upstream sources were looked up and recorded in a table, with the page each statement came from and a note on how it was read. 12 importers with 66,949 claims are left out of the release on licence grounds. <!-- fig: ACC-4, ACC-5 --> Every released claim carries the status of its upstream terms: open for 1,198,213 claims of 65 importers, share-alike for 19,896 claims of 2, non-commercial for 16,363 claims of 15, unclear for 303,280 claims of 17, and not checked for 152,518 claims of 74. <!-- fig: REC-13 --> The paper says that share-alike and non-commercial terms apply to those rows beside the licence of the release, and that the rows marked unclear or not checked are unresolved.

<!-- DRAFT: agent -->
**Where it stands.** Methods, "Licence review and exclusions"; Supplementary Note 9; Data Availability; Usage Notes; the column `upstreamLicenceStatus`; `docs/paper/upstream-licences.csv` and `docs/paper/licence-review.md`.

<!-- DRAFT: agent -->
**What is open.** Three things, and the paper answers none of them in full.

<!-- DRAFT: agent -->
- **The unresolved rows.** The journal accepts share-alike and non-commercial terms only where they are inherited from the input data, and says that a release under an open licence is not possible where input data carry a no-derivatives clause. The licence table records no such clause on the data of a released importer, and it cannot speak for the importers marked unclear or not checked. Five importers above 10,000 claims are on Robert's list to resolve, the largest of them the roll-call votes of Voteview. <!-- fig: MTH-1 -->
- **Entries whose note holds a caveat.** The entry of the World Bank says that restrictions on single indicators remain to be checked, and nothing records that they were. The entry of the Nobel Prize data records a public-domain dedication (Creative Commons Zero) with the conditions "do not alter data, no endorsement", which a reviewer may read as a bar on derivatives. Robert set both importers to unclear on 25 December 2026, and the two checks are his (`before-submission.md`). Among the entries still marked open: for three importers of European and Luxembourg legislation the page of the terms could not be fetched, and its text was read through a search summary. For the importers of US federal sources the status rests on the statute, and the agency's own terms were not checked. For the six importers that read CourtListener, the note says that the site's own text is under a no-derivatives licence and the bulk data in the public domain. Supplementary Note 9 and one of the limits now say that such notes exist; the paper does not list them.
- **Abstract text (found while this file was written; changed by a correction on 25 December 2026).** Until that day the text of 218,771 claims of the two OpenAlex importers was the opening of the work's abstract. <!-- fig: MTH-29 --> OpenAlex's own documentation of the work record says that it "does not ship plaintext abstracts for legal reasons" and gives an abstract only as an index of word positions (https://help.openalex.org/data/works/attributes/). The journal's data policy has a sentence that bears on it: text taken from primary works "cannot typically be re-shared without permission unless the primary work is under a permissive licence". Robert replaced the text of these claims in the database with the title that each claim's metadata stored, and the release was exported again after that. No former text is in the release; the correction record keeps its length and not the text. The licence table marks both importers open, on OpenAlex's statement that its data are dedicated to the public domain (Creative Commons Zero), and a title is a field of that record. What a reviewer may still ask: the titles are as OpenAlex gave them, 7,073 with markup tags and 1,181 with a character entity; <!-- fig: MTH-34 --> the text of these claims changed on the day of the export; and copies of the former texts exist outside the release, in the older export folders on Robert's machine and in backups of the database made before the correction.

### 9. Do the bulk claims state their records correctly? Some lists were written from a model's recall.

<!-- DRAFT: agent -->
**The paper's answer.** For nearly all claims, code computes the text, the date and the label from the upstream record, and no script of a bulk importer in the repository calls a language model. The paper names the exceptions. The script of one importer, with 9,984 claims, is not in the repository. <!-- fig: MTH-30 --> An earlier importer of patents was written from a model's recall, with metadata that was fabricated in part; its 182 claims were retired and are not in the release. <!-- fig: ACC-7 --> Five small importers hold their records as a list in the script. Their 325 claims were compared with the pages they cite: 206 have no page to compare with, and of the 119 that were compared, a particular differs from the page for 13. <!-- fig: LST-1, LST-3, LST-4 --> On this result the importer of nuclear tests was withdrawn with its 202 claims, and the 123 claims of the other four lists are released with the result of the comparison in a column. <!-- fig: ACC-11, LST-16 -->

<!-- DRAFT: agent -->
**Where it stands.** Methods, "From record to claim" and "Quality gates, review and corrections"; Technical Validation, "The lists held in scripts"; Supplementary Notes 8 and 11; the AI Declaration; the columns `listCheck` and `listCheckOtherPage`; the manifest of the release, which carries the result for each of the withdrawn claims.

<!-- DRAFT: agent -->
**What is open.** No check compares the claims of the other bulk importers with their records, beyond the label check's question whether the listed source supports the claim, which has no result yet. The code of the importers was written with a coding assistant: 1,424 of the 2,442 commits up to the commit of the export code carry the co-author trailer of a Claude model, and the statement that this code was reviewed is Robert's to make. <!-- fig: LLM-13 --> `LATER.md` lists claim texts, seen while the importers were sampled, that do not state their record; they were not counted.

### 10. More than one claim in four carries a correction record, and texts and labels were changed within two days of the export. How stable is the dataset?

<!-- DRAFT: agent -->
**The paper's answer.** It counts the corrections and says what they are. 466,077 claims (27.57 %) carry a correction record. <!-- fig: COR-1 --> For 85,588 of them the only record is the restored text of a vote description. 380,489 (22.511 %) carry a correction of another kind: 218,771 the title that took the place of an abstract's opening on the day of the snapshot, and nearly all the others the label that 161,116 undated claims took from their importer's rule on the day before. <!-- fig: COR-3, COR-4, COR-2 --> A correction changes the claim and leaves a record on it (before, after, batch, date). It never writes a history row, so a correction cannot be taken for a change of status. The release is a frozen snapshot under a version DOI, and the paper says that the live database may differ from it.

<!-- DRAFT: agent -->
**Where it stands.** Methods, "Quality gates, review and corrections" and "Export and freeze"; Supplementary Note 8; Technical Validation, "Corrections as a record of error" and "Consistency of labels, history and dates"; Data Availability.

<!-- DRAFT: agent -->
**What is open.** Three inconsistencies are released as they are and stated: on 87 claims the label is the status that a marked row gave, on 165 curated trajectories the label differs from the latest history row, and 17 claims carry no label. <!-- fig: CHK-16, REC-18, REC-AXIS-none --> Whether later versions are planned is Robert's sentence in Data Availability. The entry of the public corrections page on the withdrawn claims waits in an open pull request, and the site has to be deployed before the Zenodo version is published, because the README of the release points to that page.

## Further questions

<!-- DRAFT: agent -->
Shorter, and each with where the paper stands.

<!-- DRAFT: agent -->
- **Personal data.** The release carries names from public records, among them persons on a sanctions list. Email addresses were replaced in 1 claim text and 8 metadata values. <!-- fig: RED-1 --> Methods has a sub-section "Personal data" and the paper has no ethics statement; whether more is needed is Robert's call.
- **Can a reader get the exact input data?** The journal asks that inputs be described so that a reader can source the exact data, and not by a homepage alone. Each claim keeps the identifier of its record and, where the source gives one, a link to the record's own page; the importers wrote their claims between 4 May and 19 November 2026; <!-- fig: MTH-2 --> Supplementary Table 1 names the provider and the script of every importer that has one. The endpoints and the queries are in the scripts, not in the paper, and the reference list cites many sources by the address of the service. A reviewer may ask for more.
- **Can the dataset be rebuilt?** The export, the validator, the census and the figure scripts are in the repository, and the manifest names the commit of the export code. The database is not public, one importer has no script in the repository, and the upstream sources change. The tag of the code is set at submission.
- **Why is there a supplement, when the journal discourages one?** It is a document of the Zenodo record, by Robert's decision, and the manuscript cites it through the dataset's reference. Methods was shortened by his decision; the detail was moved, not cut.
- **How much of the relation data is machine-derived?** 76.7 % of the relation rows are context links, made by name or text matches and time windows, and they are a file of their own. <!-- fig: REL-3 -->
- **How concentrated is the corpus?** The five largest importers hold 52.9 % of the claims. <!-- fig: COV-8 -->
- **Dates.** 176,260 claims carry no date, 6,640 history rows carry a placeholder date and are set aside before changes are counted, and 154 curated trajectories about events before the common era store the year as a year of the common era. <!-- fig: COV-2, HIS-7, COV-9 -->
- **Is the code archived?** It is cited by a tag on GitHub, which is not an archive. Archiving the tagged code with a DOI is an open point for Robert.
- **Can a referee reach the data in the first round?** The journal asks that the data can be downloaded without registration during review. The plan publishes the Zenodo version before the submission, which gives that.

## Reviewer expertise areas

<!-- DRAFT: agent -->
No person is named. The covering letter lists the same areas in one sentence.

<!-- DRAFT: agent -->
- **Curation and provenance of research data.** The paper is a description of files, their provenance and their checks.
- **Retraction data and bibliometrics.** Most of the trajectory layer is retractions read from the records of Crossref and OpenAlex.
- **Legal and legislative informatics.** Legislation is the largest domain; repeals and overrulings are the changes a legal reader will test.
- **Datasets for claim verification and for temporal knowledge.** These are the related resources of Background & Summary.
- **Evaluation of text drafted by language models, and annotation methodology.** The model-drafted rows, the two checks against sources, and a label check by one annotator.
- **Web archiving and link rot.** The link check and what a resolved answer shows.
