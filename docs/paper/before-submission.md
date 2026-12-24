# Before submission (open items)

Kept current at each phase. Owner = Robert; agent items need the owner's yes where marked.

## Blocking the final export (Phase 3)
- [ ] PR #45 (SCOTUS cron paused) merged and deployed: owner. Merged on GitHub 2026-12-23 (`main` at `946a1d4`, no SCOTUS entry in `vercel.json`); **not deployed**: the hosting account is paused until 2026-12-26 for exceeding the Hobby plan's fair-use limit on function CPU time (owner, 2026-12-23), the site answers HTTP 402, and the production deployment on record is still the one of 2026-10-13, which has the cron. The owner let the export go ahead without the deployment (2026-12-23: a paused account runs no cron); the database shows no claim written since 2026-11-19. When the account is back: deploy `main` first, or the old deployment's cron runs again at 12:40 UTC. What to change to stay inside the plan: `LATER.md` §4.
- [x] Owner has read the export change (`scripts/paper/export.ts`, `scripts/paper/export-profile.ts`): accepted 2026-12-23. The 182 DEPRECATED `uspto_v1` claims are left out and the shipped documents take their counts from the export.
- [x] Decided 2026-12-23 (`figures-for-paper.md` corrections log 24 to 28, `LATER.md` §6): the undated SETTLED labels and the stale `openalex_v1` labels are corrected before the export; the 165 curated trajectories whose label differs from their latest row and the BCE dates are released as they are, each stated in the release README.
- [x] Correction batches applied by the owner with the `app` role on 2026-12-24 UTC (`scripts/paper/corrections/README.md` §3): `undated-axis-2026-12`, 162,628 claims (137,706 and 1,867 SETTLED to RECORDED, 23,055 unlabelled to RECORDED); `axis-restamp-2026-12`, 331 claims (271 `openalex_v1` to SETTLED 205, CONTESTED 58, REVERSED 8; 60 unlabelled `courtlistener_scotus_v1` to SETTLED). Checked read-only afterwards: both dry runs find 0 claims, `ClaimStatusHistory` 1,822,644 rows as before, no other claim updated.
- [ ] `/corrections` entries for the two batches: in `app/corrections/page.tsx` on this branch, dated 2026-12-24, with the counts of the writes. Live when the branch reaches `main` and `main` is deployed (owner: with the paper PR, or as a PR of their own).
- [x] Decided 2026-12-23: the export marks the claims of bulk importers whose later status rows a language model drafted with a derived column, `claims.enrichedTrajectory` (603 claims; `scripts/paper/export.ts`, `MANIFEST.json` → `enrichment`), documented in the data dictionary and the README. The database gets no column now (`LATER.md` §6).
- [ ] Zenodo v1.0.0 dump inspected on the OCI server (`external-facts.md`, risk flag): owner. If personal-data tables have rows, ask Zenodo support to remove the v1.0.0 file.
- [x] Final export, 2026-12-24: `~/er-export/release-2026-12-24` (snapshot 01:56:34 UTC, export code at `25ceee8`, inputs committed), 1,690,472 claims, 16 files, 0.94 GB. `validate-export.ts`: all hard checks passed, every figure equals the release-basis census. Same day: the census SQL and the four census scripts run again (`docs/paper/sql/out/`), `release-figures.ts` (`figures-for-paper.md`, 135 rows, no fixture values left), URL liveness on the released set (1,000 and 300 URLs), `enquiry.md` set to the released count. The export folder is on the owner's machine only; a later export of a changed database is another release and needs the census, the figures and the annotation sample again.
- [ ] Liveness client name: the run of 2026-12-24 sent `link-check/1.0 (research link-rot audit; …)`, which names no project; the corpus run of October named the project and its methodology page. Owner: keep these figures, or have the check run again with `--user-agent` naming the project once the site answers again (the two runs differ mostly on `data.worldbank.org` and `web.archive.org`; corrections log 35).
- [ ] Zenodo new version (draft, then publish): agent, only after the owner's yes on the file list.
- [ ] Re-enable the SCOTUS cron after the export (re-add the `vercel.json` entry): owner decides when.

## Licences (`licence-review.md`)
Five pipelines above 10,000 claims stay in with a per-row status until resolved:
- [ ] `voteview_v1` (113,319): send `voteview-email.md` (owner); record the reply in `upstream-licences.csv`.
- [ ] `jacar_v1` (44,600): JACAR catalogue-metadata reuse terms.
- [ ] `argentina_legislation_v1` (25,824): InfoLEG terms, or the Argentine copyright-law position on official texts.
- [ ] `chile_legislation_v1` (15,889): current BCN / LeyChile terms (a 2007 CC BY-NC-SA announcement exists).
- [ ] `romania_legislation_v1` (13,878): Law 8/1996 official-texts exclusion from a primary text, or legislatie.just.ro terms.
- [ ] Ask SIPRI for permission (LATER.md); `sipri_milex_v1` stays excluded until then.
- [ ] Cyprus (`cyprus_legislation_v1`, 12,682): excluded until a primary source on CyLaw's terms says otherwise.

## Journal
- [ ] Send the presubmission enquiry (`enquiry.md`): owner.
- [ ] Annotation study. Sample drawn once from the final export on 2026-12-24: `annotation/sample.csv` (850 items: 500 bulk, 350 curated; 35 without a source URL), `annotation/key.csv` (not for the annotators; 32 bulk items are enriched claims, 30 of them CONTESTED), `annotation/sample-manifest.json`. Decided 2026-12-23: D1 to D5, a minimum of 15 per stratum and of 30 per rare status value over the whole sample, the enriched claims stay in the bulk part and the bulk part is reported with and without them. Open: the wording of the rules (S1 to S5 and the status rules other than 2 and 9) and the examples. Then: owner and one labmate label `sample.csv` independently; `kappa.ts`; adjudication; `kappa.ts --adjudicated`. Do not draw again.
- [ ] AI Declaration and caption disclosure for code-generated figures; owner reviews and verifies the plotting code (`journal-requirements.md`, AI sections).
- [ ] Confirm the 2027 APC (US$2,790) and whether Rutgers covers any of it (`external-facts.md`): owner.
- [ ] Phase 5: methods facts, skeleton, figures, checklist; open the paper PR (owner's yes).

## Site and data (LATER.md §6; each a DB write with its own yes)
- [ ] Redact the 134 claim texts with email addresses on the site, not only in the export (owner: before submission).
- [ ] `/corrections` entries for the three unlisted batches of October: done in the paper branch, ship with the paper PR. With the two of 2026-12-24 that makes five entries the page on `main` does not have (5 entries on `main`, 10 on the branch; COR-5, COR-6).
- [ ] Optional before submission: placeholder dates (6,748 history rows in the corpus on 2026-12-24, 6,640 of them in the release), script-set `humanReviewed` (794 claims: `nobel_v1` 662, `courtlistener_scotus_v1` 77, `retraction_watch_v1` 55). Both are released as they are and stated in the README; changing either after 2026-12-24 means another export.
