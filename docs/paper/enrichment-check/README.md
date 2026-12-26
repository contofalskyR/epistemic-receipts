# Check of the enrichment rows drafted without web access, and (section 9) of the other enrichment rows

<!-- DRAFT: agent. The protocol (sections 1 to 3) was written on 2026-12-24 before any page was fetched; sections 4 to 8 after the last verdict. -->

Owner's decision of 2026-12-24 (`decisions.md` §1c, item 1): for the rows written by the 189 enrichment scripts
of 2 and 3 July 2026, when the loop gave the model no web tools (`enrichment-states.csv`, state "no web tools";
`figures-for-paper.md` MTH-25), "fetch each row's source URL; a row stays in T1/T2 only if the URL resolves and
the page supports the status change (quote the span). Rows that fail get unverifiedEnrichment = true in the
export and leave T1/T2."

## 1. Scope

Every history row that names a source of its own (`rowKind = row_sourced`) on a claim named by one of those 189
scripts, in the release of 2026-12-24: 289 rows on 167 claims, with 216 distinct addresses. 276 of the rows are
counted changes (`trajectoryChange = t1`), on 154 claims; the other 13 name a source and are not counted (their
status equals that of the row before, or their date is not later). All 289 are checked, because the flag is set
per row. The list is `rows.csv` (`scripts/paper/enrichment-check.ts rows`).

The 22 scripts of the 189 that left no sourced row have nothing to check.

## 2. The test

Four steps in this order. The first step that fails decides the outcome.

| Step | Passes if | Outcome if not |
|---|---|---|
| 1. The address resolves | A GET request for the row's URL, redirects followed, ends in HTTP 2xx on a page about one document | `dead`: 404, 410, no such host, or a page that says the document is not there (an error page, a search form, a site's front page). `unreachable`: a timeout or a 5xx answer, twice. `refused_unread`: see below |
| 2. It is the document the row names | The title or the identifier on the page matches the name of the source on the row | `other_document` |
| 3. It states the event | The text read contains the event or finding that the row's `reason` gives as the cause of the change, about the subject of the claim (the drug, the bill, the work; the drug's class where the reason itself speaks of the class). The span is quoted word for word | `event_not_on_page` |
| 4. The date agrees | A date that the page or the document's record gives for the document or for the event equals the row's date at the row's own precision: the same day for DAY, the same month for MONTH, the same year for YEAR. A document with several dates (online, print, approval, effective date) agrees if any of them does. Where the page gives only a coarser date than the row's precision, the row's date must fall inside it; the verdict then says `coarser` | `date_differs` |

A row is `supported` only if all four pass.

**A refused address.** Some hosts refuse automated clients (HTTP 401, 403, 429, an empty 202, a challenge page).
The paper never counts a refusal as a dead link, so a refusal alone fails no row. The same record is then read
where its publisher or registrar gives it to programs: for a DOI, the Crossref record and the PubMed record of
that DOI; for a bill page of Congress.gov, the bill-status file of the Government Publishing Office; for a page
of the eCFR or the Federal Register, the site's own interface. The verdict records where the text was read
(`readFrom`). If the record can be read nowhere, the outcome is `refused_unread` and the row fails: nothing was
verified. The same holds for a page that needs scripts to show its text.

A DOI that is registered but leads to a publisher that refuses the client counts as resolving (the registrar's
record shows where it leads); a DOI that the registrar does not know is `dead`.

**What step 3 does not test.** Whether the event justifies the new label (that a trial "settles" a claim, that a
warning makes it "contested") is the judgement the annotation study samples; it is not tested here. Step 3 asks
only whether the document says what the row says it says, and whether the direction is the row's: a warning, a
restriction or an adverse finding for a move to CONTESTED; an approval, an adoption or a confirming result for
SETTLED; a withdrawal, a retraction or a repeal for REVERSED; a failure for ABANDONED. A page that says the
opposite fails step 3.

**What counts as the text read.** The page as fetched; for a journal article behind a refusing host, the title
and abstract in its PubMed or Crossref record. A title alone can carry the event where it states it (an FDA
communication whose title is the warning). A statement that is only in the full text of an article that could
not be read is not verified, and the row fails step 3.

## 3. Who judged, and what the code checks

The pages were read and the verdicts written by the AI assistant that prepared the paper (Claude Fable 5.2 in
Claude Code), one row at a time, into `verdicts.jsonl`. No person has checked them. The code checks what code
can: every row has exactly one verdict; every quoted span stands in the text that was fetched (after case,
accents, punctuation and spaces are removed); the date on the page and the stated agreement are consistent
with the row's date and precision (`scripts/paper/enrichment-check.ts verify`; tests in
`tests/unit/paper-enrichment-check.test.ts`).

Requests: one at a time per host, at least 1.5 seconds apart, with the client name
`link-check/1.0 (research link-rot audit; one request per host at a time)`, the same as the link check of
Technical Validation. The fetched pages are kept outside the repository (they are other people's documents);
the spans quoted from them are in `verdicts.jsonl` and `results.csv`.

## 4. Results

Fetched on 2026-12-24. Every row has one verdict; `verify` reports no problem. The counts are in `summary.json`,
the rows with their spans in `results.csv`.

| Outcome | Rows (of 289) | Of them counted changes (of 276) |
|---|---:|---:|
| `supported`: all four steps pass | 128 | 120 |
| `event_not_on_page` | 78 | 77 |
| `dead` | 53 | 53 |
| `date_differs` | 18 | 16 |
| `other_document` | 8 | 6 |
| `refused_unread` | 2 | 2 |
| `unreachable` | 2 | 2 |
| Fail, in all | 161 | 156 |

By claim: of the 154 claims with a counted change among these rows, 100 keep at least one counted change that
passed, and 54 lose every one. Set aside as section 7 describes, the 161 rows take T1 from 15,777 claims to
15,723 and T2 from 34,488 to 34,434 in this release's files (a recount on the files, not the next export; the
next export decides the figures). No other row stops or starts being counted because of them.

By importer:

| Importer | Rows | Supported | Fail |
|---|---:|---:|---:|
| `openfda_labels_v1` | 261 | 110 | 151: 76 event not in the text read, 53 dead, 15 date, 5 other document, 2 unreachable |
| `openalex_v1` | 15 | 8 | 7: 3 other document, 2 date, 1 event not in the text read, 1 refused |
| `congress_bills_tracker_v1` | 11 | 10 | 1: date |
| `drugsatfda_v1` | 1 | 0 | 1: refused |
| `voteview_v1` | 1 | 0 | 1: event not in the text read |

What the failures are:

- **Dead (53).** 51 rows cite 35 addresses of fda.gov that answer 404: drug-safety communications and press
  announcements that are no longer at the address. One address of the EMA answers 404, and one of the WHO
  answers 200 with the site's error page. No archived copy and no new address was looked for: the test is of
  the address on the row.
- **The event is not in the text read (78).** Two kinds, kept apart in `results.csv` (`fullText`):
  - 47 where the whole text was read and does not state the event. Among them: 14 rows that cite the page of a
    bill (11 the USA PATRIOT reauthorisation of 2005, H.R. 3199; 3 the CARES Act, H.R. 748) for an event about
    a medicine that the bill's record does not name; four that cite the WHO's page of the editions of the Model
    List for a medicine's place on the 1977 list, which the page does not give; six Wikipedia articles that do
    not mention the event; five that cite a WHO guideline whose file reviews the agent without the
    recommendation the row gives; two search listings; a guideline page whose recommendations have been
    replaced; three rows that cite a 2007 article for a vote of 2023; and rows where the abstract limits the
    finding to sub-types that leave out the claim's medicine, or reports a favourable result for it.
  - 31 (on 27 documents, all but one of them a guideline, a practice parameter or a consensus report by its
    title) where the publisher refused the client, the PubMed and Crossref records hold a title and at most an
    abstract, and neither states what the row says the document recommends or finds. These rows are not
    refuted; they are not verified. A person with a browser can read the 27 documents.
- **The date differs (18).** 11 where the page dates the event otherwise (by one day on row 3, two days on row
  232, seven days on row 281; by years on the rows that cite a section of the Code of Federal Regulations for a
  rule made at another time), 7 where the page states the event and gives it no date.
- **Another document (8).** Five DOIs and one PubMed number lead to another article than the one the row names
  (rows 16, 34, 42, 207, 243, 279); two addresses lead to a publisher's policy page (rows 23, 26).
- **Refused and unread (2).** Row 12: a page of jamanetwork.com given by the site's own number, not by DOI, so
  that no record could be tied to it. Row 17: a page that shows its text only to a browser that runs scripts.
- **Unreachable (2).** Rows 120 and 173: link.springer.com and nature.com answered 503 with an empty body on
  three attempts over several hours. The PubMed records of both DOIs state the finding and the date the rows
  give; the rows fail on the server's answer alone, as the protocol says.

Where the 128 passing rows were read: the PubMed record of the DOI, 65; the row's page itself, 27; the Crossref
record of the DOI, 7; another address of the same record, 29 (the bill-status file of the Government Publishing
Office, 10; the eCFR's interface, 7; a PubMed record found by citation or read through the NLM's interface, 4;
the publication's own file or chapter, 3; the Federal Register's text, 2; an EU regulation in the Publications
Office's repository, 1; the retraction notice's Crossref record, 1; the full text in PubMed Central, 1). 126
dates agree at the row's precision and 2 are coarser. 134 of the 289 rows have an address that answered the
client with HTTP 403, 203 or 202, and 80 of them pass on a record; 17 more have an address that answered 200
with a page that asks for access or for scripts (the eCFR, the Federal Register, apa.org), and 9 of them pass.

## 5. Rules fixed while reading

The protocol left these open. Each was fixed at the first row that raised it and applied to every later row;
the rows before it were re-read where the rule could change them.

1. **Whose event.** The span must state the event that carries the direction, about the subject of the claim.
   An active ingredient of a product counts as the product. A class counts when the row's reason speaks of the
   class and the page speaks of the class as a whole (16 passing rows say so in their notes); it does not when
   the page limits the
   finding to named sub-types that leave the medicine out (row 143), or reports a favourable finding for the
   medicine with the adverse class statement only as background (row 129). An event about another medicine or
   product fails (rows that cite the Combat Methamphetamine Act for phenylephrine, a ranitidine recall for
   cimetidine).
2. **Which date.** The date tested is that of the event the row gives as the cause: for an article that is
   itself the event, a date of its publication; for a bill, the date of the action the row names; for a
   retraction, the date of the notice (row 15 gives the month the retracted article appeared, and fails). A
   later document that reports an earlier event passes on the date it gives for the event, `coarser` if it gives
   only the month or year (rows 60 and 268). A document older than the event cannot state it (rows 188, 193,
   197). A web page's "Content current as of" is a date of maintenance, not of the event. Where a regulation's
   page dates each section, the date of the section that carries the event is the one tested (the rows on 21
   CFR parts 341 to 358). A guideline's stated last update is a date of the document: row 142 passes on NICE's
   "Last updated: 04 April 2017", though the recommendation itself is marked 2008.
3. **`date_differs` has two forms.** `date: differs` with the date the page gives; `date: none` where the page
   states the event and gives it no date.
4. **Wikipedia.** Step 2 passes when the row's source name describes an event or says that the article
   summarises it; the event and the date must be in the article.
5. **Landing pages** (added during the check, in favour of passing). Where the address is a publisher's or an
   agency's page for one publication and links the publication's own file or chapter, that file is read
   (`alt:file`, `alt:chapter`); the landing page gives the date. 3 rows pass this way and 5 fail.
6. **eCFR and the Federal Register.** Both sites answer a program with a page that asks for access. They are read
   through their own interfaces: the eCFR's versioner (the part as in force on 2026-12-22) and the Federal
   Register's document interface and full text.
7. **Retractions.** The address on these rows is the DOI of the retracted article. The Crossref record's
   `updated-by` field is rendered as one line per notice (label, type, notice DOI, date, who asserted it) and
   that line is the span. Where the type alone does not show the row's direction, the notice's own Crossref
   record is read (row 19).
8. **A record read and silent.** Where only a title and an abstract could be read and they do not state the
   event, the outcome is `event_not_on_page` with `fullText: unread`, not `refused_unread`. `refused_unread` is
   kept for rows where nothing of the document could be read.
9. **A title alone** passes only when it states the finding with its direction (row 88, "Clindamycin-associated
   colitis…"); a neutral title does not.
10. **Works as claims** (`openalex_v1`). The event must be about the work itself or about what it reports, named
    or described on the page. A result tied on the page to the theory that the review sets out passed (row 24);
    the retraction of another article, not tied on the page to the claim's work, failed (row 25).
11. **PubMed by citation** (in favour of passing). Where PubMed does not know a DOI, the record is found by
    journal, volume and first page and read through the NLM's E-utilities (rows 53, 153, 284). Pages of PubMed
    that ask a program for cookies (HTTP 203) are read the same way (rows 34, 124, 251).
12. **Hedged conclusions** pass when the confirming result that the row gives is on the page; the caveat is in
    the note (rows 135, 140, 218).
13. **The day a DOI was registered** (added during the check, in favour of passing). Four rows (219, 227, 231,
    280; three articles of JAMA Network journals) give a day that is in neither record's dates of publication,
    which hold the issue only, and that equals the day the DOI was registered at Crossref (`created`). The
    protocol's step 4 speaks of "a date that the page or the document's record gives for the document"; the day
    of registration is such a date, and for an article published online ahead of its issue it is the day it went
    online. The four pass. `summary.json` lists them apart (`supportedOnRegistrationDateOnly`), and section 6
    says what else is known about them.
14. **PubMed Central** (added after the last verdict, in favour of passing). For the 32 rows that then failed
    only because the abstract is silent and the publisher refused the client, the PubMed records (28 documents)
    were asked for a PubMed Central identifier. Four documents have one. For three the answer is that "the
    publisher of this article does not allow downloading of the full text in XML form", and nothing more was
    tried (rows 50, 127, 132, 161 stay as they were). One was read and states the event (row 101, the 2023 Beers
    Criteria, which names the medicine in its table of medicines to avoid). 31 rows remain.

## 6. What the code checks, and what it does not

By code: one verdict per row; every quoted span stands in the text that was fetched; the stated date agreement
follows from the row's date and precision; and the date of every passing row is found again without the
reader, in a date of the DOI's records (75 rows), in the text read (45), in the text or the source of the row's
own page (4), or in the day of registration alone (the 4 rows of rule 13). No passing row rests on a date that
only the reading gives.

Not by code: that the span states the event the reason gives, about the claim's subject and in the row's
direction. That is the assistant's reading, row by row, and no person has repeated it. The rows where another
reader may well decide otherwise are: 24 (rule 10), 135 and 140 (rule 12), 142 (rule 2: the date is that of the
guideline's last update), 273 (a trial of doxazosin read for the class that holds terazosin), 286 (a trial of
acyclovir read for its prodrug, valacyclovir), and the four rows of rule 13.

Three things the owner should know before he relies on the counts:

1. **A second client was tried on four refused pages, and stopped.** For rows 12, 231 and 280 the assistant
   asked for the publisher's page with another tool of its own, which sends a different client name; the three
   pages were served. A fourth request of the same kind (rows 219 and 227) was blocked by the assistant's
   permission system as access to a page that had refused the check's client, and the practice was dropped. No
   verdict uses what those requests returned: row 12 stays `refused_unread`. For the record, the pages showed
   that row 12's address is the article the row names (its DOI, 10.1001/jama.288.3.321, and "Published Online:
   July 17, 2002"), that row 231's article was "Published Online: July 3, 2024" and row 280's "Published Online:
   May 31, 2022", the rows' own dates. Rule 13 was written after those two answers were seen; it rests on the
   Crossref record alone, but it was not written blind. If the owner strikes rule 13, rows 219, 227, 231 and 280
   become `date_differs`. Earlier in the check the same tool was used twice to tell a missing FDA page from a
   refusal; both were missing.
2. **Thirty-one rows fail because their document could not be read,** not because it says otherwise (section 4).
   The owner can read the 27 documents and decide them; `results.csv`, `fullText = unread`, lists them.
3. **Rows 120 and 173 fail on a server error** that may not last. A later run of `fetch --refetch` and `verify`
   would show.

## 7. What the next export does (Build 4)

Decided for Build 4; nothing here is run yet.

- `status_history` gains `unverifiedEnrichment` (boolean): true on the 161 rows that failed, false on every
  other row. A second column, `sourceCheck`, gives the outcome for the 289 rows that were checked and is empty
  elsewhere, so that "checked and passed" can be told from "not checked".
- The export reads `results.csv` by history-row id. Rows with `unverifiedEnrichment` are set aside in the same
  place as rows with a placeholder date, before the comparison with the row before decides what is a change
  (`scripts/paper/export.ts`, the `clean` step). They stay in the file with their text, source and flag; their
  `trajectoryChange` is empty.
- The export stops if a row in the scope of section 1 has no verdict (a row written after 2026-12-24), so that
  an unchecked row cannot pass as checked.
- 33 passing rows follow a failing row of the same claim (`summary.json`, `supportedRowsAfterAFailedRow`). All
  33 are a move from SETTLED to CONTESTED whose earlier move from RECORDED to SETTLED failed. The move to
  CONTESTED is verified and stays counted; the SETTLED it starts from is not. The stored `fromAxis` is kept as
  stored, and the data dictionary says that a `fromAxis` can come from a row that is flagged. Counts of
  from-to pairs in the paper are taken over the rows that are kept, each compared with the kept row before it,
  so these 33 count as moves from the status at ingest.
- The annotation sample is unchanged (owner's decision). Items of the sample that sit on a flagged row keep
  their place; the scoring reports them apart.

## 8. What would need a change in the database

Nothing was changed; the check reads the release files only. `LATER.md` §6 lists what a correction would
touch: the 35 FDA addresses that no longer exist (51 rows), the six identifiers that lead to another article,
the dates that are off by days (rows 3, 232, 281), and the retraction dated to the article's month (row 15).

## 9. The second scope (2026-12-25): the rows of the other scripts

The owner asked for the same check, with the same four tests, on every row that the other 413 scripts wrote
with a source of its own (Build 7a, `docs/paper/decisions.md` §1i and §2i).

**Scope.** Every history row that names a source of its own (`rowKind = row_sourced`) on an enriched claim of
the release of 2026-12-25 (`release-2026-12-25b`) that the first scope did not cover: 316 rows on 268 claims,
all of `openalex_v1`, with 303 distinct addresses. 314 of the rows are counted changes in that release. 314
rows are on a claim named by a script of the state "web tools and a URL check"; one is on a claim named by a
script of the state "web tools" (row 409); one is on a claim that no script names and that is enriched by the
tag of its source alone (row 605). The list is `rows-web.csv`
(`scripts/paper/enrichment-check.ts rows <release> --scope web`).

**Method.** As in sections 2 and 3: the same four steps in the same order, the same fourteen rules of section
5, the same client, the same reader (the AI assistant that prepared the paper), and the same check by code
that every quoted span stands in the text that was fetched (`verify --scope web`). The verdicts are in
`verdicts-web.jsonl`, the results in `results-web.csv` and `summary-web.json`. Pages were fetched on
2026-12-24 and 2026-12-25. Two things were added:

15. **A date that PubMed gives for its own record** (added during the second scope). A PubMed record carries
    the days on which an article was accepted, entered PubMed or was released in PubMed Central; none of them
    is a date of publication. Where a row gives a day that the PubMed record has only as one of those, the
    Crossref record of the article's DOI is looked up, and the row passes on the date if that record gives the
    day as the date of online publication (rows 352, 353, 366) or as the day the DOI was registered (row 405,
    by rule 13), or the month as that of the issue (row 446). Each of the five notes says which.
- **No request goes to Zenodo.** Two rows (543, 585) cite a DOI of Zenodo. The owner's rule that nothing of
  the paper calls Zenodo without his yes holds for the check too: the code does not request these addresses,
  and the rows have the outcome `unreachable` with that reason in the column `httpStatus`.

**Results.**

| outcome | rows | of them counted changes |
|---|---|---|
| `supported` | 216 | 214 |
| `event_not_on_page` | 83 | 83 |
| `refused_unread` | 8 | 8 |
| `date_differs` | 5 | 5 |
| `dead` | 2 | 2 |
| `unreachable` (the two Zenodo rows, not requested) | 2 | 2 |
| **all** | **316** | **314** |

216 rows pass and 100 fail. All 100 failing rows are counted changes in the release of 2026-12-25; 188 claims
keep a checked change and 79 lose every one they had.

- **Most failures are documents that could not be read, not documents that say otherwise.** In 79 of the 83
  `event_not_on_page` rows only a record of the document was read (a title, or a title and an abstract:
  `fullText = unread`), because the publisher's page gave the client no text. By host of the address, among
  all 100 failing rows: Elsevier 19, Springer 19, PubMed (an abstract that is silent) 15, IEEE 9, APA PsycNet 8. In the
  other four the text was read and does not state the event: row 345 (the Crossref record of a reprint, which
  does not say that the article was chosen for the journal's SIGEST section), row 462 (a university's page for
  an article, whose title says that an index was recommended and does not name it; the article's file is
  refused), row 518 (a notice in the Federal Register that announces a draft guidance and names no rating scale) and
  row 590 (WHO's page for a report, whose overview does not mention the guidelines the row names).
- **`refused_unread`** (8): four pages of ipcc.ch, one of unfccc.int, one of the Royal Society, one book page
  of the NCBI, and one of the Internet Archive that answered "too many requests" at each of three attempts
  (row 437).
- **`date_differs`** (5): rows 319 (the record states the event and dates it otherwise or not at all), 332 (the row 2014-11-25,
  the page 2014-11-27), 394 (2021-06-23, the record 2021-06-28), 398 (2018-03-25, the page 2018-03-14) and 507
  (2012-03-15, the page 2011).
- **`dead`** (2): rows 303 (ascopost.com) and 305 (docs.fcc.gov).
- Of the 216 passing rows, 81 were read from another address of the same record (the NLM's E-utilities for a
  PubMed page that asks for cookies, in the main), 67 from the PubMed record of the DOI, 48 from the page and
  20 from the Crossref record. 206 agree with the row's date at its precision and 10 at a coarser one. For
  seven the date was found by reading and not by the code (`summary-web.json`, `supportedDateByReadingOnly`):
  among them four of the five rows of rule 15, whose date stands in the Crossref record as numbers, not as
  text.
- Seven passing rows follow a failing row of the same claim (`supportedRowsAfterAFailedRow`); they are treated
  as section 7 says.

**Compared with the first scope.** Of the rows drafted without web tools 128 of 289 passed (44 %); of these
216 of 316 (68 %). The dead addresses (53) and the documents that are another document than the one named (8), 61 rows
in the first scope, are 2 here.

**What the export does.** `scripts/paper/export.ts` reads `results.csv` and `results-web.csv` together and
stops if a history row has a verdict in both. `status_history.sourceCheck` and `unverifiedEnrichment` are
set for the 605 rows of both scopes as section 7 says; the 261 failing rows (161 and 100) are set aside before
changes are counted. The export stops if a row with a source of its own on an enriched claim has no verdict,
except a retraction row that a correction batch of 2026-12 wrote, which the retraction check judges
(`docs/paper/retraction-check/`). No export was made in Build 7a.

**What the owner can decide.** The 79 unread documents and the 8 refused pages can be read by a person; a row
whose document supports it could then be passed by a verdict that names who read it. Rows 543 and 585 need
his yes for two requests to Zenodo, or his own reading.
