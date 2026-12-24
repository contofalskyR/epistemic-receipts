# A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status transitions <!-- fig: ACC-9, JNL-1 -->

<!--
  Data Descriptor for Scientific Data. State after Build 3: every section is drafted. What does not exist yet is
  marked [PENDING]: the annotation results, the re-export of Build 4 with its recount, the figures, the version
  DOI and the tag. Supplementary Information is docs/paper/supplement.md (Supplementary Notes 1 to 11 and
  Supplementary Tables 1 to 5).

  How to read the markers:
    DRAFT: agent        a proposal. Replace the marker with OK: RC when the block is yours.
    fig: ID             the row(s) of docs/paper/figures-for-paper.md that carry the numbers before the comment.
    [ROBERT WRITES: …]  a sentence that is a judgement or a fact only you hold. A suggestion, where there is
                        one, sits in a comment beside it.
    [PENDING: …]        a value that does not exist yet.
    [@key]              a citation key of docs/paper/references.bib. Every entry was fetched and compared with
                        its record (npx tsx scripts/paper/references-check.ts check → references-check.csv); the
                        entries that could not be confirmed are named under References.
  Check the file with: npx tsx scripts/paper/manuscript-check.ts
  Author contributions, Competing interests and Acknowledgements are entered in the journal's submission form
  and are not part of this file; their templates are in docs/paper/statements.md.
  Table and figure numbers follow the order of first citation and are fixed in Build 4:
  Fig. 1 F-structure, Fig. 2 F-examples, Fig. 3 F-axis, Fig. 4 F-coverage; Table 1 T-domains, Table 2 T-status,
  Table 3 T-files, Table 4 T-columns, Table 5 T-validation.
-->

<!-- DRAFT: agent -->
Robert Contofalsky^1^

<!-- DRAFT: agent -->
^1^ Department of Psychology, Rutgers University, New Brunswick, NJ, USA. ORCID 0009-0005-4907-4144. Corresponding author: [ROBERT WRITES: the address for correspondence]

## Abstract

<!-- DRAFT: agent -->
Public registers record what an institution decided; a later repeal, overruling, withdrawal or retraction is often a separate record. Epistemic Receipts is a corpus of 1,690,472 claims from 174 importers in ten domains. <!-- fig: ACC-8, REC-1, REC-4 --> Each claim stands for one public record, links to its source (97.25 % of claims) and carries a status label from a seven-value vocabulary, assigned by rule at import. <!-- fig: SRC-4 --> A second layer holds dated changes: 34,488 claims have a documented change of status (T2), and for 15,777 of them the change names a dated source of its own (T1). <!-- fig: TRJ-1, TRJ-2 --> For nearly all claims, code computes text, date and label from the upstream record; 5,697 claims are LLM-drafted, source-linked curated trajectories, and language models drafted changes for some others. <!-- fig: TRJ-5 --> Validation covers file structure, link coverage and liveness, checks of model-drafted and list-held rows against their sources, a label check of a stratified sample by one annotator, and the corrections record. The data are Parquet and CSV files under CC BY 4.0. <!-- note for the author: no item of the label check was labelled when this was drafted (ANN-6); the clause about it stands only once the annotation is done. -->


## Background & Summary

<!-- DRAFT: agent -->
A public register records what an institution decided: that an act was passed, an opinion issued, a drug approved, a paper published. What became of the record later is often a separate record, with its own date and its own document. The sources read for this dataset show the pattern. A retraction reaches the dataset as a notice of its own in the metadata of Crossref [@src_crossref_retractions], joined to the retracted work by a DOI. In the United States, the withdrawal of approval of a drug application is a notice in the Federal Register [@src_federal_register], the removal of a person from the sanctions list is an entry among the recent actions of the Office of Foreign Assets Control [@src_ofac_recent_actions], and a Supreme Court decision that a later decision overruled is an entry in a table of the Constitution Annotated [@src_constitution_annotated].

<!-- DRAFT: agent -->
Epistemic Receipts brings records of both kinds into one schema. The release described here holds 1,690,472 claims from 174 importers in ten domains: legislation, archives, the scholarly literature, medicine, legislative votes, international governance, the natural sciences, courts, economics and a curated set. <!-- fig: ACC-8, REC-1, REC-4 --> A claim is one row that stands for one upstream record. It has a text, a date, a link to the record's source and a status label from a vocabulary of seven values. The release has 1,625,590 source documents, and 97.25 % of the claims are linked to at least one. <!-- fig: SRC-1, SRC-4 --> Figure 1 shows the files and how they join. [PENDING: Figure 1, drawn from a committed specification in Build 4]

<!-- DRAFT: agent -->
The release has two layers, which this paper describes and validates separately. The record layer is every claim with its source link and the status it was assigned when it was imported. For a claim of a bulk importer that status is the output of a rule for the whole importer, and the claim's first history row records it; a first row is the status assigned at ingest and is never a transition. The trajectory layer is the claims whose history holds a dated change of status after that. It is small beside the record layer and is always reported as a pair of counts: 34,488 claims have a documented change (T2), and for 15,777 of them the row of the change names a dated source of its own (T1). <!-- fig: TRJ-1, TRJ-2 -->

<!-- DRAFT: agent -->
A recorded change has one of three origins, and the release marks which on every claim: an upstream record that an importer read, such as a retraction notice; a per-claim script drafted by a large language model; or an LLM-drafted, source-linked curated trajectory, of which the release has 5,697. <!-- fig: TRJ-5 --> Methods says what each of the three rests on, and Technical Validation reports what the checks found.

<!-- DRAFT: agent -->
Several existing resources record one of these things for one kind of record. The Retraction Watch database, which Crossref acquired and made a public resource, holds data about retracted research papers [@crossref2023retractionwatch]. The Replication Database pairs original findings of psychological science with the findings of their replications [@roeseler2024fred]. Wikidata gives each statement one of three ranks: preferred, normal or deprecated [@wikidata_ranking]. Legal citators (Shepard's in Lexis, KeyCite in Westlaw, BCite in Bloomberg) are used to confirm that a case or a statute is still good law [@vanderbilt_citators]. Datasets built for the verification of claims pair a claim with evidence and a verdict: SciFact for scientific claims and the abstracts that support or refute them [@wadden2020scifact], CLIMATE-FEVER for claims about climate and evidence sentences from Wikipedia [@diggelmann2020climatefever], LIAR and MultiFC for statements rated by fact-checking sites [@wang2017liar; @augenstein2019multifc], and ClaimsKG, a knowledge graph of fact-checked claims and their ratings [@gangopadhyay2023claimskg]. TempLAMA and TimeQA hold queries and questions whose answers change with time [@dhingra2022templama; @chen2021timeqa].

<!-- DRAFT: agent -->
[ROBERT WRITES: the sentence that places this dataset among them] <!-- suggested: The dataset described here differs from these in two respects: it holds records of several kinds of institution in one schema, and it stores a change of status as a dated row that names its own source. -->

<!-- DRAFT: agent -->
The rest of the paper says how the records were made (Methods), what is in the files (Data Records), what they hold in aggregate (Data Overview), what was checked and what the checks found (Technical Validation), and how to read the files (Usage Notes). [ROBERT WRITES: intended-use framing, if any] <!-- suggested: none here. The journal bars claims of utility in this section; a factual statement of what each layer can be used to count may stand in Usage Notes. -->

## Methods

<!-- DRAFT: agent -->
I built the dataset between May and December 2026 in one code repository. <!-- fig: MTH-10, ACC-10 --> This section says how the released files were made; Supplementary Notes 1 to 11 give the detail of each step in the same order. The release is a frozen snapshot, and the live database behind the project's site may differ from it. Its two layers, the record layer and the trajectory layer, are described and validated separately; the second is defined below and is always reported as the pair of counts T2 and T1.

### Sources and what was taken from them

<!-- DRAFT: agent -->
A claim is one row of the `claims` file. It stands for one record of a public register or dataset (an act, a roll call, a court opinion, a drug label, a scholarly work) and holds a text, the date of the upstream event and a status label; a separate file links it to the record's source. The release has 1,690,472 claims written by 174 importers; an importer is a script that reads one upstream source and stamps its claims with a tag (`ingestedBy`). <!-- fig: ACC-8, REC-1 --> Each importer is assigned to one of ten domains (Table 1). <!-- fig: REC-4 -->

<!-- DRAFT: agent -->
Sources were chosen by working rules, not by checks in code (Supplementary Note 1). One rule, that a list compiled for an importer must trace, entry by entry, to a record that can be fetched, was written after the failure described under "Quality gates, review and corrections".

<!-- DRAFT: agent -->
The importers wrote their claims between 4 May and 19 November 2026. <!-- fig: MTH-2 --> The `pipelines` file of the release gives each importer's upstream provider, its address and the status of its licence terms. Each claim keeps the upstream identifier of its record (`externalId`) and a link to the record's own page or file, where the source provides them.

<!-- DRAFT: agent --> <!-- fig: COV-D, MTH-1 -->

| Domain (`domain`) | What a record is | Sources with 10,000 or more released claims | Importers |
|---|---|---|---:|
| `legislation_regulation` | an act, a statute, a bill or a rule | Hungarian National Assembly [@src_hungary_assembly]; InfoLEG, Argentina [@src_infoleg]; Czech Parliament [@src_czech_parliament]; Congress.gov, bills and enacted laws [@src_congress_gov]; Normattiva, Italy [@src_normattiva]; BCN, Chile [@src_bcn_chile]; Romanian Government legislative portal [@src_romania_legislatie]; Planalto, Brazil [@src_planalto]; pravo.gov.ru, Russia [@src_pravo_gov_ru]; legislation.gov.uk [@src_legislation_gov_uk]; Official Gazette, Philippines [@src_officialgazette_ph]; Legilux, Luxembourg [@src_legilux] | 88 |
| `history_archives` | a catalogue entry of an archival record | NARA Catalog [@src_nara_catalog]; Japan Center for Asian Historical Records [@src_jacar]; Europeana [@src_europeana] | 12 |
| `scholarly_literature` | a scholarly work, a retraction notice, a prize | OpenAlex, two importers [@src_openalex]; Crossref, retraction notices [@src_crossref_retractions] | 7 |
| `medicine_health` | a drug label, an approval, a term of a terminology, a grant, a trial registration | openFDA [@src_openfda]; Drugs@FDA [@src_drugsatfda]; RxNorm [@src_rxnorm]; NIH RePORTER [@src_nih_reporter]; ClinicalTrials.gov [@src_clinicaltrials_gov]; MeSH [@src_mesh] | 10 |
| `legislative_votes` | a roll call | Voteview [@src_voteview] | 3 |
| `international_governance` | an indicator value, a sanctions-list entry, a conflict record | World Bank Open Data [@src_worldbank]; V-Dem [@src_vdem]; OFAC SDN list [@src_ofac_sdn] | 6 |
| `natural_sciences_technology` | an entry of a reference dataset or an event catalogue | ChEBI [@src_chebi] | 18 |
| `courts` | an opinion, a judgment or a case | none | 13 |
| `economics_finance` | a campaign-finance total, a filing | none | 6 |
| `curated_editorial` | an LLM-drafted, source-linked curated trajectory; a claim of the earliest case studies; a claim extracted from one book | none | 11 |

<!-- DRAFT: agent -->
**Table 1.** Domains of the release, the kind of upstream record in each, and the sources of the 30 importers with 10,000 or more released claims. <!-- fig: MTH-1 --> Supplementary Table 1 lists all 174 importers. <!-- fig: REC-1 -->

### From record to claim

<!-- DRAFT: agent -->
The text of a claim takes one of three forms, depending on the importer. For 94 importers, with 35.4 % of the claims, the importer builds a sentence or a labelled statement from fields of the record. For 53 (21.5 %) the text is the record's own title or name alone, in the language of the source, and for 13 (22.4 %) the title with other fields of the record. For the two OpenAlex importers (20.4 %) it is the opening of the work's abstract, cut at 500 characters, or its title. <!-- fig: MTH-27, MTH-29 --> No column records the form: a language model sorted the importers by reading two sampled claims of each and the line of its script that builds the text (Supplementary Note 1). [ROBERT WRITES: in what sense a title is a claim] <!-- suggested: A text of the second and third kind names a record. What the row asserts is that the record exists with that title, date and source. -->

<!-- DRAFT: agent -->
No script of a bulk importer in the repository calls a language model: text, date and status at ingest are computed from the record by code. <!-- fig: LLM-7 --> The script of one importer is not in the repository, so the same cannot be shown for its 9,984 claims, case names of the European Court of Human Rights written on 20 May 2026. <!-- fig: MTH-30 -->

<!-- DRAFT: agent -->
Five small importers do not download their records: each holds them as a list written into its script, with the address of the page an entry, or the whole list, was taken from (202 nuclear weapons tests, 88 constellations, 28 bodies of the solar system, 5 resolutions of the International Astronomical Union and 2 record groups of the Stasi Records Archive; 325 claims). <!-- fig: MTH-32 --> The scripts holding the first four lists were committed with a coding assistant's co-author trailer, and no check of the entries is on record. For this paper each entry was compared with the page it cites (Supplementary Note 11); Technical Validation gives the result.

<!-- DRAFT: agent -->
Three kinds of claim were not written by a bulk importer: the 5,697 LLM-drafted, source-linked curated trajectories described below; <!-- fig: TRJ-5 --> 16 claims that a script extracted from one book by calling a language model; <!-- fig: LLM-8 --> and 23 claims of the project's earliest case studies. Their tag, `manual`, is the column's default value and not a record of how they were entered: `reviewedBy` names me on 22 of them, and the record does not say who worded them (Supplementary Note 1). <!-- fig: MTH-24 -->

### The status vocabulary and the status assigned at ingest

<!-- DRAFT: agent -->
Every claim carries one label from a vocabulary of seven values (`epistemicAxis`; Table 2). The definitions that the project's site prints differ from the importers' rules in two places: the importers label an enacted law and an issued judgment SETTLED and a retraction REVERSED (Supplementary Note 2). The data follow the importers' rules.

<!-- DRAFT: agent -->
For a claim of a bulk importer the label is the output of a fixed rule for the whole importer, not a judgement about the individual record. Of the 163 importers with released claims that have such a rule, 109 start their claims as SETTLED, 51 as RECORDED and 3 as REVERSED; the other eleven set their own first rows. <!-- fig: MTH-4, MTH-18 --> The same script writes the claim's first history row, with that status, on the date of the upstream event.

<!-- DRAFT: agent -->
The first history row records the status assigned at ingest. It is not a transition, and nothing in this paper counts it as one. 1,514,196 claims have a first row, and for 1,273,213 it is the only row. <!-- fig: REC-5, REC-7 --> A claim whose record has no date has no history row and carries the label of its importer's rule (176,259 claims). <!-- fig: REC-6 -->

<!-- DRAFT: agent -->
Two later scripts changed the first rows of whole importers (Supplementary Note 2). A retraction notice now starts as RECORDED on the publication date of the retracted work, and a repealed act as SETTLED on its date of enactment (18,722 claims). <!-- fig: HIS-4 --> For nine importers a row was added that moves every claim from RECORDED to SETTLED on the date of its first row (205,182 rows, `rowKind = 'same_day_relabel'`). <!-- fig: MTH-5, HIS-3 --> Such a row applies a change of labelling convention; it carries no source and no later date and is never counted as a change of status.

<!-- DRAFT: agent -->
A label describes the standing of a record in the community that keeps it: a legislature, a court, a regulator, the scholarly literature. The column `community` on each history row names that community. A label is not a judgement that the text is true.

<!-- DRAFT: agent --> <!-- fig: MTH-4, MTH-5, TRJ-12, TRJ-16, HIS-11 -->

| Status | Definition printed by the site | How a claim of a bulk importer gets it | Where else it occurs |
|---|---|---|---|
| RECORDED | "Officially documented — it happened; epistemic weight varies" | By the importer's rule: a record that something exists or took place (a catalogue entry, a roll call, an indicator value, a published work, a registered trial, a bill introduced, a sanctions-list entry) | curated trajectories |
| SETTLED | "Consensus established — no known active dispute" | By the importer's rule: an enacted act, an issued opinion, a granted approval, an entry of a reference terminology. By the same-day relabel. By a later row for a US bill that was enacted | curated trajectories; enriched claims |
| REVERSED | "Overturned, retracted, or reversed after being recorded" | By the importer's rule: a retraction notice, a repealed act. By a later row from an upstream record: a retracted work, a withdrawn approval, a removal from the sanctions list, an overruled decision | curated trajectories; enriched claims |
| CONTESTED | "Actively disputed, retracted, or under challenge" | By no importer's rule. By a later row from an upstream record: a decision overruled in part | enriched claims; curated trajectories |
| ABANDONED | "No longer in active consideration — dropped without resolution" | By no importer's rule. By a later row for a US bill whose passage failed | curated trajectories; one enriched claim |
| OPEN | "Unresolved empirical question — outcome not yet determined" | Never | curated trajectories only |
| UNRESOLVABLE | "No evidence path exists — inherently unanswerable empirically" | Never | curated trajectories only |

<!-- DRAFT: agent -->
**Table 2.** The seven status values, with the definitions that the site prints (`components/EpistemicLegend.tsx`) and the rules of the importers (`scripts/ingest-auto-trajectories.ts` and the scripts named in this section and the next). "Enriched claims" are defined under "Per-claim enrichment of bulk claims by a language model".

### Status history and the trajectory layer

<!-- DRAFT: agent -->
A history row says that on a date a claim's status went from one value to another in a named community; it may name a source document of its own (`sourceId`). The release has 1,756,163 history rows, which the export sorts into five kinds (`rowKind`; Supplementary Note 3). <!-- fig: HIS-1 --> Besides the first rows and the same-day relabels described above, 18,722 are retraction or repeal entries: the change to REVERSED on a retraction notice or a repealed act, which names no source because the claim's own source link documents it. 17,952 are sourced rows, which name a source document of their own, and 111 are other later rows without a source. <!-- fig: HIS-4, HIS-5, HIS-6 -->

<!-- DRAFT: agent -->
Sourced rows on claims of bulk importers come from the per-claim enrichment described below or from a script that reads a dated upstream record of an event and attaches it by an identifier to the claim it concerns: a retraction notice, joined to the retracted work by DOI; a Federal Register notice that withdraws approval of a drug application [@src_federal_register]; a removal from the US sanctions list [@src_ofac_recent_actions]; an entry in the Library of Congress table of overruled Supreme Court decisions [@src_constitution_annotated]; or an entry in the NASA Exoplanet Archive's list of removed targets [@src_nasa_exoplanet_archive]. A record that cannot be matched or dated is not written (Supplementary Note 3).

<!-- DRAFT: agent -->
The trajectory layer is defined on these rows by the export script (`scripts/paper/export.ts`), after rows with a placeholder date are set aside: a date of 1 January 1970 or one later than the snapshot, left where an importer had no date (6,640 rows). <!-- fig: HIS-7 --> A row counts as a change if its to-status differs from that of the row before it and its date is strictly later. A change is of type `t1` if its row names a source document of its own. It is of type `t2_only` if the row names none, the claim belongs to an importer of retraction notices or repealed acts, and the claim is linked to a source with a URL. T1 is the set of claims with at least one `t1` change, and T2 is the set of claims with at least one change of either type. The release has 34,488 T2 claims (2.04 %), of which 15,777 are T1 (0.93 %). <!-- fig: TRJ-1, TRJ-2 --> The 18,711 claims that are in T2 and not in T1 are retraction notices and repealed acts: their change is documented by the claim's own record and not by a separate document. <!-- fig: TRJ-3 --> This paper says of a T1 change that it has "a dated source of its own": the row carries the date of the change and names a document. The phrase says nothing about what kind of document that is, how it was found, or whether the document bears out the date; Technical Validation reports what was checked.

<!-- DRAFT: agent -->
A T1 change has one of three origins, and the release marks which. Of the 15,777 T1 claims, 10,279 carry a change that an importer read from an upstream record, 421 carry one that a language model drafted in a per-claim script (`enrichedTrajectory`), and 5,077 are LLM-drafted, source-linked curated trajectories (`curatedTrajectory`). <!-- fig: TRJ-2, TRJ-14, TRJ-13, TRJ-7 -->

<!-- DRAFT: agent -->
T2 counts claims, not events, and so does T1. Where a retraction notice and the work it retracts are both claims, one retraction is counted on two claims: on the notice, which is in T2 only, and on the work, which is in T1 (6,403 retractions; a relation of type REVERSED links each pair). <!-- fig: TRJ-23 -->

### LLM-drafted, source-linked curated trajectories

<!-- DRAFT: agent -->
The curated set is 5,697 claims whose texts and status histories were drafted by large language models. <!-- fig: TRJ-5 --> Seven loops that ran unattended wrote them, each for one subject area; their scripts were added to the repository between 16 June and 2 July 2026 (Supplementary Note 4). <!-- fig: MTH-19 --> Each pass called a model (`claude-opus-4-8` or `claude-sonnet-4-6`) with a fixed prompt, which asked it to propose three to five dated events not yet in the seed file, to fetch at least one source for each and confirm that the page supports the event and its date, to discard a candidate it could not confirm, and to write, run and commit the rest.

<!-- DRAFT: agent -->
The events were therefore chosen by the model and not drawn from an upstream list, and the check of each source was the model's own: no code and no person confirmed it, and its outcome is not recorded per row. The instruction to check a source entered the prompt of the earliest loop on 17 June 2026, after 490 of the curated trajectories had been written. <!-- fig: MTH-20 --> "Source-linked" means that each change in a curated trajectory names a source document on its row, not that a person checked the link; `reviewedBy` names a person on 21 curated trajectories. <!-- fig: TRJ-8, MTH-23 --> 5,263 curated trajectories have two or more dated rows, and 5,077 meet T1; within the curated set T1 and T2 are the same claims. <!-- fig: TRJ-6, TRJ-7 -->

### Per-claim enrichment of bulk claims by a language model

<!-- DRAFT: agent -->
Between 2 and 24 July 2026 another loop gave a language model one claim of a bulk importer at a time and asked for dated events in the claim's later history, such as a safety warning on a drug or a failed replication of a study (`scripts/loop-corpus-promoter.sh`; `claude-opus-4-8` by default, and the model is not stored per row). <!-- fig: MTH-9, MTH-8 --> Where the model reported an event it returned a script that adds history rows and their sources to the claim; the loop checked the script's form, ran it against the database and committed it (602 scripts, one per claim), with no step at which a person approves a row. <!-- fig: MTH-9 -->

<!-- DRAFT: agent -->
On 2 and 3 July the loop's call gave the model no access to the web: its prompt asked for sources the model was confident existed, and no code fetched an address. The rows of the 189 scripts of those two days, most of them on drug labels, and the addresses of their sources were therefore written from the model's recall. <!-- fig: MTH-25 --> From 5 July the call granted web search and page fetching (2 scripts), and from 12 July the loop's code also checked that each address answered (411 scripts). <!-- fig: MTH-25 -->

<!-- DRAFT: agent -->
The release marks 603 claims with the derived column `enrichedTrajectory` (Supplementary Note 5). 435 of them have a later row that names a source, and 421 meet T1, 154 of them through scripts of the first two days. <!-- fig: TRJ-15, TRJ-13, MTH-25 -->

<!-- DRAFT: agent -->
Because no step had checked the rows of those 189 scripts, each was compared for this paper with the page its source names (Supplementary Note 10); Technical Validation gives the tests and their outcome. <!-- fig: MTH-25 --> [PENDING: Build 4 re-export: the rows that failed are marked `unverifiedEnrichment` in `status_history` and are not counted as changes; the T1 and T2 counts of this draft still include them]

### Source search for curated transitions by a language model

<!-- DRAFT: agent -->
In October 2026 a script (`scripts/source-transitions.ts`) asked a language model with a web-search tool (`claude-haiku-5-5` or `claude-sonnet-5-5`) for a primary source of each of 5,518 curated transitions whose source was a Wikipedia article or was missing. <!-- fig: LLM-3, LLM-11, MTH-10, LLM-6 --> The model returned an address, a quoted excerpt and a confidence score, and a rule in code, not a person, decided: a source is accepted if the page was fetched with an HTTP status of 2xx, the excerpt match is at least 0.6, the excerpt is not catalogue metadata and the model's confidence is at least 0.5 (Supplementary Note 6). <!-- fig: MTH-6 --> The rule accepted 1,148 sources, released as 1,040 source rows and 1,119 links on 972 claims tagged `claude_sourcing_v1`; the 4,209 candidates it left undecided are not released. <!-- fig: LLM-4, SRC-12, LLM-5 --> An accepted source is linked to the claim and does not replace the source on the history row, so the search changed neither T1 nor T2.

### Source links and relations between claims

<!-- DRAFT: agent -->
A link between a claim and a source document is a row of the `edges` file (1,652,739 rows). <!-- fig: SRC-3 --> Relations between claims are shipped as two files because they were made in two ways: `claim_relations` (1,085,347 rows) holds links taken from an upstream record or made by matching an identifier, and `claim_relations_context` (3,575,794 rows) holds links that a script derived from a name, a text match or a window of time, which state that two records share a name, or a country and a period, and nothing more. <!-- fig: REL-1, REL-2 --> The column `linkKind` records how each link was made (Supplementary Note 7).

### Quality gates, review and corrections

<!-- DRAFT: agent -->
Two safeguards existed, and neither is a check of the data: 170 of the 180 importer scripts read a dry-run switch, and a written working rule of 10 July 2026 requires my approval before any write to the database. <!-- fig: MTH-3, MTH-10 --> The release holds no record of which batches a person inspected, and the loops described above had no approval step (Supplementary Note 8). The columns `verificationStatus` and `humanReviewed` are written by scripts and are not the outcome of a review; `reviewedBy` names a person on 43 claims. <!-- fig: REC-8, REC-11, REC-12 -->

<!-- DRAFT: agent -->
A correction changes the claim and adds a record to `metadata.corrections` with the value before, the value after, the batch and the date. It never adds a history row, so a correction cannot be mistaken for a change of status. The release records four batches; the two largest restored the full text of vote descriptions that a template had cut short (85,987 claims) and set the label of the importer's rule on 161,116 undated claims. <!-- fig: COR-2 -->

<!-- DRAFT: agent -->
One importer, added on 5 May 2026, wrote claims about US patents from a list compiled from a language model's recall; at least two patent numbers of its first run pointed to unrelated patents, and the rule on compiled lists was written in response. It was retired on 12 May 2026, and its 182 claims are marked DEPRECATED in the database and left out of the release. <!-- fig: MTH-10, ACC-7 -->

### Licence review and exclusions

<!-- DRAFT: agent -->
The terms of the upstream sources were read on 24 October 2026 and recorded with the page each statement came from (`docs/paper/upstream-licences.csv`). <!-- fig: MTH-15 --> Twelve importers, with 66,949 claims, are left out of the release because the terms of their source restrict reuse or redistribution or, for one, were not found (Supplementary Note 9). <!-- fig: ACC-4, ACC-5 --> Each released claim carries the status of its upstream terms (`upstreamLicenceStatus`): open for 67 importers, share-alike for 2, non-commercial for 15, unclear for 16, and not checked for 74. <!-- fig: REC-13 --> The release as a whole is under CC BY 4.0; for rows marked share-alike or non-commercial the upstream terms apply as well, and rows marked unclear or not checked are unresolved.

### Export and freeze

<!-- DRAFT: agent -->
The release was exported on 24 December 2026 in one read-only transaction at the isolation level REPEATABLE READ, through a database role that cannot write. <!-- fig: ACC-10, MTH-16 --> Of the 1,758,122 rows of the claim table at the snapshot, the release leaves out the 519 marked deleted, the 66,949 claims of the twelve excluded importers and the 182 retired patent claims, which leaves 1,690,472. <!-- fig: ACC-1, ACC-2, ACC-5, ACC-7, ACC-8 --> A history row, a source, a link or a relation is exported only if it belongs to a released claim. A validator (`scripts/paper/validate-export.ts`) then checks the files; Technical Validation gives its results.

### Personal data

<!-- DRAFT: agent -->
The dataset was built from public records and holds no data collected from participants. Public records name people: authors, legislators, judges, parties to cases, registered agents and persons on the US sanctions list. Email addresses found in the text of 134 claims and in the metadata of 8 were replaced by the marker `[email removed]`. <!-- fig: RED-1 --> No importer reads a social-media platform, and the tables that hold messages and saved searches of the site's users are not exported. <!-- fig: MTH-12, MTH-14 -->

### Use of large language models

<!-- DRAFT: agent -->
Large language models were used in five ways, listed with their models in the AI Declaration: drafting the curated trajectories, including the choice of the events; drafting later history rows for claims of bulk importers; proposing sources for curated transitions; extracting claims from one book; and, as coding assistants, writing code and, with it, the lists of records that small importers hold in their scripts. An assistant also sorted the importers by text form, made the two checks of rows against their pages that Technical Validation reports, and drafted this manuscript.

## Data Records

<!-- DRAFT: agent -->
The dataset is archived at Zenodo under the concept DOI 10.5281/zenodo.23049991, which resolves to the latest version [@er_zenodo]. <!-- fig: ID-1 --> This paper describes version 2.0.0 ([PENDING: version DOI, assigned when the version is published]). <!-- fig: ID-3 --> The earlier version, 1.0.0 of 30 September 2026, is a single database dump and is not described here. <!-- fig: ID-2 --> The data are released under CC BY 4.0, and each claim also carries the status of the terms of its upstream source (`upstreamLicenceStatus`; see Methods). The snapshot was taken on 24 December 2026. <!-- fig: ACC-10 -->

<!-- DRAFT: agent -->
Version 2.0.0 consists of seven tables, each as an Apache Parquet file [@apache_parquet] and as a gzip-compressed CSV file with the same rows and columns, and of three documents: `MANIFEST.json`, `DATA_DICTIONARY.md` and `README_DATA.md` (Table 3). <!-- fig: ID-3, FIL --> The manifest records the size, the row count and the SHA-256 checksum of every file and, for the release as a whole, the time of the snapshot, the commit of the export code, the rules of exclusion with their counts, the tables left out and the number of empty values in every column. Timestamps are ISO 8601 in UTC, and JSON columns are stored as JSON strings.

<!-- DRAFT: agent --> <!-- fig: FIL -->

| Table | What a row is | Rows | Parquet (MB) | CSV, gzip (MB) |
|---|---|---:|---:|---:|
| `claims` | a claim | 1,690,472 | 181.7 | 208.6 |
| `status_history` | a status of a claim on a date | 1,756,163 | 44.1 | 46.3 |
| `sources` | a source document | 1,625,590 | 64.2 | 74.2 |
| `edges` | a link from a claim to a source | 1,652,739 | 67.7 | 71.6 |
| `claim_relations` | a link between two claims, from an upstream record or an identifier match | 1,085,347 | 29.9 | 37.3 |
| `claim_relations_context` | a machine-derived context link between two claims | 3,575,794 | 43.7 | 66.8 |
| `pipelines` | an importer, with its upstream provider and licence status | 174 | 0.0 | 0.0 |

<!-- DRAFT: agent -->
**Table 3.** Files of version 2.0.0. The 16 files and the manifest take 936.0 MB together. <!-- fig: FIL, ID-3 --> The README's size changes when the version DOI is written into it. [PENDING: Build 4 re-export: the sizes, row counts and checksums of the files change with the re-export]

<!-- DRAFT: agent -->
`claims` has one row per claim. Its key `id` is the foreign key `claimId` in `status_history` and in `edges`, and the keys `fromClaimId` and `toClaimId` in the two relation files. `sources` is joined through `edges.sourceId`, and through `status_history.sourceId` for the source that a history row names for itself. `pipelines` has one row for each value of `claims.ingestedBy`. Figure 1 shows the files and their keys. Table 4 lists the columns whose names are particular to this dataset; the data dictionary that ships with the files describes every column.

<!-- DRAFT: agent --> <!-- fig: REL-4 -->

| Column | File | Meaning |
|---|---|---|
| `text` | `claims` | The text of the claim: a built sentence, the record's title, or the opening of an abstract, depending on the importer (see Methods). Not unique, and not always English |
| `epistemicAxis` | `claims` | The current status label, one of the seven values of Table 2 |
| `claimEmergedAt`, `claimEmergedPrecision` | `claims` | Date of the upstream event and its precision (DAY, MONTH, QUARTER, YEAR); empty where the record has no date |
| `claimEmergedPlaceholder` (derived) | `claims` | True where `claimEmergedAt` is `1970-01-01` or later than the snapshot: a placeholder, not a date |
| `ingestedBy`, `externalId` | `claims` | The importer's tag; the upstream identifier of the record (`trajectory:…` on a curated trajectory) |
| `domain` (derived) | `claims` | One of the ten domains of Table 1 |
| `verificationStatus` | `claims` | A label written by the importer's code (VERIFIED, PROVISIONAL, DISPUTED, HARD_FACT or empty); not the outcome of a review |
| `humanReviewed`, `reviewedBy` | `claims`, `sources`, `edges` | Review flag and reviewer. Set by scripts, except where `reviewedBy` names a person |
| `metadata` | `claims` | Importer-specific fields as JSON; `metadata.corrections` holds the correction records |
| `upstreamLicence`, `upstreamLicenceStatus` (derived) | `claims`, `pipelines` | The terms of the upstream source and their status: `open`, `sa`, `nc`, `unclear`, `not_checked` |
| `curatedTrajectory` (derived) | `claims` | An LLM-drafted, source-linked curated trajectory (`externalId` begins `trajectory:`) |
| `enrichedTrajectory` (derived) | `claims` | A claim of a bulk importer for which a language model drafted a per-claim enrichment script |
| `trajectoryT2`, `trajectoryT1` (derived) | `claims` | The claim has at least one counted change; at least one whose row names a dated source of its own. Report both |
| `fromAxis`, `toAxis` | `status_history` | The status before the row and the status the row records; `fromAxis` is empty on a first row |
| `occurredAt`, `datePrecision` | `status_history` | The date of the status and its precision |
| `seq` | `status_history` | Position of the row in the claim's history; empty on some rows. Order a claim's rows by `seq` (rows without one last), then `occurredAt`, then `createdAt` |
| `community` | `status_history` | The ratifying community: EXPERT_LITERATURE, INSTITUTIONAL, JUDICIAL, PUBLIC or MARKET |
| `sourceId` | `status_history` | The source that the row names for itself, if any |
| `rowKind` (derived) | `status_history` | `first`, `same_day_relabel`, `retraction_repeal_entry`, `row_sourced` or `other` |
| `placeholderDate` (derived) | `status_history` | True where `occurredAt` is a placeholder |
| `trajectoryChange` (derived) | `status_history` | `t1`, `t2_only` or empty: whether the row is a counted change, and of which type |
| `type`, `evidenceType` | `edges` | The type of the link (FOR, CITES and six rare types) and the kind of evidence (EVIDENTIARY, PROCEDURAL, ARGUMENTATIVE) |
| `relationType` | the relation files | The type of the relation; 18 types over the two files |
| `linkKind` (derived) | the relation files | How the link was made: `upstream_record`, `identifier_match`, `name_or_text_match` or `time_window` |
| `ingestedBy` | `sources`, `edges` | The tag of the script that wrote the row: `claude_sourcing_v1` for the source search; `event:` for the event scripts; a tag that each enrichment script set for itself, in most cases beginning `enrich` |

<!-- DRAFT: agent -->
**Table 4.** Columns whose names are particular to this dataset. "Derived" columns are computed by the export script and do not exist in the database. [PENDING: Build 4 re-export: the columns of `status_history` that carry the outcome of the enrichment check, `unverifiedEnrichment` and `sourceCheck`]

<!-- DRAFT: agent -->
The two layers are selected as follows. The record layer is every row of `claims`. The trajectory layer is the rows of `claims` with `trajectoryT2 = true`, and within it those with `trajectoryT1 = true`; the rows of `status_history` that put a claim in it are those with a value in `trajectoryChange`. A claim's first row (`rowKind = 'first'`) is the status assigned at ingest and is never a change, and neither is a row of kind `same_day_relabel`. `curatedTrajectory` and `enrichedTrajectory` mark the claims whose changes a language model drafted; a T1 claim with neither flag has its change from an upstream record, and a claim in T2 that is not in T1 is a retraction notice or a repealed act.

<!-- DRAFT: agent -->
The roll call quoted in Supplementary Note 1 shows the difference between the layers. It has two history rows: its first row, RECORDED on 9 September 1998, and a same-day relabel to SETTLED on the same date. <!-- fig: EX-2 --> It is in the record layer and not in the trajectory layer. Figure 2 shows the stored rows of a few claims that are in the trajectory layer, as an illustration of the row structure. [PENDING: the examples of Figure 2, chosen by a committed script in Build 4 and confirmed by the author]

<!-- DRAFT: agent -->
The release does not contain the claims of the twelve excluded importers, the deleted claims, the retired patent claims, the candidates of the source search, or the 39 tables of the database that the manifest lists as left out. <!-- fig: ACC-4, MTH-14 --> Counts, distributions and the results of checks are in Data Overview and Technical Validation.

## Data Overview

<!-- DRAFT: agent -->
Two labels cover nearly all of the 1,690,472 claims: 943,960 (55.84 %) are RECORDED and 702,786 (41.57 %) SETTLED. <!-- fig: ACC-8, REC-AXIS-RECORDED, REC-AXIS-SETTLED --> 43,156 (2.55 %) are REVERSED and 511 (0.03 %) CONTESTED, and ABANDONED, OPEN and UNRESOLVABLE have 34, 4 and 4 claims (Fig. 3). <!-- fig: REC-AXIS-REVERSED, REC-AXIS-CONTESTED, REC-AXIS-ABANDONED, REC-AXIS-OPEN, REC-AXIS-UNRESOLVABLE --> The four rarest values sit mostly in the curated set, which has 333 of the CONTESTED and 27 of the ABANDONED claims and every OPEN and UNRESOLVABLE one; outside it, 174 of the 178 CONTESTED claims are enriched ones. <!-- fig: TRJ-12, TRJ-16 --> Legislation is the largest domain, with 428,688 claims (25.4 %) from 88 importers, followed by archives (380,992) and the scholarly literature (373,927). <!-- fig: COV-6, COV-D --> The trajectory layer is concentrated in two domains: of the 34,488 T2 claims, 28,484 are in the scholarly literature and 5,077 in the curated set, and of the 15,777 T1 claims, 10,213 and 5,077. <!-- fig: TRJ-1, TRJ-2, COV-D --> The five largest importers hold 52.9 % of the claims. <!-- fig: COV-8 --> 1,507,609 claims (89.2 %) carry a date, 176,260 (10.4 %) carry none and 6,603 carry a placeholder; the stored dates run from 0001-03-15 to 2026-12-17, with 74,708 claims (4.4 %) dated before 1900 and 1,102,720 (65.2 %) dated 1990 or later (Fig. 4). <!-- fig: COV-1, COV-2, HIS-8, COV-3, COV-4, COV-5 --> [PENDING: Figures 3 and 4, drawn by committed scripts from the re-exported files in Build 4]

## Technical Validation

<!-- DRAFT: agent -->
Table 5 lists the checks and their results; the sub-sections give each in turn. The checks were run on the files of the release as exported on 24 December 2026. <!-- fig: ACC-10 -->

<!-- DRAFT: agent --> <!-- fig: VAL-1, VAL-2, ACC-8, SRC-4, SRC-5, URL-A0, URL-A1, URL-A2, URL-A3, URL-A4, URL-B0, URL-B1, URL-B2, URL-B3, URL-B4, CHK-1, CHK-3, CHK-5, LST-1, LST-3, LST-4, LST-8, ANN-1, COR-1, COR-4 -->

| Check | What was checked | Result |
|---|---|---|
| Structure of the files | 56 hard checks of the validator on the 16 files | all passed |
| Source links | 1,690,472 claims | 97.25 % are linked to a source, 96.03 % to a source with a URL |
| Liveness of the sources of claims | 1,000 addresses, stratified by importer | 68.9 % resolved; 24.5 % refused the client; 5.3 % unreachable; 1.3 % gone |
| Liveness of the sources of changes | 300 addresses, stratified by importer | 83.3 % resolved; 14.7 % refused the client; 0.3 % unreachable; 1.7 % gone |
| Enrichment rows drafted without web access, against the page each names | 289 rows on 167 claims | 128 supported; 161 not supported |
| Lists held in scripts, against the pages they cite | 325 claims | 206 have no page to compare with; of the 119 compared, every particular agrees for 80, agrees when rounded for 8, is not given for 18, differs for 13 |
| Nuclear tests without a page, against Wikipedia's tables | 113 claims | 32 agree, 7 agree when rounded, 4 not found, 46 differ, 24 have no row |
| Status labels, one annotator | a stratified sample of 850 claims; labelled: [PENDING: annotation] | [PENDING: annotation: precision and recall per status value] |
| Source support, one annotator | the same items | [PENDING: annotation: share supported; share that could not be opened] |
| Corrections recorded in the release | 1,690,472 claims | 247,510 (14.64 %) carry a correction record; 161,922 (9.579 %) one other than restored text |

<!-- DRAFT: agent -->
**Table 5.** Checks of the release and their results. The rows of the label check are placeholders until the annotation is done.

### Structure of the files

<!-- DRAFT: agent -->
The validator ran 56 hard checks on the release files, and all passed. <!-- fig: VAL-1 --> The SHA-256 checksum of each of the 16 files equals the manifest's, and each of the seven tables has the same number of rows in Parquet and in CSV. <!-- fig: VAL-2 --> Each of the six foreign keys resolves for every row, and every source is referenced by a link or a history row. No string that looks like an email address remains in the six text columns that were searched. Seventeen counts of the exported set were compared with a census of the database taken the same day by separate code, and all are equal.

### Completeness of labels and source links

<!-- DRAFT: agent -->
17 claims carry no status label and no history row; they were imported after history rows were last written and are released as they are. <!-- fig: REC-AXIS-none, REC-6 --> 1,643,953 claims (97.25 %) are linked to at least one source and 1,623,336 (96.03 %) to a source with a URL; 98.7 % of the source documents have a URL. <!-- fig: SRC-4, SRC-5, SRC-2 --> 46,030 claims (2.72 %) have no source at all. <!-- fig: SRC-7 --> The claims without a source that has a URL are concentrated in a few importers: 45,987 are approval records of Drugs@FDA, followed by 3,935 claims of the Taiwanese archives importer and 3,184 of OpenAlex. <!-- fig: SRC-8 -->

### Consistency of labels, history and dates

<!-- DRAFT: agent -->
The label of a claim differs from the to-status of the latest row of its own history on 165 claims, all of them curated trajectories; on 127 of these it also differs from the row with the highest sequence number. <!-- fig: REC-18, REC-19 --> The cause is known: a seed entry carries a current label of its own, and the seed script writes that label whatever the entry's history says. The claims are released as they are. The project's site orders the rows of a claim differently, and by its order the label differs from the last row on 414 claims. <!-- fig: REC-21 --> 761 history rows on 570 claims have no sequence number, which is why Data Records gives a rule for ordering the rows of a claim. <!-- fig: REC-22 --> Undated claims carry the label of their importer's rule, 161,116 RECORDED and 15,144 SETTLED, since the correction of 24 December 2026; none is left with the earlier default. <!-- fig: REC-14, REC-15 -->

<!-- DRAFT: agent -->
6,640 history rows on 6,639 claims carry a placeholder date and are set aside before changes are counted, and 6,603 claims have a placeholder as their own date; both are flagged in the files. <!-- fig: HIS-7, HIS-8 --> 154 curated trajectories about an event before the common era store its year as a year of the common era, and 149 of them count towards T1. <!-- fig: COV-9 --> The first row of a claim carries the status of its importer's rule on all but 19,085 of 1,508,408 first rows: 18,722 are the retraction notices and repealed acts whose first row a later script put in front, 20 are on enriched claims, and 343 are retracted works with a single row that says REVERSED. <!-- fig: MTH-17 -->

### Do the source links resolve?

<!-- DRAFT: agent -->
Two samples of source addresses were drawn from the release and requested on 24 December 2026: 1,000 addresses of sources linked to claims (sample A) and 300 addresses of the sources that history rows name for a change (sample B). <!-- fig: URL-A0, URL-B0 --> Each sample is stratified by importer, with 3 addresses from every importer, or all it has, and the rest in proportion to its number of addresses; the weighted shares below weight an importer by its released claims. The client sent the name `link-check/1.0 (research link-rot audit; one request per host at a time)`, made one request at a time per host at least 1.5 s apart, and waited 10 s for an answer. <!-- fig: URL-UA -->

<!-- DRAFT: agent -->
In sample A, 689 addresses resolved (68.9 %; 74.9 % weighted), 245 refused the automated client (24.5 %; 20.7 %), 53 could not be reached (5.3 %; 4.1 %) and 13 were gone (1.3 %; 0.3 %). <!-- fig: URL-A1, URL-A2, URL-A4, URL-A3 --> In sample B, 250 resolved (83.3 %; 82.6 %), 44 refused the client (14.7 %; 12.6 %), 1 could not be reached (0.3 %; 0.3 %) and 5 were gone (1.7 %; 4.5 %). <!-- fig: URL-B1, URL-B2, URL-B4, URL-B3 --> An address counts as gone on a final answer of 404 or 410, as refused on 403, 429, 405, 202 or another client error, and as unreachable on a timeout, a network error or a server error. <!-- fig: URL-CAT --> A refusal says that the server would not serve this client, not that the document is gone. In sample A, 164 refusals were answers of 403, led by data.worldbank.org (20) and congress.gov (15), and 60 were empty answers of 202 from six hosts, among them courtlistener.com (15) and legislation.govt.nz (14). <!-- fig: URL-A-403, URL-A-202 -->

### The label check by one annotator

<!-- DRAFT: agent -->
A sample of 850 claims was drawn from the release for a check of the labels by hand: 500 claims of the bulk importers and 350 curated trajectories. <!-- fig: ANN-1 --> The frame is 1,690,404 of the 1,690,472 released claims; it leaves out the 17 claims with no label, 43 whose `reviewedBy` names a person and 8 used as examples in the guidelines. <!-- fig: ANN-2 --> The sample has 56 strata, by domain and label for the bulk records and by seed script and label for the curated trajectories, with an allocation in proportion to the square root of a stratum's size, at least 15 items per stratum and 30 per rare status value. <!-- fig: ANN-3 --> 32 items are on enriched claims. <!-- fig: ANN-4 -->

<!-- DRAFT: agent -->
For each item the annotator records, following written guidelines (`docs/paper/annotation/guidelines.md`), the status of the record on the day of the snapshot and whether the listed source supports the claim. The annotator may consult the listed sources and the open web, and sees neither the dataset's label nor the importer nor the stratum. There is one annotator, the author, and one pass. The items are numbered in a nested order, so that the first n items are a stratified sample for every n; the annotator labels them in that order and stops at a size chosen before any scoring, and the labels are fixed before the scoring script is run. The design alone gives the margin for each size: with the first 400 items labelled, the half-width of a 95 % interval for a share of 50 % is 8.5 percentage points for the bulk records and 12.3 for the curated trajectories, and with all 850 it is 5.8 and 8.6. <!-- fig: ANN-5 -->

<!-- DRAFT: agent -->
[PENDING: annotation: the number of items labelled; precision and recall of the dataset's label per status value, for the bulk records with and without the enriched claims and for the curated trajectories; the share of claims whose listed source supports them; the share whose source could not be opened. No item was labelled when this draft was written.] [ROBERT WRITES: the limitation of validation by a single annotator who is the author] <!-- suggested: The annotator built the dataset and wrote the guidelines, so the check measures how often the dataset's label is the label its author gives to the same record without seeing it; it does not measure agreement between two readers. -->

### The enrichment rows drafted without web access

<!-- DRAFT: agent -->
The 189 enrichment scripts drafted without web access left 289 history rows that name a source, on 167 claims; 276 of the rows are counted changes, on 154 claims. <!-- fig: MTH-25, CHK-1, CHK-2 --> Each row was put to four tests in order, and the first that fails decides: the address resolves; the page is the document the row names; its text states the event that the row gives as the reason for the change; and the date agrees (Supplementary Note 10). An AI assistant read the pages and wrote the verdicts, with the passage quoted for each supported row, and a program then confirmed that every quoted passage stands in the text that was fetched. No person repeated the judgements.

<!-- DRAFT: agent -->
128 rows passed all four tests. Of the other 161 (55.7 %), 78 name a page on which the event was not found, 53 an address that is dead, 18 a page whose date differs and 8 a different document; 2 addresses refused the client and 2 could not be reached. <!-- fig: CHK-3, CHK-5 --> For 31 of the 78 only a record or an abstract of the document could be read, so the event may stand in a text that was not read. <!-- fig: CHK-9, CHK-3 --> 51 of the dead addresses are pages of the US Food and Drug Administration. <!-- fig: CHK-10 --> By importer, 110 of 261 rows on drug labels were supported and 10 of 11 on bills of the US Congress. <!-- fig: CHK-8 -->

<!-- DRAFT: agent -->
Of the 154 claims, 100 keep at least one supported change and 54 lose every one. <!-- fig: CHK-6 --> With the unsupported rows set aside before changes are counted, T1 falls from 15,777 to 15,723 claims and T2 from 34,488 to 34,434. <!-- fig: CHK-7 --> [PENDING: Build 4 re-export: the files mark the rows that failed, and every count of this paper is computed again; the counts elsewhere in this draft are those of the files as they are] The rows of the scripts drafted with web access (2 and 411 scripts) were not put to this check. <!-- fig: MTH-25 -->

### The lists held in scripts

<!-- DRAFT: agent -->
The 325 claims of the five importers that hold their records as a list were compared with the pages they cite, on 1,486 particulars: a name, a date, a number, a place. <!-- fig: LST-1 --> 206 of the claims have no page to compare with: the address they name answers 404 for 198, is a disambiguation page for 7 and is missing for 1. <!-- fig: LST-3, LST-2 --> They are 113 of the 202 nuclear tests, all 88 constellations, 4 of the 5 resolutions and 1 of the 2 record groups. <!-- fig: LST-3 --> Of the 119 claims compared with their page, every particular agrees for 80 and agrees once rounded for 8; for 18 a particular is not given on the page, and for 13 a particular differs from it (10 nuclear tests and 3 bodies of the solar system). <!-- fig: LST-4, LST-5 -->

<!-- DRAFT: agent -->
For the claims without a page a second comparison was made, by code alone, with pages the claims do not cite: Wikipedia's lists of each country's nuclear tests and of the constellations. It compares the claims with another source, not with their own, and its results are not added to those above. <!-- fig: LST-7 --> Of the 113 nuclear tests, 32 agree with the row of Wikipedia's table on every particular and 7 once rounded; for 4 a particular was not found; 46 differ on a particular, most often the yield (23 particulars) or the date (21); and for 24 the tables have no test of that name or date. <!-- fig: LST-8, LST-14 --> 70 of the 113 thus do not match; 20 of the 24 without a row are Soviet tests, and 20 of the 46 that differ are French. <!-- fig: LST-11, LST-10, LST-8 --> Of the 88 constellations, 78 agree on every particular, and for 10 a particular was not found. <!-- fig: LST-9 -->

<!-- DRAFT: agent -->
The project's own rule is that every entry of a compiled list traces to a record that can be fetched. At the addresses the lists name, the two largest lists do not meet it for most of their entries, and for the nuclear tests the entries also disagree with the other source in 70 of 113 cases. <!-- fig: LST-11 --> The claims are in the release as they are. [PENDING: the owner's decision before the Build 4 re-export: whether the result for each entry (`docs/paper/list-check/results.csv`) ships with the files, and whether the importer is retired]

### Corrections as a record of error

<!-- DRAFT: agent -->
Corrections are counted in three places, which count different things and are not added together. In the release, 247,510 claims (14.64 %) carry a correction record. <!-- fig: COR-1 --> For 85,588 of them the only record is the restored text of a vote description; 161,922 claims (9.579 %) carry a correction of another kind, nearly all of them the label set on undated claims on the day of the export. <!-- fig: COR-3, COR-4, COR-2 --> In the database on that day, 250,644 claims had been touched by a correction of any kind, 164,537 of them by one other than restored text: the 161,922 above, the 182 retired patent claims and 2,433 claims of importers that the release leaves out. <!-- fig: COR-9, COR-10, COR-11 --> The public list of corrections on the project's site had 5 entries on that day; 5 more, prepared with this release, bring it to 10 entries whose records sum to 256,771, which is a sum over entries and not a count of distinct claims. <!-- fig: COR-5, COR-6 --> The same page lists 814 roll-call results as under review, with no stored field changed. <!-- fig: COR-8 -->

### What the review flags show

<!-- DRAFT: agent -->
`verificationStatus` is VERIFIED on 1,319,357 claims and is written by importer code. <!-- fig: REC-8 --> `humanReviewed` is true on 837 claims, 794 of them set by a script. <!-- fig: REC-10, REC-11 --> The only record of a person's review is `reviewedBy`, which names a person on 43 claims, 21 of them curated trajectories. <!-- fig: REC-12, TRJ-8 -->

### Limits of the release

<!-- DRAFT: agent -->
- Coverage follows what institutions publish as structured records, and the five largest importers hold 52.9 % of the claims. <!-- fig: COV-8 -->
- Most labels are the status assigned at ingest by an importer's rule: for 1,273,213 claims the first row is the only row, and 176,276 claims have no row. <!-- fig: REC-7, REC-6 -->
- The 18,711 claims that are in T2 and not in T1 rest on the claim's own source link. <!-- fig: TRJ-3 -->
- A T1 change says that a row names a dated document, and for many curated trajectories that document is an encyclopedia article: on 2,612 of their 5,645 counted changes the source on the row is a Wikipedia article. <!-- fig: TRJ-17 --> For 2,390 T1 claims no counted change names a source outside Wikipedia: 2,385 curated trajectories and 5 enriched claims. <!-- fig: TRJ-19 --> 1,050 of those curated trajectories are linked to a source outside Wikipedia by another route, 801 of them by the source search of a language model, and 1,335 are not. <!-- fig: TRJ-20 -->
- One retraction can be counted on two claims, the notice and the retracted work (6,403 retractions). <!-- fig: TRJ-23 -->
- The text of a claim is a title, alone or with other fields, or the opening of an abstract for most claims, and it is in the language of the source. A language model sorted the importers by text form, and one count from the data bears on that sorting: among the importers sorted as building a sentence, 103,434 claims store a title of their record, and for none of them is the text that title alone. <!-- fig: MTH-27, MTH-31 -->
- The upstream terms are unclear for 16 importers and were not checked for 74. <!-- fig: REC-13 -->
- 76.7 % of the relation rows are machine-derived context links. <!-- fig: REL-3 -->

<!-- DRAFT: agent -->
[ROBERT WRITES: the closing sentence of the limitations paragraph]

## Usage Notes

<!-- DRAFT: agent -->
The Parquet files can be queried in place. The statements below were run on the release files with DuckDB 2.0.1 [@raasveldt2019duckdb] and with pandas 3.1.2 [@mckinney2010pandas] and pyarrow 27.0.0 under Python 3.14.7; the statements and their output are in `docs/paper/usage-notes/`. <!-- fig: USE-1 --> In DuckDB, run in the folder that holds the files:

```sql
-- The trajectory layer: report both counts.
SELECT count(*)                             AS claims,
       count(*) FILTER (WHERE trajectoryT2) AS t2,
       count(*) FILTER (WHERE trajectoryT1) AS t1
FROM 'claims.parquet';

-- T1 claims by the origin of the change.
SELECT CASE WHEN curatedTrajectory  THEN 'LLM-drafted curated trajectory'
            WHEN enrichedTrajectory THEN 'LLM-drafted enrichment script'
            ELSE 'upstream record' END AS origin,
       count(*) AS t1
FROM 'claims.parquet'
WHERE trajectoryT1
GROUP BY 1
ORDER BY 2 DESC;

-- The history of one claim, in order, with the source each row names for itself.
SELECT strftime(h.occurredAt, '%Y-%m-%d') AS day, h.fromAxis, h.toAxis,
       h.rowKind, h.trajectoryChange, s.url
FROM 'status_history.parquet' h
LEFT JOIN 'sources.parquet' s ON s.id = h.sourceId
WHERE h.claimId = 'cmq5l0zit5oyfsal83wd26glu'
ORDER BY h.seq NULLS LAST, h.occurredAt, h.createdAt;
```

<!-- DRAFT: agent -->
The first statement returns 1,690,472 claims, 34,488 in T2 and 15,777 in T1. <!-- fig: ACC-8, TRJ-1, TRJ-2 --> The second gives the T1 claims by the origin of their change: 10,279 from an upstream record, 5,077 curated trajectories and 421 enriched claims. <!-- fig: TRJ-14, TRJ-7, TRJ-13 --> The third returns the two rows of the roll call of Data Records. In pandas, `text` and `metadata` make up most of `claims.parquet`, so the statements read only the columns they need:

```python
import pandas as pd

cols = ["id", "ingestedBy", "domain", "epistemicAxis",
        "trajectoryT1", "trajectoryT2", "curatedTrajectory", "enrichedTrajectory"]
claims = pd.read_parquet("claims.parquet", columns=cols)
print(len(claims), int(claims.trajectoryT2.sum()), int(claims.trajectoryT1.sum()))

# The counted changes, with the claim they belong to. Rows with a placeholder
# date are already left out of `trajectoryChange`.
history = pd.read_parquet("status_history.parquet")
changes = history[history.trajectoryChange.notna()].merge(
    claims, left_on="claimId", right_on="id", suffixes=("_row", ""))
print(changes.trajectoryChange.value_counts().to_dict())

# Changes that an importer read from an upstream record: neither flag is set.
upstream = changes[(changes.trajectoryChange == "t1")
                   & ~changes.curatedTrajectory & ~changes.enrichedTrajectory]
print(upstream.claimId.nunique())
```

<!-- DRAFT: agent -->
These print the same three counts, the counted changes by type (16,514 of type `t1` and 18,711 of type `t2_only`) and the 10,279 claims whose change comes from an upstream record. <!-- fig: TRJ-11, TRJ-14 --> Data Records says how each layer is selected. The points below say what the columns do not mean.

<!-- DRAFT: agent -->
- A status label describes the standing of a record in the community that keeps it. It is not a judgement that the text is true.
- A claim with one history row has no trajectory, and a row of kind `same_day_relabel` (205,182 rows) is not a change. Count changes with `trajectoryChange`. <!-- fig: HIS-3 -->
- Quote T2 together with T1. 18,711 of the 34,488 T2 claims are retraction notices and repealed acts whose change is documented only by the claim's own record; 15,777 claims are T1. <!-- fig: TRJ-3, TRJ-1, TRJ-2 -->
- `curatedTrajectory` (5,697 claims) and `enrichedTrajectory` (603) mark claims whose changes a language model drafted. A person's review is recorded only where `reviewedBy` names one. <!-- fig: TRJ-5, TRJ-15 --> The rows of an enriched claim may rest on a model's recall; `docs/paper/enrichment-states.csv` in the repository gives the state of the loop for each script. [PENDING: Build 4 re-export: the column that marks the enrichment rows that failed the check]
- The entries of the list of nuclear tests (202 claims) did not all agree with the pages they cite or with Wikipedia's tables; see Technical Validation before using them. <!-- fig: MTH-32 -->
- `verificationStatus` and `humanReviewed` are written by scripts and are not evidence of review.
- `upstreamLicenceStatus` applies to each row: 19,896 claims are share-alike and 16,363 non-commercial, and the terms are unclear for 247,227 and were not checked for 152,518. <!-- fig: REC-13 -->
- Drop history rows with `placeholderDate` (6,640 rows) and mind `claimEmergedPlaceholder` (6,603 claims). <!-- fig: HIS-7, HIS-8 --> The 176,260 undated claims have no history row. <!-- fig: COV-2 --> 154 curated trajectories about events before the common era store the year as a year of the common era. <!-- fig: COV-9 -->
- Order the rows of a claim by `seq` (rows without one last), then `occurredAt`, then `createdAt`: 761 rows have no sequence number. <!-- fig: REC-22 --> On 165 curated trajectories the current label differs from the latest history row. <!-- fig: REC-18 -->
- `claim_relations_context` holds machine-derived links, 76.7 % of all relation rows; 3,316,350 of them are of one type, which pairs records by country and period. <!-- fig: REL-3, REL-7 -->
- 814 roll-call results are listed as under review on the project's corrections page. <!-- fig: COR-8 -->
- `text` is not always a sentence and not always English: for most claims it is a title, alone or with other fields, or the opening of an abstract cut at 500 characters. <!-- fig: MTH-29 --> Email addresses in it were replaced by the marker `[email removed]`.

<!-- DRAFT: agent -->
A result computed from the files should cite the DOI of the version used, and a reference to the dataset as a whole the concept DOI [@er_zenodo]. [PENDING: version DOI]

<!-- No R statement is printed: R was not installed where the statements were run and is not on the list of tools the handoff allows the agent to install. The outline asked for one; the owner decides. -->

## Data Availability

<!-- DRAFT: agent -->
The dataset is available from Zenodo at https://doi.org/10.5281/zenodo.23049991, the concept DOI that covers all versions [@er_zenodo]; the version described here is 2.0.0 ([PENDING: version DOI]). <!-- fig: ID-1, ID-3 --> It is released under the Creative Commons Attribution 4.0 International licence (CC BY 4.0) and can be downloaded without registration. <!-- fig: ID-6 --> Rows derived from sources with share-alike or non-commercial terms are marked in the column `upstreamLicenceStatus`, and those terms apply to them as well. The dataset is listed in the NLM Dataset Catalog under the identifier 0003343544. <!-- fig: ID-4 --> The records can also be browsed at https://epistemic-receipts.vercel.app, which shows the live database and may differ from the archived version. <!-- fig: ID-5 --> [ROBERT WRITES: if you want it, one sentence on whether later versions are planned]

## Code Availability

<!-- DRAFT: agent -->
The code that built the database, exported the release and computed every number in this paper is at https://github.com/contofalskyR/epistemic-receipts under the MIT License. <!-- fig: ID-5, ID-6 --> The state of the code used for this paper will carry the tag `v1.0-paper` ([PENDING: the tag and, if the code is archived, its DOI; Build 4]). The scripts a reader needs are in `scripts/paper/`: `export.ts` writes the files and the manifest, `validate-export.ts` checks them, `release-figures.ts` computes the numbers of this paper from the files, `url-liveness.ts` is the link check, and `annotation-sample.ts` and `annotation-score.ts` draw and score the sample of the label check (seed `er-annotation-2026`). The importers are in `scripts/` (`ingest-*.ts`), the loops and prompts that drove the language models in `scripts/loop-*.sh` and `scripts/corpus-promoter-prompt.md`, and the enrichment scripts in `scripts/enrichments/`. The two checks of rows against their sources are `enrichment-check.ts` and `list-check.ts`, with their verdicts, readings and results in `docs/paper/enrichment-check/` and `docs/paper/list-check/`; `references-check.ts` checks the reference list. The script of one importer is not in the repository (see Methods). <!-- fig: MTH-30 --> The database at the snapshot was PostgreSQL 17.11. The numbers were computed with Node.js 26.10.0 and DuckDB (`@duckdb/node-api` 1.5.6-r.1), and the schema is managed with Prisma 6.19.3. <!-- fig: MTH-13 -->

## References

<!-- STUB: the numbered list is rendered from docs/paper/references.bib in Build 4 -->
The reference list is `docs/paper/references.bib`, with 47 entries. `scripts/paper/references-check.ts` fetched every entry and compared it with its record: 38 were confirmed against the record of their DOI at Crossref or DataCite, against the page at their address or, for the dataset's own record, against the committed copy of its Zenodo metadata. <!-- fig: REF-1 --> The other 9 could not be confirmed, because the site refused the check's client or did not answer, and are marked in the file: [UNVERIFIED — Robert to check: src_hungary_assembly, src_worldbank, src_romania_legislatie, src_planalto, src_pravo_gov_ru, src_officialgazette_ph, src_europeana, src_federal_register, src_constitution_annotated] <!-- fig: REF-1, REF-2 -->

## Funding

<!-- DRAFT: agent -->
During this work I was supported by a teaching assistantship at Rutgers University and by the SOCRATES Research Traineeship of the National Science Foundation ([ROBERT WRITES: NSF award number]). [ROBERT WRITES: check the programme's full name and the acknowledgement wording it requires; say who pays the article processing charge; add the sentence on the funders' role if it is true] <!-- suggested: The funders had no role in the design of the dataset, in its construction or in the writing of this paper. -->

## AI Declaration

<!-- DRAFT: agent -->
I used large language models of the Claude family (Anthropic) to build parts of the dataset and to prepare this paper. Methods gives the procedures; this declaration lists each use with the system, its purpose and the extent of its contribution.

<!-- DRAFT: agent -->
- **Curated trajectories.** `claude-opus-4-8` and `claude-sonnet-4-6`, called by unattended loops through the Claude Code command-line client, chose the events, wrote the texts, drafted the status histories and fetched the sources of the 5,697 curated trajectories. <!-- fig: TRJ-5, MTH-19 --> The check of each source was the model's own. A person's review is recorded on 21 of them. <!-- fig: TRJ-8 -->
- **Enrichment rows.** `claude-opus-4-8`, through the same client, drafted later history rows and their sources for 603 claims of bulk importers: without access to the web for the 189 scripts of the first two days, and with web search and page fetching afterwards. <!-- fig: TRJ-15, MTH-25 --> No person reviewed the rows.
- **Source search.** `claude-haiku-5-5` and `claude-sonnet-5-5`, through the provider's programming interface with its web-search tool, proposed sources for curated transitions. A rule in code accepted 1,148 of them; no person reviewed them. <!-- fig: LLM-4, LLM-6 -->
- **One book.** A script called the Claude Code client, with no model fixed, to extract 16 claims from one book. <!-- fig: LLM-8 -->
- **Code.** Claude Code wrote code for the importers, the export and its validation, the census queries, and the scripts that compute the numbers and draw the figures. Of the 2,421 commits of the repository up to the commit of the export code, 1,403 carry the co-author trailer of a Claude model. <!-- fig: LLM-13 --> Five small importers hold their records as a list in the script (325 claims), and the scripts of four of them were committed with such a trailer. <!-- fig: MTH-32 --> The figures are drawn by code from the released files; none is generated by an image model. [ROBERT WRITES: the working rule names an orchestrating agent that started the coding assistants; say what it was and which model it ran, if it wrote code or data]
- **Checks of rows against their sources.** For this paper Claude Code, with the model Claude Fable 5.2, fetched the pages named by the 289 enrichment rows that had been drafted without web access and judged whether each page supports its row, and read the pages cited by the 325 claims of the five lists held in scripts. <!-- fig: LLM-12, CHK-1, LST-1 --> A program confirmed that each passage it quoted stands in the text that was fetched. No person repeated the judgements. It also fetched the entries of the reference list and compared each with its record. <!-- fig: REF-1 -->
- **Manuscript.** Claude Code, with the models Claude Fable 5.2 and Claude Opus 5.5, prepared the tables of numbers, sorted the importers by the form of their claim text, and drafted the sections of this manuscript and of its Supplementary Information from those tables and from the code. <!-- fig: LLM-12 --> [ROBERT WRITES: which sections you rewrote, what you checked, and any other tool you used on the text]

<!-- DRAFT: agent -->
[ROBERT WRITES: the accountability sentence] <!-- suggested: I reviewed and verified the code and its outputs, revised every section of the text, and take full responsibility for the content of this paper and of the dataset. -->
