# The link check: three runs

`scripts/paper/url-liveness.ts` asks a seeded sample of source addresses whether they answer. The rule that
sorts an answer is in `scripts/paper/liveness-lib.ts`; the request is in `scripts/paper/liveness-fetch.ts`. The
results of a run are its record and are not written over: a later run goes beside them.

| Run | Sample drawn from | Requests | Files | Used by the paper |
|---|---|---|---|---|
| 2026-10-24 | the corpus, read from the database | HEAD, then GET where HEAD was refused; no page read | `results.csv`, `summary.md`, `results-markers.csv`, `summary-markers.md` | no (corrections log 5 to 7, 20, 35) |
| 2026-12-24 | the first export, `release-2026-12-24` | the same | `run-2026-12-24/` | no longer: it was the paper's run until 2026-12-25 (corrections log 57, 69, 71) |
| 2026-12-25 | the release, `release-2026-12-25` | one GET per source; the title of an HTML answer is kept | `results-release.csv`, `summary-release.md`, `results-release-markers.csv`, `summary-release-markers.md` | yes (corrections log 72 to 74) |

The run of 2026-12-25 drew its samples from the first export of that day. The release was exported a second
time that day (`release-2026-12-25b`, after the owner's correction of the text of 218,771 OpenAlex claims), and
the check was not run again: `sample-on-release.json` records that each of the 1,300 sampled source rows is the
same row in the files of the second export (`npx tsx scripts/paper/url-liveness.ts --export <folder> --same-sample [--markers]`
writes it and makes no request: it draws the samples again by the same rule and seed from the new files and
compares them with the rows whose answers are stored), and `../sql/out/export-diff-link-check.out` has the comparison of the two exports. Whether that stands is
the owner's (`../decisions.md` 2.87).

The run of 2026-12-25 was asked for by the owner ("re-run the link check on the release files with the same
client name, recording page titles"). What it changed against the run of the day before is in
`compare-2026-12-24.md`, which `scripts/paper/liveness-compare.ts` writes from the two sets of results.

One entry of the rule was added after the run of 2026-12-25, from what the run and the draw of Figure 2 of the
same day recorded: an answer of pubmed.ncbi.nlm.nih.gov with status 203 and the host's own name as its title is
that site's page for clients without cookies, and counts as a refusal (corrections log 72). The results files
keep, in the column `outcome`, how the summary written at the end of the run sorted each answer; the two
summaries were rebuilt with the rule as it stands and say that 2 answers of sample A and 14 of sample B are
sorted otherwise than in that column. The owner confirms the entry or reverses it (`decisions.md` 2.55).

The two summaries in `run-2026-12-24/` were rebuilt on 2026-12-25 from the stored answers of that run, with the
rule as it stood then, and say so. They can be rebuilt again with
`npx tsx scripts/paper/url-liveness.ts --release --summary [--markers] --out-dir docs/paper/url-liveness/run-2026-12-24`;
no request is made.

Columns of a results file: the importer (`pipeline`), the source row (`source_id`), its address (`url`), the
number of such sources and of released claims of the importer, the requests made (`method`), the final status,
the host of the final answer, whether the address was redirected, the error where no answer came, the time
taken, and when. The run of 2026-12-25 adds the media type the answer states (`content_type`), the title of an
HTML answer (`title`), why there is none (`title_note`), and how the run's own summary sorted the answer
(`outcome`). A title is the page's own words and is kept as data: at most 200 characters of it.
