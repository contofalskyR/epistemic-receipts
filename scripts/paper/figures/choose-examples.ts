/**
 * choose-examples.ts — the FIRST DRAW of the trajectories of Figure 2, chosen by a rule and not by eye.
 *
 * The owner set this draw aside on 2026-12-25 and asked for another, with a stricter test: candidates "where
 * every row's source resolves and you can quote a passage giving the row's date to the day". The second draw is
 * scripts/paper/figures/figure2-candidates.ts, and Figure 2 is drawn from its choice. This script is kept as it
 * ran on 2026-12-25, with its two output files, as the record of the first draw (docs/paper/figures/first-draw/;
 * the figure it gave is in the repository's history at commit 1418096). It is changed in three places only: this
 * paragraph, the folder it writes to, and a switch without which it does not run, so that the record is not
 * written over by accident.
 *
 *   npx tsx scripts/paper/figures/choose-examples.ts <export dir> --first-draw-again [--cache ~/er-export/figure2-examples]
 *
 * Figure 2 illustrates the row structure of the trajectory layer with the stored history rows of a few
 * LLM-drafted, source-linked curated trajectories (docs/paper/decisions.md 2.7). A curated trajectory is a
 * candidate when, in the files of the release,
 *   1. it meets T1 (claims.curatedTrajectory and claims.trajectoryT1);
 *   2. it has three or four history rows, so that the figure can print every row;
 *   3. no row carries a placeholder date;
 *   4. every row names a source that has an address (status_history.sourceId → sources.url);
 *   5. the rows are consistent as stored: each row's fromAxis is the toAxis of the row before it, and no row
 *      is dated before the row before it (rows in the order of Table 4: seq, rows without one last, then
 *      occurredAt, then createdAt);
 *   6. the claim's label is the status of its latest row (it is not one of the claims of figure row REC-18);
 *   7. its text names no year BC or BCE (the database stores such a year as a year of the common era);
 *   8. its text has at most TEXT_MAX characters, so that the figure can print it whole.
 * The candidates of each seed script are put in the order of sha256(SEED + ":" + claim id). The seed scripts are
 * taken by their number of curated trajectories, largest first, and for each the candidates are tried in that
 * order until one passes the last test:
 *   9. every address of its rows answers HTTP 200 to this client on the day of the run, redirects followed, and
 *      the answer is a document of its own: an address that names a PDF file answers with a PDF file, and no
 *      two different addresses of the claim end, after redirects, at the same address. (Both conditions were
 *      added after the first run: a site had moved, and two addresses of one claim that named PDF files were
 *      answered with the same index page and status 200.)
 * The first that passes is the example of its seed script; a script none of whose first PER_SCRIPT candidates
 * passes gives none. The run stops when EXAMPLES examples are found. Status 200 is meant literally: a page
 * served with 203, as PubMed serves its pages to this client, does not pass.
 *
 * Test 9 says that a page answered, not that it supports the row: nobody has compared these rows with their
 * pages. The title of each page is written to the log so that the author can look before confirming.
 * It does not catch every answer that is another page than the document: in the run of 2026-12-25 two
 * addresses at pmc.ncbi.nlm.nih.gov were answered with status 200 by a page titled "Checking your browser -
 * reCAPTCHA", and passed as addresses (their candidates failed on another address). The test was not changed
 * after that run. scripts/paper/release-figures.ts reads the log and stops if an address of a chosen claim was
 * answered by a page with such a title (figure row FIG-2A).
 *
 * An answer of the same day is taken from the cache and not asked for again (--refetch asks again).
 *
 * Requests are those of scripts/paper/fetch-lib.ts: one at a time per host, a client name that says what the
 * client is and names no project. A page that refuses the client is recorded as it answered and is not asked
 * for in another way. Three kinds of address are not asked for at all, and a candidate that has one does not
 * pass: an address at Zenodo, an archived copy of a page, and an address at Wikipedia or one of its sister sites
 * that is not an article page (/wiki/…). Pages are kept outside the repository (--cache).
 *
 * Writes docs/paper/figures/first-draw/fig2-examples.json (the chosen claims, the day, the counts at each step)
 * and docs/paper/figures/first-draw/fig2-examples-selection.csv (every address asked for, in order, with its
 * answer). scripts/paper/figures/fig2_examples.py drew the figure of the first draw from that JSON and the
 * release files; it now reads docs/paper/figures/fig2-examples.json, which the second draw writes.
 */
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { DuckDBInstance } from "@duckdb/node-api";
import { LATEST_ROW_BY_DATE, TABLES } from "../export-profile";
import { Cache, csvCell, fetchPage, home, hostOf, key, UA, type PageMeta } from "../fetch-lib";

const SEED = "er-figure-2";
const EXAMPLES = 4;
const PER_SCRIPT = 25;
const TEXT_MAX = 240;
const ROWS_MIN = 3, ROWS_MAX = 4;
const OUT_DIR = "docs/paper/figures/first-draw";
const OUT_JSON = path.join(OUT_DIR, "fig2-examples.json");
const OUT_CSV = path.join(OUT_DIR, "fig2-examples-selection.csv");

const argv = process.argv.slice(2);
const opt = (name: string, dflt: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const dirArg = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));
if (!dirArg) throw new Error("usage: choose-examples.ts <export dir> --first-draw-again [--cache <dir>]");
if (!argv.includes("--first-draw-again")) throw new Error("choose-examples.ts is the first draw of Figure 2 and is kept as a record (docs/paper/figures/first-draw/). The figure is drawn from the second draw: scripts/paper/figures/figure2-candidates.ts. To run the first draw again and write over its record, pass --first-draw-again.");
const dir = home(dirArg);
const cache = new Cache(home(opt("cache", "~/er-export/figure2-examples")));
const refetch = argv.includes("--refetch");

/** An address this script does not ask for, with the reason; null for every other address. */
export function notRequested(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return "not requested: not an address"; }
  const host = u.host.replace(/^www\./, "");
  if (/(^|\.)zenodo\.org$/.test(host)) return "not requested: Zenodo";
  if (/(^|\.)(archive\.org|archive\.ph|archive\.today|archive\.is|webcitation\.org)$/.test(host)) return "not requested: an archived copy";
  if (/(^|\.)(wikipedia|wikimedia|wikidata|wikisource|wiktionary|wikiquote|wikibooks|wikinews|wikiversity|wikivoyage|mediawiki)\.org$/.test(host) && !u.pathname.startsWith("/wiki/")) return "not requested: not an article page";
  return null;
}

/** The tests, in order; each is a condition on the columns of the candidate table below. */
const TESTS: [name: string, sql: string][] = [
  ["three or four history rows", `n BETWEEN ${ROWS_MIN} AND ${ROWS_MAX}`],
  ["no row with a placeholder date", `placeholders = 0`],
  ["every row names a source with an address", `withoutAddress = 0`],
  ["rows consistent as stored", `chainBreaks = 0 AND outOfOrder = 0`],
  ["label is the status of the latest row", `epistemicAxis IS NOT DISTINCT FROM latestTo`],
  ["text names no year BC or BCE", `NOT regexp_matches(text, '\\d\\s*(BCE|BC)\\b')`],
  [`text of at most ${TEXT_MAX} characters`, `length(text) <= ${TEXT_MAX}`],
];

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  for (const t of TABLES) await c.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${path.join(dir, `${t}.parquet`).replace(/'/g, "''")}')`);
  const all = async (sql: string) => (await c.runAndReadAll(sql)).getRows();
  const one = async (sql: string) => Number((await all(sql))[0][0]);

  await c.run(`CREATE TEMP TABLE hist AS
    SELECT h.claimId, h.fromAxis, h.toAxis, h.occurredAt, h.placeholderDate, s.url,
           row_number() OVER w AS pos, lag(h.toAxis) OVER w AS prevTo, lag(h.occurredAt) OVER w AS prevAt
    FROM status_history h LEFT JOIN sources s ON s.id = h.sourceId
    WHERE h.claimId IN (SELECT id FROM claims WHERE curatedTrajectory AND trajectoryT1)
    WINDOW w AS (PARTITION BY h.claimId ORDER BY h.seq ASC NULLS LAST, h.occurredAt, h.createdAt)`);
  await c.run(`CREATE TEMP TABLE cand AS
    SELECT c.id, c.ingestedBy, c.text, c.epistemicAxis, d.toAxis AS latestTo, a.*
    FROM claims c
    JOIN (SELECT claimId, count(*) AS n,
                 count(*) FILTER (WHERE placeholderDate) AS placeholders,
                 count(*) FILTER (WHERE url IS NULL OR NOT regexp_matches(url, '^https?://')) AS withoutAddress,
                 count(*) FILTER (WHERE pos > 1 AND fromAxis IS DISTINCT FROM prevTo) AS chainBreaks,
                 count(*) FILTER (WHERE pos > 1 AND occurredAt < prevAt) AS outOfOrder
          FROM hist GROUP BY 1) a ON a.claimId = c.id
    LEFT JOIN ${LATEST_ROW_BY_DATE} d ON d.claimId = c.id
    WHERE c.curatedTrajectory AND c.trajectoryT1`);

  // The counts at each step, for the record.
  const steps: { test: string; left: number }[] = [{ test: "LLM-drafted curated trajectories that meet T1", left: await one(`SELECT count(*) FROM cand`) }];
  let where = "TRUE";
  for (const [name, sql] of TESTS) { where += ` AND (${sql})`; steps.push({ test: name, left: await one(`SELECT count(*) FROM cand WHERE ${where}`) }); }

  const order = (id: string) => crypto.createHash("sha256").update(`${SEED}:${id}`).digest("hex");
  const scripts = (await all(`SELECT ingestedBy, count(*) FROM claims WHERE curatedTrajectory GROUP BY 1 ORDER BY 2 DESC, 1`)).map((r) => ({ ingestedBy: String(r[0]), curated: Number(r[1]) }));
  const candidates = (await all(`SELECT id, ingestedBy FROM cand WHERE ${where}`)).map((r) => ({ id: String(r[0]), ingestedBy: String(r[1]) }));
  const urlsOf = async (id: string) => (await all(`SELECT pos, url FROM hist WHERE claimId = '${id.replace(/'/g, "''")}' ORDER BY pos`)).map((r) => ({ pos: Number(r[0]), url: String(r[1]) }));

  const day = new Date().toISOString().slice(0, 10);
  const log: string[] = [["seedScript", "orderInScript", "claimId", "row", "url", "finalUrl", "status", "error", "contentType", "pageTitle", "addressPasses", "candidatePasses", "chosen"].join(",")];
  const blank = (url: string, error: string): PageMeta => ({ url, chain: [], finalUrl: url, status: null, error, contentType: "", bytes: 0, fetchedAt: "", meta: {} });
  /** The answer for an address: by rule not asked for, or the answer of today from the cache, or a request. */
  const answerFor = async (url: string): Promise<PageMeta> => {
    const rule = notRequested(url);
    if (rule) return blank(url, rule);
    const cached = cache.json<PageMeta>("pages", key(url));
    if (!refetch && cached && cached.fetchedAt.slice(0, 10) === day) return cached;
    return fetchPage(cache, url, "pages", key(url)).catch((e: Error) => blank(url, e.message.slice(0, 80)));
  };
  const isPdf = (url: string, m: PageMeta) => /pdf/i.test(m.contentType) || cache.body("pages", key(url))?.subarray(0, 5).toString() === "%PDF-";
  const chosen: { claimId: string; ingestedBy: string; orderInScript: number; addresses: string[] }[] = [];
  const byScript: { ingestedBy: string; curatedTrajectories: number; candidates: number; tried: number; chosen: string | null }[] = [];

  for (const s of scripts) {
    const mine = candidates.filter((x) => x.ingestedBy === s.ingestedBy).sort((a, b) => order(a.id).localeCompare(order(b.id)));
    const entry = { ingestedBy: s.ingestedBy, curatedTrajectories: s.curated, candidates: mine.length, tried: 0, chosen: null as string | null };
    byScript.push(entry);
    if (chosen.length >= EXAMPLES) continue;
    for (const [i, cand] of mine.slice(0, PER_SCRIPT).entries()) {
      entry.tried++;
      const rows = await urlsOf(cand.id);
      const answers: { pos: number; url: string; finalUrl: string; status: number | null; error: string; contentType: string; title: string; verdict: string }[] = [];
      const seen = new Map<string, (typeof answers)[number]>();
      for (const r of rows) {
        let a = seen.get(r.url);
        if (!a) {
          const m = await answerFor(r.url);
          const verdict = m.status !== 200 ? (m.status === null ? m.error || "no answer" : `status ${m.status}`)
            : /\.pdf$/i.test(new URL(r.url).pathname) && !isPdf(r.url, m) ? "names a PDF file, answered with another kind of document"
            : "passes";
          a = { pos: r.pos, url: r.url, finalUrl: m.finalUrl, status: m.status, error: m.error, contentType: m.contentType.split(";")[0], title: m.meta.title ?? "", verdict };
          seen.set(r.url, a);
        }
        answers.push({ ...a, pos: r.pos });
      }
      // Two different addresses of the claim that end at the same address: neither is a document of its own.
      for (const a of seen.values()) {
        if (a.verdict === "passes" && [...seen.values()].some((b) => b !== a && b.finalUrl === a.finalUrl)) a.verdict = "ends at the same address as another address of the claim";
      }
      for (const a of answers) a.verdict = seen.get(a.url)!.verdict;
      const passes = answers.every((a) => a.verdict === "passes");
      for (const a of answers) log.push([s.ingestedBy, i + 1, cand.id, a.pos, a.url, a.finalUrl === a.url ? "" : a.finalUrl, a.status ?? "", a.error, a.contentType, a.title, a.verdict, passes ? "yes" : "no", passes ? "yes" : ""].map(csvCell).join(","));
      console.log(`${s.ingestedBy} #${i + 1} ${cand.id}: ${answers.map((a) => `${hostOf(a.url)} ${a.verdict === "passes" ? 200 : a.verdict}`).join(" · ")} → ${passes ? "chosen" : "not chosen"}`);
      if (passes) { chosen.push({ claimId: cand.id, ingestedBy: s.ingestedBy, orderInScript: i + 1, addresses: [...seen.keys()] }); entry.chosen = cand.id; break; }
    }
  }
  if (chosen.length < EXAMPLES) console.log(`only ${chosen.length} of ${EXAMPLES} examples found`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_CSV, log.join("\n") + "\n");
  fs.writeFileSync(OUT_JSON, JSON.stringify({
    figure: "Figure 2",
    release: path.basename(dir),
    snapshot: manifest.snapshot.at,
    requestedOn: day,
    client: UA,
    seed: SEED,
    limits: { rows: [ROWS_MIN, ROWS_MAX], textCharacters: TEXT_MAX, examples: EXAMPLES, candidatesTriedPerSeedScript: PER_SCRIPT },
    steps,
    seedScripts: byScript,
    chosen,
    note: "A page that answers is not a page that supports the row: the rows of these claims have not been compared with their sources.",
  }, null, 1) + "\n");
  console.log(`wrote ${OUT_JSON} (${chosen.length} examples) and ${OUT_CSV} (${log.length - 1} addresses)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
