# Staying inside the Vercel Hobby limits

Branch `vercel/hobby-limits`, made from `main` at `946a1d4` on 2026-12-23. **Prepared for the owner's review.
Not pushed, not deployed, no PR.** The account is paused, so nothing here was tried on Vercel: section 4 says
what was checked on a local production build, section 5 what could not be checked.

The analysis behind the list of changes is in `LATER.md` §4 on the branch `paper/scientific-data` ("Vercel
Hobby: what uses function CPU"). Section 1 repeats what a reader of this branch needs from it.

## 1. Why

The team was paused on 2026-11-26 for exceeding the Hobby allowance of function CPU ("Fluid Active CPU"). The
owner is not upgrading. From Vercel's documentation, read on 2026-12-23:

| Included on Hobby, per month | Amount |
|---|---|
| Active CPU | 4 CPU-hours (14,400 CPU-seconds, 480 a day) |
| Function invocations | 1,000,000 |
| CDN requests | 1,000,000 |
| Fast Origin Transfer (data between the CDN and functions) | 10 GB |
| Fast Data Transfer (data between the CDN and visitors) | 100 GB |

- Active CPU is the time code runs, middleware included. Waiting for the database does not count.
- The middleware runs before the CDN cache is consulted, so a request served from the cache still costs one
  invocation.
- Fast Origin Transfer counts the headers and body of every function response. A page rendered for the ISR
  cache is rendered by a function. "If using Middleware, it is possible to accrue Fast Origin Transfer twice for
  a single Function request."
- Requests that the firewall denies, challenges or rate-limits "don't incur Fast Data Transfer or CDN Requests".
- Over a limit, "you will have to wait until 30 days have passed", and a paused team "won't resume
  automatically when that period ends": check the dashboard on 2026-12-26.

**No usage data was seen.** The ranking of costs is URL counts times the work one request does, read from the
code and measured on a laptop, not taken from Vercel. With no visitors the requests come from crawlers and
link-preview bots, and this is what the site handed them (read-only counts of 2026-12-23):

| URL family | URLs | One request before this branch |
|---|---:|---|
| `/settling-curve?t=<id>` | 240,983, one linked from each claim page with two or more history rows | never cached; read the whole curated list from the cache and shipped it: about 3.7 MB a response |
| `/claims/<id>` | 1,579,633 listed in the sitemap, in 32 files | cached, but for one hour only (the root layout's corpus count capped every page) |
| `/receipts/<id>` | 1,821,600 | as the claim page; `noindex`, which a crawler learns only by fetching the page |
| `/votes/<id>` | about 113,000 | rendered on every request |
| `/members/<id>` | at most 7,409, times their pages | rendered on every request with about nine queries, none cached |

14,400 CPU-seconds over the 1,579,633 advertised claim pages is 9 ms a page. One crawler fetching each of them
once a month is more than the 1,000,000 invocations. And 10 GB of Fast Origin Transfer is about 2,700 responses
of 3.7 MB.

## 2. The seven changes

| # | Change | On this branch | Files |
|---|---|---|---|
| 1 | Bot rules in the Vercel dashboard | **Owner's action, no code.** Checklist in section 3 | — |
| 2 | `/settling-curve`: the dear `?t=` request | **Done in a lighter form than listed** (2.2) | `app/settling-curve/page.tsx`, `SettlingCurve.tsx` |
| 3 | `robots.txt`: close query URLs, receipts, embeds | Done as listed | `app/robots.ts` |
| 4 | Sitemap without the claim files | Done as listed | `app/sitemap.ts` |
| 5 | Longer cache lifetimes | Done as listed, **but the 30 days do not take effect** (2.5) | `lib/corpus.ts`, `app/claims/[id]/page.tsx`, `app/receipts/[id]/page.tsx` |
| 6 | Vote and member pages | Done as listed | `app/votes/[id]/page.tsx`, `lib/member-aggregates.ts` (new), `app/members/[memberId]/*` |
| 7 | Crons | Done as listed | `vercel.json`, `docs/runbooks/search.md`, `docs/runbooks/costs.md` |

Change 8 of the list (the middleware matcher) was not asked for and is not touched. `middleware.ts`, the
security headers and the auth code are unchanged. Tests: `tests/unit/hobby-limits.test.ts` and
`tests/unit/member-aggregates.test.ts` (new), `tests/unit/robots.test.ts` (extended).

### 2.2 Change 2, and why it is not the cached page of the list

**Listed:** make `/settling-curve` a cached page: take `?t=` out of `generateMetadata`, drop `force-dynamic`,
share by permalink.

**Done instead:** the page is still rendered per request, but a request with `?t=` no longer loads the curated
list or ships it in the page. A deep link opens the detail view, which does not show the grid; the browser
loads the list from `/api/trajectories`, as it always did after the page appeared. Measured on the local build:

| Response | Before | Now |
|---|---:|---:|
| `/settling-curve?t=<curated slug>` | about 3.7 MB | 27,529 bytes |
| `/settling-curve?t=<claim id>` | about 3.7 MB | 27,601 bytes |

The old response was not measured on `main`. It carried the list that the bare page still carries: that page
is 3,736,757 bytes with the grid's HTML, and a build that ships the list without the grid gave 3,645,296 bytes.

The share card of a `?t=` URL is unchanged (canonical on the permalink, its own image). Two more edits follow
from the empty list. The share button gives the permalink `/settling-curve/<id>`, which has its own card;
`robots.txt` now closes every URL with a query string to preview bots. And the "Open receipt" link of a
raw-claim deep link waits until the list is in, because a curated slug is not a claim id.

**Why not the cached page.** The page reads its own query string in the browser. On `/retraction-explorer` and
`/corrections` that pattern caused the navigation bug of front door phase 6, fixed there by rendering per
request. The cached form was built once to see (a throwaway build, not on this branch):

| Checked in a headless browser | Cached form | This branch |
|---|---|---|
| Open `/settling-curve?t=continental-drift`, go to Search by the nav, click "Settling Curve" in the nav | lands on `/settling-curve?t=continental-drift` | lands on `/settling-curve` |
| The same from `/settling-curve?status=REVERSED` | lands on `/settling-curve?status=REVERSED` | lands on `/settling-curve` |
| Share card of a `?t=` URL | the generic card, canonical `/settling-curve` | the trajectory's card |
| Grid in the HTML of `/settling-curve` | none (309 characters of text; the response is still 3.6 MB) | present |

So the cached form is served from the cache for every URL (`x-nextjs-cache: HIT`), and breaks the first link
of the top nav after any deep link (for five minutes, by the phase 6 notes; the check here ran within seconds).

**What the lighter form gives up.**
- A `?t=` request is still a function call, a small one. After change 3 a crawler that keeps to `robots.txt`
  does not request these URLs, and after change 1 the AI crawlers do not reach the application.
- On a curated deep link the title appears when the detail request returns; before, it was in the HTML.
- On a raw-claim deep link the "Open receipt" link appears when the list has loaded; before, at once.
- The bare `/settling-curve` still renders per request with the list (3.7 MB). It is one URL.

**If the owner wants the cached page after all:** move the detail view's deep link off the query string (a
path or a hash) so that the page no longer reads its query, restructure the client component so the grid is in
the prerendered HTML, and confirm on a preview deployment that a `?t=` URL is a cache hit.

### 2.3 Change 3: robots.txt

Added to the `Disallow` list: `/*?` (every URL with a query string), `/receipts/`, `/embed/`.
`Allow: /api/og/` stays and still wins for the card images with `?id=`: under RFC 9309 the longest matching
rule decides, and `/api/og/` is longer than `/*?`. The test file checks 12 crawlable and 22 disallowed paths
against the file as Next serves it.

What it gives up:
- A preview bot that obeys `robots.txt` shows no card for a URL with a query string. The share button no longer
  produces one; `?t=` links posted earlier lose their card on those platforms.
- A crawler can no longer see that a receipt page is `noindex`. A search engine may list a receipt URL it finds
  through a link, without content. The claim pages link to their receipts.
- `robots.txt` does not stop a crawler that ignores it. Change 1 does.

### 2.4 Change 4: sitemap

`/sitemap.xml` now lists two files: `static` (5,837 URLs: the static pages and the 5,696 curated trajectories)
and `topics` (460 URLs). The 32 claim files are gone, and `/sitemap/claims-N.xml` answers 404. The index route
takes its list from the same function, so the two cannot drift.

What it gives up: a crawler finds a bulk record page only through a link. Most bulk record pages will no longer
be crawled; they stay public and indexable. Crawlers that already hold the 1.58 million URLs will keep
revisiting them for a while.

### 2.5 Change 5: cache lifetimes, and why claim pages still live one day

Done as listed: the three caches of `lib/corpus.ts` go from one hour to one day, and the claim and receipt
pages declare 30 days.

**The 30 days do not take effect.** Next gives a route the shortest lifetime of anything read while it renders
(`node_modules/next/dist/server/web/spec-extension/unstable-cache.js`: a numeric `revalidate` lowers the
route's). The root layout reads `corpusCount()` on every page. Before this branch that capped every cached page
at one hour, whatever it declared; now the cap is one day. Measured on the local build: a claim page that
declares 2,592,000 seconds is served with `s-maxage=86400`, and so is `/about`, which declares nothing. So a
claim page lives one day: 24 times longer than before, not 30 days. The code comments say so.

To make the 30 days real, the count in the layout must stop capping the route. Two ways, neither applied:

| Way | Effect | Cost |
|---|---|---|
| Cache the three corpus figures for 30 days as well | every page lives as long as it declares | after a data change the public count can lag up to 30 days on any page; Vercel's Data Cache outlives a deployment, so it needs a manual purge |
| Cache the count with `revalidate: false` under a key that carries the UTC date | claim pages live 30 days; a page shows the count of the day it was rendered | pages with no `revalidate` of their own (`/about`, `/methodology`, …) keep the count of the last deployment until the next one |

How much it matters: a longer lifetime saves a render only when a second request for the same page comes inside
the window. With 1.76 million claim pages and a few crawlers that is the smaller effect; the number of crawler
requests (changes 1, 3, 4) is the larger one.

After a data change, counts and pages follow within a day, or at once with "Redeploy without build cache"
(STATUS.md). Nothing in the code calls `revalidateTag`.

### 2.6 Change 6: vote and member pages

- `/votes/[id]` gets an empty `generateStaticParams`, which is what makes Next cache a dynamic route at run
  time; its `revalidate` goes from 3,600 (which never applied) to 86,400. Measured: the first request renders
  (`MISS`), the second is served from the cache (`HIT`). An unknown id is a 404, cached like a page.
- `/members/[memberId]` reads `?page=`, so it stays rendered per request (its `revalidate = 600` never applied
  and is removed). Its aggregates are cached for a day in `lib/member-aggregates.ts`: the six counts and the
  party-unity join of the page (one entry per member), the landmark party unity (per member) and the peer
  medians of the ideology section (per Congress, chamber and party). The page checks `isPublicMember()` first,
  uncached, so a made-up id writes no cache entry. The paged list of votes and the row queries of the two
  sections still run per request. One member's figures on the page were compared with an independent read-only
  query: total 731, yea 440, nay 277, Senate 595, House 136, all equal.

What it gives up: a member's counts lag a correction by up to a day.

### 2.7 Change 7: crons

`vercel.json` keeps the weekly `topic-alerts`. `embed-incremental` and `reconcile-pipelines` are off the
schedule: both answer 503 while the site is read-only (`ALLOW_EDITS` unset, the launch state), so a daily run
did nothing but count as an invocation. The routes stay; run them by hand in an editing session
(`docs/runbooks/search.md`, updated). Before running `embed-incremental` after a bulk correction, cap its
query: it loads every claim updated in the last 25 hours without a limit.

## 3. Change 1: the dashboard checklist (owner)

No code. In the Vercel dashboard, project → Firewall → Rules → Bot Management:

1. Set both rules to **Log** first, before anything is deployed, and look at a day of traffic.
2. **AI Bots**: Deny. AI training crawlers no longer read the site (the data stay on Zenodo). Owner's call.
3. **Bot Protection**: Challenge. Verified search and preview bots pass.
4. A denied or challenged request does not count as a CDN request, and a denied one never reaches the
   application. This is the only change that also stops crawlers that ignore `robots.txt`.

## 4. What was checked here

On 2026-12-23, on a production build of this branch (`CIRCLE_NODE_TOTAL=2 npm run build`, then `next start`)
with the read-only database role:

| Check | Result |
|---|---|
| `npm test` | exit 0; 44 files, 788 tests passed, 1 skipped |
| `npx tsc --noEmit` | exit 0 |
| `npx eslint . --ignore-pattern 'logs/**'` | 0 errors, 217 warnings (the baseline) |
| Build | exit 0; `/votes/[id]` is built as a cached-on-demand route; `/sitemap/` has `static.xml` and `topics.xml`; static pages show a one-day lifetime where they showed one hour |
| `robots.txt` as served | the three new `Disallow` lines; `Allow: /api/og/` kept |
| `/sitemap.xml`, `/sitemap/static.xml`, `/sitemap/topics.xml`, `/sitemap/claims-0.xml` | two entries; 5,837 URLs, none a claim page; 460 URLs; 404 |
| Vote, claim and receipt pages, twice each | `MISS` then `HIT`, `s-maxage=86400` |
| Member page, page 2, a made-up id | 200, 200, 404; the figures as in 2.6 |
| Headless browser, 13 checks on the explorer | all pass: deep links open the detail view, the list loads afterwards, a card click works, the share URL is the permalink, the nav link returns to the bare page |

Sizes of one response on the local build (the body as the server sends it, and gzipped):

| URL | Bytes | Gzipped | Cached |
|---|---:|---:|---|
| `/settling-curve` | 3,736,757 | 768,697 | no |
| `/settling-curve?t=<id>` | 27,529 | 5,754 | no |
| `/api/trajectories` (the list the explorer loads; not changed) | 5,975,947 | 960,299 | CDN, one hour |
| `/votes/<id>` with member rows | 436,366 | 29,525 | one day |
| `/votes/<id>` without member rows | 27,528 | 5,202 | one day |
| `/members/<id>` | 205,789 | 18,116 | no |
| `/claims/<id>` | 43,570 | 9,071 | one day |
| `/receipts/<id>` | 22,431 | 4,658 | one day |
| `/settling-curve/<slug>` | 43,043 | 7,526 | one day |

## 5. What could not be checked here

- Anything that depends on Vercel: `x-vercel-cache`, the Data Cache across deployments, how long an ISR page is
  kept, the firewall rules, the usage figures.
- Real crawler behaviour after the `robots.txt` and sitemap changes.
- The CPU a request costs on Vercel. Section 4 gives response sizes and cache status, not CPU.
- Whether Fast Origin Transfer is counted before or after compression. Vercel's page says headers and body; the
  table above has both sizes.

## 6. What stays expensive after this branch

Not asked for and not changed. Measured or counted on 2026-12-23.

- **Vote pages are large.** A roll call with its member rows is 436 kB. If the transfer is counted on the body
  as sent, 10 GB of Fast Origin Transfer is about 23,000 first renders of such pages a month, and there are
  about 113,000 vote pages. They are out of the sitemap and open in `robots.txt`.
- **Member pages are rendered per request**, 206 kB each. Moving the page number out of the query string would
  let them be cached.
- **Claim pages** are 44 kB: 10 GB is about 230,000 first renders a month, fewer than the 1,000,000
  invocations allow.
- **A browser sends 28 requests for one view of a claim page**, besides static files: the page, three API
  calls, and 24 prefetches: 22 for the site's navigation links (`/`, `/search`, `/about`, `/reversals`,
  `/split-ledger`, `/retraction-explorer`, `/opinions`, `/settling-curve`) and 2 for "View settling curve".
  Each is a middleware invocation, and 12 of the prefetches go to pages rendered per request.
  `prefetch={false}` on those links would remove them. Crawlers that do not run scripts send none of this.
- **The middleware runs on every request**, cache hits included (change 8 of the list).

## 7. Order when the account is back

1. Bot rules on Log (section 3) before any deployment.
2. Deploy `main` with this branch merged. The production deployment on record is the one of 2026-10-13, which
   has every pattern of section 1 and the SCOTUS cron.
3. After three days read Usage (Active CPU, invocations, Fast Origin Transfer) and Firewall → Traffic by bot
   and by path. Hobby keeps 12 hours of per-route figures, so look soon.
4. If the figures still do not fit: with the middleware in front of every request, 1,000,000 invocations a
   month is the ceiling whatever is cached. The ways past it are to take the public claim and receipt pages out
   of the middleware matcher (they need no gate while `SITE_PASSWORD` is unset; in private mode they would
   bypass it, so that is a security-model decision) or to serve those pages from another host.

## 8. Decisions for the owner

1. Change 2: keep the lighter form, or ask for the cached page with the work it needs (2.2).
2. Change 5: one day for claim pages as it stands, or one of the two ways to 30 days (2.5).
3. Change 1: whether AI crawlers are denied.
4. Vote pages: leave them open to crawlers, close `/votes/` detail pages in `robots.txt`, or slim the page
   (section 6).
5. Prefetching: whether to switch it off on the navigation links and on "View settling curve" (section 6).
6. `/votes/[id]` at one day: say if it should be shorter.

## 9. Undo

Each change is its own set of files (table in section 2), so `git checkout main -- <files>` undoes one without
the others. Two go together: the share button and the "Open receipt" gate in `SettlingCurve.tsx` belong to the
empty list in `app/settling-curve/page.tsx`. The tests in `tests/unit/hobby-limits.test.ts` name the change
each one guards.
