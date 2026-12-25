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
| `/datasets/snapshots` | empty; fill or delete (its CC BY 4.0 line agrees with `/license` since 2026-12-23) |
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

### Vercel Hobby: what uses function CPU, and the smallest set of changes (2026-12-23; read from the code, nothing changed)

The account was paused on 2026-11-26 for exceeding the Hobby allowance of function CPU ("Fluid Active CPU");
the owner is not upgrading. Read from `main` at `946a1d4` and Vercel's documentation (fetched 2026-12-23). **No
usage data was seen**: the ranking below is URL counts times the work one request costs, not a measurement.

**The allowance.** Hobby, per month: 4 CPU-hours of Active CPU (14,400 CPU-seconds, 480 a day), 1,000,000 function
invocations, 1,000,000 CDN requests, 360 GB-hours of memory, 100 GB of data transfer. Active CPU is the time code
runs, middleware included; waiting for the database does not count. Middleware runs "before Vercel checks the CDN
cache", so a request served from the cache still costs one invocation. A team that goes over is paused for 30 days
and, by the same page, "won't resume automatically when that period ends": check the dashboard on the 26th.

**With no request at all, only the crons run, and they cost next to nothing.** ISR does not run on a timer: a
`revalidate` value is how long a rendered page stays fresh, and a page is rendered again only when a request arrives
after that.

| cron (`vercel.json` on `main`) | schedule | what it does unattended |
|---|---|---|
| `/api/cron/embed-incremental` | daily 02:00 UTC | answers 503 at once while `ALLOW_EDITS` is unset (`isReadOnly()`); with it set, loads every claim updated in the last 25 hours, without a cap (162,959 claims after the corrections of 2026-12-24) |
| `/api/cron/reconcile-pipelines` | daily 06:00 UTC | answers 503 at once while `ALLOW_EDITS` is unset; otherwise one count per pipeline that ran in the last 7 days |
| `/api/cron/topic-alerts` | Mondays 00:00 UTC | a few queries per watched topic and one message; database time, little CPU |
| `/api/ingest/scotus` (only in the deployment of 2026-10-13) | daily 12:40 UTC | removed on `main` by PR #45 |

**So the CPU went to requests, and with no readers those come from crawlers and link-preview bots.** What the site
hands them (counts read-only on 2026-12-24, the site's live-claim rule):

| URL family | URLs | what one request costs |
|---|---:|---|
| `/settling-curve?t=<id>` | 240,983 distinct, one linked from every claim page with two or more history rows (`app/claims/[id]/page.tsx:185`; 113,319 of them `voteview_v1`, 85,068 `openfda_labels_v1`), plus the home and domain rails | never cached: the page is `force-dynamic` because `generateMetadata` reads `?t=`, and each request renders the whole curated grid (5,697 cards, about 3 MB; the payload item above). The dearest request on the site |
| `/claims/<id>` | 1,579,633 in the sitemap (32 files of 50,000: every claim with a history row); 1,757,421 valid | rendered on first hit, then cached. The cache lasts one hour, not the 86,400 s the page declares: the root layout's `corpusCount()` is an `unstable_cache` with `revalidate: 3600`, and the shortest lifetime on a route wins (checked in `next/dist/server/web/spec-extension/unstable-cache.js`). That cap applies to every cached page on the site |
| `/receipts/<id>` | 1,821,600, linked from each claim's timeline | as the claim page; `noindex`, which a crawler learns only by fetching |
| `/votes/<id>` | about 113,000 | rendered on every request: the page sets `revalidate` but has no `generateStaticParams`, and Next caches a dynamic route at run time only with one |
| `/members/<id>` (and `?page=`) | every member with a claim-backed vote, times its pages | rendered on every request, with about nine queries, six of them aggregates, none cached |
| `/api/og/claim?id=`, `/api/og/trajectory?id=` | one image per claim and trajectory; `robots.txt` allows them for link previews | an image render and a query per distinct URL; the CDN keeps each for a day |
| every request above, and `/robots.txt`, `/sitemap/*.xml`, files in `public/` | | one middleware invocation each (matcher: everything except `_next/static`, `_next/image`, `favicon.ico`) |

The arithmetic: 14,400 CPU-seconds over the 1,579,633 advertised claim pages is 9 ms a page, and one crawler
fetching each page once a month is already more than the 1,000,000 invocations. The timing fits as well:
`/sitemap.xml` was a 404 from 2026-07-07 to 2026-09-30 and has listed these URLs since; the vote and member pages
went public on 2026-10-13; the pause came on 2026-11-26.

The index pages that render per request (`/settling-curve`, `/split-ledger`, `/retraction-explorer`) already cache
their queries, and `/search`, `/opinions`, `/votes`, `/members` are shells whose data comes from `/api/`, which
`robots.txt` closes to crawlers. Of the API routes with aggregate queries and no cache, the public pages call
only the per-claim `/api/claims/<id>/followups` and `/relations`, and those run for browsers, not for crawlers
that keep to `robots.txt`. The rest (`/api/epistemic-coverage` with seven aggregates per call, for one) feed Lab
pages that only an admin opens.

**Proposal, in the order of expected effect. Nothing here is applied.**

| # | change | where | what it saves | what it gives up |
|---|---|---|---|---|
| 1 | Bot rules: AI crawlers on Deny, Bot Protection on Challenge (verified search and preview bots pass). Both are on every plan. Run them on Log for a day first | Vercel dashboard, Firewall → Rules → Bot Management; no code | a denied request "does not reach your application" and is not counted as a CDN request. The only change that also stops crawlers that ignore `robots.txt` | AI training crawlers no longer read the site (the data stay on Zenodo); owner's call |
| 2 | Make `/settling-curve` a cached page: take `?t=` out of `generateMetadata`, drop `force-dynamic`, and have the share button use the permalink `/settling-curve/<id>`, which has its own card | `app/settling-curve/page.tsx`, the `ShareButtons` call in `SettlingCurve.tsx` | the 240,983 `?t=` URLs are served from one cached page, since a prerendered page does not vary with the query string (confirm on the preview: `x-vercel-cache: HIT` on a `?t=` URL) | a shared `?t=` link shows the general card, not the trajectory's. The client part reads `?t=` itself and needs a `Suspense` boundary to be prerendered; test that the grid is still in the HTML |
| 3 | `robots.txt`: `Disallow: /*?` (every URL with a query string), `/receipts/`, `/embed/`; keep `Allow: /api/og/` | `app/robots.ts`, `tests/unit/robots.test.ts` | compliant crawlers stop fetching 1.8 million receipt pages and every `?t=`, `?page=`, `?q=` variant | preview bots that obey `robots.txt` show no card for a URL with a query string (with change 2 nothing shares one) |
| 4 | Sitemap: drop the claim files; keep the static pages, the 5,697 curated trajectories and the topics | `app/sitemap.ts` (`generateSitemaps`) | crawlers are no longer handed 1,579,633 URLs | bulk record pages are found through links and search only; they stay public and indexable |
| 5 | Lengthen the cache: `revalidate: 3600` to 86400 in the three caches of `lib/corpus.ts` (the cap on every page), and 30 days on the claim and receipt pages | `lib/corpus.ts`, `app/claims/[id]/page.tsx`, `app/receipts/[id]/page.tsx` | a page fetched by several crawlers is rendered once in the window, not once an hour | after a correction the pages and the header count lag until the next deployment, or a `revalidateTag("corpus-count")` call |
| 6 | Cache the vote and member pages: `generateStaticParams` returning `[]` on `/votes/[id]`; `unstable_cache` around the member page's aggregates | `app/votes/[id]/page.tsx`, `app/members/[memberId]/page.tsx` | about 113,000 pages stop rendering on every request | none |
| 7 | Crons: remove `embed-incremental` and `reconcile-pipelines` (they can only answer 503 in the launch state; run them by hand in an editing session, and cap the first one's query before that). Keep `topic-alerts` weekly, or remove it while nothing is ingested | `vercel.json` | two invocations a day; not a cause of the pause | none |
| 8 | Optional: keep the middleware off static files (`robots.txt`, `sitemap`, `public/` files) | `middleware.ts` matcher | one invocation per such request | a security-model file: only add exclusions for paths that need no gate, and leave the `/api/` gate as it is |

Routes that need `unstable_cache`, as asked: the member page (change 6). Nothing else on the public side: the
other aggregates are already cached, or sit behind `robots.txt`, or feed Lab pages.

**Order when the account is back.** Set the bot rules to Log before anything is deployed. Make the first
deployment `main` with changes 2 to 6: the deployment of 2026-10-13 has every pattern above and the SCOTUS cron.
After three days read Usage (Active CPU, invocations) and Firewall → Traffic by bot and by path; Hobby keeps
12 hours of per-route figures, so look soon. If the figures still do not fit: with the middleware in front of
every request, 1,000,000 invocations a month is the ceiling whatever is cached, and the ways past it are to take
the public claim and receipt pages out of the middleware matcher (they need no gate while `SITE_PASSWORD` is
unset; in private mode they would bypass it) or to serve those pages from another host.

**What preparing the changes showed (2026-12-23).** Changes 2 to 7 are on the local branch `vercel/hobby-limits`
(`0abc900`, from `main`; pushed on 2026-12-23 on the owner's yes, no PR, nothing deployed); its file `docs/VERCEL-HOBBY-LIMITS.md` has the
measurements. Three points correct the table above:

- **Change 2 as written brings back the phase 6 navigation bug.** Built as a cached page, `/settling-curve`
  sent the nav link back to the deep link's `?t=` (measured in a headless browser), lost the share card of
  `?t=` URLs and had no grid in its HTML. The branch keeps the page per request and stops a `?t=` request from
  loading and shipping the curated list instead: about 3.7 MB a response before, 27,529 bytes now.
- **Change 5 does not give claim pages 30 days.** The root layout's corpus count is on every route and the
  shortest lifetime wins, so a claim page lives one day (measured: `s-maxage=86400`), where it lived one hour.
  The two ways to a real 30 days are in the branch's file; neither is applied.
- **The allowance above leaves out Fast Origin Transfer: 10 GB a month** of data between the CDN and
  functions, the bodies of function responses included. That is about 2,700 responses of 3.7 MB.

Still expensive after the branch, not changed: a vote page with its member rows is 436 kB, and there are about
113,000; member pages (206 kB) are rendered per request because they read `?page=`; one view of a claim page in
a browser sends 28 requests besides static files, 24 of them prefetches of navigation links.

**Next risk: Fast Origin Transfer (owner, 2026-12-23: logged, no action now).** Hobby includes 10 GB a month of
data between the CDN and functions, and the body of a function's response counts. Measured on the branch's
local build (bytes uncompressed / gzip): a vote page with its member rows 436,366 / 29,525, about 113,000 such
pages; a member page 205,789 / 18,116, rendered on every request; `/settling-curve` without `?t=` 3,736,757 /
768,697, rendered on every request; a claim page 43,570 / 9,071. At the uncompressed size 10 GB is about 22,900
first renders of a vote page, or 2,700 of `/settling-curve`, or 229,500 of a claim page; whether the allowance
counts compressed or uncompressed bytes could not be checked without the account. When the account is back,
read Usage → Fast Origin Transfer by path before anything else is decided. If it is the limit, the two cheap
cuts are to close `/votes/` to crawlers in `robots.txt` or to take the member rows out of the vote page's first
response (decision 4 of `docs/VERCEL-HOBBY-LIMITS.md` on the branch). The branch `vercel/hobby-limits` was
pushed on 2026-12-23 on the owner's yes: no PR, nothing deployed.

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
| **before submission:** redact emails on the site | 134 claim texts carried an email address (`docs/paper/sql/15_pii_scan.sql`; 133 of them `openalex_v1`) and were to be redacted on the public site too, not only in the export (owner, 2026-10-24). **2026-12-25:** the 133 went with the batch `openalex-title-2026-12` (no title holds an address). One is left, a `mesh_v1` claim (`cmph7j4640ak9pl1xzpq4c5xq`; RED-1 counts 1 text and 8 metadata values on the release); redacting it is a DB write with a `metadata.corrections` entry and a `/corrections` entry, and needs its own yes |
| ask SIPRI for permission | `sipri_milex_v1` (8,435 claims) is excluded from the paper export: SIPRI's terms require permission to reproduce more than 10 % of a data set (https://www.sipri.org/about/terms-and-conditions). Ask SIPRI (Publications, Library and Editorial Department) for permission to redistribute with attribution; if granted, flip its `decision` in `docs/paper/upstream-licences.csv` |
| duplicate SCOTUS claim (found 2026-12-23) | `courtlistener_scotus_v1` holds two claims for one decision, both written by the cron on 2026-11-19: `cmwnjd20w000hla06f8um0a2k` (`cl-cluster-11062688`, "Khatibi v. Yip") and `cmwnjd1yn0001la06f20d12xv` (`cl-cluster-11063910`, "Khatibi v. Yip Revisions: 11/17/26", CourtListener's separate cluster for the revised opinion; the claim text carries the cluster title). Both are in the paper's release (owner, 2026-12-23: the post-census claims are included). Decide which to keep, soft-delete the other with a `metadata.corrections` entry, and make the ingester skip "Revisions:" clusters or key on the docket; a DB write, needs its own yes |
| post-census SCOTUS claims (2026-12-23) | 4 more `courtlistener_scotus_v1` claims were written after the 2026-10-24 census (one on 2026-11-10, three on 2026-11-19; 17 since the restore), all with null `epistemicAxis`, null `verificationStatus`, no history row, and `humanReviewed = true` set by the cron (`reviewedBy = courtlistener_scotus_v1_auto`). No claim has been written since 2026-11-19. The cron was removed in PR #45 (merged 2026-12-23) for the export freeze; before it is re-added, fix `reviewFields` and make the route write the axis and the first history row |
| undated claims are all labelled SETTLED (found 2026-12-23) | Undated claims get no history row (the date-refusal rule in `scripts/ingest-auto-trajectories.ts`), so `scripts/backfill-terminal-axis-batch.ts` never reached them and they keep the 2026-06-08 mapping `currentStatus = HARD_FACT → SETTLED` (`scripts/backfill-epistemic-axis.ts`). All 153,205 labelled undated claims in the release are SETTLED. For 138,062 of them, in 12 pipelines, the pipeline's Layer-1 template says RECORDED, so the same kind of record is RECORDED when dated and SETTLED when undated: `nara_catalog_v1` 68,733 · `chebi_v1` 36,591 · `jacar_v1` 30,767 · `ofac_sdn_v1` 1,311 · `pubchem_v1` 355 · `wikidata_chips_v1` 132 · `taiwan_archives_v1` 64 · `loc_collections_v1` 56 · `uk_national_archives_v1` 34 · `europeana_wwi_v1` 11 · `openalex_v1` 7 · `romania_cnsas_v1` 1. That is 8.2 % of the release and 16.4 % of all SETTLED labels; it moves the axis split from SETTLED 49.7 % / RECORDED 46.3 % to about 41.6 % / 54.5 %. **Decided 2026-12-23: fix before the export**, as correction batch `undated-axis-2026-12` (`scripts/paper/corrections/2026-12-undated-axis.sql`; Option A, no history rows; the owner runs the write). Rule: an undated record-layer claim takes its pipeline's dated convention. Dry run on the corpus, 2026-12-23: part A, 137,706 claims in the 11 pipelines whose dated claims start RECORDED (`openalex_v1` 6: a seventh undated claim has history rows and is left alone). Two more parts are switches that wait for the owner's word: B, 1,867 claims in two pipelines that have no dated claim, only a RECORDED template (`omim_v1` 1,512, not in the release; `pubchem_v1` 355); C, the 23,055 undated `nara_catalog_v1` claims with no label at all. The rule leaves 15,143 undated claims SETTLED, in 11 pipelines whose convention is SETTLED. **Applied by the owner on 2026-12-24 (01:34 UTC), all three parts: 162,628 claims** (A 137,706, B 1,867, C 23,055); `ClaimStatusHistory` 1,822,644 rows before and after; the dry run afterwards finds 0 claims (`scripts/paper/corrections/out/`). Counted from the release files in `docs/paper/figures-for-paper.md` REC-14 to REC-17 |
| current label differs from the last history row (found 2026-12-23) | Some claims carry an `epistemicAxis` that is not the `toAxis` of their last history row. Picking the last row by date (placeholder rows dropped): 435 claims, 270 in `openalex_v1` and 165 curated trajectories. Picking it as `scripts/backfill-terminal-axis-batch.ts` does (`seq DESC NULLS FIRST, occurredAt DESC, createdAt DESC`): 410 claims, 271 and 139. Under both: 397 claims, 270 and 127. The `openalex_v1` ones are RECORDED with a later row of SETTLED 205, CONTESTED 58 or REVERSED 8; those rows were written 2026-07-15 to 2026-09-03 by the per-claim scripts `scripts/enrichments/enrich-corpus-openalex_v1-*.ts` (428 files), which upsert history rows directly instead of through `lib/transition-contract.ts`, so the rows have no `seq` and the label was not stamped (271 with one claim whose two rows share a date; 270 of the 271 are named by a committed script, and `cmpm9kyqg3ytgsaerz2j4gm66` carries a row of the same form whose script is not in the folder). The scripts were drafted by a language model: see the row on status rows drafted by a language model, below. **Decided 2026-12-23: re-stamp the `openalex_v1` labels before the export**, batch `axis-restamp-2026-12` (`scripts/paper/corrections/2026-12-axis-restamp.sql`; the owner runs the write). **The 165 curated trajectories are not touched**: they are listed below with both values, and the release README states them as a limitation. They are not one thing (classes A to E below), and my first reading of them (an ordering artefact of rows without `seq`) was wrong: only 3 involve such a row. **Applied by the owner on 2026-12-24: part A, 271 claims (01:37 UTC), and part B, the 60 `courtlistener_scotus_v1` claims that had a SETTLED row and no label (01:39 UTC)**; `ClaimStatusHistory` 1,822,644 rows before and after; the dry run afterwards finds 0 claims. Still open: the rows without `seq` (319 on 271 `openalex_v1` claims, 382 on 239 curated claims, 60 on SCOTUS claims): until they are renumbered (`renumberClaimSeq` in the contract; a `ClaimStatusHistory` update with its own yes), the site's ordering (`seq DESC NULLS LAST`, `lib/effective-axis.ts`) does not treat them as the latest row, so its status filters will not find the 8 papers re-stamped REVERSED. Trajectory counts (T1, T2) are computed from history rows and are not affected. Counted in `docs/paper/figures-for-paper.md` REC-18 to REC-20 |
| BCE dates are stored as CE years (found 2026-12-23) | The database holds no BC timestamp (0 claims, 0 history rows, 0 sources). Curated claims about BCE events carry the year as a CE year: 154 claims name a BC(E) year in their text that equals the year of `claimEmergedAt` ("7 BCE" is stored as 0007-05-27), and 151 history rows on 145 of those claims are dated the same way; all are in `seed:human-history-trajectories`. Five more name a BCE date and carry another early year, among them `cmqej8vku0000sa5j1w69fu34` (Caesar's assassination, 44 BCE, stored as 0001-03-15 with a second row at 0044-01-01). Effect: these claims sort and plot as CE; two BCE-dated rows of one claim sort in reverse order. **Decided 2026-12-23: release as is, with the README caveat.** The fix is Phase 6c in `STATUS.md` (`fix/bce-dates`, unscheduled): code first, because Prisma with `@prisma/adapter-pg` throws on a BC timestamp, then an owner-run date correction of the rows. The seed script `scripts/seed-human-history-trajectories.ts` writes these dates and needs the same correction, or a re-seed puts the CE years back. The release README states the limitation; counted in `docs/paper/figures-for-paper.md` COV-9, COV-10 |
| status rows drafted by a language model on claims of bulk importers (found 2026-12-23) | `scripts/loop-corpus-promoter.sh` gave a language model (default `claude-opus-4-8`; with web search only from 2026-07-05, see the row on the scripts of the first two days, below) one single-row claim at a time and had it write a script that adds dated status rows and their sources. The 602 scripts are under `scripts/enrichments/`, one claim each (`openalex_v1` 428, `openfda_labels_v1` 161, `congress_bills_tracker_v1` 11, `drugsatfda_v1` 1, `voteview_v1` 1); one more `openalex_v1` claim (`cmpm9kyqg3ytgsaerz2j4gm66`) carries such a row with no script in the folder. On the October data under the release rule: 460 of the 603 claims have a row after their first; 421 meet T1, which is 421 of the 10,700 T1 claims outside the curated set (the other 10,279 come from upstream records); outside the curated set 116 of the 120 CONTESTED labels are theirs (174 of 178 once the 58 `openalex_v1` labels are re-stamped). Nothing in the database marks these claims or rows: the tag of the row's source varies (`enrich…`, `manual`, the importer's own tag), and `ClaimStatusHistory` has no field for who wrote a row. None of the scripts goes through `lib/transition-contract.ts`. For the paper: counted from the folder in `docs/paper/figures-for-paper.md` TRJ-13 to TRJ-16 (`scripts/paper/enrichment-claims.ts`); **Decided 2026-12-23:** the release marks them in a derived column, `claims.enrichedTrajectory` (`scripts/paper/export.ts` reads the folder and the source tags at export time; the count by route is in `MANIFEST.json` → `enrichment`), the annotation key marks them (`enriched_trajectory`), and the study reports the bulk part with and without them. The database is not changed now. For the database: see the next row, and a provenance field on the history row, written by the contract |
| persist `enrichedTrajectory` as a `Claim` column (owner, 2026-12-23) | The flag exists only in the release files, derived at export time from `scripts/enrichments/` and the enrichment source tags (`scripts/paper/enrichment-claims.ts`). The site cannot show or filter on it, and a later export depends on the folder staying as it is. Fix: a nullable boolean on `Claim` (schema migration), a backfill from the same module as an owner-run batch with its own yes (603 claims on 2026-12-24), `scripts/loop-corpus-promoter.sh` setting it on any claim it enriches from then on, and the export reading the column instead of the folder |
| claim texts that were a publisher's cookie notice (found 2026-12-23; **the text went with the batch of 2026-12-25**) | 7 `openalex_v1` claims had the opening of a publisher's cookie notice as their text where the abstract should be (`cmplypinn012bsaqk0pso1mzq`, `cmpm1eil80646safwm091yt2h`, `cmpm363zt112vsadnf2bcyv5d`, `cmpm4hn0y1krssaerem65u129`, `cmpm753272tufsafw1k6xscm3`, `cmpm7x1x036xfsafw13zkowen`, `1d0d87d1-de32-47a2-8649-a0dcf728226d`). The batch `openalex-title-2026-12` replaced the text of all seven with the work's stored title (checked on the release of 2026-12-25, second export: 7 of 7 carry the title, none names a cookie). The first of them has an enrichment history that ends REVERSED, and the 2026-12 re-stamp labelled it REVERSED (owner, 2026-12-23: no exception in the re-stamp). The soft-deletion that the owner had named as a candidate (2026-12-23) is no longer needed for the text. Still open: a scan of the other importers for boilerplate texts |
| `scripts/backfill-epistemic-axis.ts` would put SETTLED back (found 2026-12-23) | The script fills an empty `epistemicAxis` from the legacy fields (`HARD_FACT → SETTLED`). It would have labelled the 23,055 unlabelled undated `nara_catalog_v1` claims SETTLED, the value the 2026-12 correction moved 68,733 of their siblings away from; the correction labelled them RECORDED (part C, 2026-12-24), so the script no longer reaches them. It still fills any claim written without a label, and an importer that writes an undated claim without one leaves the same gap. Retire the script or make it follow the importer's dated convention before anyone runs it, and have the importers set the label on undated claims |
| swapped rows are counted as a change that reads backwards (found 2026-12-23) | 35 curated trajectories store `RECORDED>SETTLED` as row 1 and `SETTLED>RECORDED` as row 2 (class B below). Both the site and the export read rows in `seq` order, so the change they show and count is SETTLED to RECORDED. T1 and T2 counts are right (one change each); the direction is not. The fix is in the seed file's order of the two rows, then a re-seed; stated in the release README |
| enrichment scripts drafted without web access (found 2026-12-24) | The history of `scripts/loop-corpus-promoter.sh` shows three states. On 2026-07-02 and 07-03 the call gave the model no tool (`claude --print`, commit `7a10f6e`: "--print mode doesn't support … tool access") and the prompt asked for addresses it was "confident exist"; web search and page fetching were granted on 2026-07-05 (`b5b86ae`); `scripts/apply-enrichment.ts` checks that an address answers only since 2026-07-12 (`42a5611`). **189 of the 602 scripts in `scripts/enrichments/` date from the first state**: `openfda_labels_v1` 161, `openalex_v1` 15, `congress_bills_tracker_v1` 11, `drugsatfda_v1` 1, `voteview_v1` 1. Their dates, reasons and source addresses were written from the model's recall and nothing checked them: the failure the verifiable-sources rule in `AGENTS.md` was written against, on status rows instead of claims. In the release: 167 of those claims have a later row that names a source, 154 meet T1, 276 counted changes (`docs/paper/figures-for-paper.md` MTH-25; every script with its state in `docs/paper/enrichment-states.csv`). The paper states it (Methods; `docs/paper/decisions.md` 2.13). For the database: fetch every source address of these rows and compare the page with the row's date and reason; where a source does not hold, remove the row and re-stamp the label as a correction batch with its own `/corrections` entry and its own yes. Until then the 140 `openfda_labels_v1` claims that meet T1 through these scripts are the least supported part of the trajectory layer |
| curated trajectories that rest on Wikipedia alone (counted 2026-12-24) | For 2,385 curated trajectories every counted change names a Wikipedia article as the row's source (`seed:human-history-trajectories` 2,348); 1,050 of them have a link to another document with an address, 801 from the source search, and 1,335 have none (TRJ-19, TRJ-20). The 4,209 candidates the source search left pending (`TransitionSourceCandidate`, not in the release) are where to look first; promoting any of them is a DB write with its own yes |
| claim texts that do not state their record (found 2026-12-24, while sorting importers by the form of their text) | Seen in two sampled claims per importer, not counted: `thailand_legislation_v1` has a claim "Thailand enacted: อ่านรายละเอียดกฎหมาย." (a link label, "read the details of the law", where the title should be); `korea_legislation_v1` claims carry the site's name as the title ("the Statutes of the Republic of Korea (Act No. 3732)"); several importers' texts are a designation without a subject ("Republic Act No. 2002", "LEGE nr. 143 din 10 iulie 2008", "Riksdagsskrivelse 2012/13:78"); `chebi_v1` texts keep HTML tags such as `<em>`; some `openalex_v1` texts open with page boilerplate ("Journal Article …") where the abstract should start; `slovenia_legislation_v1` (10 claims) has titles and built sentences side by side. Scan each importer for the pattern and count before fixing; a text correction is a DB write with a `metadata.corrections` entry |
| the glossary's examples differ from the importers' rules (found 2026-12-24) | `app/glossary/page.tsx` gives an enacted law and an issued judgment as examples of RECORDED; the importers label both SETTLED (`PIPELINE_TEMPLATES` in `scripts/ingest-auto-trajectories.ts`). The legend (`components/EpistemicLegend.tsx`) says CONTESTED covers "retracted"; the importers label a retraction REVERSED. The paper quotes the legend and says the data follow the importers' rules. Align the two site texts with the rules, or change the rules; a site change |
| stale comment in the enrichment picker (found 2026-12-24) | `scripts/pick-promotable-claim.ts` still says that the claims store no citation count ("uniformly 0"); that was true on 2026-07-05 and not after the backfill of 2026-07-12 (`scripts/backfill-openalex-citations.ts`): all 318,775 released `openalex_v1` claims carry a count. Remove the comment |
| records held as a list in an importer's script (found 2026-12-24) | Five small importers do not download their records; the records are literals in the script: `nuclear_tests_v1` (202 claims, 42 Wikipedia pages named; `scripts/ingest-nuclear-tests.ts`), `iau_constellations_v1` (88, one IAU page), `solar_system_v1` (28, one NASA or JPL page each), `iau_v1` (5) (all three in `scripts/ingest-astronomy.ts`), `stasi_v1` (2 of the script's 20 entries are in the database; `scripts/ingest-stasi.ts`). The scripts' comments say the entries trace to fetchable pages ("verified manually before ingestion per AGENTS.md rule", "Spot-check anchors before full run"); no record of a check per entry exists, and the first two scripts were committed with a coding assistant's trailer. This is the patent importer's kind of list (`AGENTS.md`, "Curated lists require verifiable sources"). The paper states it (`docs/paper/figures-for-paper.md` MTH-32; `docs/paper/decisions.md` 2.16b). To do: compare every entry (name, date, place, yield; area and genitive; discovery year and discoverer; date of adoption) with its page and record the result per entry; where an entry does not hold, correct or retire the claim as a correction batch with its own yes |
| the registry's name for the tag `manual` (found 2026-12-24) | The pipeline registry names the upstream of `manual` "Manually curated (admin interface)", and the `pipelines` file of the 2026-12-24 release carries that name with licence status `open`. `manual` is the default of `Claim.ingestedBy`; the 23 released claims are the earliest case studies, 22 of them written by scripts (`scripts/seed-case-studies.ts` 14, `scripts/seed-smoking-cancer.ts` 7, `scripts/add-nih-funding-claim-and-lancet-metaedge.ts` 1) and one ("The vermiform appendix is a vestigial organ…", written 2026-05-12, not reviewed) with no script in the repository. Correct the registry entry before the next export; give the 23 a tag of their own if a later release should tell them apart from claims that take the default by accident |
| a contact address in tracked scripts (found 2026-12-24) | The privacy guard of the coding tool refuses shell commands that name `scripts/ingest-hungary-legislation.ts`, `scripts/ingest-voteview-claims.ts`, `scripts/ingest-openalex.ts`, `scripts/backfill-retraction-pub-dates.ts` or `scripts/event-pipelines/nz-repealed-prepend.ts`: its message says that a script named holds the account's email address beside a client identity (it does not say which; none was read). In Build 3 it refused `scripts/ingest-retractions.ts` in the same way. The repository is public and the paper cites it. If the address is a personal one, move it to an environment variable that the scripts read |
| `nuclear_tests_v1`: the list does not hold up against its sources (found 2026-12-24, Build 3; nothing changed) | The 202 claims were compared with the pages they name (`docs/paper/list-check/`; `docs/paper/decisions.md` 2.25). 113 name no page that can be compared: 106 an address of en.wikipedia.org that answers 404, 7 a disambiguation page. Of the 89 with a page, 10 differ from it (13 particulars: a yield 8, a name 3, a place 1, a category 1) and 8 state something the page does not give. Of the 113 without a page, 70 do not match Wikipedia's tables of the country's tests (46 differ in a particular, mostly yield and date; for 24, 20 of them Soviet, the tables have no test of that name or date). `AGENTS.md` describes the list as "All entries sourced to Wikipedia test pages" and "agent-verified"; the registry names "Wikipedia / CTBTO / DOE declassified records" and no claim cites a CTBTO or DOE record. This is the failure that retired `uspto_v1`. **Decided 2026-12-24 (owner): the whole importer is left out of the release by export rule**, as the licence exclusions are (`docs/paper/release-exclusions.csv`, ground `verification`); the result for each of the 202 entries ships in the release's `MANIFEST.json`; a `/corrections` entry is prepared on the paper branch (`app/corrections/page.tsx`, anchor `nuclear-tests-withdrawn`); `AGENTS.md` is corrected. **No deprecation was written**: the 202 claims are VERIFIED in the database and the site shows them as before, so the site and the release differ on this importer until the next two rows are done. Open: re-sourcing the list (next row), and the deprecation of the claims, a correction batch with its own yes under the rule that retired `uspto_v1` |
| re-source the nuclear-test list (owner, 2026-12-24) | Build the list of `nuclear_tests_v1` again from records that can be fetched entry by entry: not from a model's recall, and not from Wikipedia's tables alone, which are not a primary record and have errors of their own (`docs/paper/list-check/README.md` §7). The registry names CTBTO and DOE records as sources and no claim cites one today; find the published record for each country first, and confirm each address by fetching it. Then, per `AGENTS.md` ("Curated lists require verifiable sources"): every entry carries the address of the record that states it; every particular (name, date, place, yield, category) is compared with that record by code before any write, and the result is kept per entry; the 202 claims are corrected or deprecated as a correction batch with its own yes and its own `/corrections` entry; the 106 Source rows without an address get one. Only then is the importer taken off `docs/paper/release-exclusions.csv`, for a later version of the release. The entries to start with are in `docs/paper/list-check/mismatches.md` |
| deploy the `/corrections` entry on the withdrawal before the release is published (2026-12-25) | `README_DATA.md` of the release of 2026-12-25 says that the corrections page records the withdrawal of the nuclear tests. The entry is on the paper branch only. Merge and deploy it before the Zenodo version with these files is published (`docs/paper/before-submission.md`) |
| `who_essential_medicines_v1`: another list held in a script, not checked (found 2026-12-25) | 147 claims in the database come from a list typed into `scripts/ingest-who-essential-medicines.ts` (its header: "Curated list of ~130 core medicines", every entry said to trace to one WHO publication). `AGENTS.md` had it among three scripts "verified by coding agents"; no record of a check exists. The paper's release leaves the importer out on licence grounds, so the list check of Build 3, which read the release files, did not cover it, and the test that finds lists held in scripts (`figures-for-paper.md` MTH-32) runs over released importers only. To do: compare every entry (name, ATC code, section) with the WHO publication and keep the result per entry; run the MTH-32 test over the other eleven importers the release leaves out on licence grounds |
| `nuclear_tests_v1`: 106 Source rows without a URL (found 2026-12-24) | For 106 of the 202 claims the Source row carries no address; the page is named only in the claim's metadata (`sourceUrl`). A reader of the `sources` file has no link for them (`figures-for-paper.md` LST-12) |
| `iau_constellations_v1` and `iau_v1`: dead source addresses (found 2026-12-24) | All 88 constellation claims cite `https://www.iau.org/public/themes/constellations/`, which answers 404, and 4 of the 5 `iau_v1` claims cite IAU addresses that answer 404 (14 dead addresses on 198 claims across the five lists, with the nuclear tests). Against Wikipedia's two tables of the constellations 78 agree in every particular and 10 carry a particular the tables do not give. Fix: the current IAU address, as a source update with its own yes |
| list entries that differ from their own page (found 2026-12-24) | 13 claims state a particular that the page they cite gives otherwise: 10 nuclear tests and 3 bodies of the solar system (for the planets' moons the page now gives a later count). 18 more state a particular the page does not give. Each is in `docs/paper/list-check/mismatches.md` with the passage of the page. 10 addresses answer at another address than the one stored, and one `stasi_v1` claim has no address |
| enrichment rows that their own source does not support (found 2026-12-24, Build 3; nothing changed) | Of the 289 history rows that name a source on the claims of the 189 enrichment scripts drafted without web access, 161 are not supported by the page they name (`docs/paper/enrichment-check/`; `docs/paper/decisions.md` 2.22): the event is not in the text read 78 (31 of them because only an abstract could be read), the address is dead 53, the date differs 18, the address leads to another document 8, refused or unreachable 4. 54 claims lose every counted change that was checked. The Build 4 re-export flags the rows (`unverifiedEnrichment`) and leaves them out of T1 and T2; the rows stay in the database as they are, so the site and the release will differ on these claims unless the rows are flagged or removed there too. To do, each a correction batch with its own yes: flag or remove the 161 rows in the database; or repair them one by one from a source that states the event |
| — dead FDA addresses on enrichment rows | 51 rows of `openfda_labels_v1` claims cite 35 addresses of fda.gov that answer 404 (drug-safety communications and press announcements that have moved); one address of the EMA answers 404 and one of the WHO shows the site's error page. No new address or archived copy was looked for |
| — enrichment rows whose identifier leads to another article | Five DOIs and one PubMed number lead to another article than the one the row names (rows 16, 34, 42, 207, 243, 279 of `docs/paper/enrichment-check/results.csv`); two rows cite a publisher's policy page in place of a notice (rows 23, 26). These read as identifiers a model recalled wrongly |
| — enrichment rows dated otherwise than their source | Row 3 (a House resolution: the row says 2026-05-12, the bill-status file 2026-05-13), row 232 (an approval: 2001-03-20 against 2001-03-22), row 281 (an article: 2012-11-19 against 2012-11-26), and row 15, a retraction dated to the month the article appeared (December 2024) where Crossref dates the notice 2025-06-30. Of the other seven rows dated otherwise, five cite a part of the Code of Federal Regulations for a rule made in another year (rows 52, 104, 148, 164, 194) and two an FDA page that gives another year (rows 152, 155). 7 further rows give a date for an event that the page states without one |
| the registry's source for `hungary_legislation_v1` (found 2026-12-24) | The pipeline registry names the Hungarian National Assembly at `https://mkogy.hu` for the largest legislation importer (69,441 claims); the address did not resolve on 2026-12-24, and the claims' source links are at `njt.jog.gov.hu`. **Decided 2026-12-24 (owner):** the paper names what the claims link to, the Nemzeti Jogszabálytár (`njt.jog.gov.hu`; Table 1, reference `src_njt_hungary`, fetched and confirmed on 2026-12-24), and the registry is fixed later. To do: in `lib/pipelines/registry.ts`, give `hungary_legislation_v1` the database's name and address in place of "Hungarian National Assembly" and `https://mkogy.hu`. Until then the `pipelines` file of the release carries the registry's name; the data dictionary of the 2026-12-25 release says so. To settle with it: the portal's footer reserves all rights in the texts it makes available (seen 2026-12-24), while `docs/paper/upstream-licences.csv` has the importer as `open` on the strength of the Copyright Act's exclusion of legislation; the claims carry the number, date and title of each instrument, not its text, and the portal's terms page was not read |
| the paper's scripts were not type-checked (found 2026-12-24) | `tsconfig.json` excludes `scripts/`, so `npx tsc --noEmit -p .` never read `scripts/paper/*.ts`. `scripts/paper/tsconfig.paper.json` now checks them (`npx tsc -p scripts/paper/tsconfig.paper.json`); the other scripts under `scripts/` are still unchecked. CI does not run the new check |
| labels that rest on an enrichment row its source does not support (found 2026-12-25; nothing changed) | On 87 claims `epistemicAxis` is the status that a row gave which the check of Build 3 did not find supported by the page it names (`docs/paper/figures-for-paper.md` CHK-16). The release marks the row (`unverifiedEnrichment`) and leaves the label as stored; Technical Validation says so. 64 counted changes also store a `fromAxis` that is not the status of the kept row before them, 33 of them because the row before is a marked one (TRJ-25). Fix, as a correction with its own yes: for each of the 87, either find a source that supports the row or take the label back to the status of the latest supported row, with a `metadata.corrections` record and a `/corrections` entry. The 31 rows marked only because the full text could not be read (`full_text_unread`) should be read first |
| the link check does not read the page (found 2026-12-25) | `scripts/paper/url-liveness.ts` records the final status and host of an answer and nothing of the page. 12 answers of the release's two samples ended at the Federal Register's page for blocked clients with status 200 and were counted as resolved until 2026-12-25 (`scripts/paper/liveness-lib.ts`; corrections log 69). What the stored answers cannot show: 153 resolved answers ended at linkinghub.elsevier.com, a publisher's redirect page; 6 at pmc.ncbi.nlm.nih.gov, which a day later answered the same client with a browser check under status 200. The Federal Register and the eCFR tell programs to use their interfaces, which give the same documents. **The owner asked for the run that keeps titles, and it was made on 2026-12-25** (one GET per source; the title and the media type of each answer kept; corrections log 72 to 74; `docs/paper/url-liveness/README.md`). It told 13 more refusals of sample A and 14 of sample B by the title of the page. What is still open after it: (a) an answer of status 500 or more stays unreachable whatever its page says, so 27 answers of sample B and 10 of sample A with status 503 and a page titled "Springer Nature", and 8 of sample A under two titles of a browser check, may be refusals (`docs/paper/decisions.md` 2.57; the owner's to decide); (b) the run keeps a title and nothing else of a page, and no text of an answer with an error status, so a page that answers 200 with "not found" in its text is still counted as resolved, and a title that is the name of a site (199 of the titled answers of sample A) does not show which document was served; (c) the media type is recorded and not compared with what the address names; (d) one kept title carries an entity that the code did not decode ("RePORT &rang; RePORTER" at reporter.nih.gov: `decodeEntities` in `scripts/paper/fetch-lib.ts` does not know `&rang;`); it changes no count |
| moved NASA addresses on two curated trajectories (found 2026-12-25) | Seen in the log of the first Figure 2 selection (`docs/paper/figures/first-draw/fig2-examples-selection.csv`): on `cmqeh3czv000usaeqior23u1v` (`seed:historical-trajectories`) the sources of rows 2 and 3 are PDF files at hq.nasa.gov that now redirect to one index page of nasa.gov, and the source of row 1 redirects to a page at another address of nasa.gov; on `cmqeh3csg000ksaeqbcsgc7jq` the source of row 2, a news article at climate.nasa.gov, redirects to the landing page of science.nasa.gov. The documents were not looked for at their new addresses. The first claim is the Apollo 11 landing. Its label in the release is CONTESTED: its last row, in the community PUBLIC, dates the change to 1976 and to a self-published book that denies the landings, and says in its own reason that the expert community remains settled. Whether one label for a claim should follow a row of the public community is an editorial question for the owner; a reviewer who filters on CONTESTED will meet this claim |
| the census puts the read-only connection string on psql's command line (found 2026-12-25) | `scripts/paper/run-sql.sh` calls `psql "$DB" …`, so while a query runs the string, with its password, stands in the process list of the machine, where any local account can read it. It is the read-only role and a single-user machine, and nothing was printed or logged; the fix is to pass the parts through the environment or a password file (`PGPASSFILE`) so that no secret is an argument |
| the reference check does not compare an entry's kind (found 2026-12-25) | `scripts/paper/references-check.ts check` confirms title, authors and year of an entry against its registry or page, and not the kind (`@article`, `@dataset`, `@unpublished` …), which decides how the entry prints. The kinds of the seven entries that changed in Build 4 were read with `references-check.ts lookup`. Add the comparison to `check` (Crossref `type`, DataCite `resourceTypeGeneral`) |

### Curated trajectories whose label differs from their latest history row (2026-12-23; not touched)

Owner decision 2026-12-23: these 165 claims are listed, stated as a limitation of the release, and left as they are.

**Cause (checked in code and timestamps, 2026-12-23).** A curated trajectory's label does not come from its history.
The seed scripts upsert `epistemicAxis: t.currentAxis` on create and on update
(`scripts/seed-human-history-trajectories.ts` `upsertTrajectory`; the same in `seed-medicine-`, `seed-climate-`,
`seed-historical-` and `seed-trajectories.ts`), so every seed run writes the seed file's `currentAxis` over whatever
the 2026-07-10 stamp had set. 157 of the 165 claims were last updated on 2026-09-03, the last seed run. In the seed
file the `currentAxis` of an entry and the entry's own list of transitions disagree: `trajectory:gulf-of-tonkin-incident-1964`
has `currentAxis: 'SETTLED'` and transitions that end `CONTESTED → REVERSED`; `trajectory:archaeoraptor-forgery-exposed-2000`
has `CONTESTED` and ends `RECORDED → REVERSED`; `trajectory:xiongnu-genetic-structure-2023` has `SETTLED` and one
`RECORDED` row. A re-stamp of these labels would be undone by the next seed run: the fix belongs in the seed files
(correct `currentAxis`, or stop writing the label on update and let the contract stamp it), then one re-stamp.
Read from the database (role `app_ro`) on 2026-12-23. "Latest by date" is the row with the latest `occurredAt`,
placeholder dates left out; "highest seq" is the row the site treats as last (`seq DESC NULLS LAST`). Rows are shown
in `seq` order as `seq date from>to` (`-` = none). Seed names drop the `seed:` prefix.

| class | claims | what it is |
|---|---|---|
| A | 76 | Several rows; date order and `seq` order agree on the last row, and the label is another value. 54 are labelled SETTLED and end REVERSED, 4 CONTESTED and end REVERSED, 2 SETTLED and end ABANDONED: the site shows these 60 as reversed or abandoned (it overrides the label when the last row is a reversal), the stored label does not. The other 16: SETTLED with a last row of RECORDED 7 or CONTESTED 5, CONTESTED → SETTLED 2, REVERSED → SETTLED 1, REVERSED → CONTESTED 1 |
| B | 35 | Two rows stored as `RECORDED>SETTLED` then `SETTLED>RECORDED`: the rows are in swapped order and the label (SETTLED) is the intended end. 25 have both rows in one year (a year-precision date, stored as 1 January, sorts before a day-precision date of the same year); 9 are BCE events stored as CE years, which inverts the order of two BCE dates (the BCE row above); 1 other |
| C | 17 | One row only, and the label is not its `toAxis`: 15 labelled SETTLED and 2 CONTESTED, each with a single RECORDED row |
| D | 34 | The highest-`seq` row equals the label (SETTLED) and carries a placeholder date (1970-01-01), so by date the latest row is the RECORDED one before it. Fixing the placeholder dates (first row of this table) resolves these |
| E | 3 | Other: rows out of date order, or a last row without `seq` |

<details><summary>The 165 claims</summary>

| class | claim | seed | label | latest by date | highest seq | rows |
|---|---|---|---|---|---|---|
| A | `cmqjf2k9q009fsalbg2tqcuuw` | medicine-trajectories | CONTESTED | REVERSED | REVERSED | 1 2009-03-18 SETTLED>CONTESTED; 2 2012-05-01 CONTESTED>REVERSED |
| A | `cmqjxiec803qssaggkqx9vtof` | human-history-trajectories | CONTESTED | REVERSED | REVERSED | 1 1999-11-01 ->RECORDED; 2 2000-02-03 RECORDED>REVERSED |
| A | `cmqkjdt5i00aq8o619x0rjsi4` | human-history-trajectories | CONTESTED | REVERSED | REVERSED | 1 1947-02-01 ->RECORDED; 2 2009-01-01 RECORDED>REVERSED |
| A | `cmqmhebi104sosaqu4mlljmid` | human-history-trajectories | CONTESTED | REVERSED | REVERSED | 1 2000-10-23 ->RECORDED; 2 2000-11-05 RECORDED>REVERSED |
| A | `cmqj7mj87034hsadeqr55ll98` | human-history-trajectories | CONTESTED | SETTLED | SETTLED | 1 2016-07-12 ->RECORDED; 2 2016-07-12 CONTESTED>SETTLED; - 2016-07-12 SETTLED>CONTESTED |
| A | `cmqj9bpjj003esae1z5netkbq` | medicine-trajectories | CONTESTED | SETTLED | SETTLED | 1 2014-02-08 ->RECORDED; 2 2016-04-29 RECORDED>SETTLED; 3 2018-09-20 SETTLED>CONTESTED; 4 2018-09-20 CONTESTED>SETTLED |
| A | `cmqjbpgxs005hsau7njjl3mub` | medicine-trajectories | REVERSED | CONTESTED | CONTESTED | 1 2003-05-05 ->RECORDED; 2 2005-06-17 CONTESTED>REVERSED; 3 2005-10-29 RECORDED>CONTESTED |
| A | `cmqh34ldx00xjsahps44a5rj0` | human-history-trajectories | REVERSED | SETTLED | SETTLED | 1 1431-05-30 ->RECORDED; 2 1456-07-07 RECORDED>REVERSED; 3 1920-05-16 REVERSED>SETTLED |
| A | `cmqhsqqmp00cw8oxht4diltos` | human-history-trajectories | SETTLED | ABANDONED | ABANDONED | 1 1348-10-01 ->RECORDED; 2 1894-06-20 RECORDED>ABANDONED |
| A | `cmqymgo4508khsahic3re5iar` | human-history-trajectories | SETTLED | ABANDONED | ABANDONED | 1 1920-08-10 ->RECORDED; 2 1923-07-24 RECORDED>ABANDONED |
| A | `cmqg9d02o00ansarkzt7b1dga` | human-history-trajectories | SETTLED | CONTESTED | CONTESTED | 1 1258-02-10 ->RECORDED; 2 1258-02-20 RECORDED>SETTLED; 3 2019-01-01 SETTLED>CONTESTED |
| A | `cmqjk5xf003gjsar3nxkulsvh` | human-history-trajectories | SETTLED | CONTESTED | CONTESTED | 1 1953-08-12 ->RECORDED; 2 1953-08-20 RECORDED>SETTLED; 3 1955-11-22 SETTLED>CONTESTED |
| A | `cmqk04iie03pisaht551i2kg9` | human-history-trajectories | SETTLED | CONTESTED | CONTESTED | 1 2010-04-10 ->RECORDED; 2 2011-07-29 RECORDED>SETTLED; 3 2016-02-04 SETTLED>CONTESTED |
| A | `cmqkl79qe00568ovjcb2grtxm` | human-history-trajectories | SETTLED | CONTESTED | CONTESTED | 1 1961-01-01 ->RECORDED; 2 2006-03-17 RECORDED>CONTESTED |
| A | `cmqwsoliz07gwsap3x84gbgjx` | human-history-trajectories | SETTLED | CONTESTED | CONTESTED | 1 2023-12-13 ->RECORDED; 2 2023-12-13 RECORDED>CONTESTED |
| A | `cmqhs63fu01de8otu9ty3t2l0` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2010-08-01 ->OPEN; 2 2019-04-10 OPEN>RECORDED |
| A | `cmqhz6e5501nf8o6xhm736ioi` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0025-01-01 ABANDONED>SETTLED; 2 0237-01-01 RECORDED>ABANDONED; 3 0238-03-07 ABANDONED>RECORDED |
| A | `cmqmgtjuj001psakonxumjyjp` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1978-09-07 ->OPEN; 2 1978-09-29 OPEN>RECORDED |
| A | `cmqy4fp6p03wgsahkcfjzdu48` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1967-07-02 ->OPEN; 2 1973-06-01 OPEN>RECORDED |
| A | `cmqyd7wr408frsamnuh34fb7a` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1999-01-01 ->OPEN; 2 2018-01-24 OPEN>RECORDED |
| A | `cmqyd7x1j08g5samnsz7p1vrj` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2020-01-01 ->OPEN; 2 2021-05-17 OPEN>RECORDED |
| A | `cmqyd7x6k08gcsamnvjpmrn7x` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2023-09-07 ->OPEN; 2 2024-01-20 OPEN>RECORDED |
| A | `cmq7e9x3x000ssa8hkno882mh` | seed-trajectories | SETTLED | REVERSED | REVERSED | 1 1965-08-06 ->RECORDED; 2 1965-08-06 RECORDED>SETTLED; 3 2013-06-25 SETTLED>REVERSED; - 1966-03-07 SETTLED>SETTLED |
| A | `cmqg8xg77009asao0z92x7bbo` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1964-08-04 ->RECORDED; 2 1971-06-13 RECORDED>CONTESTED; 3 2005-11-30 CONTESTED>REVERSED |
| A | `cmqgaqim400fcsakadn1hdge4` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1883-01-29 ->SETTLED; 2 1964-12-07 SETTLED>CONTESTED; 3 1967-06-12 SETTLED>REVERSED |
| A | `cmqgawszv00f6savgehdluj1o` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2003-02-05 ->SETTLED; 2 2004-01-28 SETTLED>CONTESTED; 3 2004-10-06 CONTESTED>REVERSED |
| A | `cmqgbh6ze00gcsa02pmtsqe4f` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1543-06-01 ->RECORDED; 2 1543-06-01 RECORDED>REVERSED |
| A | `cmqgbh74a00gjsa02tvy0uc7n` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1577-11-13 ->RECORDED; 2 1588-01-01 RECORDED>REVERSED |
| A | `cmqgbqs7v00hnsalwph1v250a` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1935-09-15 ->RECORDED; 2 1935-11-14 RECORDED>SETTLED; 3 1945-09-20 SETTLED>REVERSED |
| A | `cmqgksofr00qrsa4c1hrbbwqv` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1936-08-24 ->RECORDED; 2 1936-08-24 RECORDED>SETTLED; 3 1988-06-13 SETTLED>REVERSED |
| A | `cmqgl572o00s6sasyovt15htx` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2003-02-05 ->RECORDED; 2 2003-03-20 RECORDED>SETTLED; 3 2004-10-06 SETTLED>REVERSED |
| A | `cmqhryzk501cw8ogiptceeo8y` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1964-08-04 ->RECORDED; 2 2005-11-30 RECORDED>REVERSED; 3 2005-10-01 REVERSED>SETTLED; 4 2005-10-01 SETTLED>REVERSED |
| A | `cmqhw962f01jx8omao8p1fsyt` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1877-09-01 ->RECORDED; 2 1965-07-15 RECORDED>REVERSED |
| A | `cmqhyyg8n01nc8orgco3315su` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2011-09-23 ->RECORDED; 2 2012-07-12 RECORDED>REVERSED |
| A | `cmqidyypk028c8ootzg4g6h2l` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1835-08-25 ->RECORDED; 2 1835-09-16 RECORDED>REVERSED |
| A | `cmqie6zj9027y8o4x15ln0rg4` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1925-10-16 ->RECORDED; 2 1925-12-01 RECORDED>SETTLED; 3 1936-03-07 SETTLED>REVERSED |
| A | `cmqiigim402e0saqfk9n6bm6c` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1912-12-18 ->RECORDED; 2 1920-01-01 RECORDED>SETTLED; 3 1953-11-21 SETTLED>REVERSED |
| A | `cmqik1v6302essa22rl4k1qfa` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1492-03-31 ->RECORDED; 2 1492-07-31 RECORDED>SETTLED; 3 1968-12-16 SETTLED>REVERSED |
| A | `cmqik1viz02f9sa22ekqiiw20` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1564-01-01 ->RECORDED; 2 1679-04-02 RECORDED>REVERSED |
| A | `cmqipuaxs02nasaydyo8ec2jc` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 0833-04-01 ->SETTLED; 2 0848-01-01 SETTLED>REVERSED |
| A | `cmqj2a2tn02z1sanznecjy8o1` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1142-01-28 ->RECORDED; 2 1162-01-01 RECORDED>REVERSED |
| A | `cmqj6nx1z033gsa3yxnd5l3fu` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1876-12-23 ->RECORDED; 2 1878-02-14 RECORDED>REVERSED |
| A | `cmqj8jdip0316saeahi2hycp2` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1606-05-01 ->RECORDED; 2 1768-01-01 RECORDED>REVERSED |
| A | `cmqj9wm7p0376sajk3rvsilkz` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1936-05-09 ->RECORDED; 2 1941-05-05 RECORDED>REVERSED |
| A | `cmqk7qtwq00b5saymm5t5hwd7` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1923-07-13 ->RECORDED; 2 1995-01-01 RECORDED>REVERSED |
| A | `cmqkdtrfp00btsaw1mwk1udap` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1923-09-01 ->RECORDED; 2 1923-10-01 RECORDED>REVERSED |
| A | `cmqkgw1xw046msachwh8n2y2e` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1985-07-10 ->RECORDED; 2 1985-08-26 RECORDED>CONTESTED; 3 1985-09-22 RECORDED>REVERSED |
| A | `cmqlu3o3m058asaj4jhbxlsad` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1980-05-18 ->RECORDED; 2 1980-05-27 RECORDED>SETTLED; 3 1997-04-17 SETTLED>REVERSED |
| A | `cmqlx4hu7059zsamp3pbuilll` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1923-07-13 ->RECORDED; 2 1924-01-01 RECORDED>SETTLED; 3 1994-11-04 SETTLED>REVERSED |
| A | `cmqmgtjdb0011sakon7hujjsa` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1972-01-30 ->RECORDED; 2 1972-04-18 RECORDED>SETTLED; 3 2010-06-15 SETTLED>REVERSED |
| A | `cmqmpgs0104js8obamfpmufnz` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1876-05-08 ->RECORDED; 2 1981-01-01 RECORDED>REVERSED |
| A | `cmqmxevot01oxsa836u14a2b8` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1990-05-27 ->RECORDED; 2 1990-07-27 RECORDED>REVERSED |
| A | `cmqmzfze400vgsac4ox0hhkws` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1876-11-30 ->RECORDED; 2 2000-01-01 RECORDED>REVERSED |
| A | `cmqnkcmpm04468otmyoatr396` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1965-11-11 ->RECORDED; 2 1965-11-12 RECORDED>CONTESTED; 3 1979-12-11 CONTESTED>REVERSED |
| A | `cmqntzqo306mksa6ccv1e12nx` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1936-05-09 ->RECORDED; 2 1936-06-30 RECORDED>CONTESTED; 3 1941-05-05 CONTESTED>REVERSED |
| A | `cmqnukv3c06mosa15og9tjn1y` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1965-10-11 ->RECORDED; 2 1974-01-01 RECORDED>CONTESTED; 3 2021-09-01 CONTESTED>REVERSED |
| A | `cmqo0iqgm00qnsa73tzn48xpc` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1936-08-24 ->RECORDED; 2 1936-08-24 RECORDED>SETTLED; 3 1988-06-13 SETTLED>REVERSED |
| A | `cmqo1h6cq03fqsablm9ofxxw7` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1992-09-16 ->RECORDED; 2 1992-09-17 RECORDED>REVERSED |
| A | `cmqo44tme00tdsavwjfr1wz7l` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1937-04-06 ->RECORDED; 2 1977-01-01 RECORDED>REVERSED |
| A | `cmqo44trc00tksavwvjim4a8y` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1938-05-01 ->RECORDED; 2 1941-04-26 RECORDED>REVERSED |
| A | `cmqo7xlx403dmsa2ph2b3epsf` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1905-10-16 ->RECORDED; 2 1911-12-12 RECORDED>REVERSED |
| A | `cmqobk9jm05jqsafk8h7lo73d` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1916-04-02 ->RECORDED; 2 2019-12-21 RECORDED>REVERSED |
| A | `cmqobtart003wsaqn01qypvzm` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1962-10-27 ->RECORDED; 2 1966-01-01 RECORDED>SETTLED; 3 2003-02-20 SETTLED>REVERSED |
| A | `cmqobtayw0046saqnd52o6xmd` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1982-06-18 ->RECORDED; 2 1982-07-23 RECORDED>SETTLED; 3 2002-10-01 SETTLED>REVERSED |
| A | `cmqof87zv071esapd37h645gv` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1948-01-17 ->RECORDED; 2 1948-12-19 RECORDED>REVERSED |
| A | `cmqwn7ylh07d08onmh5auyiq0` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1274-06-29 ->RECORDED; 2 1285-01-01 RECORDED>REVERSED |
| A | `cmqwr6yau07fjsawx9lrkxdgq` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1850-09-18 ->RECORDED; 2 1864-06-28 RECORDED>REVERSED |
| A | `cmqwxw2h107jtsax95sg9wpfa` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1556-02-26 ->RECORDED; 2 1556-03-21 RECORDED>REVERSED |
| A | `cmqxaheof07rnsark7vjb0k3m` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2023-07-22 ->RECORDED; 2 2023-08-01 RECORDED>CONTESTED; 3 2023-08-16 CONTESTED>REVERSED |
| A | `cmqxjup0907xw8o3i6j7h7o74` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1960-05-05 ->RECORDED; 2 1960-05-07 RECORDED>REVERSED |
| A | `cmqxtcs0d084asa7ukymqdfti` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1971-09-13 ->RECORDED; 2 1971-09-14 RECORDED>REVERSED |
| A | `cmqxucq7k084msa4e353awzwn` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2010-12-02 ->RECORDED; 2 2012-07-08 RECORDED>REVERSED; - 2025-07-24 REVERSED>REVERSED |
| A | `cmqxucqf8084wsa4evg0ri3n7` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2014-03-17 ->RECORDED; 2 2015-01-30 RECORDED>REVERSED |
| A | `cmqyfqhcu08gysaqmy1un1j9v` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1938-03-13 ->RECORDED; 2 1938-03-15 RECORDED>SETTLED; 3 1988-02-04 SETTLED>REVERSED |
| A | `cmqyn0ez608k3sano8rz2kkpf` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 1960-05-05 ->RECORDED; 2 1960-05-07 RECORDED>REVERSED |
| A | `cmqzoa3k1094g8oc07quaws0v` | human-history-trajectories | SETTLED | REVERSED | REVERSED | 1 2004-10-28 ->RECORDED; 2 2016-03-30 RECORDED>REVERSED |
| B | `cmqgimsxk00m0san2gd2fri5q` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0129-01-01 RECORDED>SETTLED; 2 0294-12-21 SETTLED>RECORDED |
| B | `cmqh42ptp00musaaztv8az8ms` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0014-01-01 RECORDED>SETTLED; 2 0043-12-07 SETTLED>RECORDED |
| B | `cmqh8ictz019esan8gtrtwp04` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0430-01-01 RECORDED>SETTLED; 2 0480-09-01 SETTLED>RECORDED |
| B | `cmqhrs5m801c98ozhixsadmmy` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1939-01-01 RECORDED>SETTLED; 2 1939-02-11 SETTLED>RECORDED |
| B | `cmqhtboat01em8oynyzgrjpdk` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1876-01-01 RECORDED>SETTLED; 2 1876-04-01 SETTLED>RECORDED |
| B | `cmqhurc7301hc8oswz3r41x2u` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1729-01-01 RECORDED>SETTLED; 2 1729-01-09 SETTLED>RECORDED |
| B | `cmqi46jjb01ub8oex38l1zr36` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1884-01-01 RECORDED>SETTLED; 2 1884-01-07 SETTLED>RECORDED |
| B | `cmqibo7lx00f4sa30kvgxl0u1` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1606-01-01 RECORDED>SETTLED; 2 1606-11-11 SETTLED>RECORDED |
| B | `cmqicpslq0259sa5o0lvhfo41` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1958-01-01 RECORDED>SETTLED; 2 1958-01-31 SETTLED>RECORDED |
| B | `cmqix2q6a02o4sawmijj7kmal` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0150-01-01 RECORDED>SETTLED; 2 0432-06-27 SETTLED>RECORDED |
| B | `cmqj2qv9h02zfsag9f2p52drl` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1789-01-01 RECORDED>SETTLED; 2 1789-05-12 SETTLED>RECORDED |
| B | `cmqj2qveg02zmsag946fdd854` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1830-01-01 RECORDED>SETTLED; 2 1830-09-15 SETTLED>RECORDED |
| B | `cmqj314t302zpsazjnfg90mxp` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1933-01-01 RECORDED>SETTLED; 2 1933-05-10 SETTLED>RECORDED |
| B | `cmqj447ob000xsahxy8mjgt0i` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0091-01-01 RECORDED>SETTLED; 2 0479-03-11 SETTLED>RECORDED |
| B | `cmqj9zn8z0044saywe43bfea3` | medicine-trajectories | SETTLED | RECORDED | RECORDED | 1 2003-08-01 RECORDED>SETTLED; 2 2003-08-09 SETTLED>RECORDED |
| B | `cmqje86tc00t2sa7yaktzssen` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1678-11-30 RECORDED>SETTLED; 2 1679-01-01 SETTLED>RECORDED |
| B | `cmqjprdbd03l5sa9tts4l9nj8` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1500-01-01 RECORDED>SETTLED; 2 1500-04-22 SETTLED>RECORDED |
| B | `cmqjztkk303sjsanwpcrbie26` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1966-01-01 RECORDED>SETTLED; 2 1966-04-26 SETTLED>RECORDED |
| B | `cmqk6bt8n03xusaxs571etha3` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0094-01-01 RECORDED>SETTLED; 2 0164-12-14 SETTLED>RECORDED |
| B | `cmqkaynbc0413sa52wr9ryq7f` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1947-01-01 RECORDED>SETTLED; 2 1947-04-18 SETTLED>RECORDED |
| B | `cmqkceilv0015sa5dxj6f568h` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0053-01-01 RECORDED>SETTLED; 2 0053-06-09 SETTLED>RECORDED |
| B | `cmqkg2ggk00bksaclch15x7d9` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1865-01-01 RECORDED>SETTLED; 2 1865-06-29 SETTLED>RECORDED |
| B | `cmqkg3byt00bvsaeq1h5mob5f` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1881-01-01 RECORDED>SETTLED; 2 1881-01-24 SETTLED>RECORDED |
| B | `cmqlc6bqp00fmsapx0v8plvok` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1853-01-01 RECORDED>SETTLED; 2 1853-07-28 SETTLED>RECORDED |
| B | `cmqlc6bvx00ftsapx3i25f0ie` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1876-01-01 RECORDED>SETTLED; 2 1876-02-19 SETTLED>RECORDED |
| B | `cmqlc6c0t00g0sapx9b9s49xx` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1881-01-01 RECORDED>SETTLED; 2 1881-02-24 SETTLED>RECORDED |
| B | `cmqlzsi1z00w88oe486jythxt` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1901-01-01 RECORDED>SETTLED; 2 1901-02-05 SETTLED>RECORDED |
| B | `cmqm121ft003p8oer5irnumx9` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0036-01-01 RECORDED>SETTLED; 2 0036-10-01 SETTLED>RECORDED |
| B | `cmqm5gf8800kxsazrvml8z5zv` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1851-01-01 RECORDED>SETTLED; 2 1851-07-25 SETTLED>RECORDED |
| B | `cmqmy4vp70044sa2cd746khi3` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0121-01-01 RECORDED>SETTLED; 2 0121-04-01 SETTLED>RECORDED |
| B | `cmqn2khvg00ptsa2aeu4lkjuq` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1757-01-01 RECORDED>SETTLED; 2 1757-09-21 SETTLED>RECORDED |
| B | `cmqnv1r7y005isaovg3whc3ia` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0101-01-01 RECORDED>SETTLED; 2 0102-07-01 SETTLED>RECORDED |
| B | `cmqoeba5901ansa0j4cld0qul` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1879-01-01 RECORDED>SETTLED; 2 1879-05-21 SETTLED>RECORDED |
| B | `cmqxdurkm020psapchwy9c3w2` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0150-01-01 RECORDED>SETTLED; 2 0330-06-28 SETTLED>RECORDED |
| B | `cmqyztj1o00er8oes8r1z2b8s` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 0400-01-01 RECORDED>SETTLED; 2 0644-01-01 SETTLED>RECORDED |
| C | `cmqjd7fjz007csa3jexj370qo` | medicine-trajectories | CONTESTED | RECORDED | RECORDED | 1 2022-07-20 ->RECORDED |
| C | `cmtkx2xwl004isa0tz8bv6qbo` | climate-trajectories | CONTESTED | RECORDED | RECORDED | - 2009-12-18 ->RECORDED |
| C | `cmqjqxq4n03mxsak7wbvgydgb` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2009-10-02 ->RECORDED |
| C | `cmqjqxqca03n8sak7qypfooxv` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2019-08-28 ->RECORDED |
| C | `cmqkkax0v03t98o6ongymd5eb` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2023-04-14 ->RECORDED |
| C | `cmqknml7j043z8o8nr6pxa4l2` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2023-03-29 ->RECORDED |
| C | `cmqknmlaw04438o8nsghiz5pa` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2010-04-09 ->RECORDED |
| C | `cmqknmldn04478o8n4kgmjpww` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2003-06-12 ->RECORDED |
| C | `cmqlxs9sv050psa5zgdcvrj1z` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2014-06-26 ->RECORDED |
| C | `cmqnrkkeg0600sa2d9cdd3fv8` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1990-05-31 ->RECORDED |
| C | `cmqnrkkhs0604sa2dqt50ojnm` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1997-12-11 ->RECORDED |
| C | `cmqnrkkkl0608sa2dc0lacjqo` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2003-06-19 ->RECORDED |
| C | `cmqnrkkn9060csa2drb2ppxcz` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2004-11-18 ->RECORDED |
| C | `cmqx3jc3v07opsannzzmqc1wh` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2019-11-12 ->RECORDED |
| C | `cmqx3jccb07p0sannp0skewhd` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 2023-10-02 ->RECORDED |
| C | `cmqyn0ffm08kosanoybp8u5b2` | human-history-trajectories | SETTLED | RECORDED | RECORDED | 1 1975-08-01 ->RECORDED |
| C | `cmtkx2xz7004msa0t0hh9gxnn` | climate-trajectories | SETTLED | RECORDED | RECORDED | - 2021-11-13 ->RECORDED |
| D | `cmqeh3dn4001osaeq8js7s2of` | historical-trajectories | SETTLED | RECORDED | SETTLED | 1 1959-01-01 ->CONTESTED; 2 1961-11-26 CONTESTED>RECORDED; 3 placeholder RECORDED>SETTLED |
| D | `cmqh2yp3400xbsa1s9ybdh5ei` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1223-05-31 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqjfykox00avsaf6q37e8xck` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1969-02-13 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqk6bt3q03xnsaxsc462t3f6` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 0070-08-30 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkbpt3g013gsaaigny2ef8c` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1968-01-01 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkvx5jh04ausa76o01p6ofr` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1908-07-24 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkvx5qd04b1sa76f95hcyjl` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1916-06-10 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkvx5w204b8sa760mel7wft` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1917-12-09 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkvx61h04bfsa76qv6ur2bh` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1923-10-29 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqkvx66a04bmsa76x1og08pr` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1932-09-23 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmql06bxa01mwsak7382ktwuv` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1967-01-05 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqll56bv0223sa2m5259kidt` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1938-01-01 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqllio49022wsaxpquh886wq` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1962-04-21 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqlqz8ai04s9sabb773734l4` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1902-01-13 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqlqz8g204sgsabb6b3ctofu` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1906-08-05 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqlqz8ky04snsabbm7mkkhra` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1916-04-29 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqlqz8us04t1sabb81zy6ehs` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1945-03-22 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqlvvo2a01bvsatmcv0vdf0i` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1533-07-26 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqmgdhof02q7sa4mnju2l2z1` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1925-01-01 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqmmepjd058hsacv751jq6ba` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1916-04-29 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqmmeppe058osacvjhd30lmx` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1917-03-11 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqmmepue058vsacv3rpg84vm` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1924-10-13 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqmmepz90592sacviltoz8fu` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1925-10-31 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqms5sw600glsa9nezc8v09v` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1532-11-16 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqms5tcm00h6sa9njxt4ujxn` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1572-09-24 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnjshi005pv8o45ddah0aae` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1915-04-25 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnjsho705q28o45ls2lxz1o` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1915-01-17 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnjsht205q98o451p1rgx65` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1921-08-23 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnjshxx05qg8o45561gcxkv` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1928-11-01 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnjsi2u05qn8o45o4r8rjof` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1941-08-25 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqnmzsbf06hp8o043jzp2o8z` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1943-09-08 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqokl7x9042gsa8vlcam8m2w` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1966-11-17 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqonqxds00ptsagpzulu5q4d` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1533-11-15 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| D | `cmqonqxl000q0sagpg6vjyfof` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1536-05-06 ->RECORDED; 2 placeholder RECORDED>SETTLED |
| E | `cmqiraq7u02p6saxjw34mlch6` | human-history-trajectories | CONTESTED | REVERSED | CONTESTED | 1 2014-01-30 ->RECORDED; 2 2014-03-10 RECORDED>CONTESTED; 3 2014-04-01 RECORDED>CONTESTED; - 2014-07-02 CONTESTED>REVERSED |
| E | `cmqjbphpv006isau7vknwgfkb` | medicine-trajectories | SETTLED | RECORDED | SETTLED | 1 1963-09-01 ->RECORDED; 2 1963-01-01 RECORDED>SETTLED |
| E | `cmqo03myr00vrsa00ovy5p409` | human-history-trajectories | SETTLED | RECORDED | SETTLED | 1 1857-08-26 ->OPEN; 2 1859-01-01 OPEN>RECORDED; 3 1857-08-26 RECORDED>SETTLED |

</details>

### Abstract text and the licence table's notes (2026-12-25; found in Build 5 of the paper; nothing changed)

- For 218,771 claims of `openalex_v1` and `openalex_journals_v1` the claim text is the opening of the work's
  abstract (500 characters at most). OpenAlex's documentation says it does not distribute abstracts as plain
  text "for legal reasons" (`docs/paper/decisions.md` 2.66). The owner decides what the release does. Whatever
  he decides for the release, the site shows the same texts from the database: changing them there is a write
  with its own dry run, sample and yes. Every claim concerned stores the work's title in `metadata`.
  **Decided on 2026-12-25: the texts are replaced by the stored titles in the database, and the former texts are
  kept nowhere.** The owner applied the batch on 2026-12-25 (15:45 UTC); what it leaves is the next heading.
- `docs/paper/upstream-licences.csv` marks 67 released importers `open`, and 48 of them carry a note. To look
  at when the licence table is next worked on: `worldbank_v1` ("check indicator-level third-party notes for the
  indicators used": not recorded as done), `nobel_v1` ("conditions: do not alter data, no endorsement"), and
  the three importers whose terms page could not be fetched and was read through a search summary
  (`eec_council_v1`, `eu_legislation_v1`, `luxembourg_legislation_v1`) (`docs/paper/decisions.md` 2.67).
  **Owner, 2026-12-25: `worldbank_v1` and `nobel_v1` are `unclear` in the release** (set in the licence table
  for the export of Build 6b). The World Bank check and the Nobel condition are his
  (`docs/paper/before-submission.md`, Licences); the three read through a search summary are still `open`.

### The text of the OpenAlex claims: what the correction batch leaves (2026-12-25; applied by the owner that day, 15:45 UTC)

Batch `openalex-title-2026-12` (`scripts/paper/corrections/README.md`, last section; `docs/paper/decisions.md`
2f, 2g). The script changed the text, one metadata entry and `updatedAt` of 218,771 claims, and the check
afterwards through `app_ro` found what the dry run said it would. These things it did not do; each is a change
of its own, with its own yes. The owner's answers of 2026-12-25 are marked.

- **The importer.** Its script was not read (the coding tool's privacy guard refuses the file) and not changed.
  Read from the records and from two comparisons with OpenAlex, it takes a work's abstract as the claim's text
  where the record has one, cut at 500 characters, and the title otherwise. Before it runs again: make it take
  the title. If it updates existing claims, a run as it is would put the abstract openings back.
  **Owner, 2026-12-25: later.** Nothing scheduled runs it (`docs/paper/decisions.md` 2.76).
- **Embeddings.** The 218,771 vectors in `ClaimEmbedding` were computed from the former texts on 2026-07-15.
  After the write, `scripts/backfill-embeddings.ts` computes them again (it skips a claim whose content hash is
  unchanged); an estimate from the title lengths is 8 million tokens, under US$0.25. Until then semantic search
  matches these claims by what their abstracts said. Checked after the write: all 218,771 vectors are still
  those of 2026-07-15.
- **Tags of statistical methods.** `scripts/enrich-stat-methods.ts` reads the title and the claim's text. 17,113
  of the claims carry tags found that way. It leaves a tagged claim alone unless it is run with `--force`; run
  so after the write, it reads the title twice and would drop the tags that came from the abstract. The page `/statistics/explorer` says "Detection is regex over title +
  abstract"; after the write the database holds no abstract to detect in.
- **Quotations in reasons.** 16 `ClaimStatusHistory` rows on 15 claims and 3 `BookClaimMatch` rows quote 40 to
  about 240 characters of a former text in their `reason`; the dry run of the batch names them
  (`scripts/paper/corrections/out/2026-12-openalex-title.dryrun.out`, section 4). Left as they are. The 15
  enrichment scripts in `scripts/enrichments/` hold the same reasons.
- **Titles as stored.** Of the 218,771 titles, 6,850 carry markup (`<i>`, `<sub>`, MathML), 918 an HTML entity and
  63 are longer than 500 characters; the 125,691 claims that already had the title as their text have the same
  kinds. Whether a claim's text should be a cleaned title is a question for all 344,462.
  **Owner, 2026-12-25: the titles go in as stored, and cleaning them is an item for later.** The item: decide
  what a cleaned title is (markup removed or converted, entities decoded, a limit on length or none), apply it
  to all 344,462 claims of the two importers as a correction batch with its own dry run, sample and yes, and
  make the importer write the same form.
- **Copies elsewhere.** Version 1.0.0 at Zenodo is a dump of the whole database published on 2026-09-30, after
  these claims were imported; it was not inspected. The export folders `~/er-export/release-2026-12-24` and
  `-25` hold the former texts (the export made after the write is in a folder of its own and does not). So do
  the server's backups. **Later on 2026-12-25** (`docs/paper/decisions.md` 2.101, 2.102): `release-2026-12-25`
  was deleted on the owner's word; `release-2026-12-24` is kept; and a third folder holds all 218,771 former
  texts, the rehearsal export `~/er-export/rehearsal-2026-10-24`, which the lines above did not name. The cache
  of the enrichment check, `~/er-export/enrichment-check/`, holds passages of 35 of the claims in 54 files (the
  items of the check, and records fetched from Crossref, PubMed and publishers' pages). All of these are on his
  machine only. In the table's files, autovacuum ran 4 minutes after the write; a vacuum frees the space
  of superseded row versions for reuse and does not overwrite it, so pieces can remain until that space is used
  again. The sample folder of Build 6a (`~/er-export/corrections-2026-12-openalex-title/`: a PDF with 50 present
  texts and 140 answers of OpenAlex) was deleted on the owner's word on 2026-12-25. In the
  repository, on `main`: `findings/b15-error-audit/worksheet-openalex-baseline.md` (55 claims),
  `docs/archive/fable-cover-prompt.md` (37), `tests/search-eval/bootstrap-review.json` (30).
  **Counted again on 2026-12-25, after the second export** (`docs/paper/decisions.md` 2.95): for each of the
  218,771 claims a passage of 80 plain characters of the former text that the title does not hold (209,750
  claims have one) was looked for in every file of the working tree and in every version of a file that the
  paper branch added to `main`. Nothing was changed and nothing removed. On `main`, in files older than the
  paper: `scripts/citation-mismatches-signal.csv` (75 claims), `findings/b15-error-audit/worksheet-openalex-baseline.md`
  (66) and `worksheet-openalex-enrichment.md` (1), `docs/archive/fable-cover-prompt.md` (38),
  `tests/search-eval/bootstrap-review.json` (28), three scripts in `scripts/enrichments/` (1 each),
  `scripts/seed-medicine-trajectories.ts` (1). On the paper branch, in files as they are now: the dry-run
  records of the two batches of 2026-12-24, which print sample rows with their text
  (`scripts/paper/corrections/out/2026-12-axis-restamp.dryrun.out`, 33 claims; `2026-12-undated-axis.dryrun.out`, 1),
  and one row of `docs/paper/enrichment-check/results.csv` and of `verdicts.jsonl`, which quotes a passage read
  from a source. In earlier versions of files of the paper branch, which stay in its history: the annotation
  sample (`docs/paper/annotation/sample.csv`, 45 claims in 2 versions), and one example text in each of
  `docs/paper/figures-for-paper.md`, `docs/paper/release-figures.json`, `docs/paper/annotation/guidelines.md`
  and this file. In all, 80 claims in the history of the paper branch. The branch is pushed and the repository
  is public; taking a text out of the history means rewriting it, which the links of the corrections page to two
  of its commits do not survive (`docs/paper/tag-plan.md`). The owner's call.
  **Counted a third time on 2026-12-25, over everything the public repository serves**
  (`scripts/paper/corrections/scan-former-texts.py`; `docs/paper/decisions.md` 2.100): every file and every
  version of a file that the remote branches and the tags reach, 6,831 in all. 214 of them hold a passage, of
  290 distinct claims: 211 claims in the nine files of `main` named above as they are now, 245 in 13 files of
  the paper branch as it is now. The corrections entry of the batch says "at least 290" since that day
  (`docs/paper/decisions.md` 2.99). Still nothing was taken out.
- **One claim text with an email address is left** after the write: `mesh_v1`, `cmph7j4640ak9pl1xzpq4c5xq`. The
  other 133 of the 134 go with the batch.
