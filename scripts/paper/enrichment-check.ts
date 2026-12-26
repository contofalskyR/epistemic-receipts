/**
 * enrichment-check.ts — the sources of the enrichment rows that a language model drafted without web access:
 * does each address resolve, and does the page say what the row says?
 *
 * Two scopes. The second (--scope web, Build 7a, 2026-12-25, decisions.md 2i): every other history row with a
 * source of its own on an enriched claim; its files are rows-web.csv, verdicts-web.jsonl, results-web.csv and
 * summary-web.json, and no request goes to a Zenodo address (such a row is "unreachable", with the reason).
 * The first scope (owner's decision of 2026-12-24, docs/paper/decisions.md 2c): every history row that names a source
 * (rowKind = row_sourced) on a claim named by one of the scripts committed while the enrichment loop gave the
 * model no web tools (docs/paper/enrichment-states.csv, state "no web tools"). A row stays in T1 and T2 only if
 * its address resolves and the page supports the change; the others get unverifiedEnrichment = true in the next
 * export and are set aside before changes are counted.
 *
 *   npx tsx scripts/paper/enrichment-check.ts rows ~/er-export/<date>     # the rows, from the release files
 *   npx tsx scripts/paper/enrichment-check.ts fetch [--only <host>] [--refetch]
 *   npx tsx scripts/paper/enrichment-check.ts alt --row <n> --label <name> --url <address>
 *   npx tsx scripts/paper/enrichment-check.ts digest --from <n> --to <m>  # what was fetched, for the reader
 *   npx tsx scripts/paper/enrichment-check.ts grep --row <n> --re <pattern> [--in page|pubmed|crossref|alt:<label>]
 *   npx tsx scripts/paper/enrichment-check.ts verify ~/er-export/<date>   # checks the verdicts, writes the results
 *
 * The test, in this order; the first step that fails decides the outcome (docs/paper/enrichment-check/README.md
 * has the full wording, written before any page was read):
 *   1. the address resolves        a GET of the row's URL, redirects followed, ends in HTTP 2xx on a page about
 *                                  one document. Otherwise: dead (404, 410, no such host, or a page that says the
 *                                  document is not there), unreachable (timeout or 5xx, twice), or refused (401,
 *                                  403, 429, 202, a challenge page). For a refused address the same record is
 *                                  read where its publisher or registrar gives it to programs (the Crossref and
 *                                  PubMed records of a DOI, a bill-status file, an agency's API); if it cannot
 *                                  be read anywhere the outcome is refused_unread.
 *   2. it is the document named    the title or identifier on the page matches the source name on the row.
 *                                  Otherwise other_document.
 *   3. it states the event         the text read contains the event or finding that the row's reason gives for
 *                                  the change, about the subject of the claim; the span is quoted word for word.
 *                                  Otherwise event_not_on_page.
 *   4. the date agrees             a date the page or the record gives for the document or the event equals the
 *                                  row's date at the row's precision (DAY, MONTH, YEAR); a page that gives only a
 *                                  coarser date must contain the row's date ("coarser"). Otherwise date_differs.
 * Who judged: the pages were read and the verdicts written by the AI assistant that prepared the paper
 * (docs/paper/enrichment-check/verdicts.jsonl). "verify" then checks, by code, that every quoted span stands in
 * the text that was fetched, and that every row has one verdict.
 *
 * Requests: one at a time per host, at least 1.5 s apart; a client name that says what the client is and names
 * no project. Pages are kept outside the repository (--cache, default ~/er-export/enrichment-check); what is
 * committed is the list of rows, the verdicts with their spans, and the results. No database access.
 */
import * as fs from "fs";
import * as path from "path";
import { DuckDBInstance } from "@duckdb/node-api";
import { Cache, PageMeta, UA, csvCell, fetchPage, follow, home, hostOf, key, textOf } from "./fetch-lib";
import { REGISTERED, Row, Verdict, crossrefText, dateFoundIn, dateParts, recordDates, verdictProblems } from "./enrichment-lib";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k: string, d = "") => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const has = (k: string) => argv.includes(`--${k}`);

const OUT_DIR = "docs/paper/enrichment-check";
const STATES_CSV = "docs/paper/enrichment-states.csv";
const STATE = "no web tools";
// Two scopes, checked at two times with the same four steps and the same rules. "no-web" (the default) is the
// check of 2026-12-24: the rows of the scripts drafted without web tools. "web" (--scope web, Build 7a, owner's
// request of 2026-12-25) is every other row with a source of its own on an enriched claim: the rows of the
// scripts drafted with web tools, and of the one enriched claim that no script names. Each scope has its own
// files (rows, verdicts, results, summary; the second with the suffix -web); row numbers run on from the first.
const SCOPE = opt("scope", "no-web");
if (SCOPE !== "no-web" && SCOPE !== "web") throw new Error('--scope is "no-web" or "web"');
const SUFFIX = SCOPE === "web" ? "-web" : "";
const fileOf = (name: string, ext: string) => `${name}${SUFFIX}.${ext}`;
const CACHE = home(opt("cache", "~/er-export/enrichment-check"));
const cache = new Cache(CACHE);

const doiOf = (url: string) => url.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\S+)$/i)?.[1] ?? null;

// ── rows ─────────────────────────────────────────────────────────────────────────
const ROW_COLS = ["row", "historyId", "claimId", "importer", "script", "fromAxis", "toAxis", "occurredAt", "datePrecision", "counted", "sourceId", "url"] as const;
async function duck(dir: string) {
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  for (const t of ["claims", "status_history", "sources"]) await c.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${path.join(dir, `${t}.parquet`).replace(/'/g, "''")}')`);
  await c.run(`CREATE TABLE es AS SELECT * FROM read_csv('${STATES_CSV}', header = true, all_varchar = true)`);
  return c;
}
async function cmdRows(dir: string) {
  const c = await duck(dir);
  const got = (await c.runAndReadAll(`
    SELECT h.id, h.claimId, c.ingestedBy, es.script, h.fromAxis, h.toAxis, strftime(h.occurredAt, '%Y-%m-%d'), h.datePrecision,
           coalesce(h.trajectoryChange, ''), h.sourceId, s.url, c.text, h.reason, s.name, coalesce(strftime(s.publishedAt, '%Y-%m-%d'), '')
    FROM ${SCOPE === "web"
      ? `claims c JOIN status_history h ON h.claimId = c.id LEFT JOIN es ON es.claimId = c.id JOIN sources s ON s.id = h.sourceId
         WHERE c.enrichedTrajectory AND (es.state IS NULL OR es.state <> '${STATE}') AND h.rowKind = 'row_sourced'`
      : `es JOIN status_history h ON h.claimId = es.claimId JOIN claims c ON c.id = h.claimId JOIN sources s ON s.id = h.sourceId
         WHERE es.state = '${STATE}' AND h.rowKind = 'row_sourced'`}
    ORDER BY c.ingestedBy, es.script NULLS LAST, h.seq NULLS LAST, h.occurredAt, h.createdAt, h.id`)).getRows();
  // The second scope numbers its rows after the last row of the first, so that a row number names one row of the check.
  const first = SCOPE === "web" ? fs.readFileSync(path.join(OUT_DIR, "rows.csv"), "utf8").trim().split("\n").length : 1;
  const rows: Row[] = got.map((r, i) => ({
    row: i + first, historyId: String(r[0]), claimId: String(r[1]), importer: String(r[2]), script: String(r[3] ?? ""), fromAxis: String(r[4] ?? ""), toAxis: String(r[5]),
    occurredAt: String(r[6]), datePrecision: String(r[7]), counted: String(r[8]), sourceId: String(r[9]), url: String(r[10] ?? ""),
    claimText: String(r[11]), reason: String(r[12] ?? ""), sourceName: String(r[13] ?? ""), sourcePublishedAt: String(r[14]),
  }));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, fileOf("rows", "csv")), [ROW_COLS.join(","), ...rows.map((r) => ROW_COLS.map((k) => csvCell(r[k])).join(","))].join("\n") + "\n");
  fs.writeFileSync(path.join(CACHE, fileOf("rows", "json")), JSON.stringify(rows, null, 1));
  console.log(`${rows.length} rows on ${new Set(rows.map((r) => r.claimId)).size} claims; ${rows.filter((r) => r.counted === "t1").length} counted changes on ${new Set(rows.filter((r) => r.counted === "t1").map((r) => r.claimId)).size} claims; ${new Set(rows.map((r) => r.url)).size} addresses`);
}
function readRows(): Row[] {
  const f = path.join(CACHE, fileOf("rows", "json"));
  if (!fs.existsSync(f)) throw new Error(`${f} is missing: run "rows <export dir>${SCOPE === "web" ? " --scope web" : ""}" first`);
  return JSON.parse(fs.readFileSync(f, "utf8"));
}

// ── fetch ────────────────────────────────────────────────────────────────────────
async function fetchCrossref(doi: string, k: string) {
  const r = await follow(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, "application/json");
  let rec: Record<string, unknown> | null = null;
  try { rec = r.status === 200 ? (JSON.parse(r.body.toString("utf8")).message as Record<string, unknown>) : null; } catch { rec = null; }
  cache.save("crossref", k, { doi, status: r.status, error: r.error, record: rec }, null, rec ? crossrefText(rec) : null);
}
async function fetchPubmed(doi: string, k: string) {
  const s = await follow(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&term=${encodeURIComponent(`${doi}[doi]`)}`, "application/json");
  let ids: string[] = [];
  try { ids = s.status === 200 ? JSON.parse(s.body.toString("utf8")).esearchresult.idlist : []; } catch { ids = []; }
  if (ids.length !== 1) { cache.save("pubmed", k, { doi, status: s.status, pmids: ids }, null, null); return; }
  const f = await follow(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${ids[0]}`, "application/xml");
  const xml = f.body.toString("utf8");
  const pick = (re: RegExp) => textOf(xml.match(re)?.[1] ?? "");
  const abstract = [...xml.matchAll(/<AbstractText\b([^>]*)>([\s\S]*?)<\/AbstractText>/g)].map((m) => `${m[1].match(/Label="([^"]+)"/)?.[1] ? `${m[1].match(/Label="([^"]+)"/)![1]}: ` : ""}${textOf(m[2])}`).join(" ");
  const rec = {
    doi, status: f.status, pmid: ids[0], title: pick(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/), journal: pick(/<ISOAbbreviation>([\s\S]*?)<\/ISOAbbreviation>/),
    pubDate: pick(/<PubDate>([\s\S]*?)<\/PubDate>/), articleDate: pick(/<ArticleDate\b[^>]*>([\s\S]*?)<\/ArticleDate>/),
    authors: [...xml.matchAll(/<LastName>([^<]+)<\/LastName>/g)].slice(0, 4).map((m) => m[1]).join(", "), types: [...xml.matchAll(/<PublicationType\b[^>]*>([^<]+)</g)].map((m) => m[1]).join("; "),
  };
  cache.save("pubmed", k, rec, null, `${rec.title}\n${abstract}`);
}
async function cmdFetch() {
  const rows = readRows();
  const only = opt("only");
  const urls = [...new Set(rows.map((r) => r.url))].filter((u) => !only || hostOf(u) === only);
  // --skip-crossref leaves the Crossref record of a DOI for a later run: Crossref's public pool allows one request
  // at a time, and another job of the same machine may hold it.
  const skipCrossref = has("skip-crossref");
  const todo = urls.filter((u) => has("refetch") || !cache.has("pages", key(u)) || (doiOf(u) !== null && ((!skipCrossref && !cache.has("crossref", key(u))) || !cache.has("pubmed", key(u)))));
  console.log(`${urls.length} addresses, ${todo.length} to fetch`);
  let done = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      // An address that the fetch helper refuses to ask for (a host of Zenodo: owner's rule) is recorded as not asked, and the run goes on.
      let m: PageMeta;
      try {
        m = has("refetch") || !cache.has("pages", key(u)) ? await fetchPage(cache, u) : (cache.json<PageMeta>("pages", key(u)) as PageMeta);
      } catch (err) {
        m = { url: u, chain: [], finalUrl: u, status: null, error: `not requested: ${err instanceof Error ? err.message : String(err)}`, contentType: "", bytes: 0, fetchedAt: new Date().toISOString(), meta: {} };
        cache.save("pages", key(u), m, null, null);
      }
      const doi = doiOf(u);
      if (doi) {
        if (!skipCrossref && (has("refetch") || !cache.has("crossref", key(u)))) await fetchCrossref(doi, key(u));
        if (has("refetch") || !cache.has("pubmed", key(u))) await fetchPubmed(doi, key(u));
      }
      done++;
      console.log(`${done}/${todo.length} ${m.status ?? m.error} ${u}${m.finalUrl !== u ? ` → ${hostOf(m.finalUrl)}` : ""}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}
async function cmdAlt() {
  const row = readRows().find((r) => r.row === Number(opt("row")));
  const label = opt("label"), url = opt("url");
  if (!row || !/^[a-z0-9-]+$/.test(label) || !/^https:\/\//.test(url)) throw new Error("usage: alt --row <n> --label <a-z0-9-> --url https://…");
  const m = await fetchPage(cache, url, "alt", `${key(row.url)}.${label}`);
  console.log(`${m.status ?? m.error} ${m.finalUrl} · ${m.bytes} bytes · ${m.contentType}`);
}

// ── what was fetched, by row ─────────────────────────────────────────────────────
const readJson = (kind: string, k: string) => cache.json<any>(kind, k); // eslint-disable-line @typescript-eslint/no-explicit-any
const readText = (kind: string, k: string) => cache.text(kind, k);
/** The text a verdict says it read: the page, the PubMed or Crossref record of the DOI, or another address fetched with "alt". */
function textRead(row: Row, readFrom: string): string | null {
  const k = key(row.url);
  if (readFrom === "page") return readText("pages", k);
  if (readFrom === "crossref") { const j = readJson("crossref", k); return j?.record ? crossrefText(j.record) : null; }
  if (readFrom === "pubmed") { const j = readJson("pubmed", k); const t = readText("pubmed", k); return j?.pmid && t !== null ? `${t}\npublication types: ${j.types}` : null; }
  if (readFrom.startsWith("alt:")) return readText("alt", `${k}.${readFrom.slice(4)}`);
  return null;
}
function cmdDigest() {
  const rows = readRows().filter((r) => r.row >= Number(opt("from", "1")) && r.row <= Number(opt("to", "100000")));
  const long = has("long");
  // --text <n>: also print the first n characters of a Crossref abstract and of every other address that was read
  const textN = Number(opt("text", "0"));
  for (const r of rows) {
    const k = key(r.url);
    const p = readJson("pages", k) as PageMeta | null;
    console.log(`\n══ ${r.row} · ${r.importer} · ${r.fromAxis}→${r.toAxis} · ${r.occurredAt} ${r.datePrecision} · ${r.counted || "not counted"} · ${r.script.replace(/^enrich-corpus-/, "").replace(/\.ts$/, "")}`);
    console.log(`claim:  ${r.claimText.replace(/\s+/g, " ").slice(0, 150)}`);
    console.log(`reason: ${r.reason.replace(/\s+/g, " ").slice(0, long ? 2000 : 520)}`);
    console.log(`source: ${r.sourceName.replace(/\s+/g, " ").slice(0, 260)}${r.sourcePublishedAt ? ` [publishedAt ${r.sourcePublishedAt}]` : ""}`);
    console.log(`url:    ${r.url}`);
    if (!p) { console.log("page:   NOT FETCHED"); continue; }
    console.log(`page:   ${p.chain.map((h) => `${h.status ?? h.error}`).join(" → ")} · final ${p.finalUrl.slice(0, 140)} · ${p.contentType.split(";")[0]} · ${p.bytes} bytes`);
    const m = p.meta ?? {};
    const shown = Object.entries(m).filter(([n]) => n !== "og:title" || m["og:title"] !== m.title).map(([n, v]) => `${n}=${v.slice(0, n.includes("description") ? 420 : 200)}`);
    if (shown.length) console.log(`meta:   ${shown.join(" | ")}`);
    const cr = readJson("crossref", k);
    if (cr) {
      const rec = cr.record;
      console.log(rec ? `crossref: "${String(rec.title?.[0] ?? "").slice(0, 200)}" · ${String(rec["container-title"]?.[0] ?? "")} · ${(rec.author ?? []).slice(0, 3).map((a: { family?: string; name?: string }) => a.family ?? a.name).join(", ")} · print ${dateParts(rec["published-print"])} online ${dateParts(rec["published-online"])} issued ${dateParts(rec.issued)} registered ${dateParts(rec.created)} · type ${rec.type} · abstract ${rec.abstract ? `${textOf(String(rec.abstract)).length} chars` : "none"}` : `crossref: ${cr.status ?? cr.error} (no record)`);
      if (textN && rec?.abstract) console.log(`  abstract: ${textOf(String(rec.abstract)).replace(/\s+/g, " ").slice(0, textN)}`);
    }
    const pm = readJson("pubmed", k);
    if (pm) {
      const text = readText("pubmed", k);
      console.log(pm.pmid ? `pubmed: PMID ${pm.pmid} · "${String(pm.title).slice(0, 200)}" · ${pm.journal} · pub ${pm.pubDate} · e ${pm.articleDate} · ${pm.authors} · ${pm.types}` : `pubmed: no single record for the DOI (${(pm.pmids ?? []).length} found)`);
      if (text && text.includes("\n") && text.split("\n")[1].trim()) console.log(`  abstract: ${text.split("\n").slice(1).join(" ").slice(0, long ? 4000 : 1300)}`);
    }
    for (const f of cache.list("alt", `${k}.`)) {
      const a = cache.json<PageMeta>("alt", f)!;
      console.log(`alt:${f.slice(k.length + 1)}: ${a.status ?? a.error} ${a.finalUrl.slice(0, 150)} · ${a.bytes} bytes${a.meta?.title ? ` · title=${a.meta.title.slice(0, 150)}` : ""}`);
      if (textN) { const t = readText("alt", f); if (t) console.log(`  text: ${t.replace(/\s+/g, " ").slice(0, textN)}`); }
    }
    if (has("text")) { const t = readText("pages", k); if (t) console.log(`  text: ${t.slice(0, Number(opt("text", "1500")) || 1500)}`); }
  }
}
function cmdGrep() {
  const row = readRows().find((r) => r.row === Number(opt("row")));
  if (!row) throw new Error("no such row");
  const where = opt("in", "page");
  const text = textRead(row, where);
  if (!text) { console.log(`no text for ${where}`); return; }
  const re = new RegExp(opt("re"), "gi");
  const width = Number(opt("width", "260"));
  let n = 0;
  for (const m of text.matchAll(re)) {
    console.log(`[${m.index}] …${text.slice(Math.max(0, m.index! - width), m.index! + m[0].length + width)}…`);
    if (++n >= Number(opt("max", "8"))) break;
  }
  console.log(`${n} shown · text of ${text.length} characters (${where})`);
}

// ── verify ───────────────────────────────────────────────────────────────────────
function readVerdicts(file = path.join(OUT_DIR, fileOf("verdicts", "jsonl"))): Verdict[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("//")).map((l, i) => { try { return JSON.parse(l) as Verdict; } catch { throw new Error(`${file}: line ${i + 1} is not JSON`); } });
}
async function cmdVerify(dir: string) {
  const rows = readRows();
  const verdicts = readVerdicts();
  const byRow = new Map<number, Verdict>();
  const problems: string[] = [];
  for (const v of verdicts) { if (byRow.has(v.row)) problems.push(`row ${v.row}: two verdicts`); byRow.set(v.row, v); }
  for (const r of rows) {
    const v = byRow.get(r.row);
    if (!v) { problems.push(`row ${r.row}: no verdict`); continue; }
    for (const p of verdictProblems(v, r, v.readFrom ? textRead(r, v.readFrom) : null)) problems.push(`row ${r.row}: ${p}`);
  }
  for (const v of verdicts) if (!rows.some((r) => r.row === v.row)) problems.push(`row ${v.row}: not in the list`);
  if (problems.length) { console.error(problems.slice(0, 60).join("\n")); console.error(`${problems.length} problem(s); ${byRow.size} of ${rows.length} rows have a verdict`); if (!has("partial")) process.exit(1); }

  // What the next export will hold: the rows that fail are set aside before changes are counted, as placeholder-dated rows are.
  const failed = rows.filter((r) => byRow.get(r.row) && byRow.get(r.row)!.outcome !== "supported").map((r) => r.historyId);
  const c = await duck(dir);
  await c.run(`CREATE TABLE failed (id VARCHAR)`);
  if (failed.length) await c.run(`INSERT INTO failed VALUES ${failed.map((id) => `('${id.replace(/'/g, "''")}')`).join(", ")}`);
  const one = async (sql: string) => Number((await c.runAndReadAll(sql)).getRows()[0][0]);
  await c.run(`CREATE TABLE recount AS
    WITH kept AS (SELECT h.*, lag(h.toAxis) OVER w AS p_to, lag(h.occurredAt) OVER w AS p_at, row_number() OVER w AS rn
                  FROM status_history h WHERE NOT h.placeholderDate AND h.id NOT IN (SELECT id FROM failed)${SCOPE === "web" ? " AND NOT h.unverifiedEnrichment" : ""}
                  WINDOW w AS (PARTITION BY h.claimId ORDER BY h.seq ASC NULLS LAST, h.occurredAt, h.createdAt))
    SELECT k.id, k.claimId, k.trajectoryChange AS was,
           CASE WHEN k.rn = 1 OR k.toAxis IS NOT DISTINCT FROM k.p_to OR NOT (k.occurredAt > k.p_at) THEN NULL
                WHEN k.rowKind = 'row_sourced' THEN 't1' WHEN k.trajectoryChange = 't2_only' THEN 't2_only' ELSE NULL END AS now
    FROM kept k`);
  // The recount must reproduce the export where no row was set aside.
  const drift = await one(`SELECT count(*) FROM recount r WHERE r.was IS DISTINCT FROM r.now AND r.claimId NOT IN (SELECT claimId FROM status_history WHERE id IN (SELECT id FROM failed))`);
  if (drift) throw new Error(`the recount differs from the export on ${drift} rows of claims with no failed row: the rule here is not the export's`);
  const t1Before = await one(`SELECT count(*) FROM claims WHERE trajectoryT1`), t2Before = await one(`SELECT count(*) FROM claims WHERE trajectoryT2`);
  const t1After = await one(`SELECT count(DISTINCT claimId) FROM recount WHERE now = 't1'`), t2After = await one(`SELECT count(DISTINCT claimId) FROM recount WHERE now IS NOT NULL`);
  const changesBefore = await one(`SELECT count(*) FROM status_history WHERE trajectoryChange = 't1'`), changesAfter = await one(`SELECT count(*) FROM recount WHERE now = 't1'`);
  const lostWithFailed = await one(`SELECT count(*) FROM status_history h WHERE h.trajectoryChange = 't1' AND h.id IN (SELECT id FROM failed)`);
  const lostOther = await one(`SELECT count(*) FROM recount r WHERE r.was = 't1' AND r.now IS NULL`);
  const gained = await one(`SELECT count(*) FROM recount r WHERE r.was IS NULL AND r.now = 't1'`);

  const count = <K extends string>(keyOf: (r: Row, v: Verdict) => K) => { const m = new Map<K, number>(); for (const r of rows) { const v = byRow.get(r.row); if (v) m.set(keyOf(r, v), (m.get(keyOf(r, v)) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const page = (r: Row) => readJson("pages", key(r.url)) as PageMeta | null;
  // Where the code finds each verdict's date: a date of the DOI's records, the text read, the tags or the source of what was read, then of the row's own page.
  const foundIn = (r: Row, v: Verdict | undefined): string => {
    if (!v?.dateOnPage) return "";
    const k = key(r.url), from = v.readFrom ?? "page";
    const alt = from.startsWith("alt:") ? `${k}.${from.slice(4)}` : null;
    const metaText = (kind: string, kk: string) => Object.values((readJson(kind, kk) as PageMeta | null)?.meta ?? {}).join(" · ");
    const texts = [
      { from: "text read", text: textRead(r, from) },
      ...(alt ? [{ from: "tags of what was read", text: metaText("alt", alt) }, { from: "source of what was read", text: cache.body("alt", alt)?.toString("utf8") ?? null }] : []),
      { from: "text of the row's page", text: from === "page" ? null : readText("pages", k) },
      { from: "tags of the row's page", text: metaText("pages", k) },
      { from: "source of the row's page", text: cache.body("pages", k)?.toString("utf8") ?? null },
    ];
    return dateFoundIn(v.dateOnPage, doiOf(r.url) ? recordDates(readJson("crossref", k)?.record, readJson("pubmed", k)) : [], texts);
  };
  const results = rows.map((r) => {
    const v = byRow.get(r.row), p = page(r);
    return { ...Object.fromEntries(ROW_COLS.map((k) => [k, r[k]])), httpStatus: p?.status ?? p?.error ?? "", finalHost: p ? hostOf(p.finalUrl) : "", outcome: v?.outcome ?? "", readFrom: v?.readFrom ?? "", fullText: v?.fullText ?? "", dateOnPage: v?.dateOnPage ?? "", dateAgreement: v?.date ?? "", dateFoundIn: foundIn(r, v), quote: v?.quote ?? "", note: v?.note ?? "" };
  });
  const cols = [...ROW_COLS, "httpStatus", "finalHost", "outcome", "readFrom", "fullText", "dateOnPage", "dateAgreement", "dateFoundIn", "quote", "note"];
  fs.writeFileSync(path.join(OUT_DIR, fileOf("results", "csv")), [cols.join(","), ...results.map((r) => cols.map((k) => csvCell((r as Record<string, unknown>)[k])).join(","))].join("\n") + "\n");
  const fetched = rows.map(page).filter(Boolean) as PageMeta[];
  const days = fetched.map((p) => p.fetchedAt.slice(0, 10)).sort();
  const supported = rows.filter((r) => byRow.get(r.row)?.outcome === "supported");
  const claimsAll = new Set(rows.map((r) => r.claimId)), claimsCounted = new Set(rows.filter((r) => r.counted === "t1").map((r) => r.claimId));
  const claimsKeep = new Set(supported.filter((r) => r.counted === "t1").map((r) => r.claimId));
  const where = new Map(rows.map((r, i) => [Number(r.row), results[i].dateFoundIn]));
  const tally = (list: string[]) => { const m = new Map<string, number>(); for (const x of list) m.set(x, (m.get(x) ?? 0) + 1); return Object.fromEntries([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); };
  const failedSet = new Set(failed);
  const prevOf = new Map<string, Row | null>();
  { const last = new Map<string, Row>(); for (const r of rows) { prevOf.set(r.historyId, last.get(r.claimId) ?? null); last.set(r.claimId, r); } }
  const summary = {
    export: path.basename(dir), ...(SCOPE === "web" ? { scope: "every row with a source of its own on an enriched claim that the check of the state \"no web tools\" did not cover" } : { state: STATE }), complete: !problems.length, fetchedFrom: days[0] ?? "", fetchedTo: days[days.length - 1] ?? "", userAgent: UA,
    rows: rows.length, claims: claimsAll.size, addresses: new Set(rows.map((r) => r.url)).size, countedChanges: rows.filter((r) => r.counted === "t1").length, claimsWithCountedChange: claimsCounted.size,
    outcomes: Object.fromEntries(count((_, v) => v.outcome)), outcomesOfCountedChanges: Object.fromEntries(count((r, v) => (r.counted === "t1" ? v.outcome : "(not a counted change)") as string).filter(([k]) => k !== "(not a counted change)")),
    supportedByReadFrom: Object.fromEntries(count((_, v) => (v.outcome === "supported" ? (v.readFrom ?? "").replace(/^alt:.*/, "another address of the same record") : "(not supported)") as string).filter(([k]) => k !== "(not supported)")),
    supportedByDate: Object.fromEntries(count((_, v) => (v.outcome === "supported" ? v.date ?? "" : "(not supported)") as string).filter(([k]) => k !== "(not supported)")),
    // The date of every supported row, looked for by code. "by reading only" lists the rows where the code does not find it.
    supportedDateFoundIn: tally(supported.map((r) => (where.get(r.row) || "by reading only").replace(/^(crossref|pubmed): .*/, (m) => (m === REGISTERED ? m : "a date of the DOI's record")))),
    supportedOnRegistrationDateOnly: supported.filter((r) => where.get(r.row) === REGISTERED).map((r) => r.row),
    supportedDateByReadingOnly: supported.filter((r) => !where.get(r.row)).map((r) => r.row),
    // Step 3 failed in two ways: the whole text was read and is silent, or only the title and the abstract could be read.
    eventNotInTextRead: { wholeTextRead: rows.filter((r) => byRow.get(r.row)?.outcome === "event_not_on_page" && !byRow.get(r.row)?.fullText).length, fullTextUnread: rows.filter((r) => byRow.get(r.row)?.fullText === "unread").length },
    outcomesByImporter: Object.fromEntries([...new Set(rows.map((r) => r.importer))].sort().map((imp) => [imp, Object.fromEntries(count((r, v) => (r.importer === imp ? v.outcome : "") as string).filter(([k]) => k))])),
    failedRows: failed.length, failedCountedChanges: lostWithFailed, claimsKeepingACheckedChange: claimsKeep.size, claimsLosingEveryCheckedChange: claimsCounted.size - claimsKeep.size,
    // A supported row whose stored fromAxis was set by a row of the same claim that failed: the change stands, the status it started from does not.
    supportedRowsAfterAFailedRow: supported.filter((r) => { const p = prevOf.get(r.historyId); return p && failedSet.has(p.historyId); }).map((r) => r.row),
    recount: { t1Before, t1After, t2Before, t2After, changesBefore, changesAfter, countedChangesOnFailedRows: lostWithFailed, otherChangesNoLongerCounted: lostOther, rowsNewlyCounted: gained },
  };
  fs.writeFileSync(path.join(OUT_DIR, fileOf("summary", "json")), JSON.stringify(summary, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
}

async function main() {
  if (cmd === "rows") await cmdRows(home(argv[1] ?? ""));
  else if (cmd === "fetch") await cmdFetch();
  else if (cmd === "alt") await cmdAlt();
  else if (cmd === "digest") cmdDigest();
  else if (cmd === "grep") cmdGrep();
  else if (cmd === "verify") await cmdVerify(home(argv[1] ?? ""));
  else throw new Error("usage: enrichment-check.ts rows|fetch|alt|digest|grep|verify … (see the header)");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
