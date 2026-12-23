# LATER.md — the one missing piece, per page

Distilled from `AUDIT.md` §B (2026-09-29) after front door phases 0–3 (2026-09-30). Every row is
a page that works but is not finished; the right-hand column is the single change that would
complete it. Pages deleted in phase 3 are not here (recover any from `archive/full-site`).
Read `STATUS.md` first; this file is the backlog it points to.

## 1. Congress: link, correct, relate (do this first)

Owner decision 2026-10-12 (`docs/phase7-questions.md`): the premise "none of it is a Claim" was wrong.
`voteview_v1` (113,319 roll-calls), `congress_v1` (10,360 laws), `congress_bills_tracker_v1` (17,280),
`congress_votes_v1` (505) and `congress_stock_act_v1` (921) are claims already. The work is to correct
them, link them and relate them, not to ingest. Order: (2) Senate cloture corrections → (6) vote → law
relations → (7) duplicates → (8) `legislativeVoteId` keys → (13) `/votes` + `/members` leave the Lab.

| page | works today | the one missing piece |
|---|---|---|
| `/votes`, `/votes/[id]` | public since Q13 (2026-10-13): claim links, "Result under review" on 814 votes | fix the 814 in per-type batches, then rebuild `data/vote-results-under-review.json` |
| `/members`, `/members/[memberId]` | public since Q13: US bioguide members, senator ids merged | member-level votes cover the landmark subset only (Q10); 6,185 votes with no member id (below) |
| `/congress-trades` | STOCK Act trades vs voting record; sources relabelled secondary, credited to Quiver (Q9, 2026-10-13) | the set does not grow (owner); stays Lab |
| `/analysis/votes`, `/analysis/ideology`, `/analysis/representation`, `/analysis/topics` | careful analytics (votes truncated at 50k) | bars and points link to claims; these stay Lab (Q13) |
| `/stats/media-coverage` | NYT coverage vs "dark-matter" bills | BillCoverage stays background data, not claims (Q14) |
| `/legislation` | country grid, trackers (no refresh promise since Q11) | omits five Nordic/EU pipelines (~25.8k claims) |

### Vote results still wrong after batch 1 (`scripts/correct-senate-cloture.ts`)

Batch 1 corrects the 475 Senate cloture votes since 1989 whose Voteview `vote_result` says the motion
was rejected. Voteview's `vote_result` usually names what happened to the measure, not whether the yeas
won (an 80–20 vote to table an amendment is "Amendment Rejected"), so each remaining group needs its
own rule. No guessing from description text. Census 2026-10-12 against `HSall_rollcalls.csv`:

| group | claims | the rule it needs |
|---|---|---|
| Senate cloture votes, 1975–1988 (94th–100th) | 122 stored passed/tied with "CLOTURE" in the description | Voteview has no `vote_result` before the 101st; match each to the Senate's own cloture table (senate.gov "Senate Action on Cloture Motions"), which lists every cloture vote and its outcome |
| House motions to suspend the rules (2/3) | 238 stored passed, Voteview "Failed" | `vote_question` is "On Motion to Suspend the Rules…" and yeas < 2/3 of those voting → failed |
| Senate 3/5 votes other than cloture | 300 | mostly motions to waive a budget point of order: confirm the question is a waiver and yeas < 60 → failed |
| Senate 2/3 votes | 45 | veto overrides, treaties, constitutional amendments, convictions: per question type, yeas < 2/3 of those present and voting → failed |
| Senate ties | 85 tied → failed, 51 + 15 cloture tied → passed, 39 at 2/3 or 3/5 | Voteview's counts omit the Vice President: a tie the VP broke passed (say so in the text), any other tie failed |
| House ties | 27 tied → failed, 2 tied → passed | a House tie fails; the 2 "Agreed to" ties need the Clerk's roll-call page |
| contradictions | 5 Senate passed → failed at 1/2, 4 Senate failed → passed, 3 House close votes | `vote_result` contradicts the tally or the description: check each against senate.gov / clerk.house.gov by hand |
| batch-1 thresholds | 2 (RS1080451, RS1160596) | Voteview's `majority_requirement` says 1/2 for cloture votes that needed 3/5; batch 1 kept Voteview's value |

### Vote → law links (`scripts/link-votes-to-laws.ts`, 12,285 VOTE_ON written 2026-10-13)

| item | the one missing piece |
|---|---|
| H.J.Res. 368 (97th Congress) | Voteview's Senate roll call 426 on 1981-11-28 names it, but the `congress_v1` law claim `cmpcume1n02cppls2llu6x4x6` says enacted 1981-11-23 (the day of the 1981 shutdown veto), so the vote was left unlinked. Check the enactment date against Congress.gov / the Statutes at Large; fix the law claim if it is wrong, then rerun the linker (it adds only this pair). |
| 119th-Congress tracker bills | VOTE_ON links only `congress_v1` laws; votes on `congress_bills_tracker_v1` bills that have not become law are not linked (Q5/Q6 scope). |

### Voteview claim texts (full descriptions restored 2026-10-13)

`scripts/restore-voteview-full-text.ts` put the full Voteview description back into the 85,987 `voteview_v1` claim
texts the import had cut to 80 characters (old text in `metadata.corrections`, batch `voteview-full-text-2026-10`).

| item | the one missing piece |
|---|---|
| two 1995 table fragments | Voteview's own description of Senate roll calls 2 and 3 of the 104th Congress begins with a stray row of its source table ("2 5 JANUARY 1995 2 52 39 3 37 49 2 S.2 BY GRASSLEY …", "3 6 JANUARY 1995 3 74 17 23 17 51 0 (SENATE TABLED WELLSTONE …"). Left as Voteview has them; hand-fix claims `cmq5l0vyt5iaasal8p8xumtjl` and `cmq5l0vyt5iabsal8bxzanrm2` by dropping the prefix (record it in `metadata.corrections`). |
| stale embeddings | re-embed 86,063 stale claims, ~$0.18, needs OPENAI_API_KEY; verify scripts/backfill-embeddings.ts runs against the new DB first. (85,987 from the full-text restore + 76 batch-1 cloture corrections outside it; exact count 8,957,636 tokens with tiktoken. The nightly `/api/cron/embed-incremental` will not do it: it answers 503 while `ALLOW_EDITS` is off and looks back only 25 hours.) |

### Member votes (Phase 7 Q13, 2026-10-13)

| item | the one missing piece |
|---|---|
| 6,185 Voteview member votes with no member id | `voteview_v1` member votes whose `memberId` is null (e.g. "ABBITT, Watkins Moorman"): they count on vote pages but reach no `/members` profile. Match on Voteview's ICPSR id from `HSall_members.csv` → bioguide via unitedstates/congress-legislators (`id.icpsr`), its own dry run and yes. Left alone by owner decision. |
| 24 roll calls recorded twice | 24 votes have member votes on both the `voteview_v1` LegislativeVote and its `congress_votes_v1` twin (9 House, 3,885 rows; 15 Senate, 1,500 rows — identical since the LIS merge). Member pages skip the `congress_votes_v1` copy at read time; deleting the 5,385 duplicate rows is a separate decision. |

### Deferred by the owner (2026-10-12)

- `congress_v1` laws get introduced/passed transitions (~10k Congress.gov calls, needs `CONGRESS_API_KEY`) — Q4, not now.
- **After 2027-01-03:** mark the 119th Congress's unpassed tracker bills ABANDONED ("died with the 119th Congress") — Q11. The tracker refresh stays off.

## 2. Front-door pages that are one step from finished

| page | the one missing piece |
|---|---|
| `/opinions` | ~~hide the Circuit filter until `courtlistener_circuits_v1` has rows~~ — outdated: it has 1,232 live rows (2026-10-01). The registry still marks the tag retired with "0 records" (owner: registry text) |
| `/retraction-explorer` | field filter is a keyword heuristic; show the epistemic axis, not `updateType` |
| `/search` | "semantic" copy is false (full-text + embeddings only when available); mark DEPRECATED rows |
| `/` | hero implies the whole corpus while Fig. 1 is the dated cohort — one sentence of caption |
| `/glossary` | says "four-point" axis; the enum has five values |
| `/corrections` | a "/" placeholder link |
| `/methodology`, `/about` | dated counts (use `corpusCount()`); About links to no case study |
| `/license`, `/privacy`, `/terms` | governing-law placeholder, counsel TODOs, a personal email |
| `/stories/*` | prose has zero inline receipts — link claims from the text (content backlog) |
| `/sources` | 88% of cards are stubs (registry entries with no `caveats`/`method`) |
| `/patterns` | near-orphan — surface from `/settling-curve` |
| `/trajectories`, `/case-studies`, `/law-settler` | near-duplicates of `/settling-curve` / `/reversals` — fold or cross-link, one slot each |
| `/start-here` | duplicates home/stories — fold into `/` and delete (audit bucket LAB; kept public in phase 2) |

## 3. Lab pages worth promoting once the piece is in

| page | the one missing piece |
|---|---|
| `/analysis/settling-rate` | drill-down: bars link into curve lists |
| `/reader/[bookId]`, `/books` | a cleaned `/books` (its admin tooling spawns `npx ts-node`, dead on Vercel) |
| `/prereq-graph` | render `SUPERSEDED_BY`/`OUTCOME` edges distinctly, not just as "links" |
| `/meta-edges` | document URLs and claim links; show the event date, not the insert time |
| `/fields`, `/fields/[slug]` | `/fields` never links to `[slug]`; header count is a raw join |
| `/drug-arc` | heat-map is substring matching — match on RxNorm/ChEBI ids |
| `/historical-events/[slug]` | shows the deprecated `currentStatus` instead of the axis |
| `/globe` | one "claims" basis for hover, sidebar and density (§C.2) |
| `/feed` | honest empty state when pipelines idle for 7 days |
| `/topics` | tree counts now match the detail (phase 1); needs a reason to exist beside `/topics/[slug]` |
| `/domains/[domain]` | duplicates `/topics`; titles are raw slugs |
| `/statistics`, `/statistics/methods`, `/statistics/explorer` | no DB ties; nav collision with `/stats`; fetch failure loads forever |
| `/datasets/snapshots` | empty; claims CC BY 4.0 against `/license` — fill or delete |
| `/retractions`, `/retraction-wall` | fold into `/retraction-explorer` (feed docs → footer; wall → a tab) |
| `/labs/claim-diff` | empty unless enrichment ran |
| the 33 taxonomies (`/history`, `/physics`, …) | 0 source URLs; badges mimic the axis — source them or keep them Lab (content backlog) |

## 4. Infrastructure

| item | the one missing piece |
|---|---|
| link-integrity test | done in Phase 4 (2026-09-30): `tests/unit/link-integrity.test.ts` (anonymous surface incl. `components/`, `lib/`, template hrefs; every href exists) + the CI "Unit tests" step |
| `middleware.ts` | Next 16 renames it `proxy.ts` (Node runtime); `tests/integration.test.ts` imports `{ middleware }` — rename in its own PR |
| Prisma schema | done 2026-09-30: `prisma/migrations/20260930120000_phase3_drop_saas_social_auth` applied to production (23:15:52 UTC); the 20 tables are gone |
| `metadata` on Source/Edge/MetaEdge | queued migration (AGENTS.md) |
| six claims written after the restore | find the writer (a cron or ingest route) |
| `use cache` | `unstable_cache` is "replaced by `use cache`" in Next 16; migrating needs `cacheComponents: true` (whole-app rendering change) — its own PR, after the front door settles |
| optional claim-page panels | `WhatHappenedNextPanel`, `ClaimRelationsPanel`, `TopicTimeline` hide on a failed fetch (they never claim zero) — a one-line error would be more honest than silence |
| `/settling-curve` payload | the SSR grid ships all 5,698 curated cards (~3 MB of RSC props) on every visit; paginate or stream the grid |
| MCP endpoint | unauthenticated read-only, over the public claim graph (`isPublicRoute` / `LIVE_CLAIM_WHERE`); phase 3 deleted the key-gated `/api/mcp` + `lib/v1` — recover the tool surface from `archive/full-site`, drop the key. The old npm client (`packages/mcp-server`, publish workflow) was deleted 2026-10-13; it is kept on the `archive/mcp-server` branch |

## 5. Review findings, 2026-10-01 (not yet scheduled)

Found by the read-only review of front door phases 4–5 (2026-09-30/10-01) and not fixed by phase 6. Pre-existing
unless marked "phase 5".

- **OG cards:** the fallback card is cached for a day when the DB errors (`app/api/og/{claim,trajectory,receipt}/route.tsx`
  catch blocks reuse the success `Cache-Control`); "☆" renders as a missing-glyph box (90 claims; the Google-font
  fallback 400s); curves whose transitions share one year stack at the left edge (228,298 claims); the claim-card
  caption uses the stored `epistemicAxis` instead of `resolveDisplayAxis` (61 claims contradict their page); NULL-`seq`
  rows sort differently on the card and the page (366 claims); the evidence count drops when `claimEmergedAt` is null
  (1 claim); `/api/og/*` has no rate limit (the CDN is the only throttle); phase 5 made the trajectory card invent a
  "Recorded <current year>" dot for claims with no history.
- **Error handling:** `app/error.tsx` Retry calls `reset()`, which re-renders the cached payload and never refetches
  (phase 5); no `app/global-error.tsx` (a root-layout DB failure gives an unbranded 500); uncached receipt pages fail as
  a 21-byte `text/plain` 500 on DB errors; `/reversals` rails (`DomainCurveRail.tsx`) swallow DB errors and ISR caches
  the page without them; `/feedback` sticks at "Sending…" on a network failure.
- **Counts:** homepage "26,679 retracted papers" links to a page saying 26,624 (and 29 of the 55 Retraction Watch rows
  repeat Crossref papers); homepage "241,501 settling curves" counts 21 deleted claims (`lib/curve-counts.ts:29` lacks
  `deleted = false`; `/patterns` says 241,480); the hero ties "1.76M" to Fig. 1, which is computed from 5,698 dated
  trajectories; `/opinions` says every opinion is "linked to related legislation" (0 of 2,778 are); `/split-ledger`
  "Of 3,367 claims tracked across multiple communities" is the disagreeing subset (3,475 are multi-community).
- **Machine lens:** `/api/history?lens=machine` ORDER BY has ties, so ~29% of the 1,000 cached rows reshuffle on every
  regeneration (paging can repeat or skip rows).
- **Caching duplication (phase 5):** the curated trajectory list is cached once per server bundle (page runtime + route
  runtime) — two cold fills, independent revalidation; the SSR grid and `/api/trajectories` can disagree for up to an
  hour after a curated change.
- **Explorer:** `/settling-curve` replaces its server-rendered grid with skeletons while the 5.8 MB list refetches
  (`SettlingCurve.tsx` sets `listLoading` on mount despite the initial list); the list error is a custom banner without
  `role="alert"`; counters print without separators ("LOAD MORE · 10674 REMAINING"); "1 transitions".
- **Data:** 873 Crossref journal names stored HTML-escaped ("Science &amp; Justice"); the receipt page "← all claims"
  link goes to `/`; two admin POST handlers skip `isReadOnly()` (`app/api/books/[bookId]/match`, `request-analysis`);
  `app/api/login` caps no field length.
- **CI:** Node 20 is end-of-life while 5 dependencies declare Node ≥22 (`ai`, `@ai-sdk/*`); no `engines` field or
  `.nvmrc`.
- **Docs:** `docs/CONSULTANT.md` keeps an old absolute WHITEPAPER path; `specs/11-provenance-and-data-cards.md:26`
  reads "AGENTS.md/docs/ROADMAP.md"; the archived whitepaper's `figure1.png` link broke (image left at the repo root).
- **Search copy:** the zero-result state says "your search just counted" — nothing is recorded
  (`app/search/SearchClient.tsx`).
- **Server log:** one transient `Connection terminated unexpectedly` (a dropped pg connection) near the end of the
  review run; not reproduced.

Found during phase 6 (2026-10-01), left for later:

| item | the one missing piece |
|---|---|
| robots and client-rendered pages | `Disallow: /api/` (now actually served) keeps crawlers from the read APIs that `/topics/[slug]` (460 sitemap URLs), `/opinions` and `/retraction-explorer` render from, so those pages index without their data. Owner decision: `Allow` those reads, or render them server-side |
| router navigation on ISR pages that read their own query | after a deep link with a query, the client router keeps a hydration route-cache entry that sends every `<Link>` to the page back to that query for 5 minutes. Phase 6 renders `/retraction-explorer` (stats cached) and `/corrections` per request and moves the explorer's filters with `history.pushState`; the same pattern remains in Lab `PrereqGraphClient` and `CongressTradesClient` (ISR, `router.push` on their own search params) |
| one ISR 404 per bogus id | `/claims/[id]`, `/settling-curve/[id]` and `/datasets/[tag]` now return real 404s, and ISR caches one per unique unknown id; for `/datasets/[tag]` (tags are code) `dynamicParams = false` would bound it |
| `@stoplight/spectral-cli` | unused since phase 6 deleted the API-contract workflow — uninstall is the owner's call |

## 6. Data Descriptor census findings, 2026-10-24 (read-only; nothing fixed)

Found while building `docs/paper/numbers.md` (branch `paper/scientific-data`); queries in `docs/paper/sql/`.
Every item is a DB or site correction and needs its own yes.

| item | the one missing piece |
|---|---|
| placeholder dates (fix) | 6,754 `ClaimStatusHistory` rows on 6,753 claims are placeholder-dated: 6,666 on 1970-01-01 (romania_cnsas_v1 3,872, nara_catalog_v1 1,841, czech_legislation 164, vdem 156, …) and 88 after 2026-10-24 (france_legislation_v1 66 on 2999-01-01, chile 12, hungary 6, …); 6,630 `claimEmergedAt` values on 1970-01-01, 88 in the future (`03 §3g–3h, §3p`, `06 §6c`). The paper excludes them (owner, 2026-10-24). Fix per pipeline: re-derive the real date from the upstream record where one exists; otherwise set `claimEmergedAt` null and delete the placeholder history row, with a `metadata.corrections` entry and a `/corrections` entry per batch (the date-refusal rule: no date → no row). Then guard the ingesters (`lib/date-parsers.ts`) against epoch-zero and far-future parses |
| out-of-order rows | 23 row-sourced transitions are dated earlier than the row before them in `seq` order (20 seed:human-history); 60 transitions have `fromAxis` ≠ the previous row's `toAxis`; 80 baselines carry a `fromAxis`; 761 rows have null `seq` (`03 §3i`, `§3l`) |
| axis drift | 470 claims whose `epistemicAxis` differs from their last history row's `toAxis` (`02 §2f`) |
| null axis | 23,128 claims with null `epistemicAxis`: nara_catalog_v1 23,055, courtlistener_scotus_v1 73 (`02 §2d`) |
| deprecation_reason on live claims | 662 `nobel_v1` claims carry `metadata.deprecation_reason` but are VERIFIED: `scripts/fix-nobel-deprecated.ts` restored the status and left the reason (`08 §8f`). Remove or move the stale reason into `metadata.corrections` |
| `humanReviewed` set by scripts | 790 claims have `humanReviewed = true` with a script as reviewer: `nobel_v1_auto` 662, `courtlistener_scotus_v1_auto` 73, `retraction_watch_v1_auto` 55 (`10 §10f`). The SCOTUS cron (`app/api/ingest/scotus/route.ts`, `reviewFields`) still does this on every insert, Sources included. AGENTS.md: fix the field, not the filter — set `humanReviewed = false` on these and change the route |
| `verificationStatus` drift | 13 ingesters write PROVISIONAL but their 24,207 claims hold VERIFIED, by no committed script (`scripts/paper/verification-status.ts`); 106,630 `openalex_v1` claims created 2026-06-06/07 missed the 2026-05-29 null → PROVISIONAL backfill (`10 §10d`) |
| null axis regression | `docs/axis-collapse-decision-2026-06-09.md` recorded `epistemicAxis` 100 % populated; 23,128 are null now (nara_catalog_v1 23,055, courtlistener_scotus_v1 73 — the cron route writes no axis and no history row) |
| sources without URLs | drugsatfda_v1: 45,987 of 46,255 claims have no URL-bearing Source; taiwan_archives_v1 and korea_legislation_v1 have none at all (`05 §5b`) |
| missing ingester | `echr_judgments_v1` (9,984 claims) has no writer script under `scripts/` (`scripts/paper/pipeline-scripts.ts`) |
| `/corrections` gaps | the page omits three batches recorded in `Claim.metadata.corrections`: `voteview-full-text-2026-10` (85,987), `p7-q9-stock-act-relabel-2026-10` (921), `p7-q13-lv-results-2026-10` (39) (`08 §8b`) |
| still writing | 13 `courtlistener_scotus_v1` claims were created 2026-09-30 → 2026-10-24 (one on 10-24), after the restore (`01 §1d`) — find the writer (likely the `/api/ingest/scotus` cron) and decide whether it runs during the paper's export freeze |
| `app_ro` read-only default | `current_setting('default_transaction_read_only')` returns `off` for `app_ro` (checked 2026-10-24): the 2026-10-13 rotation/hardening commands appear not to have run. The paper scripts force it on per session |
| `Source.methodologyType` | 13 ad-hoc values beyond primary/derivative/opinion (secondary 41, guideline 9, review 5, `meta-analysis` and `meta_analysis`, …) (`05 §5c`) |
| **before submission:** redact emails on the site | the 134 claim texts carrying an email address (`docs/paper/sql/15_pii_scan.sql`, 133 `openalex_v1`) must be redacted on the public site too, not only in the export (owner, 2026-10-24); a DB write with a `metadata.corrections` entry + `/corrections` entry, needs its own yes |
| ask SIPRI for permission | `sipri_milex_v1` (8,435 claims) is excluded from the paper export: SIPRI's terms require permission to reproduce more than 10 % of a data set (https://www.sipri.org/about/terms-and-conditions). Ask SIPRI (Publications, Library and Editorial Department) for permission to redistribute with attribution; if granted, flip its `decision` in `docs/paper/upstream-licences.csv` |
| duplicate SCOTUS claim (found 2026-12-23) | `courtlistener_scotus_v1` holds two claims for one decision, both written by the cron on 2026-11-19: `cmwnjd20w000hla06f8um0a2k` (`cl-cluster-11062688`, "Khatibi v. Yip") and `cmwnjd1yn0001la06f20d12xv` (`cl-cluster-11063910`, "Khatibi v. Yip Revisions: 11/17/26", CourtListener's separate cluster for the revised opinion; the claim text carries the cluster title). Both are in the paper's release (owner, 2026-12-23: the post-census claims are included). Decide which to keep, soft-delete the other with a `metadata.corrections` entry, and make the ingester skip "Revisions:" clusters or key on the docket; a DB write, needs its own yes |
| post-census SCOTUS claims (2026-12-23) | 4 more `courtlistener_scotus_v1` claims were written after the 2026-10-24 census (one on 2026-11-10, three on 2026-11-19; 17 since the restore), all with null `epistemicAxis`, null `verificationStatus`, no history row, and `humanReviewed = true` set by the cron (`reviewedBy = courtlistener_scotus_v1_auto`). No claim has been written since 2026-11-19. The cron was removed in PR #45 (merged 2026-12-23) for the export freeze; before it is re-added, fix `reviewFields` and make the route write the axis and the first history row |
| undated claims are all labelled SETTLED (found 2026-12-23) | Undated claims get no history row (the date-refusal rule in `scripts/ingest-auto-trajectories.ts`), so `scripts/backfill-terminal-axis-batch.ts` never reached them and they keep the 2026-06-08 mapping `currentStatus = HARD_FACT → SETTLED` (`scripts/backfill-epistemic-axis.ts`). All 153,205 labelled undated claims in the release are SETTLED. For 138,062 of them, in 12 pipelines, the pipeline's Layer-1 template says RECORDED, so the same kind of record is RECORDED when dated and SETTLED when undated: `nara_catalog_v1` 68,733 · `chebi_v1` 36,591 · `jacar_v1` 30,767 · `ofac_sdn_v1` 1,311 · `pubchem_v1` 355 · `wikidata_chips_v1` 132 · `taiwan_archives_v1` 64 · `loc_collections_v1` 56 · `uk_national_archives_v1` 34 · `europeana_wwi_v1` 11 · `openalex_v1` 7 · `romania_cnsas_v1` 1. That is 8.2 % of the release and 16.4 % of all SETTLED labels; it moves the axis split from SETTLED 49.7 % / RECORDED 46.3 % to about 41.6 % / 54.5 %. Fix (needs its own yes, before the export if the paper is to report the corrected split): set `epistemicAxis` to the template axis for undated claims without a history row, as a correction batch with a `/corrections` entry (Option A: no history rows). Counted from the release files in `docs/paper/figures-for-paper.md` REC-14 to REC-17 |
| current label differs from the last history row (found 2026-12-23) | Some claims carry an `epistemicAxis` that is not the `toAxis` of their last history row. Picking the last row by date (placeholder rows dropped): 435 claims, 270 in `openalex_v1` and 165 curated trajectories. Picking it as `scripts/backfill-terminal-axis-batch.ts` does (`seq DESC NULLS FIRST, occurredAt DESC, createdAt DESC`): 410 claims, 271 and 139. Under both: 397 claims, 270 and 127. The `openalex_v1` ones are RECORDED with a later row of SETTLED 205, CONTESTED 58 or REVERSED 8; those rows were written 2026-07-15 to 2026-09-03, after the 2026-07-10 backfill, and the label was not updated. The curated ones are mostly SETTLED with a last row of RECORDED or REVERSED; rows with a null `seq` (added 2026-09-03) sort first under the backfill's ordering although they are dated mid-timeline, which is why the two orderings disagree. A further 60 `courtlistener_scotus_v1` claims have a SETTLED history row and no label. Trajectory counts (T1, T2) are computed from history rows and are not affected. Fix: re-stamp the label from the latest row by date, or review the curated ones by hand; needs its own yes. Counted in `docs/paper/figures-for-paper.md` REC-18 to REC-20 |
| BCE dates are stored as CE years (found 2026-12-23) | The database holds no BC timestamp (0 claims, 0 history rows, 0 sources). Curated claims about BCE events carry the year as a CE year: 154 claims name a BC(E) year in their text that equals the year of `claimEmergedAt` ("7 BCE" is stored as 0007-05-27), and 151 history rows on 145 of those claims are dated the same way; all are in `seed:human-history-trajectories`. Five more name a BCE date and carry another early year, among them `cmqej8vku0000sa5j1w69fu34` (Caesar's assassination, 44 BCE, stored as 0001-03-15 with a second row at 0044-01-01). Effect: these claims sort and plot as CE; two BCE-dated rows of one claim sort in reverse order. PostgreSQL `timestamp` supports BC dates, so the fix is a date correction in the seed script and the rows (needs its own yes). The release README states the limitation; counted in `docs/paper/figures-for-paper.md` COV-9, COV-10 |
