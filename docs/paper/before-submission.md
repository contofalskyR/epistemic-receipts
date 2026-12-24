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
- [ ] Final export + `scripts/paper/validate-export.ts`, final file list shown: agent, after the items above (commit the inputs first, so the MANIFEST records clean inputs). Same day: census SQL re-run (`run-sql.sh`, including `16_release_basis`), `release-figures.ts` on the export, URL liveness on the released set (`url-liveness.ts --export <dir>`, and with `--markers --n 300`), `enquiry.md` set to the released count.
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
- [ ] Annotation study, kit built 2026-12-23 (`annotation/guidelines.md`, `scripts/paper/annotation-sample.ts`, `kappa.ts`). Decided 2026-12-23: D1 to D5, a minimum of 15 per stratum and of 30 per rare status value over the whole sample, 850 items of which 350 curated, the enriched claims stay in the bulk part, marked in `key.csv`, and the bulk part is reported with and without them. Open: the wording of the rules (S1 to S5 and the status rules other than 2 and 9) and the examples. Then: owner and one labmate label `sample.csv` independently; `kappa.ts`; adjudication; `kappa.ts --adjudicated`.
- [ ] AI Declaration and caption disclosure for code-generated figures; owner reviews and verifies the plotting code (`journal-requirements.md`, AI sections).
- [ ] Confirm the 2027 APC (US$2,790) and whether Rutgers covers any of it (`external-facts.md`): owner.
- [ ] Phase 5: methods facts, skeleton, figures, checklist; open the paper PR (owner's yes).

## Site and data (LATER.md §6; each a DB write with its own yes)
- [ ] Redact the 134 claim texts with email addresses on the site, not only in the export (owner: before submission).
- [ ] `/corrections` entries for the three unlisted batches: done in the paper branch, ship with the paper PR.
- [ ] Optional before submission: placeholder dates (6,754 rows), script-set `humanReviewed` (790 claims).
