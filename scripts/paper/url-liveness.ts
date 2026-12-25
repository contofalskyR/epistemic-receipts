/**
 * url-liveness.ts — does a Source.url still resolve? A seeded sample of
 * Source URLs, stratified by the pipeline of the claim they support, each
 * requested with GET; the title of an HTML answer is kept. For docs/paper
 * Technical Validation. Writes only local files.
 *
 * The released dataset (the paper's figures): sample from the files of an export.
 *   npx tsx scripts/paper/url-liveness.ts --export ~/er-export/<date>                    # 1,000 Edge-linked URLs
 *   npx tsx scripts/paper/url-liveness.ts --export ~/er-export/<date> --markers --n 300  # transition marker sources
 *   npx tsx scripts/paper/url-liveness.ts --export ~/er-export/<date> --plan             # print the sample, request nothing
 *   npx tsx scripts/paper/url-liveness.ts --release --summary [--markers]                # rebuild a summary from its CSV
 *     For the release, the rebuild leaves out the URLs of an importer that the release has left out since the run
 *     (docs/paper/release-exclusions.csv). The results file keeps every row that was checked; the summary says how
 *     many are not in its tables. No request is made.
 * Output: docs/paper/url-liveness/results-release[-markers].csv + summary-release[-markers].md
 * (--out-dir <dir> writes elsewhere).
 *
 * How an answer is sorted into resolve, bot-refused, gone or unreachable is in scripts/paper/liveness-lib.ts.
 * Three runs are on record (docs/paper/url-liveness/README.md):
 *   2026-10-24  the corpus, read from the database; HEAD, then GET where HEAD was refused; no page was read.
 *   2026-12-24  the first export of the release; the same requests. Kept in run-2026-12-24/. An answer that
 *               ends at a site's page for blocked clients has counted as bot-refused since 2026-12-25, and the
 *               two summaries of that run were rebuilt with that rule, and say so.
 *   2026-12-25  the release files; GET alone, and the title of the page that answered is kept (owner,
 *               2026-12-25: "re-run the link check on the release files with the same client name, recording
 *               page titles"). An answer whose title is that of a page for blocked clients is bot-refused.
 * The results of a run say which it is: only those of the third carry the columns content_type and title.
 *
 * The corpus (the 2026-10-24 run, before the release rule; kept as the record of that run, and so are its two
 * summaries, which were written with the rule of that day and have not been rebuilt):
 * reads the DB through app_ro (read-only session).
 *   npx tsx scripts/paper/url-liveness.ts                 # sample 1,000, seed "er-paper-2026-10"
 *   npx tsx scripts/paper/url-liveness.ts --n 1000 --seed er-paper-2026-10
 *   npx tsx scripts/paper/url-liveness.ts --summary       # rebuild the summary from results.csv
 *   npx tsx scripts/paper/url-liveness.ts --markers --n 300   # transition marker sources instead
 *
 * Sample: Sources with an http(s) URL, linked by a non-deleted Edge to a corpus
 * claim, assigned to that claim's pipeline (a Source on several pipelines counts
 * once, for the first pipeline in md5 order). Every pipeline gets min(3, its
 * URLs); the rest of n is split in proportion to each pipeline's URL count.
 * Order within a pipeline is md5(source id || seed), so a rerun with the same
 * seed draws the same rows (until the data change). With --export the same rule
 * runs over the release files (edges, sources, claims, pipelines), so only released
 * claims count, and the weights are the released claims of each pipeline.
 *
 * Politeness: one request at a time per host, ≥ 1.5 s from the start of one to the
 * start of the next; 6 hosts at a time; 10 s for an answer to begin; a User-Agent that
 * says what the client is (--user-agent; the default names no project). Redirects are
 * followed and the final status is recorded. One request per address, with GET; where
 * no answer comes (a timeout, a network or TLS error) the address is asked once more.
 * Of an answer that says it is HTML, at most 256 kB are read, for the page's title;
 * the body of any other answer is not read. (The runs before 2026-12-25 sent HEAD and
 * fell back to GET on 403/405/400/501 or a network error, and read no body.)
 *
 * --markers samples instead the Sources attached to transitions (ClaimStatusHistory
 * rows after a claim's first, sourceId non-null): the evidence behind the T1
 * trajectory count, which the Edge-based sample barely reaches. Same allocation,
 * by the transition's claim pipeline.
 *
 * Output: docs/paper/url-liveness/results.csv + summary.md (results-markers.csv +
 * summary-markers.md with --markers). Nothing is written to the database.
 */
import { config as loadEnv } from "dotenv";
import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { Pool } from "pg";
import { request as get } from "./liveness-fetch";
import { BUCKETS, atBlockPage, bucket, categoryNote, refusedWithSuccess, type Bucket } from "./liveness-lib";
import { readExclusions } from "./release-inputs";

loadEnv({ path: ".env.local", quiet: true });

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const N = Number(opt("n", "1000"));
const SEED = opt("seed", "er-paper-2026-10");
const OUT_DIR = opt("out-dir", "docs/paper/url-liveness");
const MARKERS = argv.includes("--markers");
const EXPORT = argv.includes("--export") ? opt("export", "") : undefined;
const RELEASE = EXPORT !== undefined || argv.includes("--release");
const PLAN = argv.includes("--plan");
const SUFFIX = `${RELEASE ? "-release" : ""}${MARKERS ? "-markers" : ""}`;
const RESULTS = `${OUT_DIR}/results${SUFFIX}.csv`;
const SUMMARY = `${OUT_DIR}/summary${SUFFIX}.md`;
const TIMEOUT_MS = 10_000;
const HOST_GAP_MS = 1_500;
const HOST_PARALLEL = 6;
// How much of an HTML answer is read for its title, and how long the reading may take once the answer has begun.
const TITLE_BYTES = 262_144;
const BODY_MS = 10_000;
// What the client calls itself to the hosts. The default says what it is and names no project or person;
// --user-agent "<name> (+<contact URL>)" identifies the requester, as the corpus run of 2026-10-24 did
// ("EpistemicReceipts-LinkCheck/1.0", with the site's methodology page as contact).
const UA = opt("user-agent", "link-check/1.0 (research link-rot audit; one request per host at a time)");

type Row = { pipeline: string; source_id: string; url: string; pipeline_urls: number; pipeline_claims: number };
type Result = Row & {
  method: string; status: number | null; final_host: string; redirected: boolean; error: string; ms: number; checked_at: string;
  // Only in the results of a run that read the page (2026-12-25 on): the media type the answer states, the title
  // of an HTML answer, why there is none, and how the run's own summary sorted the answer.
  content_type?: string; title?: string; title_note?: string; outcome?: string;
};

const SAMPLE_SQL = `
  WITH su AS (
    SELECT DISTINCT ON (s.id) c."ingestedBy" AS pipeline, s.id AS source_id, s.url
    FROM "Edge" e
    JOIN "Claim" c ON c.id = e."claimId" AND NOT c.deleted
    JOIN "Source" s ON s.id = e."sourceId" AND NOT s.deleted
    WHERE NOT e.deleted AND s.url ~* '^https?://[a-z0-9.-]+\\.[a-z]{2,}'
    ORDER BY s.id, md5(c."ingestedBy" || $1)
  ), sized AS (
    SELECT pipeline, count(*)::int AS pipeline_urls FROM su GROUP BY 1
  ), claims AS (
    SELECT "ingestedBy" AS pipeline, count(*)::int AS pipeline_claims FROM "Claim" WHERE NOT deleted GROUP BY 1
  ), ranked AS (
    SELECT su.*, sized.pipeline_urls, claims.pipeline_claims,
           row_number() OVER (PARTITION BY su.pipeline ORDER BY md5(su.source_id || $1)) AS rk
    FROM su JOIN sized USING (pipeline) JOIN claims USING (pipeline)
  )
  SELECT pipeline, source_id, url, pipeline_urls, pipeline_claims, rk::int AS rk FROM ranked WHERE rk <= $2`;

const MARKER_SQL = `
  WITH h AS (
    SELECT h."claimId", h."sourceId",
           row_number() OVER (PARTITION BY h."claimId" ORDER BY h.seq ASC NULLS LAST, h."occurredAt", h."createdAt") AS rn
    FROM "ClaimStatusHistory" h
  ), su AS (
    SELECT DISTINCT ON (s.id) c."ingestedBy" AS pipeline, s.id AS source_id, s.url
    FROM h
    JOIN "Claim" c ON c.id = h."claimId" AND NOT c.deleted
    JOIN "Source" s ON s.id = h."sourceId" AND NOT s.deleted
    WHERE h.rn > 1 AND s.url ~* '^https?://[a-z0-9.-]+\\.[a-z]{2,}'
    ORDER BY s.id, md5(c."ingestedBy" || $1)
  ), sized AS (
    SELECT pipeline, count(*)::int AS pipeline_urls FROM su GROUP BY 1
  ), claims AS (
    SELECT "ingestedBy" AS pipeline, count(*)::int AS pipeline_claims FROM "Claim" WHERE NOT deleted GROUP BY 1
  ), ranked AS (
    SELECT su.*, sized.pipeline_urls, claims.pipeline_claims,
           row_number() OVER (PARTITION BY su.pipeline ORDER BY md5(su.source_id || $1)) AS rk
    FROM su JOIN sized USING (pipeline) JOIN claims USING (pipeline)
  )
  SELECT pipeline, source_id, url, pipeline_urls, pipeline_claims, rk::int AS rk FROM ranked WHERE rk <= $2`;

/** min(3, size) each, then the remainder in proportion to size (largest remainder). */
function allocate(sizes: Map<string, number>, n: number): Map<string, number> {
  const a = new Map<string, number>();
  for (const [p, s] of sizes) a.set(p, Math.min(3, s));
  let left = n - [...a.values()].reduce((x, y) => x + y, 0);
  const room = [...sizes].map(([p, s]) => ({ p, s, room: s - a.get(p)! })).filter((x) => x.room > 0);
  const total = room.reduce((x, y) => x + y.s, 0);
  const shares = room.map((x) => ({ ...x, exact: (left * x.s) / total }));
  for (const x of shares) {
    const k = Math.min(Math.floor(x.exact), x.room);
    a.set(x.p, a.get(x.p)! + k);
  }
  left = n - [...a.values()].reduce((x, y) => x + y, 0);
  for (const x of shares.sort((u, v) => (v.exact % 1) - (u.exact % 1))) {
    if (left <= 0) break;
    if (a.get(x.p)! < x.s) { a.set(x.p, a.get(x.p)! + 1); left--; }
  }
  return a;
}

/** Draw up to N per pipeline, then trim to the allocation. */
function trim(rows: (Row & { rk: number })[]): Row[] {
  const sizes = new Map<string, number>();
  for (const r of rows) sizes.set(r.pipeline, r.pipeline_urls);
  const alloc = allocate(sizes, N);
  return rows.filter((r) => r.rk <= (alloc.get(r.pipeline) ?? 0)).map(({ rk: _rk, ...r }) => r);
}

/** The same sample rule over the files of an export: only released claims, weights from the pipelines file. */
async function sampleFromExport(dir: string): Promise<Row[]> {
  const { DuckDBInstance } = await import("@duckdb/node-api");
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const pq = (t: string) => `read_parquet(${lit(path.join(dir, `${t}.parquet`))})`;
  // Edge-linked Sources, or the Sources on history rows after a claim's first (rowKind 'first' is row 1).
  const linked = MARKERS
    ? `SELECT claimId, sourceId FROM ${pq("status_history")} WHERE rowKind <> 'first' AND sourceId IS NOT NULL`
    : `SELECT claimId, sourceId FROM ${pq("edges")}`;
  const rows = (await c.runAndReadAll(`
    WITH linked AS (${linked}), su AS (
      SELECT DISTINCT ON (s.id) c.ingestedBy AS pipeline, s.id AS source_id, s.url
      FROM linked l JOIN ${pq("claims")} c ON c.id = l.claimId JOIN ${pq("sources")} s ON s.id = l.sourceId
      WHERE regexp_matches(s.url, '^https?://[a-z0-9.-]+\\.[a-z]{2,}', 'i')
      ORDER BY s.id, md5(c.ingestedBy || ${lit(SEED)})
    ), sized AS (
      SELECT pipeline, count(*) AS pipeline_urls FROM su GROUP BY 1
    ), ranked AS (
      SELECT su.*, sized.pipeline_urls, p.claims AS pipeline_claims,
             row_number() OVER (PARTITION BY su.pipeline ORDER BY md5(su.source_id || ${lit(SEED)})) AS rk
      FROM su JOIN sized USING (pipeline) JOIN ${pq("pipelines")} p ON p.pipeline = su.pipeline
    )
    SELECT pipeline, source_id, url, pipeline_urls, pipeline_claims, rk FROM ranked WHERE rk <= ${N} ORDER BY pipeline, rk`)).getRows();
  return trim(rows.map((r) => ({
    pipeline: String(r[0]), source_id: String(r[1]), url: String(r[2]), pipeline_urls: Number(r[3]), pipeline_claims: Number(r[4]), rk: Number(r[5]),
  })));
}

async function sample(): Promise<Row[]> {
  const url = process.env.DATABASE_URL_RO;
  if (!url) throw new Error("DATABASE_URL_RO missing from .env.local");
  const pool = new Pool({ connectionString: url.replace(/[?&]sslmode=[^&]*/, ""), ssl: { rejectUnauthorized: false }, max: 1 });
  try {
    const c = await pool.connect();
    try {
      await c.query("SET default_transaction_read_only = on");
      await c.query("SET statement_timeout = 1800000");
      return trim((await c.query(MARKERS ? MARKER_SQL : SAMPLE_SQL, [SEED, N])).rows as (Row & { rk: number })[]);
    } finally {
      c.release();
    }
  } finally {
    await pool.end();
  }
}

/** One address: GET, and once more where no answer came. `lastStart` is when the last request to the host began. */
const request = (url: string) => get(url, { userAgent: UA, timeoutMs: TIMEOUT_MS, bodyMs: BODY_MS, titleBytes: TITLE_BYTES });

async function check(r: Row): Promise<Result & { lastStart: number }> {
  const t0 = Date.now();
  let method = "GET", lastStart = t0;
  let out = await request(r.url);
  if (out.status === null) {
    const wait = HOST_GAP_MS - (Date.now() - lastStart);
    if (wait > 0) await sleep(wait);
    method = "GET, GET";
    lastStart = Date.now();
    out = await request(r.url);
  }
  let finalHost = "";
  try { finalHost = new URL(out.finalUrl).host.replace(/^www\./, ""); } catch { /* keep empty */ }
  const answer = { status: out.status, final_host: finalHost, title: out.title };
  return { ...r, method, status: out.status, final_host: finalHost, redirected: out.redirected, error: out.error, ms: Date.now() - t0, checked_at: new Date().toISOString(), content_type: out.content_type, title: out.title, title_note: out.title_note, outcome: bucket(answer), lastStart };
}

const host = (u: string) => { try { return new URL(u).host.toLowerCase(); } catch { return u; } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const csvCell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const COLS: (keyof Result)[] = ["pipeline", "source_id", "url", "pipeline_urls", "pipeline_claims", "method", "status", "final_host", "redirected", "error", "ms", "checked_at", "content_type", "title", "title_note", "outcome"];

async function run(rows: Row[]): Promise<Result[]> {
  const byHost = new Map<string, Row[]>();
  for (const r of rows) byHost.set(host(r.url), [...(byHost.get(host(r.url)) ?? []), r]);
  const queues = [...byHost.values()].sort((a, b) => b.length - a.length);
  const results: Result[] = [];
  let next = 0;
  async function worker() {
    while (next < queues.length) {
      const q = queues[next++];
      for (const r of q) {
        const { lastStart, ...result } = await check(r);
        results.push(result);
        if (results.length % 50 === 0) console.error(`  ${results.length}/${rows.length}`);
        const wait = HOST_GAP_MS - (Date.now() - lastStart);
        if (wait > 0) await sleep(wait);
      }
    }
  }
  await Promise.all(Array.from({ length: HOST_PARALLEL }, worker));
  return results;
}

function parseCsv(text: string): Result[] {
  const lines: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n") { cur.push(cell); lines.push(cur); cur = []; cell = ""; }
    else cell += ch;
  }
  if (cell || cur.length) { cur.push(cell); lines.push(cur); }
  const [head, ...body] = lines;
  return body.filter((l) => l.length === head.length).map((l) => {
    const o = Object.fromEntries(head.map((h, i) => [h, l[i]])) as Record<string, string>;
    return { ...o, pipeline_urls: Number(o.pipeline_urls), pipeline_claims: Number(o.pipeline_claims), status: o.status === "" ? null : Number(o.status), redirected: o.redirected === "true", ms: Number(o.ms) } as unknown as Result;
  });
}

// Four categories for the paper (owner, 2026-10-24); refusals are never "dead". The rule is in liveness-lib.ts.
// The summary lists the hosts behind each outcome from the run's own results.

function summarise(results: Result[], meta: string) {
  const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) : "—");
  const count = (rs: Result[]) => { const m = new Map<Bucket, number>(BUCKETS.map((b) => [b, 0])); for (const r of rs) m.set(bucket(r), m.get(bucket(r))! + 1); return m; };
  const all = count(results);
  // A run that read the page carries a title column; the runs before 2026-12-25 do not.
  const readPages = results.some((r) => r.title !== undefined);
  // Corpus-weighted: each pipeline's bucket shares weighted by its claim count.
  const byP = new Map<string, Result[]>();
  for (const r of results) byP.set(r.pipeline, [...(byP.get(r.pipeline) ?? []), r]);
  const totalClaims = [...byP.values()].reduce((s, rs) => s + rs[0].pipeline_claims, 0);
  const weighted = new Map<Bucket, number>(BUCKETS.map((b) => [b, 0]));
  for (const rs of byP.values()) {
    const c = count(rs);
    for (const b of BUCKETS) weighted.set(b, weighted.get(b)! + (c.get(b)! / rs.length) * (rs[0].pipeline_claims / totalClaims));
  }
  // The sample of marker sources is reported unweighted (owner, 2026-12-25): few importers have such sources, and
  // a weight by all of an importer's claims puts much of the weight on few sampled rows. The summary says how much.
  const heaviest = [...byP].sort((x, y) => y[1][0].pipeline_claims - x[1][0].pipeline_claims || x[0].localeCompare(y[0]))[0];
  const single = [...byP].filter(([, rs]) => rs.length === 1).sort((x, y) => y[1][0].pipeline_claims - x[1][0].pipeline_claims)[0];
  const unweightedOnly = MARKERS && readPages;
  const final = (r: Result) => r.final_host || host(r.url);
  const tally = <T,>(rs: T[], key: (r: T) => string) => { const m = new Map<string, number>(); for (const r of rs) m.set(key(r), (m.get(key(r)) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])); };
  const list = (pairs: [string, number][], most = 15) => pairs.slice(0, most).map(([k, n]) => `${k} ${n}`).join(", ") + (pairs.length > most ? `, and ${pairs.length - most} more` : "") || "none";
  const resolved = results.filter((r) => bucket(r) === "resolve");
  const out: string[] = [
    "# Source URL liveness",
    "",
    meta,
    "",
    categoryNote(readPages ? "get" : "head"),
    "",
    "## Overall",
    "",
    ...(unweightedOnly
      ? [
        "| Outcome | URLs (unweighted) | % |",
        "|---|---:|---:|",
        ...BUCKETS.map((b) => `| ${b} | ${all.get(b)} | ${pct(all.get(b)!, results.length)} |`),
        `| **Total** | **${results.length}** | 100 |`,
        "",
        `No share weighted by claims is given for this sample (owner, 2026-12-25). It has ${results.length} source rows of ${byP.size} importers, and a weight by all of an importer's released claims would rest on few of them: \`${heaviest[0]}\` would carry ${pct(heaviest[1][0].pipeline_claims, totalClaims)} % of the weight on ${heaviest[1].length} sampled ${heaviest[1].length === 1 ? "row" : "rows"}${single && single[0] !== heaviest[0] ? `, and \`${single[0]}\` ${pct(single[1][0].pipeline_claims, totalClaims)} % on a single sampled row` : ""}.`,
      ]
      : [
        "| Outcome | URLs (unweighted) | % | % weighted by pipeline claim count |",
        "|---|---:|---:|---:|",
        ...BUCKETS.map((b) => `| ${b} | ${all.get(b)} | ${pct(all.get(b)!, results.length)} | ${(100 * weighted.get(b)!).toFixed(1)} |`),
        `| **Total** | **${results.length}** | 100 | 100 |`,
      ]),
    "",
    `Redirected (final URL differs): ${results.filter((r) => r.redirected).length} (${pct(results.filter((r) => r.redirected).length, results.length)} %). ${readPages ? `Asked a second time because no answer came: ${results.filter((r) => r.method !== "GET").length}` : `Needed the GET fallback: ${results.filter((r) => r.method !== "HEAD").length}`}. Exact statuses: ${[...new Map(results.map((r) => [String(r.status ?? r.error), 0])).keys()].map((k) => `${k} ${results.filter((r) => String(r.status ?? r.error) === k).length}`).join(", ")}.`,
    "",
    "## Hosts per category (final host, top 15)",
    "",
    ...BUCKETS.map((b) => `- **${b}:** ${list(tally(results.filter((x) => bucket(x) === b), final))}`),
    "",
    "## Refusing hosts (bot-refused), by final status",
    "",
    "| Final status | URLs | Hosts (final host, URLs) |",
    "|---|---:|---|",
    ...(() => {
      const byStatus = new Map<number, Map<string, number>>();
      for (const r of results.filter((x) => bucket(x) === "bot-refused")) {
        const m = byStatus.get(r.status!) ?? new Map<string, number>();
        const h = final(r);
        m.set(h, (m.get(h) ?? 0) + 1);
        byStatus.set(r.status!, m);
      }
      const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
      return [...byStatus].sort((a, b) => total(b[1]) - total(a[1])).map(([status, m]) =>
        `| ${status} | ${total(m)} | ${[...m].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([h, n]) => `${h} ${n}`).join(", ")} |`);
    })(),
    "",
    ...(readPages ? (() => {
      // What answered, as far as a title and a media type show it.
      const refusedOk = results.filter((r) => refusedWithSuccess(r));
      const kind = (r: Result) => (!r.content_type ? "no media type stated" : /html/.test(r.content_type) ? "HTML" : /pdf/.test(r.content_type) ? "PDF" : /json/.test(r.content_type) ? "JSON" : /xml/.test(r.content_type) ? "XML" : /^text\//.test(r.content_type) ? "other text" : "other");
      const html = resolved.filter((r) => kind(r) === "HTML" || kind(r) === "no media type stated");
      // A title that many addresses of one host share says nothing of the document: a publisher's forwarding page,
      // the frame of an application that loads its content by script, a site's general page.
      const shared = new Map<string, Result[]>();
      for (const r of resolved.filter((x) => x.title)) shared.set(`${final(r)}\t${r.title}`, [...(shared.get(`${final(r)}\t${r.title}`) ?? []), r]);
      const generic = [...shared].map(([k, rs]) => ({ host: k.split("\t")[0], title: k.split("\t")[1], n: rs.length, addresses: new Set(rs.map((r) => r.url)).size })).filter((g) => g.addresses >= 3).sort((x, y) => y.n - x.n || x.host.localeCompare(y.host));
      const cell = (t: string) => t.replace(/\|/g, "\\|");
      return [
        "## What answered: media types and page titles",
        "",
        `Of the ${resolved.length} resolved answers: ${list(tally(resolved, kind), 10)}. Of the ${html.length} that are HTML or state no media type, ${html.filter((r) => r.title).length} carry a title and ${html.filter((r) => !r.title).length} do not (${list(tally(html.filter((r) => !r.title), (r) => r.title_note || "no note"), 6)}).`,
        "",
        `Answers with a status of success that are sorted as refusals, because they are a site's page for blocked clients: ${refusedOk.length}.`,
        "",
        ...(refusedOk.length ? [
          "| Told by | Title of the page | URLs | Final hosts |",
          "|---|---|---:|---|",
          ...tally(refusedOk, (r) => `${atBlockPage(r.final_host) ? "the host" : "the title"}\t${r.title ?? ""}`).map(([k, n]) => `| ${k.split("\t")[0]} | ${cell(k.split("\t")[1]) || "(none read)"} | ${n} | ${list(tally(refusedOk.filter((r) => `${atBlockPage(r.final_host) ? "the host" : "the title"}\t${r.title ?? ""}` === k), final), 8)} |`),
          "",
        ] : []),
        "Titles that three or more resolved answers of one final host share, at different addresses (such a title does not show which document was served):",
        "",
        ...(generic.length ? [
          "| Final host | Title | Resolved answers | Distinct addresses |",
          "|---|---|---:|---:|",
          ...generic.map((g) => `| ${g.host} | ${cell(g.title)} | ${g.n} | ${g.addresses} |`),
        ] : ["None."]),
        "",
      ];
    })() : []),
    "## By pipeline",
    "",
    `| Pipeline | Pipeline URLs | Sampled | ${BUCKETS.join(" | ")} |`,
    `|---|---:|---:|${BUCKETS.map(() => "---:").join("|")}|`,
    ...[...byP].sort((a, b) => b[1][0].pipeline_claims - a[1][0].pipeline_claims).map(([p, rs]) => {
      const c = count(rs);
      return `| \`${p}\` | ${rs[0].pipeline_urls.toLocaleString("en-US")} | ${rs.length} | ${BUCKETS.map((b) => c.get(b)).join(" | ")} |`;
    }),
    "",
    "## Hosts that refused or failed most (final host)",
    "",
    "| Host | Did not resolve | Of sampled |",
    "|---|---:|---:|",
    ...(() => {
      const m = new Map<string, { bad: number; n: number }>();
      for (const r of results) { const h = final(r); const x = m.get(h) ?? { bad: 0, n: 0 }; x.n++; if (bucket(r) !== "resolve") x.bad++; m.set(h, x); }
      return [...m].filter(([, x]) => x.bad > 0).sort((a, b) => b[1].bad - a[1].bad).slice(0, 20).map(([h, x]) => `| ${h} | ${x.bad} | ${x.n} |`);
    })(),
    "",
  ];
  fs.writeFileSync(SUMMARY, out.join("\n"));
  console.error(`wrote ${SUMMARY}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const git = execSync("git rev-parse --short HEAD").toString().trim();
  if (argv.includes("--summary")) {
    const checked = parseCsv(fs.readFileSync(RESULTS, "utf8"));
    // An importer that the release has left out since the run is not of the release any more: its URLs stay in the
    // results file and leave the tables.
    const EXCLUSIONS = "docs/paper/release-exclusions.csv";
    const out = new Set(RELEASE && fs.existsSync(EXCLUSIONS) ? readExclusions(fs.readFileSync(EXCLUSIONS, "utf8")).map((e) => e.pipeline) : []);
    const results = checked.filter((r) => !out.has(r.pipeline)), dropped = checked.filter((r) => out.has(r.pipeline));
    const first = checked.map((r) => r.checked_at).sort()[0], last = checked.map((r) => r.checked_at).sort().at(-1);
    // What the run said of itself (the command, the client, the basis, the sample) is kept if the summary that is there says it.
    const REBUILT = " **Rebuilt ";
    const before = fs.existsSync(SUMMARY) ? (fs.readFileSync(SUMMARY, "utf8").split("\n")[2] ?? "").split(REBUILT)[0] : "";
    const own = before.startsWith("Generated by `scripts/paper/url-liveness.ts") && before.includes("Sample: ") ? before : `Generated by \`scripts/paper/url-liveness.ts --summary\` from \`${path.basename(RESULTS)}\` (checked ${first} → ${last}; git ${git}).`;
    const perImporter = [...new Set(dropped.map((r) => r.pipeline))].sort().map((p) => `\`${p}\` ${dropped.filter((r) => r.pipeline === p).length}`);
    // A rebuild sorts the stored answers by the rule as the code has it now (liveness-lib.ts), which may be
    // another than the rule of the day of the run; the note says how many answers that concerns. A run that read
    // the page stored its own sorting of each answer (outcome); the runs before it did not, and the one change of
    // the rule since their day is the page for blocked clients told by its host.
    const stored = results.some((r) => r.outcome);
    const moved = stored ? results.filter((r) => r.outcome && r.outcome !== bucket(r)) : results.filter((r) => atBlockPage(r.final_host) && r.status !== null && r.status < 400 && r.status !== 202);
    const how = [...new Set(moved.map((r) => `${r.outcome} → ${bucket(r)}`))].sort().map((k) => `${k} ${moved.filter((r) => `${r.outcome} → ${bucket(r)}` === k).length}`).join(", ");
    const note = `${REBUILT}${new Date().toISOString().slice(0, 10)} from \`${path.basename(RESULTS)}\`, with no new request:**`
      + (dropped.length ? ` ${dropped.length} of the ${checked.length} URLs checked belong to ${perImporter.length === 1 ? "an importer" : "importers"} that the release has left out since the run (${perImporter.join(", ")}; \`${EXCLUSIONS}\`). They stay in the results file and are not in the tables below, which cover the other ${results.length} URLs.` : ` the tables cover all ${results.length} URLs checked.`)
      + (!moved.length ? (stored ? " Every answer is sorted as the run's own summary sorted it." : "")
        : stored ? ` ${moved.length} ${moved.length === 1 ? "answer is" : "answers are"} sorted otherwise than in the summary written at the end of the run (${how}): the rule gained an entry after the run, from what the run itself recorded (\`scripts/paper/liveness-lib.ts\`; the column \`outcome\` of the results keeps the run's own sorting).`
        : ` ${moved.length} answers ended at a site's page for blocked clients with a status of success; the run's own summary counted them as resolve, and they are bot-refused here (\`scripts/paper/liveness-lib.ts\`).`);
    summarise(results, own + note);
    console.error(`${checked.length} URLs in ${RESULTS}; ${dropped.length} of an importer the release leaves out; ${results.length} in the summary`);
    return;
  }
  let basis = "the corpus in the database (deleted = false)";
  let rows: Row[];
  if (EXPORT !== undefined) {
    const dir = path.resolve(EXPORT.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8")) as { snapshot: { at: string }; sample: number | null };
    if (manifest.sample) throw new Error(`${dir} is a sample export; the liveness sample needs the full release`);
    basis = `the released dataset (export of snapshot ${manifest.snapshot.at}; released claims only)`;
    rows = await sampleFromExport(dir);
  } else {
    rows = await sample();
  }
  console.error(`sampled ${rows.length} URLs across ${new Set(rows.map((r) => r.pipeline)).size} pipelines (seed ${SEED}) from ${basis}`);
  if (PLAN) {
    const hosts = new Map<string, number>();
    for (const r of rows) hosts.set(host(r.url), (hosts.get(host(r.url)) ?? 0) + 1);
    const perPipeline = new Map<string, number>();
    for (const r of rows) perPipeline.set(r.pipeline, (perPipeline.get(r.pipeline) ?? 0) + 1);
    console.log(`plan only, nothing requested: ${rows.length} URLs, ${perPipeline.size} pipelines, ${hosts.size} hosts`);
    console.log(`largest pipelines: ${[...perPipeline].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    console.log(`largest hosts: ${[...hosts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    return;
  }
  // The results of a run are its record: a run does not write over one.
  if (fs.existsSync(RESULTS) && !argv.includes("--overwrite")) throw new Error(`${RESULTS} exists: it is the record of a run. Move it (docs/paper/url-liveness/README.md says where the earlier runs are kept), write elsewhere with --out-dir, or pass --overwrite`);
  const t0 = new Date().toISOString();
  const results = await run(rows);
  results.sort((a, b) => a.pipeline.localeCompare(b.pipeline) || a.source_id.localeCompare(b.source_id));
  fs.writeFileSync(RESULTS, [COLS.join(","), ...results.map((r) => COLS.map((k) => csvCell(r[k])).join(","))].join("\n") + "\n");
  summarise(results, `Generated by \`scripts/paper/url-liveness.ts${EXPORT !== undefined ? " --export <dir>" : ""}${MARKERS ? " --markers" : ""} --n ${N} --seed ${SEED}\` (git ${git}), checked ${t0} → ${new Date().toISOString()} from one client (User-Agent \`${UA}\`). Basis: ${basis}. Sample: ${rows.length} ${MARKERS ? "transition marker" : "Edge-linked"} Source URLs, stratified by claim pipeline (min 3 per pipeline, the rest proportional to each pipeline's URL count). One GET per address, and one more where no answer came; of an HTML answer at most ${TITLE_BYTES / 1024} kB were read, for its title. ${TIMEOUT_MS / 1000} s for an answer to begin, ≥ ${HOST_GAP_MS / 1000} s between requests to one host.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
