# Supplement

<!--
  Supplement to the Data Descriptor (docs/paper/manuscript.md). Written in Build 3, when Methods was brought
  under 3,000 words by moving text here (the owner's decision of 2026-12-24, decisions.md §1c item 5).
  It is not a Supplementary Information file of the journal: by the owner's decision of 2026-12-24
  (decisions.md §1d item 3) it is a document of the dataset's Zenodo record, rendered as Supplement.pdf by
  scripts/paper/build-manuscript.sh, and Methods cites it there.
  The paragraphs of Notes 1 to 9 are the paragraphs of Methods as Build 2 left them; Notes 10 and 11 are new.
  Build 4 brought every number to the release of 2026-12-25 and added what that release does with the two checks.
  The markers are those of the manuscript. The table of importers is written by scripts/paper/release-figures.ts.
  Check the file with: npx tsx scripts/paper/manuscript-check.ts --manuscript docs/paper/supplement.md
-->

<!-- DRAFT: agent -->
Supplement to the Data Descriptor "A cross-domain corpus of 1.7 million source-linked claims with dated epistemic-status transitions", kept as a document of the dataset's record at Zenodo (`Supplement.pdf`). <!-- fig: ACC-9 --> It holds the detail of Methods that is needed to repeat a step and is not needed to judge the data: the scripts and their rules, the wording of the prompts, the batches, the two checks made for this paper, and a table with one row for every importer. The notes follow the order of Methods. Every number is computed from the released files or from the repository by the script that computes the numbers of the paper (`scripts/paper/release-figures.ts`), and the same checker compares this file with that script's table. The works cited are listed at the end.

## Supplementary Note 1. Sources, and the form of the claim text

<!-- DRAFT: agent -->
Supplementary Table 1, after the text of this note, has one row for every importer; Supplementary Table 2 gives the form of the claim text by domain.

<!-- DRAFT: agent -->
The rules for choosing sources are written in the repository's instruction file (`AGENTS.md`). A source is imported in bulk only if single records of it would be cited directly; a dataset of which only aggregates or third-party analyses would be cited is linked from individual claims instead. A list compiled for an importer must trace, entry by entry, to a record that can be fetched; what a language model recalls is not such a record. An importer whose records cost more to audit than they add is retired. These are working rules, not checks in code, and the second was written after the failure described under "Quality gates, review and corrections".

<!-- DRAFT: agent -->
The registry of importers names 164 upstream providers; one importer has no entry in it. <!-- fig: REC-2, REC-3 --> The importers wrote their claims between 4 May and 19 November 2026; the column `createdAt` gives the time each claim was written. <!-- fig: MTH-2 --> For each importer the `pipelines` file of the release gives the upstream provider, its address where the registry has one, and the status of its licence terms, and a table in the repository (`docs/paper/sources.md`) names the importer's script, which holds the endpoint and the query it sent. Each claim keeps the upstream identifier of its record (`externalId`) where the importer has one, and a link to the record's own page or file where the source provides one, so that a single record can be looked up. Table 1 cites the sources of the 30 importers with 10,000 or more released claims; the largest are OpenAlex, the catalogue of the US National Archives, Voteview, the drug labels of openFDA and Hungarian legislation from the national legislation database (Nemzeti Jogszabálytár, njt.jog.gov.hu). <!-- fig: MTH-1, COV-7 --> The source documents that claims link to sit on 2,242 hosts, 1,073 of them linked from claims outside the curated domain. <!-- fig: SRC-9, SRC-10 -->

<!-- DRAFT: agent -->
The text of a bulk importer's claim takes one of three forms, and which one depends on the importer. The database has no column for the form, so the importers were sorted by reading two sampled claims of each and the line of its script that builds the text. A language model did the sorting (see the AI Declaration). The table is in the repository (`docs/paper/claim-text-forms.csv`), and the `pipelines` file of the release carries the form of each importer in the column `textForm`.

<!-- DRAFT: agent -->
For 93 importers, with 35.4 % of the claims, the importer builds a sentence or a labelled statement from fields of the record. <!-- fig: MTH-27 --> The Voteview importer, for example, builds its sentence from the chamber, the vote counts, the description of the question, the numbers of the Congress and the roll call, the date and the result: "The U.S. Senate voted 59-41 on '(… SENATE REJECTED THE MOTION TO INVOKE CLOTURE ON THE MOTION TO PROCEED TO CONSIDER S. 1873 …)' (Congress 105, Roll Call 560, 1998-09-09) — failed." <!-- fig: EX-1 -->

<!-- DRAFT: agent -->
For 55 importers, with 41.9 % of the claims, the text is the record's own title or name and nothing else, in the language in which the source gives it. Most of them import legislation: "Loi du 7 mars 1850 autorisant des avances sur pensions à accorder éventuellement." <!-- fig: MTH-27, EX-3 --> For 13 importers, with 22.4 %, the title stands with other fields of the record, such as the archive, a creator, a number or a date. Most of them import archive catalogues: "'Letter from Secretary of State Edmund Randolph' — archived at NARA, Record Group 59". <!-- fig: MTH-27, EX-4 -->

<!-- DRAFT: agent -->
The two OpenAlex importers are among them: the text of their 344,462 claims is the work's title as OpenAlex gave it, for example "Young People and Political Participation: An Analysis of European Union Policies". <!-- fig: MTH-29, EX-5 --> Until 25 December 2026 the text of 218,771 of these claims was another: the opening of the work's abstract, 500 characters at most, or on 32 of them the opening of the title itself. A correction of that day replaced it with the title that the claim's metadata stored; its record keeps the length of the former text and not the text (Supplementary Note 8). <!-- fig: MTH-29 --> One importer of 10 claims has texts of two of these forms. The remaining 0.3 % of the claims are sentences written for the dataset; they are described at the end of this sub-section. <!-- fig: MTH-27 -->

<!-- DRAFT: agent -->
Besides its text, a claim stores the importer's tag, the upstream identifier, the date of the upstream event (`claimEmergedAt`) with its precision (day, month, quarter or year) and the record's remaining fields as JSON (`metadata`). `claimType` is a coarse label that an importer may set; the database default is EMPIRICAL. `domain` is derived at export time from the domain table (`docs/paper/domain-map.csv`).

<!-- DRAFT: agent -->
Three kinds of claim were not written by a bulk importer. The first is the 5,697 LLM-drafted, source-linked curated trajectories described below. <!-- fig: TRJ-5 --> The second is 23 claims of the project's earliest case studies, written in May 2026; their tag, `manual`, is the default value of the column and not a record of how they were entered. The texts of 22 of them stand in scripts of the repository, and `reviewedBy` names me on 22. The record does not say who worded them: 3 of the 4 commits to the two seed scripts that hold most of them carry a coding assistant's co-author trailer. <!-- fig: MTH-24 --> The third is 16 claims that a script extracted from one book by calling a language model. <!-- fig: LLM-8 -->

<!-- DRAFT: agent -->
**Supplementary Table 1.** The 173 importers of the release, largest first. <!-- fig: REC-1 --> "Text of a claim" is the form assigned in `docs/paper/claim-text-forms.csv`. "Status at ingest" is the status that the importer's rule gives its claims (`PIPELINE_TEMPLATES`); "set by its own script" marks the eleven importers without such a rule. The provider and the licence status are those of the `pipelines` file of the release, which takes the provider from the registry of the project's site; for `hungary_legislation_v1` the registry names the National Assembly, while the claims link to the national database of legislation (njt.jog.gov.hu), which Table 1 of the paper names. The scripts are those named `ingest-…`, `seed-…` or `import-…` in which the census of the repository found the importer's tag; where two are named, both hold the tag.

<!-- DRAFT: agent --> <!-- fig: IMP -->

<!-- BEGIN GENERATED: importers (scripts/paper/release-figures.ts writes the table; do not edit it) -->

| Importer (`ingestedBy`) | Domain | Claims | T1 | T2 | Text of a claim | Status at ingest | Upstream provider | Licence status | Script |
|---|---|---:|---:|---:|---|---|---|---|---|
| `openalex_v1` | `scholarly_literature` | 318,775 | 10,208 | 10,208 | title | RECORDED | OpenAlex academic papers | `open` | `ingest-openalex.ts` |
| `nara_catalog_v1` | `history_archives` | 308,051 | 0 | 0 | title with fields | RECORDED | NARA Catalog (RG 263/59/330/128/148) | `open` | `ingest-nara-catalog.ts` |
| `voteview_v1` | `legislative_votes` | 113,319 | 0 | 0 | built sentence | RECORDED | Voteview / Lewis et al. | `unclear` | `ingest-voteview-claims.ts`, `ingest-voteview.ts` |
| `openfda_labels_v1` | `medicine_health` | 85,068 | 90 | 90 | built sentence | RECORDED | openFDA | `open` | `ingest-clinicaltrials.ts`, `ingest-openfda-labels.ts` |
| `hungary_legislation_v1` | `legislation_regulation` | 69,441 | 0 | 0 | title | SETTLED | Hungarian National Assembly | `open` | `ingest-hungary-legislation.ts` |
| `chebi_v1` | `natural_sciences_technology` | 62,000 | 0 | 0 | built sentence | RECORDED | EBI ChEBI | `open` | `ingest-chebi.ts` |
| `worldbank_v1` | `international_governance` | 54,567 | 0 | 0 | built sentence | RECORDED | World Bank Open Data | `unclear` | `ingest-worldbank.ts` |
| `drugsatfda_v1` | `medicine_health` | 46,255 | 267 | 267 | built sentence | SETTLED | Drugs@FDA approvals | `open` | `ingest-drugs-fda.ts` |
| `jacar_v1` | `history_archives` | 44,600 | 0 | 0 | title with fields | RECORDED | Japan Center for Asian Historical Records | `unclear` | `ingest-jacar.ts` |
| `crossref_retractions_v1` | `scholarly_literature` | 26,624 | 0 | 18,271 | built sentence | REVERSED | CrossRef | `open` | `ingest-retractions.ts` |
| `argentina_legislation_v1` | `legislation_regulation` | 25,824 | 0 | 0 | title | SETTLED | Argentina — InfoLEG | `unclear` | `ingest-argentina-legislation.ts` |
| `openalex_journals_v1` | `scholarly_literature` | 25,687 | 2 | 2 | title | RECORDED | OpenAlex journals | `open` | `ingest-openalex-journals.ts` |
| `czech_legislation_v1` | `legislation_regulation` | 24,173 | 0 | 0 | title | SETTLED | Czech Parliament | `open` | `ingest-czech-legislation.ts` |
| `vdem_v1` | `international_governance` | 19,777 | 0 | 0 | built sentence | RECORDED | Varieties of Democracy (V-Dem) | `sa` | `ingest-vdem.ts` |
| `ofac_sdn_v1` | `international_governance` | 19,034 | 63 | 63 | built sentence | RECORDED | OFAC SDN sanctions list | `open` | `ingest-ofac-sdn.ts` |
| `congress_bills_tracker_v1` | `legislation_regulation` | 17,280 | 4 | 4 | built sentence | RECORDED | Congress.gov bill tracker | `open` | `ingest-congress-bills-tracker.ts` |
| `italy_legislation_v1` | `legislation_regulation` | 16,934 | 0 | 0 | title | SETTLED | Italy — Normattiva | `open` | `ingest-italy-legislation.ts` |
| `chile_legislation_v1` | `legislation_regulation` | 15,889 | 0 | 0 | title | SETTLED | Chile — BCN | `unclear` | `ingest-chile-legislation.ts` |
| `rxnorm_v1` | `medicine_health` | 14,632 | 0 | 0 | built sentence | SETTLED | NLM RxNorm | `open` | `ingest-rxnorm.ts` |
| `romania_legislation_v1` | `legislation_regulation` | 13,878 | 0 | 0 | title | SETTLED | Romanian Government | `unclear` | `ingest-romania-legislation.ts` |
| `brazil_legislation_v1` | `legislation_regulation` | 12,818 | 0 | 0 | title | SETTLED | Brazil — Planalto | `open` | `ingest-brazil-legislation.ts` |
| `russia_legislation_v1` | `legislation_regulation` | 12,015 | 0 | 0 | title | SETTLED | Russia — pravo.gov.ru | `open` | `ingest-russia-legislation.ts` |
| `uk_legislation_v1` | `legislation_regulation` | 11,777 | 0 | 0 | title | SETTLED | legislation.gov.uk | `open` | `ingest-uk-legislation.ts` |
| `philippines_legislation_v1` | `legislation_regulation` | 11,703 | 0 | 0 | title | SETTLED | Philippines — Official Gazette | `open` | `ingest-philippines-legislation.ts` |
| `nih_reporter_v1` | `medicine_health` | 11,285 | 0 | 0 | built sentence | RECORDED | NIH RePORTER | `open` | `ingest-nih-reporter.ts` |
| `clinicaltrials_v1` | `medicine_health` | 10,957 | 0 | 0 | built sentence | RECORDED | ClinicalTrials.gov (NLM) | `open` | `ingest-clinicaltrials.ts`, `ingest-drugs-fda.ts` |
| `congress_v1` | `legislation_regulation` | 10,360 | 0 | 0 | built sentence | SETTLED | Congress.gov | `open` | `ingest-congress.ts`, `legacy/ingest-congress.ts` |
| `luxembourg_legislation_v1` | `legislation_regulation` | 10,006 | 0 | 0 | title | SETTLED | Luxembourg — Legilux | `open` | `ingest-luxembourg-legislation.ts` |
| `europeana_wwi_v1` | `history_archives` | 10,000 | 0 | 0 | title with fields | RECORDED | Europeana | `open` | `ingest-europeana-wwi.ts` |
| `mesh_v1` | `medicine_health` | 10,000 | 0 | 0 | built sentence | SETTLED | MeSH (Medical Subject Headings) | `open` | `ingest-mesh.ts` |
| `riksdag_v1` | `legislation_regulation` | 9,989 | 0 | 0 | title | SETTLED | Sveriges riksdag | `unclear` | `ingest-riksdag.ts` |
| `echr_judgments_v1` | `courts` | 9,984 | 0 | 0 | title | SETTLED | European Court of Human Rights | `nc` | not in the repository |
| `wipo_lex_v1` | `legislation_regulation` | 9,641 | 0 | 0 | built sentence | SETTLED | WIPO Lex | `unclear` | `ingest-wipo-lex.ts` |
| `eec_council_v1` | `legislation_regulation` | 8,933 | 0 | 0 | title | SETTLED | EEC Council (historical) | `open` | `ingest-eec-council.ts` |
| `costa_rica_legislation_v1` | `legislation_regulation` | 8,483 | 0 | 0 | title | SETTLED | Costa Rica — SCIJ | `not_checked` | `ingest-costa-rica-legislation.ts` |
| `colombia_legislation_v1` | `legislation_regulation` | 8,159 | 0 | 0 | title | SETTLED | Colombia — Secretaría Jurídica | `not_checked` | `ingest-colombia-legislation.ts` |
| `belgium_legislation_v1` | `legislation_regulation` | 7,870 | 0 | 0 | title | SETTLED | Belgium — Official Gazette | `not_checked` | `ingest-belgium-legislation.ts` |
| `space_missions_v1` | `natural_sciences_technology` | 7,318 | 0 | 0 | built sentence | RECORDED | Jonathan McDowell — GCAT | `open` | `ingest-space-missions-wikidata.ts`, `ingest-space-missions.ts` |
| `poland_legislation_v1` | `legislation_regulation` | 6,461 | 0 | 0 | title | SETTLED | Poland — ISAP | `not_checked` | `ingest-poland-legislation.ts` |
| `bundestag_v1` | `legislation_regulation` | 6,343 | 0 | 0 | title | SETTLED | Deutscher Bundestag DIP | `unclear` | `ingest-bundestag.ts` |
| `nasa_exoplanet_v1` | `natural_sciences_technology` | 6,277 | 1 | 1 | built sentence | RECORDED | NASA Exoplanet Archive | `not_checked` | `ingest-astronomy.ts` |
| `estonia_legislation_v1` | `legislation_regulation` | 5,870 | 0 | 0 | built sentence | SETTLED | Riigi Teataja | `not_checked` | `ingest-estonia-legislation.ts` |
| `peru_legislation_v1` | `legislation_regulation` | 5,202 | 0 | 0 | built sentence | SETTLED | Congreso de la República del Perú | `not_checked` | `ingest-peru.ts` |
| `uk_national_archives_v1` | `history_archives` | 5,000 | 0 | 0 | title | RECORDED | UK National Archives | `not_checked` | `ingest-uk-national-archives.ts` |
| `thailand_legislation_v1` | `legislation_regulation` | 4,938 | 0 | 0 | built sentence | SETTLED | Thailand — Office of the Council of State | `not_checked` | `ingest-thailand-legislation.ts` |
| `australia_legislation_v1` | `legislation_regulation` | 4,740 | 0 | 0 | title | SETTLED | Australia — Federal Register of Legislation | `not_checked` | `ingest-australia-legislation.ts` |
| `usgs_eq_v1` | `natural_sciences_technology` | 4,696 | 0 | 0 | built sentence | RECORDED | USGS Earthquake Hazards Program | `open` | `ingest-usgs-earthquakes.ts` |
| `denmark_legislation_v1` | `legislation_regulation` | 4,550 | 0 | 0 | title | SETTLED | Denmark — Retsinformation | `not_checked` | `ingest-denmark-legislation.ts` |
| `nz_repealed_acts_v1` | `legislation_regulation` | 4,372 | 0 | 440 | title | REVERSED | New Zealand Parliamentary Counsel Office | `not_checked` | `ingest-nz-legislation.ts` |
| `eu_parliament_v1` | `legislative_votes` | 4,331 | 0 | 0 | title | RECORDED | European Parliament | `not_checked` | `ingest-eu-parliament.ts` |
| `uruguay_legislation_v1` | `legislation_regulation` | 4,297 | 0 | 0 | built sentence | SETTLED | Parlamento del Uruguay | `not_checked` | `ingest-uruguay.ts` |
| `western_balkans_v1` | `legislation_regulation` | 4,062 | 0 | 0 | built sentence | SETTLED | Western Balkans legislation | `not_checked` | `ingest-western-balkans.ts` |
| `slovakia_legislation_v1` | `legislation_regulation` | 4,050 | 0 | 0 | title | SETTLED | Slovak Parliament | `not_checked` | `ingest-slovakia-legislation.ts` |
| `oireachtas_v1` | `legislation_regulation` | 4,040 | 0 | 0 | title | SETTLED | Houses of the Oireachtas | `open` | `ingest-oireachtas.ts` |
| `taiwan_archives_v1` | `history_archives` | 3,935 | 0 | 0 | title with fields | RECORDED | Archives Administration, Executive Yuan (Taiwan) | `not_checked` | `ingest-taiwan-archives.ts` |
| `romania_cnsas_v1` | `history_archives` | 3,927 | 0 | 0 | title with fields | RECORDED | CNSAS (Romania National Council for Studying Securitate Archives) | `not_checked` | `ingest-romania-cnsas.ts` |
| `nationalrat_v1` | `legislation_regulation` | 3,868 | 0 | 0 | title with fields | SETTLED | Parlament.gv.at | `not_checked` | `ingest-nationalrat.ts` |
| `loc_collections_v1` | `history_archives` | 3,561 | 0 | 0 | title | RECORDED | Library of Congress collections | `open` | `ingest-loc-collections.ts` |
| `india_legislation_v1` | `legislation_regulation` | 3,540 | 0 | 0 | title | SETTLED | India — India Code | `not_checked` | `ingest-india-legislation.ts` |
| `fec_finance_v1` | `economics_finance` | 3,500 | 0 | 0 | built sentence | RECORDED | FEC candidate finance | `unclear` | `ingest-fec-finance.ts` |
| `seed:human-history-trajectories` | `curated_editorial` | 3,479 | 3,275 | 3,275 | written for the claim | set by its own script | Curated — human-history trajectories | `open` | `seed-human-history-trajectories.ts` |
| `ucdp_v1` | `international_governance` | 3,432 | 0 | 0 | built sentence | RECORDED | UCDP armed conflict dataset | `open` | `ingest-ucdp.ts` |
| `france_legislation_v1` | `legislation_regulation` | 3,046 | 0 | 0 | title | SETTLED | France — Légifrance | `not_checked` | `ingest-france-legislation.ts` |
| `parlament_at_v1` | `legislation_regulation` | 3,004 | 0 | 0 | title | SETTLED | Austria — Parlament (auxiliary) | `not_checked` | `ingest-parlament-at.ts` |
| `kenya_legislation_v1` | `legislation_regulation` | 2,984 | 0 | 0 | built sentence | SETTLED | Kenya — Kenya Law | `not_checked` | `ingest-kenya-legislation.ts` |
| `norway_legislation_v1` | `legislation_regulation` | 2,612 | 0 | 0 | title | SETTLED | Stortinget | `not_checked` | `ingest-norway-legislation.ts` |
| `switzerland_legislation_v1` | `legislation_regulation` | 2,413 | 0 | 0 | title | SETTLED | Switzerland — Fedlex | `not_checked` | `ingest-switzerland-legislation.ts` |
| `eu_legislation_v1` | `legislation_regulation` | 2,122 | 0 | 0 | title | SETTLED | EU legislation (EUR-Lex) | `open` | `ingest-eu-legislation.ts` |
| `korea_legislation_v1` | `legislation_regulation` | 2,114 | 0 | 0 | built sentence | SETTLED | Korea Legislation Research Institute | `not_checked` | `ingest-korea-legislation.ts` |
| `japan_legislation_v1` | `legislation_regulation` | 2,080 | 0 | 0 | title | SETTLED | National Diet Library / e-Gov | `not_checked` | `ingest-japan-legislation.ts` |
| `spain_legislation_v1` | `legislation_regulation` | 2,045 | 0 | 0 | title | SETTLED | Spain — BOE | `not_checked` | `ingest-spain-legislation.ts` |
| `israel_knesset_v1` | `legislation_regulation` | 2,009 | 0 | 0 | title | SETTLED | Knesset of Israel | `not_checked` | `ingest-israel-knesset.ts` |
| `fr_rules_v1` | `legislation_regulation` | 1,920 | 0 | 0 | built sentence | SETTLED | Federal Register (NARA) | `open` | `ingest-federal-register.ts` |
| `nz_bills_v1` | `legislation_regulation` | 1,879 | 0 | 0 | title | RECORDED | New Zealand Parliamentary Counsel Office | `not_checked` | `ingest-nz-legislation.ts` |
| `seed:medicine-trajectories` | `curated_editorial` | 1,782 | 1,466 | 1,466 | written for the claim | set by its own script | Curated — medicine trajectories | `open` | `seed-medicine-trajectories.ts` |
| `srilanka_legislation_v1` | `legislation_regulation` | 1,704 | 0 | 0 | built sentence | SETTLED | Parliament of Sri Lanka | `not_checked` | `ingest-srilanka.ts` |
| `nobel_v1` | `scholarly_literature` | 1,688 | 0 | 0 | built sentence | SETTLED | Nobel Foundation | `unclear` | `ingest-nobel-laureates.ts`, `ingest-nobel-prizes.ts` |
| `finland_legislation_v1` | `legislation_regulation` | 1,683 | 0 | 0 | title | SETTLED | Finnish Parliament | `not_checked` | `ingest-finland-legislation.ts` |
| `bangladesh_legislation_v1` | `legislation_regulation` | 1,664 | 0 | 0 | title | SETTLED | Bangladesh National Parliament | `not_checked` | `ingest-bangladesh-legislation.ts` |
| `paclii_legislation_v1` | `legislation_regulation` | 1,583 | 0 | 0 | built sentence | SETTLED | PacLII (Pacific Islands Legal Information Institute) | `not_checked` | `ingest-paclii.ts`, `legacy/ingest-paclii.ts` |
| `tweedekamer_v1` | `legislation_regulation` | 1,530 | 0 | 0 | title | RECORDED | Tweede Kamer der Staten-Generaal | `open` | `ingest-tweedekamer.ts` |
| `portugal_legislation_v1` | `legislation_regulation` | 1,292 | 0 | 0 | title | SETTLED | Assembleia da República | `not_checked` | `ingest-portugal-legislation.ts` |
| `courtlistener_circuits_v1` | `courts` | 1,232 | 0 | 0 | built sentence | SETTLED | CourtListener (Free Law Project) | `open` | `ingest-courtlistener-circuits.ts`, `ingest-courtlistener-citations.ts` |
| `zambia_legislation_v1` | `legislation_regulation` | 1,119 | 0 | 0 | built sentence | SETTLED | Zambia — ZambiaLII | `nc` | `ingest-africa-lii.ts` |
| `iceland_legislation_v1` | `legislation_regulation` | 1,069 | 0 | 0 | title with fields | SETTLED | Althingi | `not_checked` | `ingest-iceland-legislation.ts` |
| `canada_bills_v1` | `legislation_regulation` | 1,067 | 0 | 0 | title | RECORDED | LEGISinfo (Parliament of Canada) | `unclear` | `ingest-canada-bills.ts` |
| `miller_center_v1` | `history_archives` | 1,059 | 0 | 0 | title with fields | RECORDED | Miller Center presidential speeches | `unclear` | `ingest-miller-center.ts` |
| `nz_legislation_v1` | `legislation_regulation` | 1,041 | 0 | 0 | title | SETTLED | New Zealand Parliamentary Counsel Office | `not_checked` | `ingest-nz-legislation.ts` |
| `wikidata_nobel_v1` | `scholarly_literature` | 1,023 | 0 | 0 | built sentence | SETTLED | Nobel laureates (Wikidata) | `open` | `ingest-nobel-laureates.ts` |
| `central_america_v1` | `legislation_regulation` | 1,017 | 0 | 0 | built sentence | SETTLED | Central America legislation | `not_checked` | `ingest-central-america.ts` |
| `taiwan_legislation_v1` | `legislation_regulation` | 1,016 | 0 | 0 | title | SETTLED | Legislative Yuan (Taiwan) | `not_checked` | `ingest-taiwan-legislation.ts` |
| `faers_normalized_drugs_v1` | `medicine_health` | 999 | 0 | 0 | built sentence | RECORDED | FDA FAERS via openFDA | `open` | `ingest-faers-current-drugs.ts` |
| `africanlii_v1` | `legislation_regulation` | 962 | 0 | 0 | built sentence | SETTLED | AfricaLII (African Legal Information Institute) | `nc` | `ingest-africanlii.ts` |
| `pakistan_code_v1` | `legislation_regulation` | 943 | 0 | 0 | built sentence | SETTLED | Pakistan Code (Federal Acts) | `not_checked` | `ingest-pakistan-code.ts` |
| `malaysia_legislation_v1` | `legislation_regulation` | 883 | 0 | 0 | built sentence | SETTLED | Malaysian Attorney General's Chambers | `not_checked` | `ingest-malaysia-legislation.ts` |
| `doj_fara_v1` | `international_governance` | 811 | 0 | 0 | built sentence | RECORDED | Department of Justice FARA Unit | `open` | `ingest-doj-fara.ts`, `legacy/ingest-doj-fara.ts` |
| `cosmetic_faers_v1` | `medicine_health` | 810 | 0 | 0 | built sentence | RECORDED | FDA cosmetic FAERS reports | `open` | `ingest-cosmetic-faers.ts` |
| `icj_judgments_v1` | `courts` | 800 | 0 | 0 | title with fields | SETTLED | International Court of Justice | `not_checked` | `ingest-icj-judgments.ts` |
| `volcanic_eruptions_v1` | `natural_sciences_technology` | 745 | 0 | 0 | built sentence | RECORDED | NOAA NGDC / Smithsonian GVP | `open` | `ingest-volcanic-eruptions.ts` |
| `fec_finance_pac_v1` | `economics_finance` | 700 | 0 | 0 | built sentence | RECORDED | FEC PAC finance | `unclear` | `ingest-fec-finance.ts` |
| `caribbean_v1` | `legislation_regulation` | 675 | 0 | 0 | built sentence | SETTLED | Caribbean legislation | `not_checked` | `ingest-caribbean.ts` |
| `wto_disputes_v1` | `courts` | 645 | 0 | 0 | built sentence | SETTLED | World Trade Organization | `not_checked` | `ingest-wto-disputes.ts` |
| `nz_local_acts_v1` | `legislation_regulation` | 611 | 0 | 0 | title | SETTLED | New Zealand Parliamentary Counsel Office | `not_checked` | `ingest-nz-legislation.ts` |
| `openfec_ie_v1` | `economics_finance` | 600 | 0 | 0 | built sentence | RECORDED | OpenFEC (FEC) | `unclear` | `ingest-openfec.ts` |
| `openfec_v1` | `economics_finance` | 600 | 0 | 0 | built sentence | RECORDED | OpenFEC (FEC) | `unclear` | `ingest-openfec.ts` |
| `courtlistener_state_supreme_v1` | `courts` | 580 | 0 | 0 | built sentence | SETTLED | CourtListener state supreme courts | `open` | `ingest-courtlistener-citations.ts`, `ingest-courtlistener-state-supreme.ts` |
| `south_africa_legislation_v1` | `legislation_regulation` | 578 | 0 | 0 | title | SETTLED | South African Parliament | `not_checked` | `ingest-south-africa-legislation.ts` |
| `uganda_legislation_v1` | `legislation_regulation` | 576 | 0 | 0 | built sentence | SETTLED | Uganda — ULII | `nc` | `ingest-africa-lii.ts` |
| `latvia_legislation_v1` | `legislation_regulation` | 567 | 0 | 0 | title | SETTLED | Likumi.lv | `not_checked` | `ingest-latvia-legislation.ts` |
| `malta_legislation_v1` | `legislation_regulation` | 565 | 0 | 0 | built sentence | SETTLED | Malta Government | `not_checked` | `ingest-malta-legislation.ts` |
| `frus_v1` | `history_archives` | 551 | 0 | 0 | title | RECORDED | U.S. Department of State / history.state.gov | `open` | `ingest-frus.ts` |
| `jamaica_legislation_v1` | `legislation_regulation` | 528 | 0 | 0 | built sentence | SETTLED | Parliament of Jamaica | `not_checked` | `ingest-jamaica.ts` |
| `zimbabwe_legislation_v1` | `legislation_regulation` | 513 | 0 | 0 | built sentence | SETTLED | Zimbabwe — ZimLII | `nc` | `ingest-africa-lii.ts` |
| `singapore_legislation_v1` | `legislation_regulation` | 508 | 0 | 0 | title | SETTLED | Singapore Attorney-General's Chambers | `not_checked` | `ingest-singapore-legislation.ts` |
| `icsid_v1` | `courts` | 500 | 0 | 0 | title with fields | SETTLED | ICSID arbitration cases | `not_checked` | `ingest-icsid.ts` |
| `wikidata_space_missions_v1` | `natural_sciences_technology` | 500 | 0 | 0 | built sentence | RECORDED | Space missions (Wikidata) | `open` | `ingest-space-missions-wikidata.ts` |
| `courtlistener_scotus_v1` | `courts` | 477 | 11 | 11 | built sentence | SETTLED | CourtListener (Free Law Project) | `open` | `ingest-courtlistener-citations.ts`, `ingest-courtlistener-scotus.ts` |
| `nato_official_texts_v1` | `international_governance` | 459 | 0 | 0 | built sentence | RECORDED | NATO | `not_checked` | `ingest-nato-official-texts.ts` |
| `mauritius_legislation_v1` | `legislation_regulation` | 442 | 0 | 0 | built sentence | SETTLED | Mauritius — MauritiusLII | `nc` | `ingest-africa-lii.ts` |
| `rwanda_legislation_v1` | `legislation_regulation` | 438 | 0 | 0 | built sentence | SETTLED | Rwanda — Government Gazette | `nc` | `ingest-africa-lii.ts` |
| `tanzania_legislation_v1` | `legislation_regulation` | 434 | 0 | 0 | built sentence | SETTLED | Tanzania — TanzLII | `nc` | `ingest-africa-lii.ts` |
| `ghana_legislation_v1` | `legislation_regulation` | 413 | 0 | 0 | built sentence | SETTLED | Ghana — Parliament | `nc` | `ingest-africa-lii.ts` |
| `scotland_legislation_v1` | `legislation_regulation` | 408 | 0 | 0 | title | SETTLED | legislation.gov.uk | `not_checked` | `ingest-scotland-legislation.ts` |
| `sec_edgar_v1` | `economics_finance` | 379 | 0 | 0 | built sentence | RECORDED | SEC EDGAR | `open` | `ingest-sec-edgar.ts` |
| `fda_aesthetic_devices_v1` | `medicine_health` | 372 | 0 | 0 | built sentence | RECORDED | FDA aesthetic device clearances | `open` | `ingest-fda-aesthetic-devices.ts` |
| `central_asia_v1` | `legislation_regulation` | 369 | 0 | 0 | built sentence | SETTLED | Central Asia legislation | `not_checked` | `ingest-central-asia.ts` |
| `tt_legislation_v1` | `legislation_regulation` | 368 | 0 | 0 | built sentence | SETTLED | Parliament of Trinidad and Tobago | `not_checked` | `ingest-tt.ts` |
| `nist_constants_v1` | `natural_sciences_technology` | 355 | 0 | 0 | built sentence | SETTLED | NIST / CODATA | `not_checked` | `ingest-nist.ts` |
| `pubchem_v1` | `natural_sciences_technology` | 355 | 0 | 0 | built sentence | RECORDED | PubChem / NCBI | `not_checked` | `ingest-pubchem.ts` |
| `namibia_legislation_v1` | `legislation_regulation` | 336 | 0 | 0 | built sentence | SETTLED | Namibia — NamibLII | `nc` | `ingest-africa-lii.ts` |
| `malawi_legislation_v1` | `legislation_regulation` | 335 | 0 | 0 | built sentence | SETTLED | Malawi — MalawiLII | `nc` | `ingest-africa-lii.ts` |
| `eswatini_legislation_v1` | `legislation_regulation` | 326 | 0 | 0 | built sentence | SETTLED | Eswatini — EswatiniLII | `nc` | `ingest-africa-lii.ts` |
| `echr_v1` | `courts` | 312 | 0 | 0 | title with fields | SETTLED | ECHR judgments (HUDOC) | `nc` | `ingest-echr.ts` |
| `mexico_legislation_v1` | `legislation_regulation` | 309 | 0 | 0 | title | SETTLED | Mexico — Cámara de Diputados | `not_checked` | `ingest-mexico-legislation.ts` |
| `georgia_legislation_v1` | `legislation_regulation` | 301 | 0 | 0 | built sentence | SETTLED | Parliament of Georgia | `not_checked` | `ingest-georgia.ts` |
| `african_court_v1` | `courts` | 300 | 0 | 0 | built sentence | SETTLED | African Court on Human Rights | `not_checked` | `ingest-african-court.ts` |
| `brunei_legislation_v1` | `legislation_regulation` | 288 | 0 | 0 | built sentence | SETTLED | Attorney General's Chambers of Brunei Darussalam | `not_checked` | `ingest-brunei.ts` |
| `courtlistener_tax_v1` | `courts` | 259 | 0 | 0 | built sentence | SETTLED | CourtListener US Tax Court | `open` | `ingest-courtlistener-tax.ts` |
| `courtlistener_bia_v1` | `courts` | 240 | 0 | 0 | built sentence | SETTLED | CourtListener BIA decisions | `open` | `ingest-courtlistener-bia.ts` |
| `openfda_v1` | `medicine_health` | 233 | 0 | 0 | built sentence | RECORDED | openFDA (FDA) | `open` | `ingest-openfda.ts`, `ingest-pubchem.ts` |
| `pdg_particles_v1` | `natural_sciences_technology` | 226 | 0 | 0 | built sentence | SETTLED | Particle Data Group | `not_checked` | `ingest-pdg-particles.ts` |
| `law-settler` | `curated_editorial` | 220 | 130 | 130 | written for the claim | set by its own script | Curated — law settling curves | `open` | `seed-law-trajectories.ts` |
| `courtlistener_disclosures_v1` | `economics_finance` | 218 | 0 | 0 | built sentence | RECORDED | CourtListener judicial disclosures | `open` | `ingest-courtlistener-disclosures.ts` |
| `impact_craters_v1` | `natural_sciences_technology` | 214 | 0 | 0 | built sentence | SETTLED | Earth Impact Database | `not_checked` | `ingest-impact-craters.ts` |
| `wikidata_chips_v1` | `natural_sciences_technology` | 182 | 0 | 0 | built sentence | RECORDED | CHIPS Act tracking (Wikidata) | `open` | `ingest-chips-wikidata.ts` |
| `uae_legislation_v1` | `legislation_regulation` | 177 | 0 | 0 | built sentence | SETTLED | UAE Government | `not_checked` | `ingest-uae.ts` |
| `periodic_table_v1` | `natural_sciences_technology` | 119 | 0 | 0 | built sentence | SETTLED | IUPAC / Bowserinator JSON | `sa` | `ingest-chemical-elements.ts`, `ingest-periodic-table.ts` |
| `wikidata_elements_v1` | `natural_sciences_technology` | 118 | 0 | 0 | built sentence | SETTLED | Periodic elements (Wikidata) | `open` | `ingest-chemical-elements.ts` |
| `czech_abs_v1` | `history_archives` | 104 | 0 | 0 | title with fields | RECORDED | Security Services Archive (ABS), Czech Republic | `not_checked` | `ingest-czech-abs.ts` |
| `wales_senedd_v1` | `legislation_regulation` | 100 | 0 | 0 | title | SETTLED | Senedd Cymru | `open` | `ingest-wales-senedd.ts` |
| `genbank_v1` | `natural_sciences_technology` | 99 | 0 | 0 | built sentence | RECORDED | NCBI GenBank | `open` | `ingest-genbank.ts` |
| `lesotho_legislation_v1` | `legislation_regulation` | 90 | 0 | 0 | built sentence | SETTLED | Lesotho — LesothoLII | `nc` | `ingest-africa-lii.ts` |
| `iau_constellations_v1` | `natural_sciences_technology` | 88 | 0 | 0 | built sentence | SETTLED | International Astronomical Union | `not_checked` | `ingest-astronomy.ts` |
| `sierra_leone_legislation_v1` | `legislation_regulation` | 83 | 0 | 0 | built sentence | SETTLED | Sierra Leone — SierraLII | `nc` | `ingest-africa-lii.ts` |
| `event:exoplanet_retractions_v1` | `scholarly_literature` | 75 | 0 | 0 | built sentence | set by its own script | NASA Exoplanet Archive — Targets Excluded from the Archive | `open` | `event-pipelines/exoplanet-retractions.ts` |
| `icc_judgments_v1` | `courts` | 74 | 0 | 0 | built sentence | SETTLED | ICC judgments | `not_checked` | `ingest-icc-judgments.ts` |
| `seed:climate-trajectories` | `curated_editorial` | 68 | 63 | 63 | written for the claim | set by its own script | Curated — climate trajectories | `open` | `seed-climate-trajectories.ts` |
| `seed:astronomy-trajectories` | `curated_editorial` | 62 | 61 | 61 | written for the claim | set by its own script | Curated — astronomy trajectories | `open` | `seed-astronomy-trajectories.ts` |
| `seed:nutrition-trajectories` | `curated_editorial` | 57 | 54 | 54 | written for the claim | set by its own script | Curated — nutrition trajectories | `open` | `seed-nutrition-trajectories.ts` |
| `retraction_watch_v1` | `scholarly_literature` | 55 | 0 | 0 | built sentence | REVERSED | Retraction Watch | `open` | `detect-contradictions.ts`, `link-retraction-originals.ts` |
| `icc_cases_v1` | `courts` | 35 | 0 | 0 | built sentence | RECORDED | ICC cases | `not_checked` | `ingest-icc-cases.ts` |
| `croatia_legislation_v1` | `legislation_regulation` | 33 | 0 | 0 | title | SETTLED | Croatia — Narodne novine | `not_checked` | `ingest-croatia-legislation.ts` |
| `solar_system_v1` | `natural_sciences_technology` | 28 | 0 | 0 | built sentence | SETTLED | NASA / IAU | `not_checked` | `ingest-astronomy.ts` |
| `manual` | `curated_editorial` | 23 | 0 | 0 | written for the claim | RECORDED | Manually curated (admin interface) | `open` | `seed-case-studies.ts`, `seed-smoking-cancer.ts` |
| `nist_webbook_v1` | `natural_sciences_technology` | 20 | 0 | 0 | built sentence | SETTLED | NIST Chemistry WebBook | `not_checked` | `ingest-nist.ts` |
| `book-analysis:cmppvaz700000sal1cnyfutdx` | `curated_editorial` | 16 | 0 | 0 | written for the claim | set by its own script | no entry in the registry | `unclear` | `analyze-book-connections.ts` |
| `seed-trajectories` | `curated_editorial` | 11 | 11 | 11 | written for the claim | set by its own script | Curated — mixed seed trajectories | `open` | `seed-trajectories.ts` |
| `seed:historical-trajectories` | `curated_editorial` | 10 | 9 | 9 | written for the claim | set by its own script | Curated — historical trajectories | `open` | `seed-historical-trajectories.ts` |
| `slovenia_legislation_v1` | `legislation_regulation` | 10 | 0 | 0 | title; built sentence | SETTLED | PISRS (Pravno-informacijski sistem) | `not_checked` | `ingest-slovenia-legislation.ts` |
| `congress_votes_v1` | `legislative_votes` | 8 | 0 | 0 | built sentence | RECORDED | Congress.gov | `open` | `ingest-congress-votes.ts` |
| `seed-court-reversals` | `curated_editorial` | 8 | 8 | 8 | written for the claim | set by its own script | Curated — court reversals | `open` | `seed-court-reversals.ts` |
| `iau_v1` | `natural_sciences_technology` | 5 | 0 | 0 | built sentence | SETTLED | International Astronomical Union | `not_checked` | `ingest-astronomy.ts` |
| `stasi_v1` | `history_archives` | 2 | 0 | 0 | title with fields | RECORDED | Bundesarchiv / Stasi-Mediathek | `not_checked` | `ingest-stasi.ts` |
| **173 importers** | | **1,690,270** | **15,723** | **34,434** | | | | | |

<!-- END GENERATED: importers -->

<!-- DRAFT: agent --> <!-- fig: MTH-28 -->

| Domain (`domain`) | Text of a claim (importers) | Other sources (examples) |
|---|---|---|
| `legislation_regulation` | the title in the language of the source, alone (48) or with other fields (2); a built sentence that names the act (37); both (1) | Sveriges riksdag; WIPO Lex; Deutscher Bundestag |
| `history_archives` | the catalogue title with other fields (8) or alone (3) | UK National Archives; Library of Congress collections |
| `scholarly_literature` | the title of the work, alone (2); a built sentence (5) | Nobel Foundation |
| `medicine_health` | a built sentence or labelled statement (10) | FDA adverse event counts through openFDA |
| `legislative_votes` | a built sentence (2); the title of the vote (1) | European Parliament |
| `international_governance` | a built sentence (6) | UCDP; filings under the US Foreign Agents Registration Act |
| `natural_sciences_technology` | a built sentence or labelled statement (18) | GCAT; NASA Exoplanet Archive; USGS Earthquake Hazards Program |
| `courts` | a built sentence (9); the case name alone (1) or with other fields (3) | European Court of Human Rights; CourtListener; International Court of Justice |
| `economics_finance` | a built sentence (6) | Federal Election Commission; SEC EDGAR |
| `curated_editorial` | a sentence written for the claim (11) | nine seed scripts (see "LLM-drafted, source-linked curated trajectories") |

<!-- DRAFT: agent -->
**Supplementary Table 2.** The form of the claim text by domain, with the number of importers of each form, and examples of sources below the threshold of Table 1 of the paper.

## Supplementary Note 2. The status vocabulary and the status assigned at ingest

<!-- DRAFT: agent -->
The label of a claim is one of seven values (the column `epistemicAxis`; the enumeration `FactStatus` in `prisma/schema.prisma`); 17 claims of the release carry none. <!-- fig: REC-AXIS-none --> Table 2 gives each value with the definition that the project's site prints (`components/EpistemicLegend.tsx`) and the ways it is assigned. The site's glossary (`app/glossary/page.tsx`) has longer definitions, and they differ from the importers' rules in a way that matters for reading the data: the glossary gives an enacted law and an issued judgment as examples of RECORDED, while the importers label both SETTLED. The printed definition of CONTESTED mentions retraction, while the importers label a retraction REVERSED. The data follow the importers' rules.

<!-- DRAFT: agent -->
For a claim of a bulk importer the label is the output of a fixed rule for the whole importer, not a judgement about the individual record. A table in the code (`PIPELINE_TEMPLATES` in `scripts/ingest-auto-trajectories.ts`) gives each importer one status, one ratifying community and one sentence of reason. Of the 162 importers with released claims that have such a rule, 109 start their claims as SETTLED, 50 as RECORDED and 3 as REVERSED. <!-- fig: MTH-4 --> The same script writes the claim's first history row, with that status, on the date of the upstream event. The other eleven importers are the nine seed scripts of the curated trajectories and two small writers, which set their own first rows. <!-- fig: MTH-18 -->

<!-- DRAFT: agent -->
The first history row records the status assigned at ingest. It is not a transition, and nothing in this paper counts it as one. 1,513,994 claims have a first row, and for 1,273,011 of them it is the only row. <!-- fig: REC-5, REC-7 --> The script writes no row without a date from the record, so a claim whose record has no date has no history row; it carries the label that its importer's rule gives. 176,276 claims have no history row: 176,259 are undated, and 17 were imported after history rows were last written. <!-- fig: REC-6 -->

<!-- DRAFT: agent -->
For two kinds of claim a later script put an earlier row in front of the one the rule wrote (`scripts/bulk-promote-corpus.ts`, `scripts/event-pipelines/nz-repealed-prepend.ts`). A retraction notice now starts as RECORDED on the publication date of the retracted work, which a separate script had added to the notice's metadata, and a repealed act starts as SETTLED on the date it was enacted (18,722 claims). <!-- fig: MTH-17, HIS-4 -->

<!-- DRAFT: agent -->
For nine importers the first of those scripts also added a row that moves every claim from RECORDED to SETTLED on the date of its own first row; six of the nine have claims in the release, mainly roll calls of the US Congress and drug labels. <!-- fig: MTH-5 --> The release holds 205,182 such rows and marks them `rowKind = 'same_day_relabel'`. <!-- fig: HIS-3 --> They apply a change of labelling convention to whole importers, carry no source and no later date, and are never counted as a change of status.

<!-- DRAFT: agent -->
A curated trajectory's label is a field of its seed entry and is written apart from its history rows.

## Supplementary Note 3. The kinds of history row, and the event scripts

<!-- DRAFT: agent -->
A history row says that on a date a claim's status went from one value to another in a named community. It has a from-status (empty on a claim's first row), a to-status, a date with a precision, a ratifying community (expert literature, institutional, judicial, public or market), a sentence of reason and, optionally, a source document of its own (`sourceId`). The release has 1,755,961 history rows, and no claim has more than 4. <!-- fig: HIS-1, HIS-10 -->

<!-- DRAFT: agent -->
The export sorts every row into one of five kinds (`rowKind`). The first row of a claim (1,513,994 rows) and the same-day relabel (205,182) are described above. <!-- fig: HIS-2, HIS-3 --> The other three kinds are later rows. A retraction or repeal entry (18,722 rows) is the change to REVERSED on a retraction notice or a repealed act. Such a claim has two dates: the earlier (publication of the work, enactment of the act) is the claim's first row and the later (retraction, repeal) is this row. The row names no source; the claim's own source link documents it. <!-- fig: HIS-4 --> A sourced row (17,952 rows) names a source document of its own. <!-- fig: HIS-5 --> The remaining 111 later rows name no source; 105 of them record that a bill in the US Congress was enacted or failed, and were written by a bulk script (`scripts/bulk-promote-corpus.ts`) from the status that the importer stored. <!-- fig: HIS-6, HIS-11 -->

<!-- DRAFT: agent -->
Sourced rows on claims of bulk importers come from two procedures. In the first, a script reads a dated upstream record of an event and attaches it to the claim it concerns by an identifier: a retraction notice joined to the retracted work by DOI (`scripts/populate-retraction-curves.ts`, `scripts/event-pipelines/openalex-retraction-join.ts`); a Federal Register notice that withdraws approval of a drug application, joined by application number and used only where the stated ground is safety or efficacy (`fda-withdrawals.ts`) [@src_federal_register]; a removal notice of the US sanctions list, matched on the exact name or a listed alias (`ofac-delistings.ts`) [@src_ofac_recent_actions]; an entry of the Library of Congress table of Supreme Court decisions overruled by later decisions, matched by reporter citation or by case name and year (`scotus-overrulings.ts`) [@src_constitution_annotated]; and an entry of the NASA Exoplanet Archive's list of removed targets (`exoplanet-retractions.ts`) [@src_nasa_exoplanet_archive]. A record that cannot be matched or dated goes to a residue file and not into the database. The second procedure is the per-claim enrichment by a language model described below.

<!-- DRAFT: agent -->
A date of 1 January 1970, or a date later than the snapshot, is a placeholder left where an importer had no date. The export flags such dates (`placeholderDate` on 6,640 history rows; `claimEmergedPlaceholder` on claims) and sets the rows aside before changes are counted. <!-- fig: HIS-7 --> It sets aside in the same way the 161 rows of enrichment scripts that the check of Supplementary Note 10 did not support (`unverifiedEnrichment`). <!-- fig: HIS-12 --> A row of either kind stays in the file. Whether a later row is a change is decided against the kept row before it; the stored from-status of a row is released as it was written. <!-- fig: TRJ-25 -->

## Supplementary Note 4. The loops that drafted the curated trajectories

<!-- DRAFT: agent -->
The curated set is 5,697 claims whose texts and status histories were drafted by large language models. <!-- fig: TRJ-5 --> They were written by seven loops that ran unattended (`scripts/loop-settling-curve*.sh`, added to the repository between 16 June and 2 July 2026): two for history and one each for medicine, law, climate science, astronomy and nutrition. <!-- fig: MTH-19 --> Each pass of a loop called a model through a command-line client with a fixed prompt and a rotating focus (an era, a region or a subfield). The prompt asked the model to propose three to five dated events that were not yet in the seed file; to fetch at least one source for each and confirm that the page supports the event and its date; to discard a candidate with no source it could confirm; and to write the remaining entries into a seed script, run that script against the database and commit it. In five of the loops one model (`claude-opus-4-8`) did the research, a second (`claude-sonnet-4-6`) wrote and ran the entry, and the first then reviewed what had been committed, with one automatic correction. The two history loops used the first model for every step. <!-- fig: MTH-19 -->

<!-- DRAFT: agent -->
The events were therefore chosen by the model and not drawn from an upstream list, and the check of each source was the model's own: no code and no person confirmed it, and its outcome is not recorded per row. The instruction to check a source entered the prompt of the earliest loop on 17 June 2026, after 490 of the curated trajectories had been written. <!-- fig: MTH-20 --> 5,372 of the 5,697 were written in June 2026. <!-- fig: MTH-21, TRJ-5 --> The loops made 1,114 of the 1,134 commits to the seed scripts; apart from the loop scripts, the only record of the model is the co-author trailer on 745 of those 1,134 commits. <!-- fig: MTH-22, LLM-1 -->

<!-- DRAFT: agent -->
"Source-linked" means that each change in a curated trajectory names a source document on its row. It does not mean that a person checked the link. The column `reviewedBy` names a person on 21 curated trajectories. <!-- fig: TRJ-8, MTH-23 --> A curated trajectory's label is a field of its seed entry and is written apart from its history rows.

<!-- DRAFT: agent -->
5,263 curated trajectories have two or more dated rows, and 5,077 meet T1; within the curated set T1 and T2 are the same claims. <!-- fig: TRJ-6, TRJ-7 --> For 2,612 of their 5,645 counted changes the source on the row is a Wikipedia article, and for 2,385 curated trajectories every counted change rests on one. <!-- fig: TRJ-17, TRJ-19 --> The source search described below was run to find other documents for such transitions.

## Supplementary Note 5. The per-claim enrichment loop

<!-- DRAFT: agent -->
Between 2 and 24 July 2026 another loop (`scripts/loop-corpus-promoter.sh`) gave a language model one claim of a bulk importer at a time and asked for dated events in the claim's history (`claude-opus-4-8` by default; the model is not stored per row). <!-- fig: MTH-9, MTH-8 --> For a drug the prompt asked for the first published clinical evidence, adoption in a guideline and any later safety warning or withdrawal; for a bill, for its passage or failure and any later repeal; for a scholarly work, for a challenge or a failed replication and its resolution by a review or a retraction. Where the model reported an event it returned a script that adds history rows and their sources to the claim. The loop checked the form of the script, ran it against the database and committed it (`scripts/enrichments/`, 602 scripts, one per claim). <!-- fig: MTH-9 --> The loop has no step at which a person approves a row.

<!-- DRAFT: agent -->
What these rows rest on depends on when a script was written; a table in the repository lists every script with its date and the state of the loop (`docs/paper/enrichment-states.csv`). On 2 and 3 July the loop's call gave the model no access to the web. Its prompt asked for sources the model was confident existed ("Only include URLs you are confident exist"), and no code fetched an address. The 189 scripts of those two days concern drug labels (161), scholarly works (15), bills of the US Congress (11) and two other claims. <!-- fig: MTH-25 --> Their rows and the addresses of their sources were therefore written from the model's recall, and no step checked them. From 5 July the call granted web search and page fetching, and the prompt asked for an address that the model had verified to resolve (2 scripts); from 12 July the loop's code also checked that each address answered (411 scripts). <!-- fig: MTH-25 --> In its last state the loop chose among works of OpenAlex with a single history row, a date more than 2 years before the run, no retraction flag and at least 5,000 recorded citations, most cited first. <!-- fig: MTH-26 -->

<!-- DRAFT: agent -->
The release marks 603 claims with the derived column `enrichedTrajectory`: the 602 and one more whose history carries a source with an enrichment tag. <!-- fig: TRJ-15 --> 435 of them have a later row that names a source and 4 a later row that names none; the other 164 show no row from their script, and a script in the folder is no proof that it ran. With the rows that failed the check of Supplementary Note 10 set aside, 367 of the 603 meet T1, 100 of them through scripts of the first two days. <!-- fig: TRJ-15, TRJ-13, MTH-25 --> Outside the curated set these scripts are the origin of 174 of the 178 claims labelled CONTESTED. <!-- fig: TRJ-16 --> Each script set the tag of the sources it wrote. Most of those tags begin `enrich` (646 sources); the sources written by the event scripts of the previous section carry a tag that begins `event:` (312). <!-- fig: SRC-13 -->

## Supplementary Note 6. The source search for curated transitions

<!-- DRAFT: agent -->
In October 2026 a script (`scripts/source-transitions.ts`) asked a language model with a web-search tool for a primary source of each of 5,518 curated transitions whose source was a Wikipedia article or was missing. <!-- fig: LLM-3, LLM-11, MTH-10 --> It asked `claude-haiku-5-5` first and `claude-sonnet-5-5` only where the first answer could not be used: no source, a malformed answer, a Wikipedia page, or an address that was not among the search results. <!-- fig: LLM-6 --> For each transition the model returned an address, an excerpt quoted from the page and a confidence score.

<!-- DRAFT: agent -->
A proposed source was accepted only by a rule in code (`autoReviewDecision` in `scripts/lib/transition-sourcing.ts`). The rule accepts a source if the page was fetched with an HTTP status of 2xx, if the excerpt match is at least 0.6, if the excerpt is not catalogue metadata, and if the model's confidence is at least 0.5. <!-- fig: MTH-6 --> The excerpt match is the share of the 24-character windows of the excerpt, taken every 12 characters, that occur in the text of the page once case, accents, punctuation and spaces are removed. <!-- fig: MTH-7 --> The rule rejects a source only for a dead link (HTTP 404 or 410, or a domain that does not resolve). <!-- fig: MTH-6 --> Everything else stays a candidate.

<!-- DRAFT: agent -->
The rule accepted 1,148 sources, 809 on a page the script fetched itself and 339 on a page fetched through the model provider's web-fetch tool. <!-- fig: LLM-4, LLM-10 --> It rejected 88 and left 4,209 as candidates; for 73 transitions the model found no source. <!-- fig: LLM-9, LLM-5 --> No person accepted or rejected any of them. The accepted sources are in the release as 1,040 source rows and 1,119 links on 972 claims, tagged `claude_sourcing_v1` in the column `ingestedBy`; the candidates and the model named for each are in a table that is not part of the release. <!-- fig: SRC-12 --> An accepted source is linked to the claim. It does not replace the source on the history row, so the search changed neither T1 nor T2. Of the 2,385 curated trajectories whose every counted change rests on a Wikipedia article, 1,050 have a link to another document with an address, 801 of them from this search, and 1,335 have none. <!-- fig: TRJ-19, TRJ-20 -->

## Supplementary Note 7. Source links and relations between claims

<!-- DRAFT: agent -->
A link between a claim and a source document is a row of the `edges` file (1,652,537 rows). <!-- fig: SRC-3 --> Most bulk importers write one link per claim, to the page or file of the upstream record; Technical Validation counts the claims without one. The type of that link is FOR or CITES, and which of the two an importer writes is a convention of that importer. The source search writes CITES. The other six types are rare. <!-- fig: SRC-11 -->

<!-- DRAFT: agent -->
Relations between claims are shipped as two files because they were made in two ways. The file `claim_relations` (1,085,347 rows) holds links taken from an upstream record or made by matching an identifier: the reference lists and related works of OpenAlex; a retracted work and its retraction notice, matched by DOI and stored in both directions (REVERSED and CONTRADICTS); a roll call and the enacted law it concerns, matched by bill number; a grant and a work it funded; a trial registration and a work that reports it. <!-- fig: REL-1, REL-6 --> The file `claim_relations_context` (3,575,794 rows) holds links that a script derived from a name, a text match or a window of time; most of them pair an act with indicator values for the same country and years. <!-- fig: REL-2, REL-7 --> The column `linkKind` records which of four ways made a link: an upstream record, an identifier match, a name or text match, or a time window. <!-- fig: REL-5 --> A context link states that two records share a name, or a country and a period, and nothing more.

## Supplementary Note 8. Quality gates, corrections and the retired importer

<!-- DRAFT: agent -->
Most importers can be run without writing: 170 of the 180 importer scripts in the repository read a dry-run switch. The 10 without one include the importers of OpenAlex and Voteview, the largest and the third-largest source. <!-- fig: MTH-3, COV-7 --> From 7 July 2026 a single routine (`lib/transition-contract.ts`) was available for writing later rows: it refuses a row without a date from a document, checks that the row follows from the claim's last status, fetches the address of the row's source unless the caller opts out, and numbers the row. The event scripts use it; the enrichment scripts and the seed scripts do not. <!-- fig: MTH-10 --> A written working rule of 10 July 2026 (`specs/OPENCLAW-DATA-DOCTRINE.md`) sets the sequence of probe, dry run, census, pilot, approval, execution and audit for every change to the database, and requires my approval before a write. <!-- fig: MTH-10 --> It is a rule for me and for the coding agents I worked with, not a check in code. The release holds no record of which batches a person inspected, and the loops described above had no approval step.

<!-- DRAFT: agent -->
The column `verificationStatus` is written by importer code. It labels the importer's own gate and is not the outcome of a review. <!-- fig: REC-8 --> `humanReviewed` is true on 837 claims; a script set it on 794 of them, and `reviewedBy` names a person on 43. <!-- fig: REC-10, REC-11, REC-12 -->

<!-- DRAFT: agent -->
A correction changes the claim and adds a record to `metadata.corrections` with the value before, the value after, the batch and the date. It never adds a history row, so a correction cannot be mistaken for a change of status. The release records five batches. Two are from October 2026: the full text of vote descriptions that the template had cut short (85,987 claims) and a correction to Senate cloture votes (475). Two were applied on 24 December 2026, the day before the export: 161,116 undated claims received the label with which their importer's dated claims start (or, where an importer has no dated claim, the label of its rule), in place of an older default or of no label, and 331 claims received the label of their own latest history row. <!-- fig: COR-2, REC-15 --> The fifth was applied on 25 December 2026, the day of the export and before it: on 218,771 claims of the two OpenAlex importers the text, which was the opening of the work's abstract, was replaced by the work's title as the claim's metadata stored it. An abstract is part of the work and not of the catalogue record that describes it, and the licences of the works had not been looked up. The record of this correction differs from the others: it keeps the length of the former text and whether that text was the opening of the title, and not the text itself. <!-- fig: COR-2, MTH-29 --> The site's corrections page (`/corrections`) describes each batch.

<!-- DRAFT: agent -->
One importer was retired after it failed. It was added on 5 May 2026 and wrote claims about US patents from a list compiled from a language model's recall, because the patent office's interface was not available. <!-- fig: MTH-10 --> The same day at least two patent numbers of its first run were found to point to unrelated patents, and the rule that a compiled list must trace to a record that can be fetched was written. A later audit found a patent with the right number and the title and inventors of another patent, and citations of court cases in the assignee field of one group of records. The importer was retired on 12 May 2026. <!-- fig: MTH-10 --> All 182 of its claims are marked DEPRECATED in the database and are left out of the release. <!-- fig: ACC-7 --> A second importer, a list of 202 nuclear weapons tests, failed the comparison of Supplementary Note 11 and is left out of this release. It is not retired: nothing was written to the database, where its claims stand as they were. <!-- fig: ACC-11 -->

## Supplementary Note 9. Licence review, the export and personal data

<!-- DRAFT: agent -->
The terms of the upstream sources were looked up on 24 October 2026 and recorded in `docs/paper/upstream-licences.csv`, with the page each statement came from and a note on how it was read. <!-- fig: MTH-15 --> Not every statement was read on the page itself. For a few importers that the table marks open, the page could not be fetched and its text was read through a search summary, or the law on which the status rests was read in a translation or in a third party's copy. For the importers of US federal sources the status rests on the statute, and the agency's own terms were not checked. For the indicators of the World Bank the table notes that restrictions on single indicators remain to be checked, and for the data of the Nobel Prize that its terms carry conditions; these two importers are marked unclear for that reason. Twelve importers are left out of the release on licence grounds, with their 66,949 claims. <!-- fig: ACC-4, ACC-5 --> For eleven the terms of the source restrict reuse or redistribution: indicators of the WHO Global Health Observatory, the WHO list of essential medicines, ICD-11, SIPRI military expenditure, FRED series, resolutions and treaties of the United Nations, OMIM, and share-trade disclosures of members of the US Congress obtained from a commercial provider. The twelfth is the legislation of Cyprus, for which the terms were not found and a third party reports a bar on redistribution. <!-- fig: ACC-6 --> A thirteenth importer is left out on other grounds: the list of 202 nuclear weapons tests, whose entries failed the comparison with the pages they cite (Supplementary Note 11). <!-- fig: ACC-11 --> The export reads the importers to leave out from two tables of the repository, the licence review (`docs/paper/upstream-licences.csv`) and a table of exclusions on verification grounds (`docs/paper/release-exclusions.csv`), and the manifest of the release names each excluded importer with its ground. Every other importer is released, and each of its claims carries the status of the upstream terms (`upstreamLicenceStatus`): open for 65 importers, share-alike for 2, non-commercial for 15, unclear for 17, and not checked for 74. <!-- fig: REC-13 --> The release as a whole is under CC BY 4.0. For rows marked share-alike or non-commercial the upstream terms apply as well, and rows marked unclear or not checked are unresolved.

<!-- DRAFT: agent -->
The release was exported on 25 December 2026 (UTC) in one read-only transaction at the isolation level REPEATABLE READ, through a database role that cannot write. <!-- fig: ACC-10, MTH-16 --> The one importer that ran on a schedule, a daily fetch of new opinions of the US Supreme Court, had been taken off the schedule on 23 December. <!-- fig: MTH-11 --> At the snapshot the claim table held 1,758,122 rows. The release leaves out the 519 rows marked deleted (duplicates retired by correction batches), the 66,949 claims of the twelve importers excluded for their licence terms, the 202 claims of the importer excluded after the list check and the 182 retired patent claims, which leaves 1,690,270. <!-- fig: ACC-1, ACC-2, ACC-5, ACC-11, ACC-7, ACC-8, ACC-13 --> The release is the third export of those days. The two checks of rows against their sources and the draw of the annotation sample were made on the files of an export of 24 December 2026, and the link check drew its samples from the files of an export made at the start of 25 December. The release was exported later that day, after the correction of the OpenAlex texts (Supplementary Note 8). Compared file by file, the export of 24 December differs from the release in the 202 claims of the thirteenth importer with their history rows, sources and links, in the columns that carry the outcomes of the two checks and the form of the claim text, in the flags of the trajectory layer that follow from the rows set aside, and in what the later export differs in. <!-- fig: ACC-14, ACC-15 --> The export of the start of 25 December differs from the release in the text, the metadata and the time of last change of the 218,771 corrected claims, in the licence status of 56,255 claims of two importers and in the entries of the `pipelines` file for four importers; the history rows, sources, links and relations are the same in both. <!-- fig: ACC-15 -->

<!-- DRAFT: agent -->
A history row, a source, a link or a relation is exported only if it belongs to a released claim. The derived columns (`rowKind`, `placeholderDate`, `trajectoryChange`, `trajectoryT1`, `trajectoryT2`, `curatedTrajectory`, `enrichedTrajectory`, `domain`, `linkKind` and the two licence columns) are computed by the export script from the rules given above and are marked as derived in the data dictionary. Six more columns carry results that were established outside the database, and the export reads them from tables of the repository: the outcomes of the two checks (`sourceCheck` and `unverifiedEnrichment` on history rows; `listCheck`, `listCheckOtherPage` and `listCheckParticulars` on claims) and the form of the claim text (`textForm` on importers). 39 tables of the database are not exported; they serve the site (feedback, saved queries, watched topics) or hold other material, among it the votes of individual members, embeddings and the candidates of the source search. <!-- fig: MTH-14 --> A validator (`scripts/paper/validate-export.ts`) then checks the files: the checksums against the manifest, equal row counts in the two formats, referential integrity, the absence of deprecated or excluded claims, the consistency of the derived flags, the stored `trajectoryChange` of every row against a recount over the kept rows, the outcomes of the two checks against their committed tables, and the absence of strings that look like email addresses. Technical Validation gives its results.

<!-- DRAFT: agent -->
The dataset was built from public records and holds no data collected from participants. Public records name people: authors, legislators, judges, parties to cases, registered agents and persons on the US sanctions list. Email addresses found in the text of 1 claim and in the metadata of 8 were replaced by the marker `[email removed]`. <!-- fig: RED-1 --> No importer reads a social-media platform; three source links of curated trajectories point to recordings on a video-sharing site. <!-- fig: MTH-12 --> The tables that hold messages and saved searches of the site's users are not exported. <!-- fig: MTH-14 -->

## Supplementary Note 10. The check of the enrichment rows drafted without web access

<!-- DRAFT: agent -->
The 189 enrichment scripts of 2 and 3 July 2026 left 289 history rows that name a source of their own, on 167 claims and with 216 distinct addresses; before the check, 276 of the rows were counted as changes, on 154 claims. <!-- fig: MTH-25, CHK-1, CHK-2 --> Each row was put to four tests in a fixed order, and the first that fails decides the outcome. First, the address resolves: a request for it, with redirects followed, ends in a page about one document. Second, that document is the one the row names. Third, the text that was read states the event that the row gives as the cause of the change, about the subject of the claim and in the row's direction; the passage is quoted word for word. Fourth, a date that the page or the document's record gives for the document or for the event equals the row's date at the row's own precision. A row is supported only if all four pass.

<!-- DRAFT: agent -->
A host that refuses automated clients fails no row by that alone. The same record was then read where its publisher or registrar gives it to programs: for a DOI, its records at Crossref and PubMed; for a bill page of Congress.gov, the bill-status file of the Government Publishing Office. A row whose record could be read nowhere fails as unread. A statement that stands only in the full text of an article that could not be read is not verified. The test does not ask whether the event justifies the new label; that is the judgement the annotation study samples.

<!-- DRAFT: agent -->
The pages were read and the verdicts written by the AI assistant that prepared the paper, one row at a time; no person has checked them. Code checks that every row has one verdict, that every quoted passage stands in the text that was fetched, and that the stated agreement of dates follows from the date on the page and the row's date and precision. The requests were made on 24 December 2026 with the client of the link check, one at a time per host. <!-- fig: CHK-1 -->

<!-- DRAFT: agent --> <!-- fig: CHK-1, CHK-2, CHK-3, CHK-4, CHK-5, CHK-9, CHK-14 -->

| Outcome | Rows | Of them counted as changes before the check | Value of `sourceCheck` |
|---|---:|---:|---|
| supported: all four tests pass | 128 | 120 | `supported` |
| the event is not on the page | 78 | 77 | `event_not_on_page` (47 rows, the whole text read); `full_text_unread` (31 rows) |
| the address is dead | 53 | 53 | `dead` |
| the date differs | 18 | 16 | `date_differs` |
| the address leads to another document | 8 | 6 | `other_document` |
| refused, and readable nowhere else | 2 | 2 | `refused_unread` |
| unreachable | 2 | 2 | `unreachable` |
| **not supported, in all** | **161** | **156** | marked `unverifiedEnrichment` |
| **all rows** | **289** | **276** | |

<!-- DRAFT: agent -->
**Supplementary Table 3.** Outcome of the check, by row, with the value that the release carries in the column `sourceCheck` of `status_history`. A row that names a source but was not a counted change (13 rows) was checked as well, because the flag is set per row. <!-- fig: CHK-2 -->

<!-- DRAFT: agent -->
Of the 261 rows on drug labels, 110 are supported; of the 15 on scholarly works, 8; of the 11 on bills of the US Congress, 10; the two remaining rows are not. <!-- fig: CHK-8 --> Of the 78 rows whose event was not found, the whole text of the document was read for 47; for 31 only a record or an abstract could be read, and it does not state the event. <!-- fig: CHK-3, CHK-9 --> The 53 dead addresses are on fda.gov (51 rows) and on the sites of the European Medicines Agency and the World Health Organization (1 row each). <!-- fig: CHK-3, CHK-10 --> For 75 of the 128 supported rows the code found the row's date in the record of the document's DOI, for 45 in the text that was read and for 4 on the row's own page (2 in its source, 2 in its text); for the remaining 4 the only date that agrees is the day the DOI was registered at Crossref. <!-- fig: CHK-11, CHK-3 --> The check accepts that day as a date of the document: the four rows concern three articles whose records give only the date of the journal issue, and for an article put online ahead of its issue the day of registration is the day it went online. The rule was added while reading and in favour of passing; the four rows are listed apart in the check's summary. <!-- fig: CHK-19 -->

<!-- DRAFT: agent -->
The 31 rows whose document could be read only as a record or an abstract fail the check, like the 47 whose whole text was read. They are not shown to be wrong: the event may stand in the text that the publisher did not give to the check's client. The release marks them with the other unsupported rows and tells them apart by the value `full_text_unread`, so that a reader who can open the full texts can test them. <!-- fig: CHK-18, CHK-9 -->

<!-- DRAFT: agent -->
Of the 154 claims with a counted change among these rows, 100 keep at least one that is supported and 54 lose every one. <!-- fig: CHK-6 --> 33 supported rows follow, on the same claim, a row that is not supported, so the status they start from rests on a row that was not verified. <!-- fig: CHK-12 --> The verdict of every row, with the passage quoted and the place it was read, is in the repository (`docs/paper/enrichment-check/results.csv`), with the rules that were fixed while reading (`README.md` in the same folder).

<!-- DRAFT: agent -->
The release carries the verdict on each of the 289 rows (`sourceCheck`) and marks the 161 unsupported rows `unverifiedEnrichment`. <!-- fig: CHK-1, CHK-14, CHK-15 --> A marked row stays in the file with its text and its source, and is set aside before changes are counted. The 161 rows are on 118 claims, 59 of which still meet T1 through another change. <!-- fig: CHK-15 --> With the rows counted, T1 would be 15,777 claims and T2 34,488; with them set aside, T1 is 15,723 and T2 34,434. <!-- fig: CHK-7 --> Three things are left as they were. The label of a claim is not changed: on 87 claims it is the status that a marked row gave. <!-- fig: CHK-16 --> The stored from-status of a row is not recomputed: on the 33 counted changes that directly follow a marked row it is the status of that row. <!-- fig: CHK-17 --> And nothing was written to the database, where the rows stand without a mark.

## Supplementary Note 11. The lists held in scripts, compared with their pages

<!-- DRAFT: agent -->
Nearly all importers download their records when they run, from an interface of the source, a bulk file or its pages. Some hold a list of identifiers in the script and fetch each record, for example accession numbers of GenBank, compounds of PubChem and case pages of the International Criminal Court. Five small importers hold the records themselves, as a list written into the script with the address of the page that an entry, or the whole list, was taken from: 202 nuclear weapons tests, 88 constellations, 28 bodies of the solar system, 5 resolutions of the International Astronomical Union and 2 record groups of the Stasi Records Archive, 325 claims in all. <!-- fig: MTH-32, LST-1 --> The first of the five was withdrawn from the release on the result of this note; the other four, with 123 claims, are in it. <!-- fig: ACC-11, MTH-32 --> The two scripts that hold the first four lists were committed with a coding assistant's co-author trailer (see the AI Declaration). Comments in the scripts say that every entry traces to a page that can be fetched; the checks themselves are not recorded.

<!-- DRAFT: agent -->
The test that found these lists was run on the importers of the release and not on those that the release leaves out. At least one of the latter is a list of the same kind: the importer of the WHO Model List of Essential Medicines (147 claims), which is excluded for the licence terms of its source. Its entries were not compared with the publication they cite. <!-- fig: MTH-32, ACC-6 -->

<!-- DRAFT: agent -->
The 325 claims of the five lists have 1,486 particulars (a name, a date, a place, a figure) and name 86 distinct addresses. <!-- fig: LST-1 --> The comparison has two parts, which are never added together. The pages were fetched on 24 December 2026 with the client of the link check; only article pages of Wikipedia were requested and not its programming interface, and no archived copy of a page was consulted. <!-- fig: LST-1 -->

<!-- DRAFT: agent -->
In the first part each claim was compared with the page it cites. 206 of the 325 claims cite no page that can be compared: 198 cite one of the 14 addresses that answer 404, 7 a disambiguation page of Wikipedia and 1 no address. <!-- fig: LST-3, LST-2, LST-13 --> The addresses that answer 404 are titles of Wikipedia articles, for 106 nuclear tests, and pages of the International Astronomical Union, for all 88 constellations and 4 of its resolutions. <!-- fig: LST-13 --> Whether those pages ever existed was not looked up. For the 119 claims with a page, code looked for each particular in the row of the page's table that carries the entry's name or date, and then elsewhere on the page; 102 of the 524 particulars were settled by reading the page, and each such reading is recorded with the passage. <!-- fig: LST-4, LST-6 -->

<!-- DRAFT: agent --> <!-- fig: MTH-32, LST-3, LST-4, LST-5 -->

| Importer | Claims | No page to compare | Every particular agrees | Agrees when rounded | A particular is not given | A particular differs |
|---|---:|---:|---:|---:|---:|---:|
| `nuclear_tests_v1` | 202 | 113 | 67 | 4 | 8 | 10 |
| `iau_constellations_v1` | 88 | 88 | 0 | 0 | 0 | 0 |
| `solar_system_v1` | 28 | 0 | 13 | 4 | 8 | 3 |
| `iau_v1` | 5 | 4 | 0 | 0 | 1 | 0 |
| `stasi_v1` | 2 | 1 | 0 | 0 | 1 | 0 |
| **all** | **325** | **206** | **80** | **8** | **18** | **13** |

<!-- DRAFT: agent -->
**Supplementary Table 4.** First part: each claim against the page it cites, by the worst outcome among its particulars. The first row is the importer that was withdrawn; its claims are not in the release.

<!-- DRAFT: agent -->
In the second part the 201 claims of the two largest lists that have no page of their own were compared with pages they do not cite: the nuclear tests with the tables of tests in Wikipedia's articles on each country's test series, the constellations with Wikipedia's table of the 88 constellations. <!-- fig: LST-7, LST-9 --> This part was done by code alone. It shows whether an entry matches a public table and not whether it matches the source it names, and the tables may themselves be wrong.

<!-- DRAFT: agent --> <!-- fig: LST-8, LST-10 -->

| Country | Claims compared | Every particular agrees | Agrees when rounded | A particular is not in the row | A particular differs | No test of that name or date |
|---|---:|---:|---:|---:|---:|---:|
| United States | 7 | 2 | 1 | 0 | 4 | 0 |
| Soviet Union | 34 | 6 | 2 | 1 | 5 | 20 |
| France | 25 | 2 | 1 | 0 | 20 | 2 |
| United Kingdom | 12 | 5 | 1 | 0 | 5 | 1 |
| China | 33 | 17 | 2 | 2 | 11 | 1 |
| North Korea | 2 | 0 | 0 | 1 | 1 | 0 |
| **all** | **113** | **32** | **7** | **4** | **46** | **24** |

<!-- DRAFT: agent -->
**Supplementary Table 5.** Second part: the nuclear tests without a page of their own against Wikipedia's tables of each country's tests.

<!-- DRAFT: agent -->
70 of the 113 nuclear tests therefore do not match the tables: for 46 a particular differs from the row of that name or date, and for 24 the tables list no test of that name or on that date. <!-- fig: LST-11, LST-8 --> The particulars that differ are 23 yields, 21 dates, 4 names and 3 types of test. <!-- fig: LST-14 --> Of the 88 constellations, 78 agree in every particular; for the other 10 the entry says that the constellation lies in both hemispheres, which a table that assigns one quadrant cannot confirm. <!-- fig: LST-9 --> The entries that differ are listed one by one, with the passage of the page, in the repository (`docs/paper/list-check/mismatches.md`); the method, the rules fixed while reading and the pages read are in `README.md` of the same folder.

<!-- DRAFT: agent -->
On this result I withdrew the importer of the nuclear tests from the release on 24 December 2026, until its list is built again from a primary record. <!-- fig: ACC-11 --> Of its 202 entries, 113 name no page that can be read and, of the 89 compared with their page, 10 differ from it and 8 state a particular that it does not give. <!-- fig: LST-18 --> The claims are not in the files. The manifest of the release names the importer, the ground and the result of both parts for each entry, and nothing was written to the database, where the 202 claims stand as they were. <!-- fig: ACC-11 -->

<!-- DRAFT: agent -->
The 123 claims of the other four lists are in the release, each with the result of the first part in the column `listCheck` and, particular by particular, in `listCheckParticulars`. 93 of them name no page that can be read; of the 30 compared with their page, 13 agree in every particular, 4 agree when a figure is rounded, 10 state a particular that the page does not give and 3 differ from it. <!-- fig: LST-16 --> The 88 constellations, which are all among the 93, carry the result of the second part in `listCheckOtherPage`; it says whether an entry matches Wikipedia's table and not whether the source it names supports it. <!-- fig: LST-16, LST-17 --> The columns are empty for every other claim.
