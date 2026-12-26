# Check of every retraction against Crossref, Retraction Watch and OpenAlex

Build 7a (2026-12-25). The owner's step 2 (`docs/paper/decisions.md` §1i): look up every DOI of the three
importers that carry retractions, put each retracted paper in one of four groups, and keep the result as a
committed file. Why: "where a publisher replaces a paper's page, Crossref lists the paper as retracting
itself, often dated to when the paper went online. We imported that as the retraction date."

Nothing here reads or writes the database. The claims are read from the files of the release
`release-2026-12-25b`; the requests are made by `scripts/paper/retraction-check.py`; the answers are kept outside the
repository (`~/er-export/retraction-check/`).

## 1. Scope

The 371,086 claims of `openalex_v1`, `openalex_journals_v1` and `crossref_retractions_v1` in the release.
They store 349,508 distinct DOIs. (The owner's message says 349,509: nine claims of `openalex_v1` store the
address `https://doi.org/` with nothing after it, which a count of distinct values takes for a DOI.)
A paper and its retraction record share a DOI, so a DOI can stand for two claims.

## 2. What was asked, of whom, and when

Client name on every request: `retraction-date-check/1.0 (research data audit; one request at a time)`. No email address, no key.

**Crossref** (`api.crossref.org/works`), 2026-12-25T20:39:59Z to 2026-12-25T22:48:33Z, in the public pool: one
request a second, one at a time.

- Every DOI was asked for in a filter that names up to 250 DOIs, with the fields `created`, `published`
  (and its online, print and issued forms), `updated-by` and `update-to`. An address of more than about 8,000
  characters is answered 414 or 431, so a batch is also held to 7,000 characters of address.
- **Every answer is held to its question.** An answer is kept only if it counts no more works than were asked
  for, lists exactly the works it counts, lists none twice and none that was not asked for. Otherwise the
  batch is halved and asked again. (Crossref sometimes counts more works than it lists; those batches were
  halved until the answer was whole.) Each batch file holds what was asked, when, and what came back.
- 345,507 DOIs have a record in a batch answer. The other 4,001 were asked for one at a time at
  `/works/<DOI>`: 2,352 are answered with the record of **another DOI** (the DOI asked for is an alias
  of it, as with the old DOIs of the JAMA journals; a few are sent there by a redirect), 1,646 are not
  held by Crossref (404; a DOI of another registry), and 3 could not be resolved: three spellings of two DOIs of one journal, whose redirects at Crossref point at each
  other without end (`10.1037/0033-295x.107.1.62` and `.162`). The single look-ups ended on 2026-12-26 at 00:12 UTC.
  An answer for another DOI is recorded with the DOI it names and is used as the record of the alias only.
- **The notices.** The records name 30,776 retractions, withdrawals and removals under a DOI of
  their own. 7,012 of them are among the DOIs already answered; the other
  23,764 were asked for in the same way (2026-12-25T23:02:08Z to 2026-12-26T00:12:56Z).
  23,685 have a record in a batch answer; of the 79 asked for singly,
  37 were answered and 42 are not held by Crossref.

**Retraction Watch.** `retraction_watch.csv` from `gitlab.com/crossref/retraction-watch-data` (branch `main`),
downloaded 2026-12-25T20:40:12Z, 69,224,835 bytes, sha256
`5c84931f842b092594bd87b3125cc96f8df8bb2be53ce82d02340b53cc62bdd5`, 74,980 records. (Crossref says that the Labs address used
in June gives out-of-date data.)

**OpenAlex.** "OpenAlex says retracted" is what OpenAlex says today. The list of every work that OpenAlex
flags `is_retracted` was read on 2026-12-25 (20:43 to 20:47 UTC) in slices of publication
date, in 499 requests without a key: 93,064 of the 93,065 works it counts were
listed. A claim's work is "retracted at OpenAlex" if its OpenAlex id or its DOI is on that list. OpenAlex's
answer invites an "AI agent" to request a key with the user's email address; that was not done.

## 3. The groups

A paper that Crossref, Retraction Watch or OpenAlex calls retracted is put in one group; the first that fits,
in this order. A paper that none of the three calls retracted gets no group and is not in the file, unless
its claim is labelled REVERSED (section 5).

"Called retracted": Crossref's record has an `updated-by` or an `update-to` entry of type retraction,
withdrawal or removal; or Retraction Watch has a record of nature Retraction for the DOI as the original
paper; or OpenAlex flags the work.

- **D. The record is itself a notice.** Its `update-to` names another DOI as retracted, withdrawn or removed.
  *Not D:* a record whose `update-to` names only the DOI that its own `updated-by` lists as retracting it.
  That is the retracted paper with the relation deposited on both sides, not a notice; it goes on to A
  (533 claims: 297 in A and 236 in C; flag `update_to_names_its_own_notice`).
- **A. A separate notice.** `updated-by` lists a retraction, withdrawal or removal whose DOI is not the
  paper's own, dated after the paper's publication. The date is Retraction Watch's date for that notice (the
  record that the entry names, or one whose notice DOI and paper DOI are these two), if it has one that is not
  marked "Date of Article and/or Notice Unknown"; otherwise the notice's own date of publication in its
  Crossref record. The publisher's "updated" date in the entry is not used. Where several notices pass, the
  earliest. A notice whose own record says what it retracts and names other papers, not this one, is not
  taken as this paper's notice (8 claims; found: notices of another journal).
- **B. No separate notice, but a Retraction Watch record** of nature Retraction for the paper, dated after
  publication and after the day the DOI was registered, and without the reason "Date of Article and/or Notice
  Unknown". Its date is used. The registration test is skipped where the DOI was registered more than a year
  after publication (in every reading of a publication date that gives only a month or a year).
- **C. Retracted, date unknown.** Called retracted, and neither A nor B.

"After" is judged with both dates cut to the coarser of the two precisions, so a notice of 2015 is not after
a paper of 2015, and a date that only may be later is not later. A paper's date of publication is
`published` in its Crossref record (`issued` where that is missing). No date is guessed: where a date is
missing, the test that needs it fails and the reason is recorded in the column `why`.

## 4. Results

77,025 claims are in the file: 34,678 in A, 3,952 in B, 30,150 in C, 8,236 in D, and 9 labelled
REVERSED that nobody calls retracted. In distinct DOIs: A 31,464, B 2,416, C 23,701, D 8,105.

| importer | label in the release | A | B | C | D | no group |
|---|---|---:|---:|---:|---:|---:|
| `crossref_retractions_v1` | REVERSED | 4,851 | 2,305 | 19,080 | 388 | 0 |
| `openalex_journals_v1` | RECORDED | 13 | 0 | 2 | 14 | 0 |
| `openalex_journals_v1` | REVERSED | 1 | 1 | 0 | 0 | 0 |
| `openalex_v1` | RECORDED | 26,640 | 111 | 4,642 | 7,722 | 0 |
| `openalex_v1` | REVERSED | 3,173 | 1,535 | 6,426 | 111 | 9 |
| `openalex_v1` | SETTLED | 0 | 0 | 0 | 1 | 0 |

- **A.** The date is Retraction Watch's on 30,540 claims and the notice's own date of publication
  on 4,138 (to the day on 2,461, to the month on 1,415, to the year on 262). The
  34,678 claims name 28,296 distinct notices. On 79 claims Crossref holds no record of the notice
  that the paper's record names (column `noticeAtCrossref = no`); they are in A by Retraction Watch's date for
  the notice, and the correction batches leave them as they are, because the notice cannot be checked against a
  record.
  On 1,402 claims the notice's own record at Crossref carries a date that is not after the paper's (a notice
  filed under the issue of the paper, for instance); they are in A by Retraction Watch's date for the notice,
  which is after it.
- **C, by the reason** (column `why`):

| why no date | claims |
|---|---:|
| Crossref lists the paper as retracting itself, and nothing else dates it | 11,905 |
| Retraction Watch marks the date unknown | 7,544 |
| Retraction Watch's date is not after the day the DOI was registered | 3,494 |
| only OpenAlex flags it | 2,208 |
| Retraction Watch's date is not after publication | 2,204 |
| separate notice not dated after publication | 1,901 |
| Retraction Watch's date is not after publication; separate notice not dated after publication | 493 |
| no publication date to compare Retraction Watch's date with | 309 |
| Retraction Watch marks the date unknown; separate notice not dated after publication | 68 |
| Retraction Watch marks the date unknown; separate notice without a date | 9 |
| separate notice without a date | 7 |
| Retraction Watch's date is not after publication; separate notice without a date | 4 |
| the notice's own record names other papers and not this one | 4 |

- **The retraction records** (`crossref_retractions_v1`, 26,624 claims, each stating a day of retraction).
  In A and B the stored day is the day the check found on 2,054 of 7,156 records; on 5,031 it
  is the paper's date of publication in Crossref's record. In C the stored day is the paper's date of
  publication on 11,018 of 19,080 records and the day the DOI was registered on 619 more.

## 5. Labelled REVERSED, and nobody calls it retracted

9 claims. All 9 are enriched claims of `openalex_v1`: their REVERSED row was written by a per-claim enrichment script with a source of its own and has nothing to do with a retraction. No claim that is labelled REVERSED because of a retraction lacks a statement of retraction today.
Nothing is changed on them.

| claim | DOI |
|---|---|
| `cmply43fc000fsaiht1tj6ny3` | 10.1161/01.cir.0000133317.49796.0e |
| `cmply455s0019saihxwnd3s5a` | 10.1210/jc.2011-0385 |
| `cmply83gu01yxsaihifb4elaj` | 10.1164/ajrccm.149.3.7509706 |
| `cmplypinn012bsaqk0pso1mzq` | 10.1001/jama.285.19.2486 |
| `cmpm1escg0sezsa86rek1khg0` | (none) |
| `cmpm2vqsm0w8psadn53n7dckh` | (none) |
| `cmq2w4zj900lxsa8h4co16rav` | 10.1175/jhm560.1 |
| `cmq2w516900mxsa8h6n47y6lk` | 10.1002/jgrd.50171 |
| `cmq2w5o3w010lsa8heq5hj0ox` | 10.1175/jcli-d-11-00015.1 |

## 6. Flags (column `flags`)

| flag | what it says | claims |
|---|---|---:|
| `retraction_watch_lists_this_doi_as_a_notice` | a Retraction Watch record gives this DOI as the notice of another paper | 8,008 (7,742 in D) |
| `update_to_names_its_own_notice` | see D above | 533 |
| `retraction_watch_reinstatement` | Retraction Watch also has a record of nature Reinstatement for the paper | 23 |
| `crossref_answers_for_<DOI>` | the record used is that of another DOI, of which the claim's DOI is an alias | 46 |
| `enriched_claim` | the claim is an enriched claim; its rows with a source of their own are judged by the enrichment check | 20 |
| `labelled_REVERSED_and_nobody_calls_it_retracted` | section 5 | 9 |

A reinstatement changes no group: the owner's rules do not speak of it, and the 23 claims are listed by the flag
for him.

## 7. Files

- `results.csv.gz`: one line for each claim in a group, and for each claim labelled REVERSED without one.
  Columns: `claimId`, `importer`, `doi`, `label` (in the release), `crossref` (`found`, `alias`, `absent`,
  `unresolved`, `no_doi`), `calledBy`, `group`, `date`, `datePrecision`, `dateFrom` (`retraction_watch` or
  `notice_published`), `noticeDoi` (in A the notice; in D the paper that the record names), `noticeType`,
  `noticeAtCrossref`, `noticePublished`, `noticeNamesPaper` (does the notice's own record name this paper:
  `yes`, or `names_none` where it names nothing), `rwRecordId`, `published`, `registered`, `why`, `flags`.
- `summary.json`: the days, the checksum, and the counts above.

To make them again from the cache: `python scripts/paper/retraction-check.py classify <release> <cache>
docs/paper/retraction-check`, then `gzip -9 -n` of `results.csv`. The commands that fill the cache are in the
script's first lines; each is resumed where it stopped.

## 8. What reads the file

- The two correction batches (`scripts/paper/corrections/README.md`, the batches of Build 7a) take the date,
  the precision and the notice of each claim from it.
- `scripts/paper/export.ts` (through `release-rule-inputs.ts`) takes the group of each claim:
  `claims.retractionCheck`; a retraction in C or D is a placeholder and is not counted; one in A or B is
  counted only at the date the check found.

## 9. Limits

- The check is of one day. Crossref, Retraction Watch and OpenAlex revise their records; a later run can put
  a paper in another group.
- The groups follow what the three record, not a reading of the notices. A notice that the publisher
  registered as a retraction and that is in fact a correction is taken as a retraction.
- D follows the owner's definition and holds, beside notices, records that are papers and name another DOI
  as retracted by them (a new version of a review that withdraws the old one, for instance). 91 claims in D
  are also retracted by a notice of their own.
- The code that puts a claim in a group has no test against real records beyond a spot check. It is held to its rules by `retraction-check.py selftest` (28 checks on made-up records, one or more for each rule and each refinement), and twenty claims, five from each group in the order of the SHA-256 of the claim id, were compared with their records at Crossref and in Retraction Watch's file: all twenty are in the group the rules give.
- The rows were drafted by a language model's code and not read one by one by a person.
