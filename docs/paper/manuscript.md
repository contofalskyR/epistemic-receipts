# A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status transitions <!-- fig: ACC-9, JNL-1 -->

<!--
  Data Descriptor for Scientific Data. State after Build 2: Methods, Data Records, Data Availability, Code
  Availability, Funding and the AI Declaration are drafted; the other sections are stubs for Build 3.

  How to read the markers:
    DRAFT: agent        a proposal. Replace the marker with OK: RC when the block is yours.
    STUB: Build 3       a section that is not written yet.
    fig: ID             the row(s) of docs/paper/figures-for-paper.md that carry the numbers before the comment.
    [ROBERT WRITES: …]  a sentence that is a judgement or a fact only you hold. A suggestion, where there is
                        one, sits in a comment beside it.
    [PENDING: …]        a value that does not exist yet (the version DOI, the tag, the annotation results).
    [@key]              a citation key. No reference entry exists yet: Build 3 fetches and checks each one.
  Check the file with: npx tsx scripts/paper/manuscript-check.ts
  Author contributions, Competing interests and Acknowledgements are entered in the journal's submission form
  and are not part of this file; their templates are in docs/paper/statements.md.
  Table and figure numbers follow the order of first citation in the finished paper and are fixed in Build 4:
  Fig. 1 F-structure, Fig. 2 F-examples; Table 1 T-domains, Table 2 T-status, Table 3 T-files, Table 4 T-columns.
-->

<!-- DRAFT: agent -->
Robert Contofalsky^1^

<!-- DRAFT: agent -->
^1^ Department of Psychology, Rutgers University, New Brunswick, NJ, USA. ORCID 0009-0005-4907-4144. Corresponding author: [ROBERT WRITES: the address for correspondence]

## Abstract

<!-- STUB: Build 3 -->
[Build 3: written last, at most 170 words, no URL.]

## Background & Summary

<!-- STUB: Build 3 -->
[Build 3.]

## Methods

<!-- DRAFT: agent -->
I built the dataset between May and December 2026 in one code repository. <!-- fig: MTH-10, ACC-10 --> This section says how the released files were made. The release is a frozen snapshot, and the live database behind the project's site may differ from it. The release has two layers, which I describe and validate separately. The record layer is every released claim with its source link and the status it was assigned when it was imported. The trajectory layer is the subset of claims that carry at least one dated change of status; it is defined under "Status history and the trajectory layer" and is always reported as a pair of counts, T2 and T1.

### Sources and what was taken from them

<!-- DRAFT: agent -->
A claim, in this dataset, is one row of the `claims` file. It stands for one record of a public register or dataset (an act, a roll call, a court opinion, a drug label, a scholarly work, an archive catalogue entry, an indicator value) and holds a text, the date of the upstream event and a status label; a separate file links it to the record's source. The release has 1,690,472 claims written by 174 importers; an importer is a script that reads one upstream source and stamps its claims with a tag (`ingestedBy`). <!-- fig: ACC-8, REC-1 --> The registry of importers names 165 upstream providers; one importer has no entry in it. <!-- fig: REC-2, REC-3 --> A table made for this release assigns each importer to one of ten domains (Table 1). <!-- fig: REC-4 -->

<!-- DRAFT: agent -->
The rules for choosing sources are written in the repository's instruction file (`AGENTS.md`). A source is imported in bulk only if single records of it would be cited directly; a dataset of which only aggregates or third-party analyses would be cited is linked from individual claims instead. A list compiled for an importer must trace, entry by entry, to a record that can be fetched; what a language model recalls is not such a record. An importer whose records cost more to audit than they add is retired. These are working rules, not checks in code, and the second was written after the failure described under "Quality gates, review and corrections".

<!-- DRAFT: agent -->
The importers wrote their claims between 4 May and 19 November 2026; the column `createdAt` gives the time each claim was written. <!-- fig: MTH-2 --> For each importer the `pipelines` file of the release gives the upstream provider, its address where the registry has one, and the status of its licence terms, and a table in the repository (`docs/paper/sources.md`) names the importer's script, which holds the endpoint and the query it sent. Each claim keeps the upstream identifier of its record (`externalId`) where the importer has one, and a link to the record's own page or file where the source provides one, so that a single record can be looked up. Table 1 cites the sources of the 30 importers with 10,000 or more released claims; the largest are OpenAlex, the catalogue of the US National Archives, Voteview, the drug labels of openFDA and the acts of the Hungarian National Assembly. <!-- fig: MTH-1, COV-7 --> The source documents that claims link to sit on 2,242 hosts, 1,073 of them linked from claims outside the curated domain. <!-- fig: SRC-9, SRC-10 -->

<!-- DRAFT: agent --> <!-- fig: COV-D, MTH-1, MTH-28 -->

| Domain (`domain`) | What a record is | Text of a claim (importers) | Sources with 10,000 or more released claims | Other sources (examples) | Importers |
|---|---|---|---|---|---:|
| `legislation_regulation` | an act, a statute, a bill or a rule | the title in the language of the source, alone (48) or with other fields (2); a built sentence that names the act (37); both (1) | Hungarian National Assembly [@src_hungary_assembly]; InfoLEG, Argentina [@src_infoleg]; Czech Parliament [@src_czech_parliament]; Congress.gov, bills and enacted laws [@src_congress_gov]; Normattiva, Italy [@src_normattiva]; BCN, Chile [@src_bcn_chile]; Romanian Government legislative portal [@src_romania_legislatie]; Planalto, Brazil [@src_planalto]; pravo.gov.ru, Russia [@src_pravo_gov_ru]; legislation.gov.uk [@src_legislation_gov_uk]; Official Gazette, Philippines [@src_officialgazette_ph]; Legilux, Luxembourg [@src_legilux] | Sveriges riksdag; WIPO Lex; Deutscher Bundestag | 88 |
| `history_archives` | a catalogue entry of an archival record | the catalogue title with other fields (8) or alone (3); a built sentence (1) | NARA Catalog [@src_nara_catalog]; Japan Center for Asian Historical Records [@src_jacar]; Europeana [@src_europeana] | UK National Archives; Library of Congress collections | 12 |
| `scholarly_literature` | a scholarly work, a retraction notice, a prize | the opening of the abstract, or the title (2); a built sentence (5) | OpenAlex, two importers [@src_openalex]; Crossref, retraction notices [@src_crossref_retractions] | Nobel Foundation | 7 |
| `medicine_health` | a drug label, an approval, a term of a terminology, a grant, a trial registration | a built sentence or labelled statement (10) | openFDA [@src_openfda]; Drugs@FDA [@src_drugsatfda]; RxNorm [@src_rxnorm]; NIH RePORTER [@src_nih_reporter]; ClinicalTrials.gov [@src_clinicaltrials_gov]; MeSH [@src_mesh] | FDA adverse event counts through openFDA | 10 |
| `legislative_votes` | a roll call | a built sentence (2); the title of the vote (1) | Voteview [@src_voteview] | European Parliament | 3 |
| `international_governance` | an indicator value, a sanctions-list entry, a conflict record | a built sentence (6) | World Bank Open Data [@src_worldbank]; V-Dem [@src_vdem]; OFAC SDN list [@src_ofac_sdn] | UCDP; filings under the US Foreign Agents Registration Act | 6 |
| `natural_sciences_technology` | an entry of a reference dataset or an event catalogue | a built sentence or labelled statement (18) | ChEBI [@src_chebi] | GCAT; NASA Exoplanet Archive; USGS Earthquake Hazards Program | 18 |
| `courts` | an opinion, a judgment or a case | a built sentence (9); the case name alone (1) or with other fields (3) | none | European Court of Human Rights; CourtListener; International Court of Justice | 13 |
| `economics_finance` | a campaign-finance total, a filing | a built sentence (6) | none | Federal Election Commission; SEC EDGAR | 6 |
| `curated_editorial` | an LLM-drafted, source-linked curated trajectory; a claim of the earliest case studies; a claim extracted from one book | a sentence written for the claim (11) | none | nine seed scripts (see "LLM-drafted, source-linked curated trajectories") | 11 |

<!-- DRAFT: agent -->
**Table 1.** Domains of the release, the kind of upstream record in each, the form of the claim text, and the sources. The `pipelines` file of the release lists every importer with its upstream provider, its address where the registry has one, and its licence status.

### From record to claim

<!-- DRAFT: agent -->
The text of a bulk importer's claim takes one of three forms, and which one depends on the importer. No column records the form, so the importers were sorted by reading two sampled claims of each and the line of its script that builds the text. A language model did the sorting (see the AI Declaration), and the table is in the repository (`docs/paper/claim-text-forms.csv`).

<!-- DRAFT: agent -->
For 94 importers, with 35.4 % of the claims, the importer builds a sentence or a labelled statement from fields of the record. <!-- fig: MTH-27 --> The Voteview importer, for example, builds its sentence from the chamber, the vote counts, the description of the question, the numbers of the Congress and the roll call, the date and the result: "The U.S. Senate voted 59-41 on '(… SENATE REJECTED THE MOTION TO INVOKE CLOTURE ON THE MOTION TO PROCEED TO CONSIDER S. 1873 …)' (Congress 105, Roll Call 560, 1998-09-09) — failed." <!-- fig: EX-1 -->

<!-- DRAFT: agent -->
For 53 importers, with 21.5 % of the claims, the text is the record's own title or name and nothing else, in the language in which the source gives it. Most of them import legislation: "Loi du 7 mars 1850 autorisant des avances sur pensions à accorder éventuellement." <!-- fig: MTH-27, EX-3 --> For 13 importers, with 22.4 %, the title stands with other fields of the record, such as the archive, a creator, a number or a date. Most of them import archive catalogues: "'Letter from Secretary of State Edmund Randolph' — archived at NARA, Record Group 59". <!-- fig: MTH-27, EX-4 --> [ROBERT WRITES: in what sense a title is a claim] <!-- suggested: A text of these two kinds names a record. What the row asserts is that the record exists with that title, date and source. -->

<!-- DRAFT: agent -->
For the two OpenAlex importers, with 20.4 % of the claims, the text is taken from the work itself: the opening of its abstract, cut at 500 characters, or its title. <!-- fig: MTH-27, MTH-29 --> In the larger of the two importers 207,793 claims carry the opening of an abstract and 110,982 the title. <!-- fig: MTH-29 --> One importer of 10 claims has texts of two of these forms. The remaining 0.3 % of the claims are sentences written for the dataset; they are described at the end of this sub-section. <!-- fig: MTH-27 -->

<!-- DRAFT: agent -->
Besides its text, a claim stores the importer's tag, the upstream identifier, the date of the upstream event (`claimEmergedAt`) with its precision (day, month, quarter or year) and the record's remaining fields as JSON (`metadata`). `claimType` is a coarse label that an importer may set; the database default is EMPIRICAL. `domain` is derived at export time from the domain table (`docs/paper/domain-map.csv`).

<!-- DRAFT: agent -->
No script of a bulk importer in the repository calls a language model: the text, the date and the status assigned at ingest are computed from the record by code. <!-- fig: LLM-7 --> The script of one importer is not in the repository, so the same cannot be shown for its 9,984 claims, which were written on 20 May 2026 and whose texts are case names of the European Court of Human Rights. <!-- fig: MTH-30 -->

<!-- DRAFT: agent -->
Nearly all importers download their records when they run, from an interface of the source, a bulk file or its pages. Some hold a list of identifiers in the script and fetch each record, for example accession numbers of GenBank, compounds of PubChem and case pages of the International Criminal Court. Five small importers hold the records themselves, as a list written into the script with the address of the page that an entry, or the whole list, was taken from: 202 nuclear weapons tests, 88 constellations, 28 bodies of the solar system, 5 resolutions of the International Astronomical Union and 2 record groups of the Stasi Records Archive, 325 claims in all. <!-- fig: MTH-32 --> The two scripts that hold the first four lists were committed with a coding assistant's co-author trailer (see the AI Declaration). Comments in the scripts say that every entry traces to a page that can be fetched; the checks themselves are not recorded.

<!-- DRAFT: agent -->
Three kinds of claim were not written by a bulk importer. The first is the 5,697 LLM-drafted, source-linked curated trajectories described below. <!-- fig: TRJ-5 --> The second is 23 claims of the project's earliest case studies, written in May 2026; their tag, `manual`, is the default value of the column and not a record of how they were entered. The texts of 22 of them stand in scripts of the repository, and `reviewedBy` names me on 22. The record does not say who worded them: 3 of the 4 commits to the two seed scripts that hold most of them carry a coding assistant's co-author trailer. <!-- fig: MTH-24 --> The third is 16 claims that a script extracted from one book by calling a language model. <!-- fig: LLM-8 -->

### The status vocabulary and the status assigned at ingest

<!-- DRAFT: agent -->
Every claim carries one label from a vocabulary of seven values (the column `epistemicAxis`; the enumeration `FactStatus` in `prisma/schema.prisma`). Table 2 gives each value with the definition that the project's site prints (`components/EpistemicLegend.tsx`) and the ways it is assigned. The site's glossary (`app/glossary/page.tsx`) has longer definitions, and they differ from the importers' rules in a way that matters for reading the data: the glossary gives an enacted law and an issued judgment as examples of RECORDED, while the importers label both SETTLED. The printed definition of CONTESTED mentions retraction, while the importers label a retraction REVERSED. The data follow the importers' rules.

<!-- DRAFT: agent -->
For a claim of a bulk importer the label is the output of a fixed rule for the whole importer, not a judgement about the individual record. A table in the code (`PIPELINE_TEMPLATES` in `scripts/ingest-auto-trajectories.ts`) gives each importer one status, one ratifying community and one sentence of reason. Of the 163 importers with released claims that have such a rule, 109 start their claims as SETTLED, 51 as RECORDED and 3 as REVERSED. <!-- fig: MTH-4 --> The same script writes the claim's first history row, with that status, on the date of the upstream event. The other eleven importers are the nine seed scripts of the curated trajectories and two small writers, which set their own first rows. <!-- fig: MTH-18 -->

<!-- DRAFT: agent -->
The first history row records the status assigned at ingest. It is not a transition, and nothing in this paper counts it as one. 1,514,196 claims have a first row, and for 1,273,213 of them it is the only row. <!-- fig: REC-5, REC-7 --> The script writes no row without a date from the record, so a claim whose record has no date has no history row; it carries the label that its importer's rule gives. 176,276 claims have no history row: 176,259 are undated, and 17 were imported after history rows were last written. <!-- fig: REC-6 -->

<!-- DRAFT: agent -->
For two kinds of claim a later script put an earlier row in front of the one the rule wrote (`scripts/bulk-promote-corpus.ts`, `scripts/event-pipelines/nz-repealed-prepend.ts`). A retraction notice now starts as RECORDED on the publication date of the retracted work, which a separate script had added to the notice's metadata, and a repealed act starts as SETTLED on the date it was enacted (18,722 claims). <!-- fig: MTH-17, HIS-4 -->

<!-- DRAFT: agent -->
For nine importers the first of those scripts also added a row that moves every claim from RECORDED to SETTLED on the date of its own first row; six of the nine have claims in the release, mainly roll calls of the US Congress and drug labels. <!-- fig: MTH-5 --> The release holds 205,182 such rows and marks them `rowKind = 'same_day_relabel'`. <!-- fig: HIS-3 --> They apply a change of labelling convention to whole importers, carry no source and no later date, and are never counted as a change of status.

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
**Table 2.** The seven status values. Definitions are quoted from `components/EpistemicLegend.tsx`; the rules are those of `scripts/ingest-auto-trajectories.ts` and of the scripts named in this section and the next. "Enriched claims" are defined under "Per-claim enrichment of bulk claims by a language model".

### Status history and the trajectory layer

<!-- DRAFT: agent -->
A history row says that on a date a claim's status went from one value to another in a named community. It has a from-status (empty on a claim's first row), a to-status, a date with a precision, a ratifying community (expert literature, institutional, judicial, public or market), a sentence of reason and, optionally, a source document of its own (`sourceId`). The release has 1,756,163 history rows, and no claim has more than 4. <!-- fig: HIS-1, HIS-10 -->

<!-- DRAFT: agent -->
The export sorts every row into one of five kinds (`rowKind`). The first row of a claim (1,514,196 rows) and the same-day relabel (205,182) are described above. <!-- fig: HIS-2, HIS-3 --> The other three kinds are later rows. A retraction or repeal entry (18,722 rows) is the change to REVERSED on a retraction notice or a repealed act. Such a claim has two dates: the earlier (publication of the work, enactment of the act) is the claim's first row and the later (retraction, repeal) is this row. The row names no source; the claim's own source link documents it. <!-- fig: HIS-4 --> A sourced row (17,952 rows) names a source document of its own. <!-- fig: HIS-5 --> The remaining 111 later rows name no source; 105 of them record that a bill in the US Congress was enacted or failed, and were written by a bulk script (`scripts/bulk-promote-corpus.ts`) from the status that the importer stored. <!-- fig: HIS-6, HIS-11 -->

<!-- DRAFT: agent -->
Sourced rows on claims of bulk importers come from two procedures. In the first, a script reads a dated upstream record of an event and attaches it to the claim it concerns by an identifier: a retraction notice joined to the retracted work by DOI (`scripts/populate-retraction-curves.ts`, `scripts/event-pipelines/openalex-retraction-join.ts`); a Federal Register notice that withdraws approval of a drug application, joined by application number and used only where the stated ground is safety or efficacy (`fda-withdrawals.ts`) [@src_federal_register]; a removal notice of the US sanctions list, matched on the exact name or a listed alias (`ofac-delistings.ts`) [@src_ofac_recent_actions]; an entry of the Library of Congress table of Supreme Court decisions overruled by later decisions, matched by reporter citation or by case name and year (`scotus-overrulings.ts`) [@src_constitution_annotated]; and an entry of the NASA Exoplanet Archive's list of removed targets (`exoplanet-retractions.ts`) [@src_nasa_exoplanet_archive]. A record that cannot be matched or dated goes to a residue file and not into the database. The second procedure is the per-claim enrichment by a language model described below.

<!-- DRAFT: agent -->
The trajectory layer is defined on these rows by the export script (`scripts/paper/export.ts`), after rows with a placeholder date are set aside. A row counts as a change if its to-status differs from that of the row before it and its date is strictly later. A change is of type `t1` if the row names a source of its own. It is of type `t2_only` if the row names no source, the claim belongs to an importer of retraction notices or repealed acts, and the claim is linked to a source with a URL. T1 is the set of claims with at least one `t1` change, and T2 is the set of claims with at least one change of either type. The release has 34,488 T2 claims (2.04 % of the released claims), of which 15,777 are T1 (0.93 %). <!-- fig: TRJ-1, TRJ-2 --> The 18,711 claims that are in T2 and not in T1 are retraction notices and repealed acts: their change is documented by the claim's own record and not by a separate document. <!-- fig: TRJ-3 --> In the definition of T1, "a source of its own" means only that a document is attached to the row of the change. It says nothing about what kind of document that is or how it was found.

<!-- DRAFT: agent -->
A T1 change has one of three origins, and the release marks which. Of the 15,777 T1 claims, 10,279 carry a change that an importer read from an upstream record, 421 carry one that a language model drafted in a per-claim script (`enrichedTrajectory`), and 5,077 are LLM-drafted, source-linked curated trajectories (`curatedTrajectory`); T2 holds these and the 18,711 claims above. <!-- fig: TRJ-2, TRJ-14, TRJ-13, TRJ-7, TRJ-3 -->

<!-- DRAFT: agent -->
T2 counts claims, not events, and so does T1. Where a retraction notice and the work it retracts are both claims, one retraction is counted on two claims: on the notice, which is in T2 only, and on the work, which is in T1. That is the case for 6,403 retractions, and a relation of type REVERSED links each such pair. <!-- fig: TRJ-23 -->

<!-- DRAFT: agent -->
A date of 1 January 1970, or a date later than the snapshot, is a placeholder left where an importer had no date. The export flags such dates (`placeholderDate` on 6,640 history rows; `claimEmergedPlaceholder` on claims) and sets the rows aside before changes are counted. <!-- fig: HIS-7 -->

### LLM-drafted, source-linked curated trajectories

<!-- DRAFT: agent -->
The curated set is 5,697 claims whose texts and status histories were drafted by large language models. <!-- fig: TRJ-5 --> They were written by seven loops that ran unattended (`scripts/loop-settling-curve*.sh`, added to the repository between 16 June and 2 July 2026): two for history and one each for medicine, law, climate science, astronomy and nutrition. <!-- fig: MTH-19 --> Each pass of a loop called a model through a command-line client with a fixed prompt and a rotating focus (an era, a region or a subfield). The prompt asked the model to propose three to five dated events that were not yet in the seed file; to fetch at least one source for each and confirm that the page supports the event and its date; to discard a candidate with no source it could confirm; and to write the remaining entries into a seed script, run that script against the database and commit it. In five of the loops one model (`claude-opus-4-8`) did the research, a second (`claude-sonnet-4-6`) wrote and ran the entry, and the first then reviewed what had been committed, with one automatic correction. The two history loops used the first model for every step. <!-- fig: MTH-19 -->

<!-- DRAFT: agent -->
The events were therefore chosen by the model and not drawn from an upstream list, and the check of each source was the model's own: no code and no person confirmed it, and its outcome is not recorded per row. The instruction to check a source entered the prompt of the earliest loop on 17 June 2026, after 490 of the curated trajectories had been written. <!-- fig: MTH-20 --> 5,372 of the 5,697 were written in June 2026. <!-- fig: MTH-21, TRJ-5 --> The loops made 1,114 of the 1,134 commits to the seed scripts; apart from the loop scripts, the only record of the model is the co-author trailer on 745 of those 1,134 commits. <!-- fig: MTH-22, LLM-1 -->

<!-- DRAFT: agent -->
"Source-linked" means that each change in a curated trajectory names a source document on its row. It does not mean that a person checked the link. The column `reviewedBy` names a person on 21 curated trajectories. <!-- fig: TRJ-8, MTH-23 --> A curated trajectory's label is a field of its seed entry and is written apart from its history rows.

<!-- DRAFT: agent -->
5,263 curated trajectories have two or more dated rows, and 5,077 meet T1; within the curated set T1 and T2 are the same claims. <!-- fig: TRJ-6, TRJ-7 --> For 2,612 of their 5,645 counted changes the source on the row is a Wikipedia article, and for 2,385 curated trajectories every counted change rests on one. <!-- fig: TRJ-17, TRJ-19 --> The source search described below was run to find other documents for such transitions.

### Per-claim enrichment of bulk claims by a language model

<!-- DRAFT: agent -->
Between 2 and 24 July 2026 another loop (`scripts/loop-corpus-promoter.sh`) gave a language model one claim of a bulk importer at a time and asked for dated events in the claim's history (`claude-opus-4-8` by default; the model is not stored per row). <!-- fig: MTH-9, MTH-8 --> For a drug the prompt asked for the first published clinical evidence, adoption in a guideline and any later safety warning or withdrawal; for a bill, for its passage or failure and any later repeal; for a scholarly work, for a challenge or a failed replication and its resolution by a review or a retraction. Where the model reported an event it returned a script that adds history rows and their sources to the claim. The loop checked the form of the script, ran it against the database and committed it (`scripts/enrichments/`, 602 scripts, one per claim). <!-- fig: MTH-9 --> The loop has no step at which a person approves a row.

<!-- DRAFT: agent -->
What these rows rest on depends on when a script was written; a table in the repository lists every script with its date and the state of the loop (`docs/paper/enrichment-states.csv`). On 2 and 3 July the loop's call gave the model no access to the web. Its prompt asked for sources the model was confident existed ("Only include URLs you are confident exist"), and no code fetched an address. The 189 scripts of those two days concern drug labels (161), scholarly works (15), bills of the US Congress (11) and two other claims. <!-- fig: MTH-25 --> Their rows and the addresses of their sources were therefore written from the model's recall, and no step checked them. From 5 July the call granted web search and page fetching, and the prompt asked for an address that the model had verified to resolve (2 scripts); from 12 July the loop's code also checked that each address answered (411 scripts). <!-- fig: MTH-25 --> In its last state the loop chose among works of OpenAlex with a single history row, a date more than 2 years before the run, no retraction flag and at least 5,000 recorded citations, most cited first. <!-- fig: MTH-26 -->

<!-- DRAFT: agent -->
The release marks 603 claims with the derived column `enrichedTrajectory`: the 602 and one more whose history carries a source with an enrichment tag. <!-- fig: TRJ-15 --> 435 of them have a later row that names a source and 4 a later row that names none; the other 164 show no row from their script, and a script in the folder is no proof that it ran. 421 of the 603 meet T1, 154 of them through scripts of the first two days. <!-- fig: TRJ-15, TRJ-13, MTH-25 --> Outside the curated set these scripts are the origin of 174 of the 178 claims labelled CONTESTED. <!-- fig: TRJ-16 --> Each script set the tag of the sources it wrote. Most of those tags begin `enrich` (646 sources); the sources written by the event scripts of the previous section carry a tag that begins `event:` (312). <!-- fig: SRC-13 -->

### Source search for curated transitions by a language model

<!-- DRAFT: agent -->
In October 2026 a script (`scripts/source-transitions.ts`) asked a language model with a web-search tool for a primary source of each of 5,518 curated transitions whose source was a Wikipedia article or was missing. <!-- fig: LLM-3, LLM-11, MTH-10 --> It asked `claude-haiku-5-5` first and `claude-sonnet-5-5` only where the first answer could not be used: no source, a malformed answer, a Wikipedia page, or an address that was not among the search results. <!-- fig: LLM-6 --> For each transition the model returned an address, an excerpt quoted from the page and a confidence score.

<!-- DRAFT: agent -->
A proposed source was accepted only by a rule in code (`autoReviewDecision` in `scripts/lib/transition-sourcing.ts`). The rule accepts a source if the page was fetched with an HTTP status of 2xx, if the excerpt match is at least 0.6, if the excerpt is not catalogue metadata, and if the model's confidence is at least 0.5. <!-- fig: MTH-6 --> The excerpt match is the share of the 24-character windows of the excerpt, taken every 12 characters, that occur in the text of the page once case, accents, punctuation and spaces are removed. <!-- fig: MTH-7 --> The rule rejects a source only for a dead link (HTTP 404 or 410, or a domain that does not resolve). <!-- fig: MTH-6 --> Everything else stays a candidate.

<!-- DRAFT: agent -->
The rule accepted 1,148 sources, 809 on a page the script fetched itself and 339 on a page fetched through the model provider's web-fetch tool. <!-- fig: LLM-4, LLM-10 --> It rejected 88 and left 4,209 as candidates; for 73 transitions the model found no source. <!-- fig: LLM-9, LLM-5 --> No person accepted or rejected any of them. The accepted sources are in the release as 1,040 source rows and 1,119 links on 972 claims, tagged `claude_sourcing_v1` in the column `ingestedBy`; the candidates and the model named for each are in a table that is not part of the release. <!-- fig: SRC-12 --> An accepted source is linked to the claim. It does not replace the source on the history row, so the search changed neither T1 nor T2. Of the 2,385 curated trajectories whose every counted change rests on a Wikipedia article, 1,050 have a link to another document with an address, 801 of them from this search, and 1,335 have none. <!-- fig: TRJ-19, TRJ-20 -->

### Source links and relations between claims

<!-- DRAFT: agent -->
A link between a claim and a source document is a row of the `edges` file (1,652,739 rows). <!-- fig: SRC-3 --> Most bulk importers write one link per claim, to the page or file of the upstream record; Technical Validation counts the claims without one. The type of that link is FOR or CITES, and which of the two an importer writes is a convention of that importer. The source search writes CITES. The other six types are rare. <!-- fig: SRC-11 -->

<!-- DRAFT: agent -->
Relations between claims are shipped as two files because they were made in two ways. The file `claim_relations` (1,085,347 rows) holds links taken from an upstream record or made by matching an identifier: the reference lists and related works of OpenAlex; a retracted work and its retraction notice, matched by DOI and stored in both directions (REVERSED and CONTRADICTS); a roll call and the enacted law it concerns, matched by bill number; a grant and a work it funded; a trial registration and a work that reports it. <!-- fig: REL-1, REL-6 --> The file `claim_relations_context` (3,575,794 rows) holds links that a script derived from a name, a text match or a window of time; most of them pair an act with indicator values for the same country and years. <!-- fig: REL-2, REL-7 --> The column `linkKind` records which of four ways made a link: an upstream record, an identifier match, a name or text match, or a time window. <!-- fig: REL-5 --> A context link states that two records share a name, or a country and a period, and nothing more.

### Quality gates, review and corrections

<!-- DRAFT: agent -->
Most importers can be run without writing: 170 of the 180 importer scripts in the repository read a dry-run switch. The 10 without one include the importers of OpenAlex and Voteview, the largest and the third-largest source. <!-- fig: MTH-3, COV-7 --> From 7 July 2026 a single routine (`lib/transition-contract.ts`) was available for writing later rows: it refuses a row without a date from a document, checks that the row follows from the claim's last status, fetches the address of the row's source unless the caller opts out, and numbers the row. The event scripts use it; the enrichment scripts and the seed scripts do not. <!-- fig: MTH-10 --> A written working rule of 10 July 2026 (`specs/OPENCLAW-DATA-DOCTRINE.md`) sets the sequence of probe, dry run, census, pilot, approval, execution and audit for every change to the database, and requires my approval before a write. <!-- fig: MTH-10 --> It is a rule for me and for the coding agents I worked with, not a check in code. The release holds no record of which batches a person inspected, and the loops described above had no approval step.

<!-- DRAFT: agent -->
The column `verificationStatus` is written by importer code. It labels the importer's own gate and is not the outcome of a review. <!-- fig: REC-8 --> `humanReviewed` is true on 837 claims; a script set it on 794 of them, and `reviewedBy` names a person on 43. <!-- fig: REC-10, REC-11, REC-12 -->

<!-- DRAFT: agent -->
A correction changes the claim and adds a record to `metadata.corrections` with the value before, the value after, the batch and the date. It never adds a history row, so a correction cannot be mistaken for a change of status. The release records four batches. Two are from October 2026: the full text of vote descriptions that the template had cut short (85,987 claims) and a correction to Senate cloture votes (475). Two were applied on the day of the export: 161,116 undated claims received the label with which their importer's dated claims start (or, where an importer has no dated claim, the label of its rule), in place of an older default or of no label, and 331 claims received the label of their own latest history row. <!-- fig: COR-2 --> The site's corrections page (`/corrections`) describes each batch.

<!-- DRAFT: agent -->
One importer was retired after it failed. It was added on 5 May 2026 and wrote claims about US patents from a list compiled from a language model's recall, because the patent office's interface was not available. <!-- fig: MTH-10 --> The same day at least two patent numbers of its first run were found to point to unrelated patents, and the rule that a compiled list must trace to a record that can be fetched was written. A later audit found a patent with the right number and the title and inventors of another patent, and citations of court cases in the assignee field of one group of records. The importer was retired on 12 May 2026. <!-- fig: MTH-10 --> All 182 of its claims are marked DEPRECATED in the database and are left out of the release. <!-- fig: ACC-7 -->

### Licence review and exclusions

<!-- DRAFT: agent -->
The terms of the upstream sources were read on 24 October 2026 and recorded, with the page each statement came from, in `docs/paper/upstream-licences.csv`. <!-- fig: MTH-15 --> Twelve importers are left out of the release with their 66,949 claims. <!-- fig: ACC-4, ACC-5 --> For eleven the terms of the source restrict reuse or redistribution: indicators of the WHO Global Health Observatory, the WHO list of essential medicines, ICD-11, SIPRI military expenditure, FRED series, resolutions and treaties of the United Nations, OMIM, and share-trade disclosures of members of the US Congress obtained from a commercial provider. The twelfth is the legislation of Cyprus, for which the terms were not found and a third party reports a bar on redistribution. <!-- fig: ACC-6 --> Every other importer is released, and each of its claims carries the status of the upstream terms (`upstreamLicenceStatus`): open for 67 importers, share-alike for 2, non-commercial for 15, unclear for 16, and not checked for 74. <!-- fig: REC-13 --> The release as a whole is under CC BY 4.0. For rows marked share-alike or non-commercial the upstream terms apply as well, and rows marked unclear or not checked are unresolved.

### Export and freeze

<!-- DRAFT: agent -->
The release was exported on 24 December 2026 in one read-only transaction at the isolation level REPEATABLE READ, through a database role that cannot write. <!-- fig: ACC-10, MTH-16 --> The one importer that ran on a schedule, a daily fetch of new opinions of the US Supreme Court, had been taken off the schedule the day before. <!-- fig: MTH-11 --> At the snapshot the claim table held 1,758,122 rows. The release leaves out the 519 rows marked deleted (duplicates retired by correction batches), the 66,949 claims of the twelve excluded importers and the 182 retired patent claims, which leaves 1,690,472. <!-- fig: ACC-1, ACC-2, ACC-5, ACC-7, ACC-8 -->

<!-- DRAFT: agent -->
A history row, a source, a link or a relation is exported only if it belongs to a released claim. The derived columns (`rowKind`, `placeholderDate`, `trajectoryChange`, `trajectoryT1`, `trajectoryT2`, `curatedTrajectory`, `enrichedTrajectory`, `domain`, `linkKind` and the two licence columns) are computed by the export script from the rules given above and are marked as derived in the data dictionary. 39 tables of the database are not exported; they serve the site (feedback, saved queries, watched topics) or hold other material, among it the votes of individual members, embeddings and the candidates of the source search. <!-- fig: MTH-14 --> A validator (`scripts/paper/validate-export.ts`) then checks the files: the checksums against the manifest, equal row counts in the two formats, referential integrity, the absence of deprecated or excluded claims, the consistency of the derived flags, and the absence of strings that look like email addresses. Technical Validation gives its results.

### Personal data

<!-- DRAFT: agent -->
The dataset was built from public records and holds no data collected from participants. Public records name people: authors, legislators, judges, parties to cases, registered agents and persons on the US sanctions list. Email addresses found in the text of 134 claims and in the metadata of 8 were replaced by the marker `[email removed]`. <!-- fig: RED-1 --> No importer reads a social-media platform; three source links of curated trajectories point to recordings on a video-sharing site. <!-- fig: MTH-12 --> The tables that hold messages and saved searches of the site's users are not exported. <!-- fig: MTH-14 -->

### Use of large language models

<!-- DRAFT: agent -->
Large language models were used in five ways, each described above and summarised in the AI Declaration.

<!-- DRAFT: agent -->
- They drafted the 5,697 curated trajectories, including the choice of the events. <!-- fig: TRJ-5 -->
- They drafted later history rows for 603 claims of bulk importers, 164 of which carry no such row in the release; 189 of the scripts were drafted without access to the web. <!-- fig: TRJ-15, MTH-25 -->
- They proposed sources for curated transitions; a rule in code accepted 1,148 of them. <!-- fig: LLM-4 -->
- One script used a model to extract 16 claims from a book. <!-- fig: LLM-8 -->
- Coding assistants wrote code for the importers, the export, the validation and the figures and, with that code, lists of records that small importers hold in their scripts (see "From record to claim"). An assistant prepared the tables of numbers, sorted the importers by the form of their claim text and drafted parts of this manuscript. <!-- fig: MTH-32 -->

<!-- DRAFT: agent -->
For every other claim whose importer script is in the repository, the text, the date and the status assigned at ingest were computed by code from the upstream record. <!-- fig: LLM-7, MTH-30 -->

## Data Records

<!-- DRAFT: agent -->
The dataset is archived at Zenodo under the concept DOI 10.5281/zenodo.23049991, which resolves to the latest version [@er_zenodo]. <!-- fig: ID-1 --> This paper describes version 2.0.0 ([PENDING: version DOI, assigned when the version is published]). <!-- fig: ID-3 --> The earlier version, 1.0.0 of 30 September 2026, is a single database dump and is not described here. <!-- fig: ID-2 --> The data are released under CC BY 4.0, and each claim also carries the status of the terms of its upstream source (`upstreamLicenceStatus`; see Methods). The snapshot was taken on 24 December 2026. <!-- fig: ACC-10 -->

<!-- DRAFT: agent -->
Version 2.0.0 consists of seven tables, each as an Apache Parquet file and as a gzip-compressed CSV file with the same rows and columns, and of three documents: `MANIFEST.json`, `DATA_DICTIONARY.md` and `README_DATA.md` (Table 3). <!-- fig: ID-3, FIL --> The manifest records the size, the row count and the SHA-256 checksum of every file and, for the release as a whole, the time of the snapshot, the commit of the export code, the rules of exclusion with their counts, the tables left out and the number of empty values in every column. Timestamps are ISO 8601 in UTC, and JSON columns are stored as JSON strings.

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
**Table 3.** Files of version 2.0.0. The 16 files and the manifest take 936.0 MB together. <!-- fig: FIL, ID-3 --> The README's size changes when the version DOI is written into it.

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
| `trajectoryT2`, `trajectoryT1` (derived) | `claims` | The claim has at least one counted change; at least one whose row names a source of its own. Report both |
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
**Table 4.** Columns whose names are particular to this dataset. "Derived" columns are computed by the export script and do not exist in the database.

<!-- DRAFT: agent -->
The two layers are selected as follows. The record layer is every row of `claims`. The trajectory layer is the rows of `claims` with `trajectoryT2 = true`, and within it those with `trajectoryT1 = true`; the rows of `status_history` that put a claim in it are those with a value in `trajectoryChange`. A claim's first row (`rowKind = 'first'`) is the status assigned at ingest and is never a change, and neither is a row of kind `same_day_relabel`. `curatedTrajectory` and `enrichedTrajectory` mark the claims whose changes a language model drafted; a T1 claim with neither flag has its change from an upstream record, and a claim in T2 that is not in T1 is a retraction notice or a repealed act.

<!-- DRAFT: agent -->
The roll call quoted in Methods shows the difference between the layers. It has two history rows: its first row, RECORDED on 9 September 1998, and a same-day relabel to SETTLED on the same date. <!-- fig: EX-2 --> It is in the record layer and not in the trajectory layer. Figure 2 shows the stored rows of a few claims that are in the trajectory layer, as an illustration of the row structure. [PENDING: the examples of Figure 2, chosen by a committed script in Build 4 and confirmed by the author]

<!-- DRAFT: agent -->
The release does not contain the claims of the twelve excluded importers, the deleted claims, the retired patent claims, the candidates of the source search, or the 39 tables of the database that the manifest lists as left out. <!-- fig: ACC-4, MTH-14 --> Counts, distributions and the results of checks are in Data Overview and Technical Validation.

## Data Overview

<!-- STUB: Build 3 -->
[Build 3: one paragraph and two figures.]

## Technical Validation

<!-- STUB: Build 3 -->
[Build 3.]

## Usage Notes

<!-- STUB: Build 3 -->
[Build 3.]

## Data Availability

<!-- DRAFT: agent -->
The dataset is available from Zenodo at https://doi.org/10.5281/zenodo.23049991, the concept DOI that covers all versions [@er_zenodo]; the version described here is 2.0.0 ([PENDING: version DOI]). <!-- fig: ID-1, ID-3 --> It is released under the Creative Commons Attribution 4.0 International licence (CC BY 4.0) and can be downloaded without registration. <!-- fig: ID-6 --> Rows derived from sources with share-alike or non-commercial terms are marked in the column `upstreamLicenceStatus`, and those terms apply to them as well. The dataset is listed in the NLM Dataset Catalog under the identifier 0003343544. <!-- fig: ID-4 --> The records can also be browsed at https://epistemic-receipts.vercel.app, which shows the live database and may differ from the archived version. <!-- fig: ID-5 --> [ROBERT WRITES: if you want it, one sentence on whether later versions are planned]

## Code Availability

<!-- DRAFT: agent -->
The code that built the database, exported the release and computed every number in this paper is at https://github.com/contofalskyR/epistemic-receipts under the MIT License. <!-- fig: ID-5, ID-6 --> The state of the code used for this paper will carry the tag `v1.0-paper` ([PENDING: the tag and, if the code is archived, its DOI; Build 4]). The scripts a reader needs are in `scripts/paper/`: `export.ts` writes the files and the manifest, `validate-export.ts` checks them, `release-figures.ts` computes the numbers of this paper from the files, `url-liveness.ts` is the link check, and `annotation-sample.ts` and `annotation-score.ts` draw and score the sample of the label check (seed `er-annotation-2026`). The importers are in `scripts/` (`ingest-*.ts`), the loops and prompts that drove the language models in `scripts/loop-*.sh` and `scripts/corpus-promoter-prompt.md`, and the enrichment scripts in `scripts/enrichments/`. The script of one importer is not in the repository (see Methods). <!-- fig: MTH-30 --> The database at the snapshot was PostgreSQL 17.11. The numbers were computed with Node.js 26.10.0 and DuckDB (`@duckdb/node-api` 1.5.6-r.1), and the schema is managed with Prisma 6.19.3. <!-- fig: MTH-13 -->

## References

<!-- STUB: Build 3 -->
[Build 3: `docs/paper/references.bib`. No entry exists yet. Every citation key in this file is a placeholder for a reference that Build 3 fetches and checks against its title and authors, or marks as unverified for Robert to check.]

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
- **Manuscript.** Claude Code, with the models Claude Fable 5.2 and Claude Opus 5.5, prepared the tables of numbers, sorted the importers by the form of their claim text, and drafted sections of this manuscript from those tables and from the code. <!-- fig: LLM-12 --> [ROBERT WRITES: which sections you rewrote, what you checked, and any other tool you used on the text]

<!-- DRAFT: agent -->
[ROBERT WRITES: the accountability sentence] <!-- suggested: I reviewed and verified the code and its outputs, revised every section of the text, and take full responsibility for the content of this paper and of the dataset. -->
