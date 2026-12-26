# Build 7b (saved, not started)

Saved on 2026-12-25 from the owner's message that asked for Build 7a (`decisions.md` §1i). His words: "Save this
section as docs/paper/build-7b.md. It waits until I say so." Nothing below has been started. The text is his,
unchanged; only the line breaks of the list items are the file's.

---

a. Export to a new folder, validate, census, figures table and figures, as in 6b.

b. The paper. This build changes sentences, so the Markdown is the source one more time. Convert to LaTeX at the end with the PREAMBLE in scripts/paper/latex-lib.ts. After that packet the prose is mine.
- Abstract: what T2 is made of (retractions, curated, enriched, other). Three titles that promise no more than the data hold.
- Everywhere: the label is the status at the last recorded event, and no recorded change doesn't mean no change. Give the in-force counts.
- Background and Methods: how retractions are dated (groups A to D); the exception to Option A; that about one in six openalex_v1 papers was imported because it was flagged as retracted; how each importer chose its records.
- Technical Validation: what 7a found. The wrong retraction dates, the round-year dates (docs/TRANSITION-SOURCING-2026-10-09.md), the repeated events and how often two copies agree on a date (separately for the 490 early claims), and the Wikipedia dates. Then halve its length; project history goes to the supplement.
- Data Records: one sentence on the time_window links, what they are and why they aren't shipped.
- Usage Notes: one sentence on how a named person (sanctions lists, court parties) can ask for a record to be reviewed, with the project email.
- Data dictionary: for a source that opens Wikipedia, publishedAt and methodologyType describe the work it names, not the page.
- Table 1, and the references src_planalto, src_pravo_gov_ru and src_officialgazette_ph: name the sites the claims link to (camara.leg.br, kremlin.ru, lawphil.net). Brazil's date is the day the bill was introduced. ClinicalTrials.gov's is the trial's start.
- Reference list: as unsrtnat prints it, 31 of 47 entries lack a publisher or access date, 13 print their DOI twice, and eight print the UNVERIFIED note. Fix that.
- Small: Methods says "one of three forms" but covers 161 of 173 importers. One of the 176,260 undated claims has a history row. 489 claims have a source only on a history row. Figure 4 uses the same colours for different things in its two panels.
- The comment beside my intended-use marker is wrong. The journal bars subjective claims of utility, and asks for the motivation and reuse value there. The suggested sentence on how we differ has to hold against Wikidata.

c. The label check: one workbook, two sheets.
- Sheet 1: 300 counted changes, 75 each from retractions, curated, enriched with web access, and the rest, in nested order, plus 20 extra rows whose date you altered. Keep their key closed; the score reports how many I caught. Each row shows the claim, the old and new status, the date and the source link. Three drop-downs: the page states the event; it gives this date; the new status follows.
- Sheet 2: the first 150 of the 500 bulk items in the existing nested order (the first 150 of all 850 hold only 88 of them), with the label and source-supports-claim drop-downs.
- Leave the Figure 2 examples out of both. Rewrite the guidelines and the sentences on the check, and mark the old sample superseded.

d. A new review packet, same format, in ~/Desktop/ER-paper-review/, replacing the old one. If the old workbook differs from what you generated, stop and tell me first.

Already decided, leave alone: the licence statuses, and counting a retraction on both the paper and its record.
