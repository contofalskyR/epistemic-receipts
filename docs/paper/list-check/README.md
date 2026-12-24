# Check of the entries that a language model typed into five importers

<!-- DRAFT: agent. Written on 2026-12-24 after the last comparison. Counts are those of summary.json; every entry that does not agree is in mismatches.md. -->

Owner's decision of 2026-12-24 (`decisions.md` §1c, item 2): "compare the 325 list-entry claims with their
pages in Build 3; report mismatches; disclose in Methods."

## 1. Scope

Five importers hold their records as a list written into the script, and a language model wrote the lists
(`figures-for-paper.md` MTH-32 and correction 45). In the release of 2026-12-24 they have 325 claims:

| Importer | Claims | What an entry is |
|---|---|---|
| `nuclear_tests_v1` | 202 | one nuclear test: name, date, yield, place, category |
| `iau_constellations_v1` | 88 | one constellation: name, abbreviation, genitive, area, hemisphere |
| `solar_system_v1` | 28 | one sentence about a planet, a dwarf planet, a moon or an asteroid |
| `iau_v1` | 5 | one sentence about the International Astronomical Union or one of its resolutions |
| `stasi_v1` | 2 | one sentence about a department of the Stasi and its files |

Every claim is compared, particular by particular, with the page it names. A particular is one thing the entry
states that a page can confirm or contradict: 1,486 in all. For the tests and the constellations the particulars
are the fields of the entry (`list-lib.ts`, `nuclearFacts`, `constellationFacts`; a test whose entry has no yield
has four particulars, not five). For the 35 claims that are sentences I listed the particulars by hand in
`particulars.csv` (98 lines), with the ways a page may write each.

The address compared is the one a reader of the dataset is given: for a nuclear test the `sourceUrl` in the
claim's metadata, for the other four importers the URL of the claim's Source row. The list is `entries.csv`
(`scripts/paper/list-check.ts entries`). No database was read: the entries come from the release files.

## 2. Two comparisons, never added together

**The first comparison is with the page the claim cites.** It is the one the owner asked for and the only one
that says whether a claim is supported by its own source.

**The second comparison is with pages the claim does not cite.** 206 of the 325 entries have no page to compare
with (section 4). For 201 of them Wikipedia has a list that should hold the entry: its list of the country's
nuclear tests with the articles on that country's series, or its two lists of the 88 constellations. I compared
those entries with those lists, by code alone. This does not tell whether the claim is supported by its source,
since it has none that can be read. It tells whether the entry is the kind of record the list was meant to hold.
Its figures are reported apart in every file here and in the paper.

## 3. How a particular is compared with the page the claim cites

Pages were fetched once, on 2026-12-24, with one request at a time per host and 1.5 s between requests, under
the client name `link-check/1.0 (research link-rot audit; one request per host at a time)`.

1. **Is there a page?** The address must answer HTTP 200, redirects followed, with text. A Wikipedia
   disambiguation page (one that says "This disambiguation page lists articles associated with the title") is
   not a page about the entry. Where the address answers 200 at another address, the page that is served is the
   one read, and what it says decides.
2. **Which rows are about the entry?** On a page with tables, the rows that hold the entry's name and its date;
   failing that the rows that open with its name; failing that the rows of its date (`rowsFor`). A table that
   gives universal time and a time zone is also read for the local date (`localDates`), and a row one day off
   is taken where no row has the date itself.
3. **Is the particular there?** The code looks for the particular in those rows, then anywhere on the page, in
   the ways a page may write it (`yieldForms`, `nameForms`, `placeForms`, `dateForms`; whole words only, and a
   number is kept whole, so that "4 kt" is not found in "5.4 kt").
4. **What the code may decide alone.** A particular found in the entry's rows agrees. A particular found
   elsewhere on the page agrees too, except in two cases, which prove nothing: a date, a yield or a category on
   a page that several entries cite (it may be another test's), and a name and a date that stand in different
   rows of such a page.
5. **What is read.** Those two cases, and every particular the code does not find, are read on the page. Each
   reading is one line of `readings.jsonl`: the outcome, the span of the page it rests on, and a note. `compare`
   checks that every span stands in the text that was fetched and stops while any particular is neither
   decided by the code nor read. A reading overrides what the code found.

Outcomes, per particular:

| Outcome | Meaning |
|---|---|
| `agrees` | the page gives the particular |
| `agrees when rounded` | the page gives the same quantity at another precision: one figure is the other rounded, or the page gives a year where the entry gives a day or a month |
| `differs` | the page gives another value for the particular |
| `not given` | the page does not give the particular, or gives only a range or a bound within which the entry's figure lies |
| `no page` | the address answers 404, or is a disambiguation page |
| `no address` | the claim names no address |

An entry's result is the worst of its particulars, in the order differs, not given, agrees when rounded,
agrees.

## 4. Results of the first comparison

### The addresses

86 distinct addresses. 60 answer 200, 10 answer 200 at another address, 14 answer 404 and 2 are disambiguation
pages.

| | Entries | Of which |
|---|---|---|
| at an address that answers 200 | 109 | 89 tests, 19 `solar_system_v1`, 1 `iau_v1` |
| at an address that answers 200 elsewhere | 10 | 9 `solar_system_v1`, 1 `stasi_v1` |
| at an address that answers 404 | 198 | 106 tests on 10 Wikipedia titles, 88 constellations on one page of iau.org, 4 `iau_v1` on 3 pages of iau.org |
| at a Wikipedia disambiguation page | 7 | 7 tests (`Operation_Buffalo`, `Operation_Antler`) |
| with no address | 1 | 1 `stasi_v1` |

So **206 of the 325 entries have no page to compare with**: 113 of the 202 tests, all 88 constellations, 4 of
the 5 `iau_v1` claims and 1 of the 2 `stasi_v1` claims. The table of addresses is in `mismatches.md`.

The 106 tests whose address answers 404 are exactly the 106 tests whose Source row carries no URL: these claims
give the address in the claim's metadata only. Whether a page stood at any of the 14 addresses when the lists
were written I did not look up; no archived copy was consulted.

### The 119 entries that have a page

524 particulars: 288 decided by the code in the entry's rows, 134 by the code elsewhere on a page, 102 by one
of 79 readings (32 same, 23 absent, 16 another value, 8 rounded).

| Result of the entry | All | Tests | `solar_system_v1` | `iau_v1` | `stasi_v1` |
|---|---|---|---|---|---|
| every particular agrees | 80 | 67 | 13 | | |
| every particular agrees, one or more when rounded | 8 | 4 | 4 | | |
| a particular is not given on the page | 18 | 8 | 8 | 1 | 1 |
| a particular differs from the page | 13 | 10 | 3 | | |
| **compared** | **119** | **89** | **28** | **1** | **1** |

By particular: 454 agree, 8 agree when rounded, 46 are not given, 16 differ.

**The 13 entries with a particular that differs** (the spans are in `mismatches.md`):

- *Grapple Z, three entries.* For 2, 11 and 23 September 1958 the page's table gives Flagpole (1,210 kt),
  Halliard (800 kt) and Burgee (25 kt). The entries give Burgee (1,000 kt), Flagpole (25 kt) and Halliard 1
  (800 kt) for those dates: the names and the yields are shifted by one place against the dates.
- *Trinity*: 20 kt; the page gives 25 kt.
- *Plumbbob John*: typed as a test in space; the page's row is an air-launched rocket at 5,639 m.
- *Salmon*: located at Hattiesburg; the page names Lamar County, near Baxterville.
- *Mosaic G2*: 98 kt; the page's table gives 60 kt and calls 98 kt unsubstantiated.
- *Shakti-I*: 43 kt; the page gives 45 kt. *Shakti-III*: 0.2 kt; the page gives 0.3 kt.
- *Chagai-II*: 12 kt; the page gives 20 kt, 8 kt and a maximum of 25 kt.
- *Jupiter, Saturn, Uranus*: 95, 146 and 27 moons; the pages now count 115, 274 and 28. The pages have
  changed since the list was written; the first two entries say "at least" and remain true.

**The 18 entries with a particular that is not given**: three high-altitude shots of Operation Dominic that the
cited page does not list; Divider, which the cited page does not name; four yields for which the page gives
only ranges or bounds (Chagai-I and the North Korean tests of 2006, 2009 and 2013); the founding of the IAU
(the address now serves another page); the Moon (the address is a front page); seven moons whose addresses now
lead to pages of a picture archive; and the Stasi department (the address now leads to the archive's front
page).

### Three pages read at another address of the same record

The addresses of Pallas, Juno and Hygiea are pages of JPL's Small-Body Database Lookup, which are filled in by
a program after loading; the HTML that is served holds no record. I read the same records through the address
that page itself loads them from (`alternates.csv`, with the reason). All three agree. The record gives the
discoverer by surname and initials.

## 5. Results of the second comparison

Pages read: Wikipedia's list of nuclear tests for each of six countries and the articles each list links on
that country's series or single tests (70 pages for the United States, 37 for the Soviet Union, 14 for France,
8 for the United Kingdom, 6 for China, 7 for North Korea), and its two lists of the constellations. No entry of
India or Pakistan lacks a page. The four `iau_v1` claims and the `stasi_v1` claim without a page have no such
list and are not in this comparison.

**Tests** (`againstTestRows`). The tables are read by their own column headings (`testRows`), every row with
its dates as written and as local dates. For each entry the code takes one row: the row with the entry's name
and date; failing that the row with its name, and the date then differs; failing that the row of its date that
fits the entry best, and a real name then differs. Many entries are not named but numbered by the importer
("Test No. 147", "DPRK Test 4"); such a label is never compared with Wikipedia's own numbering, so these
entries can only be found by their date. Within the row, the yield is compared as a figure (`compareFigures`),
the category by the delivery the row gives (`categoryOf`), the place by its names.

**Constellations.** The rows of the two lists whose cell under "Constellation" is the entry's name; the five
particulars are looked for in those rows.

| Result of the entry | Constellations | Tests | United States | Soviet Union | France | United Kingdom | China | North Korea |
|---|---|---|---|---|---|---|---|---|
| every particular agrees | 78 | 32 | 2 | 6 | 2 | 5 | 17 | |
| every particular agrees, one or more when rounded | | 7 | 1 | 2 | 1 | 1 | 2 | |
| a particular was not found in the row | 10 | 4 | | 1 | | | 2 | 1 |
| a particular differs from the row | | 46 | 4 | 5 | 20 | 5 | 11 | 1 |
| no row of that name or date | | 24 | | 20 | 2 | 1 | 1 | |
| **compared** | **88** | **113** | **7** | **34** | **25** | **12** | **33** | **2** |

**Constellations.** Name, abbreviation, genitive and area agree for all 88. For 10 entries the hemisphere is
"both", which a list that puts each constellation in one quadrant cannot confirm.

**Tests: 70 of the 113 do not match Wikipedia's tables.**

- *No row (24).* 20 Soviet entries, 2 French, 1 British and 1 Chinese carry a date on which the tables list no
  test and, where they have a name, a name the tables do not have. The parse was checked: every row of every
  Soviet year page has a date, and the rows per page are as many as the page says it has tests, or more.
- *A date differs (21).* The entry's name is in the tables with another date. Of the eleven entries of the
  In Ekker series, all with names that Wikipedia's table has, ten carry a date other than the table's (Agate
  1962-11-07 against 1961-11-07; Rubis 1963-03-18 against 1963-10-20; Émeraude 1962-10-20 against 1963-03-18).
  Operation Ranger's Easy, Baker-2 and Fox are dated 6, 15 and 22 February 1951 against 1, 2 and 6 February.
- *A yield differs (23).* Among them Soviet entries with 24,000 kt against 300 t, 10,000 kt against 21.1 Mt
  and 8,300 kt against 1.6 Mt in the row of that date, and Chinese entries with 25 kt against 3 Mt and 4 kt
  against 200 kt.
- *A name differs (4), a category differs (3).* The row of the entry's date bears another name (Ranger Baker,
  Aristote, Juran, Icecap); three Chinese entries are typed underground where the row is an air drop.

The code never says "differs" for a place: a place can be written in too many ways. The three places it did
not find are in `mismatches.md`. One of them is the last Soviet test, which the entry puts at Semipalatinsk
and the tables' rows of that date at Novaya Zemlya.

## 6. Rules fixed while reading

1. **Local dates.** An entry's date agrees with a table that gives universal time if it is the local date by
   the table's own time zone, or if the page's text gives it as the date of the test (Crossroads Able and
   Baker).
2. **Rounding.** Two figures agree when rounded if they are one figure at the last place of the coarser and
   within a tenth of each other: 46 kt and 45.5 kt, 1,690 kt and 1.7 Mt, 5,010 kt and 5 Mt. 25 kt and 26.6 kt
   differ.
3. **A range or a bound is not the figure.** Where the page gives only ranges or bounds for a yield and the
   entry's figure lies within them, the particular is not given (Chagai-I, three North Korean tests). Where the
   page reports the entry's figure as one estimate among several, it agrees (Smiling Buddha, the North Korean
   test of 2017).
4. **A figure the page disowns differs.** Mosaic G2: the page reports 98 kt as an unsubstantiated claim.
5. **A figure that stands on the page as something else differs.** Trinity: 20 kt is on the page as a
   calculation made before the test.
6. **Categories.** The importer's categories are atmospheric, underground, underwater, space and surface. A
   tower shot, an air drop and a rocket below 80 km are atmospheric. A category differs only where the two
   cannot both hold.
7. **A label of the importer's own is not compared.** "DPRK Test 3" agrees with a page that calls the test the
   third; "Test No. 147" is not compared with any numbering.
8. **A page that has changed.** The comparison is with the page as it was served on 2026-12-24. Where the page
   now gives a later count (the moons of Jupiter, Saturn and Uranus), the particular differs, and the note says
   that the page has changed.

Three readings a reader may judge otherwise: Venus ("around 465 °C" against "about … 467 Celsius", counted as
agreeing when rounded); Hurricane (typed underwater; the page's test type is "Ship" and it puts the explosion
2.7 m below the water line, counted as agreeing); Divider's date (the page does not name the test; its row of
totals ends on the entry's date, counted as agreeing).

## 7. What the code checks, and what it does not

Checked by code, and pinned by `tests/unit/paper-list-check.test.ts`: that a quoted span stands in the page
that was fetched; that every particular has an outcome; that an outcome the code did not reach rests on a
reading; the local date of a table row; the reading of a yield as a figure and the rounding rule; the choice of
the row in the second comparison; that the counts of `summary.json` are the counts of `results.csv`.

Not checked by code:

- **Whether a span means what the reading says.** The 79 readings are mine: one reader, a language model, in
  the session that also wrote the code. Nobody else has read them.
- **Whether a particular the code found on a page cited by one entry is the page's statement about that
  entry.** I looked at the 59 dates, yields and categories found in that way and replaced ten by a reading;
  the other particulars found in that way (names, places, and the particulars of the sentences) I scanned once.
- **Whether the pages are right.** Wikipedia is not a primary record of nuclear tests, and its tables have
  errors of their own. A mismatch with it is a reason to look, not proof that the entry is wrong. An entry that
  agrees has been confirmed against one page only.
- **The second comparison's "differs".** It was not read. A row taken by its date alone may be the wrong row
  where the entry's date is itself wrong.

Requests: no second client was used. Nothing was fetched from Zenodo, from an archive of the web, or through
Wikipedia's programming interface, which the site's robots file closes to crawlers; only article pages under
`/wiki/` were read. The client name carries no project name and no address.

## 8. What follows

For the paper: Methods discloses that the five lists were written by a language model, and Technical
Validation gives the figures of sections 4 and 5, apart.

For the dataset, the owner decides (`decisions.md` 2.25 and §3). What I found is that `nuclear_tests_v1` is
described in the repository as sourced to Wikipedia's test pages, and that 113 of its 202 claims cite no page
that can be compared (106 an address that answers 404, 7 a disambiguation page), of which 70 do not match the
pages of Wikipedia that do hold the country's tests. That is the failure the repository's own rule on curated
lists describes, and the one that retired the patents importer.

His options: disclose the result and change nothing; ship the results with the next export (`results.csv`, by
claim id), so that a user can leave the unconfirmed entries out; or deprecate the entries that fail, or retire
the importer, in the database before that export. I recommend the second whatever he decides about the third.
If the results ship, only the claim id, the particular and the outcome should: `results.csv` also quotes
passages of the pages and rows of Wikipedia's tables (CC BY-SA), which do not belong in a file released under
CC BY 4.0. None of it is done: nothing in the database was changed by this check, and the release files are as
they were.

## 9. What would need a change in the database

Recorded in `LATER.md` §6: the 13 entries that differ from their own page; the 70 tests that do not match
Wikipedia's tables; the 14 addresses that answer 404 and the 2 that are disambiguation pages, on 205 claims;
the 106 Source rows of nuclear tests without a URL; the 10 addresses that now lead elsewhere.

## Files

| File | What it is |
|---|---|
| `entries.csv` | the 325 entries, their addresses and particulars (generated) |
| `particulars.csv` | the particulars of the 35 claims that are sentences (written by hand) |
| `alternates.csv` | three records read at another address, with the reason (written by hand) |
| `readings.jsonl` | the 79 readings, each with its span and note (written by hand) |
| `results.csv` | one line per particular: both comparisons (generated) |
| `summary.json` | the counts (generated) |
| `mismatches.md` | every entry that does not agree on every particular (generated) |
