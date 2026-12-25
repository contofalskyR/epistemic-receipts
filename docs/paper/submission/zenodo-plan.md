# Zenodo version 2.0.0: the plan

**Nothing has been sent to Zenodo.** The second half of this file is the output of a dry run, which makes no
network request: `scripts/paper/zenodo-version.ts` compares the proposed metadata with a copy of the record that
was saved on 2026-10-24 (`docs/paper/zenodo/record-23049992-2026-10-24.json`) and lists the files of the release
folder. No call to Zenodo, not even a read of the public record, is made without the owner's yes in the session
that makes it.

Run on 2026-12-25 with the working tree of Build 5 on top of commit `2523bc0` (the commit before the one that
added this file). The output names the commit it ran at, in the section on the two documents; the templates of
those documents have not changed since. **Run it again before any yes**, on the commit that is current then:

```sh
npx tsx scripts/paper/zenodo-version.ts --export ~/er-export/release-2026-12-25
```

## Before the first yes

The writing handoff (Phase 5) asks for four things before a version is made. Three more come from the work
since. None of them is done.

| | What | State | Whose |
|---|---|---|---|
| a | The dump of version 1.0.0 (12.06 GB) is inspected for personal data: confirmed clean, or the file is removed by Zenodo support | open (`../before-submission.md`, `../external-facts.md`) | Robert; any contact with Zenodo support is his |
| b | The annotation results are in | open: no item is labelled (ANN-6) | Robert |
| c | Feldman has been told | open: "Tell his advisor (sole authorship stands)" is on the list of the owner's items (`../decisions.md` §3) | Robert |
| d | Every section is read and every `DRAFT` marker replaced | open: 100 `DRAFT` blocks and 1 `STUB` in `manuscript.md`, 65 `DRAFT` blocks in `supplement.md` (which is rendered into `Supplement.pdf`, a file of this upload) | Robert |
| e | The `/corrections` entry on the withdrawn nuclear-test claims is live: PR #47 merged and `main` deployed | open: the PR waits for the merge, and the hosting account is paused | Robert merges and deploys |
| f | The question of abstract text is decided (below) | open, new in Build 5 | Robert |
| g | The two texts of the record are read: the description (in the output below) and the lines of `README_DATA.md` that change | open (`../decisions.md` 2.60) | Robert |

Why (e) comes before the version: the README of the release says that the corrections page records the
withdrawal, and a published version cannot be changed.

Why (f) comes before the version: for 218,771 claims of the two OpenAlex importers (207,793 and 10,978; MTH-29)
the text of the claim is the opening of the work's abstract, and OpenAlex's documentation says that it "does
not ship plaintext abstracts for legal reasons" (`../decisions.md` 2.66). If the answer is to release the title
in place of the abstract's opening, the release is exported again and every file below changes. After the
second yes the files of the version are public for good.

## The steps, each on a yes of its own

1. **The dry run again** (the command above). Its output is read against this file.
2. **First yes: the draft.** `--execute` (with `ZENODO_TOKEN` in the environment; the script reads it from
   `.env.local` and never prints it) opens a new-version draft of record 23049992, takes the DOI that Zenodo
   reserves for it, renders the two documents of the release again and writes the version and that DOI into the
   citation line of the README and into the manifest, deletes from the draft the file it inherits from version
   1.0.0, uploads the 18 files and writes the metadata. It stops before any request if `Supplement.pdf` is older
   than its sources or a template has uncommitted changes. It does not publish. It prints the address of the draft.
3. **The draft is looked at on zenodo.org**, by Robert: the metadata, the file list, the description as rendered.
4. **Second yes: publish.** `--publish`. Permanent.
5. **The version DOI is written in**: three `[PENDING: version DOI]` markers of `manuscript.md`, the marker in
   `cover-letter.md`, `er_zenodo` in `references.bib` (title, version, year), `CITATION.cff`, and the rows ID-2 and
   ID-3 of `figures-for-paper.md`. Then `scripts/paper/build-manuscript.sh` and
   `npx tsx scripts/paper/submission-check.ts --final`. The order from there to the tag is in `../tag-plan.md`.

## What to look at in the output

1. **`custom`.** The record of version 1.0.0 carries three fields about the code (the repository, the language,
   the development status). The proposed metadata has none, and the script sends the proposed metadata in one
   request. Whether Zenodo keeps fields that the request does not name is not known from here, because no call
   was made. Look at the draft: if the fields are gone and wanted, they can be entered in the draft's form before
   it is published. The repository is also named in the related identifiers and in the description.
2. **`license`.** The same licence in two notations (the saved record gives an object, the upload takes the
   identifier). Not a change.
3. **`related_identifiers`.** The second one is the site's page `/methodology`, a public page of the site
   (`lib/publicEdition.ts`). While the hosting account is paused the site answers 402, so the record would point
   to a page that does not answer until `main` is deployed. The paper's DOI is added to the record when the paper
   has one; how Zenodo takes that change was not looked up.
4. **`title`.** The record's title has a colon and the name of the dataset, which the journal's rule for the
   paper's title does not allow. The two titles differ on purpose; the rule is for the paper.
5. **`description`.** The text of `../zenodo/description.html`, filled from the manifest of the release. It
   says that 1,643,751 of the claims (97.25 %) are linked to a source document and that all but 17 carry a
   label. It is one of the two texts of (g).
6. **The file of version 1.0.0.** The dump is not a file of the new version. It stays a file of version 1.0.0,
   which stays public unless Zenodo support removes the file: that is (a).
7. **The two documents.** `README_DATA.md` loses the R statement (owner, Build 5 answer 5) and gets the exact
   sentence on source links (`../decisions.md` 2.60): 11 lines go and 4 come. `DATA_DICTIONARY.md` does not
   change. The checksums of `README_DATA.md` and `MANIFEST.json` in the list are those of the files as they are
   now; both files are rewritten at upload.
8. **`Supplement.pdf`.** The 18th file, from `docs/paper/Supplement.pdf`; its checksum in the list is the one of
   the render of Build 5. If `supplement.md` changes, render before the first yes.
9. **Review by referees.** The journal asks that the data can be downloaded without registration during the
   first round. A published version gives that, which is why the order of `../tag-plan.md` publishes before the
   submission.

---

Everything below this line is the output of the dry run of 2026-12-25, unchanged.

# Zenodo new version — dry run

Concept DOI 10.5281/zenodo.23049991; new version of record 23049992 (1.0.0).

## Metadata diff (current → proposed)

### custom
- current:  {"code:codeRepository":"https://github.com/contofalskyR/epistemic-receipts","code:programmingLanguage":[{"id":"typescript","title":{"en":"TypeScript"}}],"code:developmentStatus":{"id":"active","title":{"en":"Active"}}}
- proposed: (absent)

### description
- current:  <p>Epistemic Receipts is a knowledge graph of 1,758,105 claims drawn from 50+ primary sources, with each claim linked to the authoritative record it came from and tagged with an evidentiary status: SETTLED, CONTESTED, RECORDED, or OPEN. Claims are cross-referenced across datasets (e.g. a clinical trial linked to its published paper and its FDA approval), yielding 2.7M claim&ndash;topic links and 4.8M relations in total.</p>
<p>Sources include: NARA declassified records, OpenAlex, Congress.gov (bills, votes, members), WHO GHO, FDA openFDA, UN Security Council and General Assembly resolutions, U …
- proposed: <p><strong>Epistemic Receipts</strong> is a corpus of 1,690,270 claims generated from public institutional records (legislatures, courts, regulators, archives, scholarly indexes). 1,643,751 of the claims (97.25 %) are linked to a source document, and all but 17 carry an epistemic status label (RECORDED, SETTLED, CONTESTED, OPEN, UNRESOLVABLE, REVERSED, ABANDONED).</p><p>It has two layers. The <em>record layer</em> is every claim with the status assigned at ingest and the source links it has. The <em>trajectory layer</em> is the 34,434 claims with a documented status change; for 15,723 of them  …

### keywords
- current:  ["provenance","claims","open data","epistemic status","epistemology","PostgreSQL","knowledge graph"]
- proposed: ["provenance","claims","epistemic status","status transitions","retractions","legislation","court opinions","institutional records","knowledge graph","open data","Parquet"]

### license
- current:  {"id":"cc-by-4.0"}
- proposed: cc-by-4.0

### notes
- current:  (absent)
- proposed: Version 2.0.0 replaces the version 1.0.0 database dump with an open-format export (Parquet and gzipped CSV) of the corpus tables only.

### related_identifiers
- current:  (absent)
- proposed: [{"identifier":"https://github.com/contofalskyR/epistemic-receipts","relation":"isSupplementedBy","resource_type":"software"},{"identifier":"https://epistemic-receipts.vercel.app/methodology","relation":"isDocumentedBy","resource_type":"other"}]

### title
- current:  Epistemic Receipts: a cross-referenced claim graph from 50+ primary sources
- proposed: Epistemic Receipts: a cross-domain corpus of source-linked claims with dated epistemic-status transitions

### upload_type
- current:  (absent)
- proposed: dataset

### version
- current:  1.0.0
- proposed: 2.0.0

## Proposed metadata in full

```json
{
  "title": "Epistemic Receipts: a cross-domain corpus of source-linked claims with dated epistemic-status transitions",
  "upload_type": "dataset",
  "version": "2.0.0",
  "license": "cc-by-4.0",
  "access_right": "open",
  "creators": [
    {
      "name": "Contofalsky, Robert",
      "affiliation": "Rutgers, The State University of New Jersey",
      "orcid": "0009-0005-4907-4144"
    }
  ],
  "keywords": [
    "provenance",
    "claims",
    "epistemic status",
    "status transitions",
    "retractions",
    "legislation",
    "court opinions",
    "institutional records",
    "knowledge graph",
    "open data",
    "Parquet"
  ],
  "related_identifiers": [
    {
      "identifier": "https://github.com/contofalskyR/epistemic-receipts",
      "relation": "isSupplementedBy",
      "resource_type": "software"
    },
    {
      "identifier": "https://epistemic-receipts.vercel.app/methodology",
      "relation": "isDocumentedBy",
      "resource_type": "other"
    }
  ],
  "notes": "Version 2.0.0 replaces the version 1.0.0 database dump with an open-format export (Parquet and gzipped CSV) of the corpus tables only.",
  "language": "eng",
  "description": "<p><strong>Epistemic Receipts</strong> is a corpus of 1,690,270 claims generated from public institutional records (legislatures, courts, regulators, archives, scholarly indexes). 1,643,751 of the claims (97.25 %) are linked to a source document, and all but 17 carry an epistemic status label (RECORDED, SETTLED, CONTESTED, OPEN, UNRESOLVABLE, REVERSED, ABANDONED).</p><p>It has two layers. The <em>record layer</em> is every claim with the status assigned at ingest and the source links it has. The <em>trajectory layer</em> is the 34,434 claims with a documented status change; for 15,723 of them the history row of a change names a dated source of its own.</p><p>A status change has one of three origins, told per claim by two columns: an upstream record that an importer read (for example a retraction notice; neither column is set), a per-claim script drafted by a large language model (<code>enrichedTrajectory</code>), or an LLM-drafted, source-linked curated trajectory (<code>curatedTrajectory</code>).</p><p>Files (Parquet and gzipped CSV): <code>claims</code>, <code>status_history</code>, <code>sources</code>, <code>edges</code>, <code>claim_relations</code> (upstream and identifier-matched links), <code>claim_relations_context</code> (machine-derived context links, not core graph), <code>pipelines</code>. <code>MANIFEST.json</code> gives row counts, SHA-256 checksums, the database snapshot and the git commit; <code>DATA_DICTIONARY.md</code> defines every column; <code>README_DATA.md</code> explains loading in DuckDB and Python.</p><p>Only corpus tables are included. No user, account, session, key or feedback data; email addresses inside record text are redacted. Upstream licence conditions are recorded per pipeline and per claim (<code>upstreamLicence</code>, <code>upstreamLicenceStatus</code>).</p><p><code>Supplement.pdf</code> is the supplement to the Data Descriptor that describes this dataset (Supplementary Notes 1 to 11 and Supplementary Tables 1 to 5).</p><p>This version replaces the version 1.0.0 PostgreSQL dump.</p><p>Code: https://github.com/contofalskyR/epistemic-receipts</p>"
}
```

## Files

Removed from the new version (inherited from 1.0.0):
- epistemic_receipts_backup.dump  12.06 GB  md5:8a33f93aefd150aa01160c119e01a94a

Uploaded:
- claims.csv.gz                           208.7 MB  1,690,270 rows  sha256:7739488e98bdd0d1…
- claims.parquet                          181.7 MB  1,690,270 rows  sha256:5a74171c8eab1f96…
- status_history.csv.gz                    46.3 MB  1,755,961 rows  sha256:e8ea443fb2c88cdf…
- status_history.parquet                   44.1 MB  1,755,961 rows  sha256:1ad7c307994ee20e…
- sources.csv.gz                           74.2 MB  1,625,388 rows  sha256:3a24cb60b0ab3bf4…
- sources.parquet                          64.2 MB  1,625,388 rows  sha256:f9e1c65e0d5cb29a…
- edges.csv.gz                             71.6 MB  1,652,537 rows  sha256:df4f00df98b63278…
- edges.parquet                            67.7 MB  1,652,537 rows  sha256:3eeb0e383688e5be…
- claim_relations.csv.gz                   37.3 MB  1,085,347 rows  sha256:58b57b0320b21019…
- claim_relations.parquet                  29.9 MB  1,085,347 rows  sha256:3a96191f7fbef5a0…
- claim_relations_context.csv.gz           66.8 MB  3,575,794 rows  sha256:368f6b9b93246203…
- claim_relations_context.parquet          43.7 MB  3,575,794 rows  sha256:db2a0d8634a7663b…
- pipelines.csv.gz                          0.0 MB  173 rows  sha256:1eaf6655740964ef…
- pipelines.parquet                         0.0 MB  173 rows  sha256:957c2ccbd05caa00…
- DATA_DICTIONARY.md                        0.0 MB  sha256:e5a8c9c427d06d50…
- README_DATA.md                            0.0 MB  sha256:4c34dd9c1a4e3bf2…
- MANIFEST.json                             0.1 MB
- Supplement.pdf                            0.1 MB  sha256:f8bae2920b8c1430…  (from docs/paper/Supplement.pdf; a document of the record, not a file of the export)

18 files, 0.94 GB (Zenodo limit: 100 files, 50 GB).

## Documents rendered again before upload

DATA_DICTIONARY.md and README_DATA.md are renderings of docs/paper/data-dictionary.md and docs/paper/README_DATA.md, filled with the counts the export recorded of its own files (MANIFEST.json → profile). Before upload they are rendered again from the templates at commit 2523bc0; the data files are not touched.

- DATA_DICTIONARY.md: no change
- README_DATA.md: changes, 13,442 → 13,409 bytes before the citation is filled (11 lines go, 4 come)
      - 1. **Record layer** — every claim (`claims`), generated from one upstream record and linked to the document it
      -    came from (`edges` → `sources`). Claims carry an `epistemicAxis` label (RECORDED, SETTLED, CONTESTED, OPEN,
      - **R (arrow)**
      - 
      - ```r
      - library(arrow); library(dplyr)
      - claims  <- read_parquet("claims.parquet")
      - history <- read_parquet("status_history.parquet")
      - history |> filter(!is.na(trajectoryChange)) |> count(toAxis)
      - ```
      - 
      + 1. **Record layer** — every claim (`claims`). A claim of a bulk importer was generated from one upstream record;
      +    its links to source documents are rows of `edges` (→ `sources`). Not every claim has such a row; a claim
      +    without one has a source only where a row of its history names one (`status_history.sourceId`). Claims carry
      +    an `epistemicAxis` label (RECORDED, SETTLED, CONTESTED, OPEN,

## Citation line in README_DATA.md

- now:       (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>
- on upload: (version 2.0.0). Zenodo. https://doi.org/10.5281/zenodo.<id Zenodo gives the draft>

README_DATA.md and MANIFEST.json are rewritten before upload (the citation line, the "zenodo" block of the manifest, and any document that the section above says changes), so their size and checksum above change.

Dry run only: nothing was sent to Zenodo and no file was changed.
