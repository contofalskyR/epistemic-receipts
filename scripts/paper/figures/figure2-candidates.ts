/**
 * figure2-candidates.ts — the second draw of the examples of Figure 2.
 *
 * The owner set the first draw aside (choose-examples.ts; its files are kept in docs/paper/figures/first-draw/)
 * and asked on 2026-12-25: "Figure 2: new draw. Candidates must be curated trajectories where every row's source
 * resolves and you can quote a passage giving the row's date to the day. List up to six candidates with the
 * quoted passages in docs/paper/figure2-candidates.md; I will pick three by opening the pages myself."
 *
 *   npx tsx scripts/paper/figures/figure2-candidates.ts plan   <export dir>
 *   npx tsx scripts/paper/figures/figure2-candidates.ts search <export dir> --tries N [--cache <dir>] [--refetch]
 *   npx tsx scripts/paper/figures/figure2-candidates.ts verify <export dir> [--cache <dir>]
 *
 * THE POOL, from the files of the release alone. A curated trajectory is in the pool when it passes the eight
 * tests of the first draw and a ninth:
 *   1. it meets T1 (claims.curatedTrajectory and claims.trajectoryT1);
 *   2. it has three or four history rows, so that the figure can print every row;
 *   3. no row carries a placeholder date;
 *   4. every row names a source that has an address (status_history.sourceId → sources.url);
 *   5. the rows are consistent as stored: each row's fromAxis is the toAxis of the row before it, and no row is
 *      dated before the row before it (rows in the order of Table 4);
 *   6. the claim's label is the status of its latest row;
 *   7. its text names no year BC or BCE;
 *   8. its text has at most TEXT_MAX characters, so that the figure can print it whole;
 *   9. every row is dated to the day (status_history.datePrecision = DAY): a passage cannot give "to the day" a
 *      date that the row itself holds to the year or the month.
 *
 * THE ORDER, fixed by the files before any page is asked for: tryOrder in figure2-lib.ts (the seed scripts by
 * size, one candidate of each in turn, the candidates of a script in a seeded order; the seed is a new one).
 *
 * THE THREE TESTS OF A CANDIDATE, in order; the first that fails decides.
 *   A. Every row's source resolves for this client. The rule is the link check's (liveness-lib.ts): a status of
 *      success other than 202, and not a site's page for blocked clients. As in the first draw, an address that
 *      names a PDF file must be answered with one, two different addresses of a claim must not end at the same
 *      address, and three kinds of address are not asked for at all (figure2-lib.ts, notRequested). The text of
 *      the answer must be readable (HTML, or a PDF file with a text layer).
 *   B. By code: the text fetched from each row's address writes the row's date to the day, in one of the forms
 *      of dateForms (enrichment-lib.ts).
 *   C. By a reader: for every row, a passage of that text is quoted that gives the row's date as the date of
 *      what the row records (its status, its reason, and for a first row the event the claim states). A date
 *      that stands on the page for something else (the day a page was retrieved or revised, another event) does
 *      not count, and the reader then records a verdict with a note in place of a quote. The reader was the AI
 *      assistant that wrote this script; the readings are docs/paper/figures/fig2-readings.jsonl. "verify"
 *      checks every quoted passage by code: it stands in the text that was fetched, and it gives the date.
 * The first WANT candidates that pass all three are listed, in the order they were tried. Tests A and B are
 * made by code and may be run over the whole pool before anything is read; the reading goes in the order of the
 * list and stops at the WANT-th candidate that passes, and a candidate after it that passes A and B is recorded
 * as not read. A reading may carry a note beside its passage; the list prints it. Nothing here says that a page
 * supports the row beyond its date: the owner opens the pages and picks three.
 *
 * Requests are those of scripts/paper/fetch-lib.ts: one at a time per host, at least 1.5 s apart, a client name
 * that says what the client is and names no project. A page that refuses the client is recorded as it answered
 * and is not asked for in another way. An answer in the cache is not asked for again (--refetch asks again).
 * Pages are kept outside the repository (--cache); the committed record is the log of every address asked for,
 * the readings, the list of candidates and the file the figure is drawn from.
 */
import * as fs from "fs";
import * as path from "path";
import { DuckDBInstance } from "@duckdb/node-api";
import { LATEST_ROW_BY_DATE, TABLES } from "../export-profile";
import { dateInText } from "../enrichment-lib";
import { Cache, csvCell, fetchPage, home, hostOf, key, UA, type PageMeta } from "../fetch-lib";
import { SEED, addressVerdict, dateContexts, isoDay, notRequested, quoteProblems, tryOrder, type Reading } from "./figure2-lib";

const WANT = 6;
const TEXT_MAX = 240;
const ROWS_MIN = 3, ROWS_MAX = 4;
/** Characters of the text read from an answer that the log keeps, so that a reader of the log sees what answered. */
const TEXT_START = 160;
const OUT_DIR = "docs/paper/figures";
const LOG = path.join(OUT_DIR, "fig2-candidates-log.csv");
const READINGS = path.join(OUT_DIR, "fig2-readings.jsonl");
const CANDIDATES_JSON = path.join(OUT_DIR, "fig2-candidates.json");
const PICK = path.join(OUT_DIR, "fig2-pick.json");
const EXAMPLES = path.join(OUT_DIR, "fig2-examples.json");
const LIST = "docs/paper/figure2-candidates.md";

const argv = process.argv.slice(2);
const opt = (name: string, dflt: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const [stage, dirArg] = argv;
if (!["plan", "search", "verify"].includes(stage ?? "") || !dirArg || dirArg.startsWith("--")) throw new Error("usage: figure2-candidates.ts plan|search|verify <export dir> [--tries N] [--cache <dir>] [--refetch]");
const dir = home(dirArg);
const cache = new Cache(home(opt("cache", "~/er-export/figure2-candidates")));
const refetch = argv.includes("--refetch");
const TRIES = Number(opt("tries", "0"));

/** The tests of the pool after the first, in order; each is a condition on the columns of the candidate table. */
const TESTS: [name: string, sql: string][] = [
  ["three or four history rows", `n BETWEEN ${ROWS_MIN} AND ${ROWS_MAX}`],
  ["no row with a placeholder date", `placeholders = 0`],
  ["every row names a source with an address", `withoutAddress = 0`],
  ["rows consistent as stored", `chainBreaks = 0 AND outOfOrder = 0`],
  ["label is the status of the latest row", `epistemicAxis IS NOT DISTINCT FROM latestTo`],
  ["text names no year BC or BCE", `NOT regexp_matches(text, '\\d\\s*(BCE|BC)\\b')`],
  [`text of at most ${TEXT_MAX} characters`, `length(text) <= ${TEXT_MAX}`],
  ["every row dated to the day", `notToTheDay = 0`],
];

type Row = { pos: number; day: string; fromAxis: string; toAxis: string; community: string; reason: string; change: string; url: string; sourceName: string };
type Candidate = { id: string; ingestedBy: string; text: string; label: string; script: number; inScript: number; rows: Row[] };
type RowResult = Row & { finalUrl: string; status: number | null; error: string; contentType: string; title: string; textStart: string; fetchedAt: string; address: string; dateByCode: string };
type Outcome = { n: number; cand: Candidate; rows: RowResult[]; failedAt: "" | "A" | "B" | "C" | "not read"; why: string; quotes: (string | null)[]; notes: (string | null)[] };

async function pool() {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8")) as { snapshot: { at: string } };
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  for (const t of TABLES) await c.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${path.join(dir, `${t}.parquet`).replace(/'/g, "''")}')`);
  const all = async (sql: string) => (await c.runAndReadAll(sql)).getRows();
  const one = async (sql: string) => Number((await all(sql))[0][0]);
  await c.run(`CREATE TEMP TABLE hist AS
    SELECT h.claimId, h.fromAxis, h.toAxis, h.occurredAt, h.placeholderDate, h.datePrecision, h.community, h.reason, h.trajectoryChange, s.url, s.name,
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
                 count(*) FILTER (WHERE pos > 1 AND occurredAt < prevAt) AS outOfOrder,
                 count(*) FILTER (WHERE datePrecision IS DISTINCT FROM 'DAY') AS notToTheDay
          FROM hist GROUP BY 1) a ON a.claimId = c.id
    LEFT JOIN ${LATEST_ROW_BY_DATE} d ON d.claimId = c.id
    WHERE c.curatedTrajectory AND c.trajectoryT1`);
  const steps: { test: string; left: number }[] = [{ test: "LLM-drafted curated trajectories that meet T1", left: await one(`SELECT count(*) FROM cand`) }];
  let where = "TRUE";
  for (const [name, sql] of TESTS) { where += ` AND (${sql})`; steps.push({ test: name, left: await one(`SELECT count(*) FROM cand WHERE ${where}`) }); }
  const scripts = (await all(`SELECT ingestedBy, count(*) FROM claims WHERE curatedTrajectory GROUP BY 1 ORDER BY 2 DESC, 1`)).map((r) => ({ ingestedBy: String(r[0]), curated: Number(r[1]) }));
  const inPool = (await all(`SELECT id, ingestedBy, text, epistemicAxis FROM cand WHERE ${where}`)).map((r) => ({ id: String(r[0]), ingestedBy: String(r[1]), text: String(r[2]).replace(/\s+/g, " ").trim(), label: String(r[3]) }));
  const ordered = tryOrder(inPool, scripts);
  const rowsOf = async (id: string): Promise<Row[]> => (await all(`SELECT pos, strftime(occurredAt, '%Y-%m-%d'), fromAxis, toAxis, community, reason, trajectoryChange, url, name FROM hist WHERE claimId = '${id.replace(/'/g, "''")}' ORDER BY pos`))
    .map((r) => ({ pos: Number(r[0]), day: isoDay(String(r[1])), fromAxis: r[2] === null ? "" : String(r[2]), toAxis: String(r[3]), community: r[4] === null ? "" : String(r[4]), reason: r[5] === null ? "" : String(r[5]).replace(/\s+/g, " ").trim(), change: r[6] === null ? "" : String(r[6]), url: String(r[7]), sourceName: r[8] === null ? "" : String(r[8]) }));
  return { manifest, steps, scripts, ordered, rowsOf };
}

const blank = (url: string, error: string): PageMeta => ({ url, chain: [], finalUrl: url, status: null, error, contentType: "", bytes: 0, fetchedAt: "", meta: {} });

/** The answer for an address: by rule not asked for, or the answer in the cache, or (if `ask`) a request. */
async function answerFor(url: string, ask: boolean): Promise<PageMeta | null> {
  const rule = notRequested(url);
  if (rule) return blank(url, rule);
  const cached = cache.json<PageMeta>("pages", key(url));
  if (cached && !(ask && refetch)) return cached;
  if (!ask) return null;
  return fetchPage(cache, url, "pages", key(url)).catch((e: Error) => blank(url, e.message.slice(0, 80)));
}

/** Tests A and B for one candidate, from the answers. Null if an answer is missing and may not be asked for. */
async function testPages(cand: Candidate, ask: boolean): Promise<RowResult[] | null> {
  const byUrl = new Map<string, { m: PageMeta; text: string | null; verdict: string }>();
  for (const r of cand.rows) {
    if (byUrl.has(r.url)) continue;
    const m = await answerFor(r.url, ask);
    if (!m) return null;
    const text = cache.text("pages", key(r.url));
    const isPdf = /pdf/i.test(m.contentType) || cache.body("pages", key(r.url))?.subarray(0, 5).toString() === "%PDF-";
    byUrl.set(r.url, { m, text, verdict: addressVerdict({ url: r.url, finalUrl: m.finalUrl, status: m.status, error: m.error, contentType: m.contentType, title: m.meta.title ?? "", isPdf, hasText: !!text && text.trim().length > 0 }) });
  }
  // Two different addresses of the claim that end at the same address: neither is a document of its own.
  for (const a of byUrl.values()) if (a.verdict === "resolves" && [...byUrl.values()].some((b) => b !== a && b.m.finalUrl === a.m.finalUrl)) a.verdict = "ends at the same address as another address of the claim";
  return cand.rows.map((r) => {
    const a = byUrl.get(r.url)!;
    const dateByCode = a.verdict !== "resolves" ? "" : dateInText(r.day, a.text ?? "") ? "found" : "not found";
    return { ...r, finalUrl: a.m.finalUrl, status: a.m.status, error: a.m.error, contentType: a.m.contentType.split(";")[0], title: (a.m.meta.title ?? "").replace(/\s+/g, " ").trim().slice(0, 200), textStart: (a.text ?? "").replace(/\s+/g, " ").trim().slice(0, TEXT_START), fetchedAt: a.m.fetchedAt, address: a.verdict, dateByCode };
  });
}

function readings(): Reading[] {
  if (!fs.existsSync(READINGS)) return [];
  return fs.readFileSync(READINGS, "utf8").split("\n").filter((l) => l.trim()).map((l, i) => {
    const r = JSON.parse(l) as Reading;
    if (!r.claimId || !Number.isInteger(r.row) || (!r.quote && !r.verdict) || (r.quote && r.verdict) || (r.verdict && !r.note)) throw new Error(`${READINGS}, line ${i + 1}: a reading holds a claim, a row, and either a quote or a verdict with a note`);
    return r;
  });
}

/** One candidate through the three tests, from the cache and the readings. */
function judge(n: number, cand: Candidate, rows: RowResult[], read: Reading[]): Outcome {
  const base = { n, cand, rows, quotes: rows.map(() => null as string | null), notes: rows.map(() => null as string | null) };
  const badAddress = rows.find((r) => r.address !== "resolves");
  if (badAddress) return { ...base, failedAt: "A", why: `row ${badAddress.pos}: ${badAddress.address}` };
  const noDate = rows.find((r) => r.dateByCode !== "found");
  if (noDate) return { ...base, failedAt: "B", why: `row ${noDate.pos}: the text of the page does not write ${noDate.day}` };
  const mine = read.filter((x) => x.claimId === cand.id);
  if (!mine.length) return { ...base, failedAt: "not read", why: "passes the two tests by code; not read" };
  const quotes: (string | null)[] = [], notes: (string | null)[] = [];
  for (const r of rows) {
    const x = mine.filter((y) => y.row === r.pos);
    if (x.length !== 1) throw new Error(`${cand.id}, row ${r.pos}: ${x.length} readings; a candidate that is read has one reading for every row`);
    if (x[0].verdict) return { ...base, failedAt: "C", why: `row ${r.pos}: ${x[0].verdict === "other_event" ? "the page gives the date for something else" : "the page does not say what the row records of that date"} (${x[0].note})` };
    const problems = quoteProblems(x[0].quote!, r.day, cache.text("pages", key(r.url)));
    if (problems.length) throw new Error(`${cand.id}, row ${r.pos}: ${problems.join("; ")}`);
    quotes.push(x[0].quote!);
    notes.push(x[0].note?.trim() || null);
  }
  return { ...base, failedAt: "", why: "passes", quotes, notes };
}

const md = (s: string) => s.replace(/\|/g, "\\|").replace(/([<>*_`[\]])/g, "\\$1");
/** The verdicts of test A by the kind of answer: the link check's three kinds of failure, no answer, or a condition of this draw. */
function byKind(verdicts: string[]): { kind: string; candidates: number }[] {
  const kindOf = (v: string) => /^(bot-refused|gone|unreachable)/.exec(v)?.[1] ?? (/^no answer/.test(v) ? "no answer" : /^not requested/.test(v) ? "not asked for by rule" : "a condition of this draw (a PDF file, a readable text, an address of its own)");
  const m = new Map<string, number>();
  for (const v of verdicts) m.set(kindOf(v), (m.get(kindOf(v)) ?? 0) + 1);
  return [...m].map(([kind, candidates]) => ({ kind, candidates })).sort((a, b) => b.candidates - a.candidates || a.kind.localeCompare(b.kind));
}
/** Counts by host and by what was found there, the most frequent first. */
function byHost(items: { host: string; what: string }[]): { host: string; what: string; candidates: number }[] {
  const m = new Map<string, { host: string; what: string; candidates: number }>();
  for (const x of items) { const k = `${x.host}\u0000${x.what}`; const e = m.get(k) ?? { ...x, candidates: 0 }; e.candidates++; m.set(k, e); }
  return [...m.values()].sort((a, b) => b.candidates - a.candidates || a.host.localeCompare(b.host) || a.what.localeCompare(b.what));
}

async function main() {
  const { manifest, steps, scripts, ordered, rowsOf } = await pool();
  const perScript = scripts.map((s) => ({ ...s, candidates: ordered.filter((c) => c.ingestedBy === s.ingestedBy).length }));
  if (stage === "plan") {
    console.log(`the pool: ${steps.map((s) => `${s.test} ${s.left}`).join(" → ")}`);
    console.log(`by seed script: ${perScript.map((s) => `${s.ingestedBy} ${s.candidates} of ${s.curated}`).join(" · ")}`);
    console.log(`plan only, nothing requested. The first ${Math.min(30, ordered.length)} of ${ordered.length} in the order they would be tried:`);
    for (const [i, c] of ordered.slice(0, 30).entries()) {
      const rows = await rowsOf(c.id);
      console.log(`${String(i + 1).padStart(3)}  ${c.ingestedBy} #${c.inScript}  ${c.id}  ${rows.map((r) => `${r.day} ${hostOf(r.url)}`).join(" · ")}`);
    }
    return;
  }

  const read = readings();
  const outcomes: Outcome[] = [];
  const limit = stage === "search" ? Math.min(TRIES, ordered.length) : ordered.length;
  if (stage === "search" && !(TRIES > 0)) throw new Error("search needs --tries N: how many candidates of the order to take, from the first");
  for (const [i, c] of ordered.slice(0, limit).entries()) {
    const cand: Candidate = { ...c, rows: await rowsOf(c.id) };
    const rows = await testPages(cand, stage === "search");
    if (!rows) break;  // verify: this candidate was never asked for, so the search ended before it
    const o = judge(i + 1, cand, rows, read);
    outcomes.push(o);
    if (stage === "search") console.log(`${String(i + 1).padStart(3)} ${c.ingestedBy} #${c.inScript} ${c.id}: ${o.failedAt ? `${o.failedAt}: ${o.why}` : "passes"}`);
  }
  const unknownReading = read.find((r) => !outcomes.some((o) => o.cand.id === r.claimId));
  if (unknownReading) throw new Error(`${READINGS}: a reading of ${unknownReading.claimId}, which is not among the candidates tried`);

  // The log of every address asked for, in the order of the search.
  const cols = ["tried", "seedScript", "orderInScript", "claimId", "row", "date", "url", "finalUrl", "status", "error", "contentType", "pageTitle", "textStart", "fetchedAt", "address", "dateByCode", "candidate"];
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(LOG, [cols.join(","), ...outcomes.flatMap((o) => o.rows.map((r) => [o.n, o.cand.ingestedBy, o.cand.inScript, o.cand.id, r.pos, r.day, r.url, r.finalUrl === r.url ? "" : r.finalUrl, r.status ?? "", r.error, r.contentType, r.title, r.textStart, r.fetchedAt, r.address, r.dateByCode, o.failedAt === "not read" ? "passes the tests by code; not read" : o.failedAt ? `fails ${o.failedAt}` : "passes"].map(csvCell).join(",")))].join("\n") + "\n");

  if (stage === "search") {
    // What the reader reads: for every candidate that passes the two tests by code, the places where each page writes the row's date.
    const out = path.join(cache.dir, "to-read");
    fs.mkdirSync(out, { recursive: true });
    for (const o of outcomes.filter((x) => x.failedAt === "not read" || x.failedAt === "C" || x.failedAt === "")) {
      const lines = [`# ${o.n}. ${o.cand.id} (${o.cand.ingestedBy} #${o.cand.inScript})`, "", `claim: ${o.cand.text}`, `label: ${o.cand.label}`, ""];
      for (const r of o.rows) {
        lines.push(`## row ${r.pos}: ${r.day}  ${r.fromAxis || "∅"} → ${r.toAxis}  ${r.change || "(not counted)"}`, `reason: ${r.reason}`, `source: ${r.sourceName}`, `address: ${r.url}${r.finalUrl !== r.url ? ` → ${r.finalUrl}` : ""}`, `title: ${r.title}`, "");
        for (const [k, ctx] of dateContexts(r.day, cache.text("pages", key(r.url)) ?? "").entries()) lines.push(`[${k + 1}] …${ctx}…`, "");
      }
      fs.writeFileSync(path.join(out, `${String(o.n).padStart(3, "0")}-${o.cand.id}.txt`), lines.join("\n"));
    }
    const count = (k: Outcome["failedAt"]) => outcomes.filter((o) => o.failedAt === k).length;
    console.log(`tried ${outcomes.length} of ${ordered.length}: fail A ${count("A")} · fail B ${count("B")} · fail C ${count("C")} · pass ${count("")} · to read ${count("not read")} (${out})`);
    console.log(`wrote ${LOG}`);
    return;
  }

  // verify: the first WANT that pass; every candidate tried before the last of them is decided. The pages of
  // candidates after it may have been asked for too (tests A and B are by code); those are counted as asked
  // for, and the ones that pass A and B are recorded as not read.
  const passing = outcomes.filter((o) => !o.failedAt).slice(0, WANT);
  const last = passing.length === WANT ? passing[WANT - 1].n : outcomes.length;
  const undecided = outcomes.filter((o) => o.n <= last && o.failedAt === "not read");
  if (undecided.length) throw new Error(`not read: ${undecided.map((o) => `${o.n} ${o.cand.id}`).join(", ")}. Every candidate before the last one listed must be read`);
  const readLater = outcomes.filter((o) => o.n > last && (o.failedAt === "" || o.failedAt === "C"));
  if (readLater.length) throw new Error(`${READINGS} holds readings of candidates after the ${WANT} that are listed (${readLater.map((o) => o.n).join(", ")}): the reading stops at the last one listed`);
  const notRead = outcomes.filter((o) => o.failedAt === "not read");
  const readOnes = outcomes.filter((o) => o.failedAt === "" || o.failedAt === "C");
  const days = outcomes.flatMap((o) => o.rows.map((r) => r.fetchedAt.slice(0, 10))).filter(Boolean).sort();

  // The pick: the owner's three, or until he has picked, the first three of the list.
  const pick = fs.existsSync(PICK) ? (JSON.parse(fs.readFileSync(PICK, "utf8")) as { claims: string[]; by: string; on?: string }) : { claims: [], by: "" };
  const picked = pick.claims.length > 0;
  if (picked && (pick.by !== "owner" || pick.claims.some((id) => !passing.some((o) => o.cand.id === id)) || new Set(pick.claims).size !== pick.claims.length)) throw new Error(`${PICK}: a pick names claims of the list, each once, and says "by": "owner"`);
  const shown = picked ? pick.claims.map((id) => passing.find((o) => o.cand.id === id)!) : passing.slice(0, 3);
  if (!picked) fs.writeFileSync(PICK, JSON.stringify({ claims: [], by: "", note: "Empty until the owner picks. To pick: put the three claim ids of docs/paper/figure2-candidates.md in \"claims\", in the order of the panels, set \"by\" to \"owner\" and \"on\" to the day, then run figure2-candidates.ts verify, figures/make-all.sh and release-figures.ts." }, null, 1) + "\n");

  const tally = (k: Outcome["failedAt"]) => outcomes.filter((o) => o.failedAt === k).length;
  const record = {
    figure: "Figure 2", draw: "second", release: path.basename(dir), snapshot: manifest.snapshot.at,
    requestedOn: [...new Set(days)], client: UA, seed: SEED,
    limits: { rows: [ROWS_MIN, ROWS_MAX], textCharacters: TEXT_MAX, wanted: WANT },
    steps, seedScripts: perScript.map((s) => { const of = outcomes.filter((o) => o.cand.ingestedBy === s.ingestedBy); return { ...s, requested: of.length, passAandB: of.filter((o) => !["A", "B"].includes(o.failedAt)).length, listed: passing.filter((o) => o.cand.ingestedBy === s.ingestedBy).length }; }),
    pool: ordered.length,
    // Candidates whose pages were asked for, in the order of the list, and how the two tests by code sorted them.
    requested: outcomes.length,
    byCode: { failsA: tally("A"), failsB: tally("B"), passBoth: outcomes.length - tally("A") - tally("B") },
    // The reading: in the order of the list, until WANT had passed.
    read: { candidates: readOnes.length, lastRead: readOnes.length ? readOnes.at(-1)!.n : 0, failsC: tally("C"), listed: passing.length, notRead: notRead.map((o) => ({ tried: o.n, claimId: o.cand.id, ingestedBy: o.cand.ingestedBy })) },
    failsAByHost: byHost(outcomes.filter((o) => o.failedAt === "A").map((o) => { const r = o.rows.find((x) => x.address !== "resolves")!; return { host: hostOf(r.url), what: r.address }; })),
    failsAByKind: byKind(outcomes.filter((o) => o.failedAt === "A").map((o) => o.rows.find((x) => x.address !== "resolves")!.address)),
    failsBByHost: byHost(outcomes.filter((o) => o.failedAt === "B").map((o) => { const r = o.rows.find((x) => x.dateByCode !== "found")!; return { host: hostOf(r.finalUrl), what: "the text of the page does not write the row's date" }; })),
    reader: "the AI assistant that prepared the list (Claude Code, model Claude Fable 5.2); no person has repeated a reading",
    candidates: passing.map((o, i) => ({ number: i + 1, tried: o.n, claimId: o.cand.id, ingestedBy: o.cand.ingestedBy, orderInScript: o.cand.inScript, label: o.cand.label, rows: o.rows.map((r, k) => ({ row: r.pos, date: r.day, fromAxis: r.fromAxis, toAxis: r.toAxis, trajectoryChange: r.change, url: r.url, finalUrl: r.finalUrl, status: r.status, pageTitle: r.title, quote: o.quotes[k], ...(o.notes[k] ? { note: o.notes[k] } : {}) })) })),
    rejectedByTheReader: outcomes.filter((o) => o.failedAt === "C").map((o) => ({ tried: o.n, claimId: o.cand.id, ingestedBy: o.cand.ingestedBy, why: o.why })),
    pick: { by: picked ? "owner" : "", on: picked ? pick.on ?? "" : "", provisional: !picked, claims: shown.map((o) => o.cand.id) },
    note: "A passage that gives a row's date does not show that the page supports the row in anything else. The readings are the assistant's; the owner opens the pages and picks three.",
  };
  fs.writeFileSync(CANDIDATES_JSON, JSON.stringify(record, null, 1) + "\n");
  // The file the figure is drawn from (fig2_examples.py), in the shape the first draw gave it.
  fs.writeFileSync(EXAMPLES, JSON.stringify({ figure: "Figure 2", draw: "second", release: record.release, snapshot: record.snapshot, requestedOn: record.requestedOn.at(-1) ?? "", client: UA, seed: SEED, provisional: !picked, pickedBy: picked ? "owner" : "", chosen: shown.map((o) => ({ claimId: o.cand.id, ingestedBy: o.cand.ingestedBy, candidate: passing.indexOf(o) + 1, addresses: [...new Set(o.rows.map((r) => r.url))] })), note: record.note }, null, 1) + "\n");

  const failTable = (k: "A" | "B" | "C") => outcomes.filter((o) => o.failedAt === k);
  const FIRST = path.join(OUT_DIR, "first-draw", "fig2-examples.json");
  const firstDraw = fs.existsSync(FIRST) ? (JSON.parse(fs.readFileSync(FIRST, "utf8")) as { chosen: { claimId: string }[] }).chosen.map((c) => c.claimId) : [];
  const whole = outcomes.length === ordered.length;
  const nth = (n: number) => ["", "first", "second", "third", "fourth", "fifth", "sixth"][n] ?? `${n}th`;
  const text: string[] = [
    "# Figure 2: candidates of the second draw",
    "",
    `Written by \`scripts/paper/figures/figure2-candidates.ts verify\` from the release \`${record.release}\`, the pages in its cache and the readings in \`${READINGS}\`. Do not edit: change the readings or the pick and run it again.`,
    "",
    "**For the owner.** You asked for candidates \"where every row's source resolves and you can quote a passage giving the row's date to the day\", up to six, and said you would pick three by opening the pages yourself. They are below, in the order in which they were tried. To pick, put three claim ids into `docs/paper/figures/fig2-pick.json` (the file says how) or name them, and the figure is drawn again from them.",
    "",
    picked ? `**The pick** (${pick.on ?? "no day given"}, by the owner): ${shown.map((o) => `candidate ${passing.indexOf(o) + 1}`).join(", ")}. Figure 2 shows these.` : `**No pick yet.** Until there is one, Figure 2 shows candidates ${shown.map((o) => passing.indexOf(o) + 1).join(", ")} (the first three of the list), and its legend says that the choice is pending.`,
    "",
    "## What the list is, and what it is not",
    "",
    `- **The pool** is fixed by the files of the release: ${steps.map((s) => `${s.test} ${s.left.toLocaleString("en-US")}`).join(" → ")}. The first eight conditions are those of the first draw; the last is new. By seed script: ${perScript.filter((s) => s.candidates).map((s) => `\`${s.ingestedBy}\` ${s.candidates}`).join(", ")}; none in ${perScript.filter((s) => !s.candidates).map((s) => `\`${s.ingestedBy}\``).join(", ")}.`,
    `- **The order** was fixed before any page was asked for: the seed scripts by size, one candidate of each in turn, the candidates of a script in a seeded order (seed \`${SEED}\`, another than the first draw's).`,
    `- **Three tests**, the first that fails decides. A: every row's source resolves for the check's client (\`${UA}\`), by the rule of the link check. B: by code, the text fetched from each row's address writes the row's date to the day. C: for every row a passage is quoted that gives the date as the date of what the row records; I read the pages for this (the AI assistant that prepared the list), and the script then checks by code that each quoted passage stands in the text that was fetched and gives the date.`,
    `- **Asked for:** the pages of ${whole ? `all ${ordered.length} candidates of the pool` : `the first ${outcomes.length} of the ${ordered.length} candidates of the pool`}, on ${record.requestedOn.join(" and ")} (UTC), ${new Set(outcomes.flatMap((o) => o.rows.map((r) => r.url))).size} addresses in all. By code, ${tally("A")} candidates fail A, ${tally("B")} fail B and ${record.byCode.passBoth} pass both.`,
    `- **Read:** the candidates that pass both, in the order of the list, ${passing.length === WANT ? `until the ${nth(WANT)} had passed C` : "to the end of those asked for"}: ${readOnes.length} read, ${tally("C")} of them fail C, ${passing.length} are listed.${notRead.length ? ` ${notRead.length} more pass A and B and were not read (tried as numbers ${notRead.map((o) => o.n).join(", ")}; all of \`${[...new Set(notRead.map((o) => o.cand.ingestedBy))].join("`, `")}\`). They are next in line if you set a listed candidate aside.` : ""}`,
    "- **What a quoted passage shows:** that the page gives that date for that event. It does not show that the page supports the row's status, and nobody has compared the rows with their pages beyond the date. The rows were drafted by a language model, which also chose their sources.",
    "- A page that refused the client was not asked for in another way, so a candidate whose source is at such a site fails test A whatever the page says. Those pages may open in a browser.",
    "",
    "## The candidates",
    "",
  ];
  for (const [i, o] of passing.entries()) {
    text.push(`### Candidate ${i + 1}`, "", `> ${md(o.cand.text)}`, "", `- claim id \`${o.cand.id}\` · seed script \`${o.cand.ingestedBy}\` · current label ${o.cand.label} · ${o.rows.length} history rows · tried as number ${o.n}${firstDraw.includes(o.cand.id) ? " · also one of the three examples of the first draw" : ""}`, "");
    for (const [k, r] of o.rows.entries()) {
      text.push(
        `**Row ${r.pos}: ${r.day}, ${r.fromAxis ? `${r.fromAxis} → ${r.toAxis}` : `${r.toAxis} (the status assigned at ingest)`}**${r.pos > 1 ? (r.change ? `, a counted change (\`${r.change}\`)` : ", not counted as a change") : ""}`,
        "",
        `- The row's reason, as stored: ${md(r.reason) || "(none)"}`,
        `- Source, as stored: ${md(r.sourceName) || "(no name)"}`,
        `- Address: <${r.url}>${r.finalUrl !== r.url ? ` (answered at <${r.finalUrl}>)` : ""}, status ${r.status}, page title "${md(r.title)}"`,
        `- Passage: "${md(o.quotes[k]!)}"`,
        ...(o.notes[k] ? [`- Reader's note: ${md(o.notes[k]!)}`] : []),
        "",
      );
    }
  }
  text.push("## Candidates tried and not listed", "");
  if (failTable("C").length) {
    text.push("**Failed test C (the reader).** Each passed the two tests by code; the note says what the date on the page is the date of.", "", "| Tried | Claim | Seed script | Why |", "|---:|---|---|---|", ...failTable("C").map((o) => `| ${o.n} | \`${o.cand.id}\` | \`${o.cand.ingestedBy}\` | ${md(o.why)} |`), "");
  }
  if (notRead.length) text.push("**Pass tests A and B by code; not read** (after the last candidate listed).", "", "| Tried | Claim | Seed script | Hosts of the rows' sources |", "|---:|---|---|---|", ...notRead.map((o) => `| ${o.n} | \`${o.cand.id}\` | \`${o.cand.ingestedBy}\` | ${[...new Set(o.rows.map((r) => hostOf(r.finalUrl)))].join(", ")} |`), "");
  text.push(`**Failed test B (a page does not write its row's date to the day): ${tally("B")} candidates.** By the host of the first row whose date was not found:`, "", "| Host | Candidates |", "|---|---:|", ...record.failsBByHost.map((x) => `| ${x.host} | ${x.candidates} |`), "");
  text.push(`**Failed test A (a source does not resolve for this client): ${tally("A")} candidates.** By the first row that fails: ${record.failsAByKind.map((x) => `${x.kind} ${x.candidates}`).join(", ")}. By its host and what it answered:`, "", "| Host | Answer | Candidates |", "|---|---|---:|", ...record.failsAByHost.map((x) => `| ${x.host} | ${md(x.what)} | ${x.candidates} |`), "");
  text.push(`Every address asked for, with its answer and the test each candidate failed: \`${LOG}\`. The record of the first draw: \`docs/paper/figures/first-draw/\`.`, "");
  fs.writeFileSync(LIST, text.join("\n"));
  console.log(`asked for ${outcomes.length} of ${ordered.length}: fail A ${tally("A")} · fail B ${tally("B")} · read ${readOnes.length}: fail C ${tally("C")} · listed ${passing.length} · not read ${notRead.length}; the figure shows ${shown.map((o) => o.cand.id).join(", ")} (${picked ? "the owner's pick" : "provisional"})`);
  console.log(`wrote ${LIST}, ${CANDIDATES_JSON}, ${EXAMPLES}, ${LOG}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
