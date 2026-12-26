/**
 * list-check.ts — the entries of the five importers whose lists were typed into the script, compared with the
 * pages they cite (owner's decision of 2026-12-24, docs/paper/decisions.md 1c item 2).
 *
 * The five: nuclear_tests_v1, iau_constellations_v1, solar_system_v1, iau_v1, stasi_v1. Their scripts hold the
 * entries as a literal list; a language model wrote the lists. Each claim names a page. The check asks, for
 * every particular of every entry (a name, a date, a number, a place), whether that page gives it.
 *
 *   npx tsx scripts/paper/list-check.ts entries ~/er-export/<date>   # the entries and their particulars, from the release files
 *   npx tsx scripts/paper/list-check.ts fetch                        # the pages the claims cite, and the alternates
 *   npx tsx scripts/paper/list-check.ts others                       # other pages, for entries whose own page does not exist
 *   npx tsx scripts/paper/list-check.ts show --n <entry>             # what was found, for the reader
 *   npx tsx scripts/paper/list-check.ts grep --n <entry> --re <pattern> [--other]
 *   npx tsx scripts/paper/list-check.ts compare [--partial]          # results.csv, summary.json and mismatches.md
 *
 * How a particular is looked for (docs/paper/list-check/README.md has the full wording):
 *   - on a page with tables, in the rows about the entry: the rows that hold its name and its date, failing that
 *     its name, failing that its date (list-lib.ts, rowsFor);
 *   - else anywhere on the page.
 * A date, a yield or a category found only outside the entry's rows, on a page that several entries cite, proves
 * nothing (it may be another test's), and a particular the code does not find may be written another way: both
 * are read, and the reading is in readings.jsonl with the span it rests on. "compare" checks that each span
 * stands in the page, and stops while a particular is neither found by the code nor read.
 *
 * Where the address on a claim does not exist, or is a disambiguation page, there is no page to compare with.
 * Such entries are then compared, by code alone, with other pages, which the claim does not cite: the rows of
 * the tables in Wikipedia's list of the country's tests and in the articles it links about that country's
 * series, or Wikipedia's two lists of the constellations (list-lib.ts, againstTestRows). That second result is
 * reported apart and never added to the first.
 *
 * Requests: one at a time per host, 1.5 s apart, the client name of fetch-lib.ts. Pages are kept outside the
 * repository (--cache, default ~/er-export/list-check). No database access.
 */
import * as fs from "fs";
import * as path from "path";
import { DuckDBInstance } from "@duckdb/node-api";
import { Cache, PageMeta, UA, csvCell, fetchPage, home, hostOf, key, spanInText } from "./fetch-lib";
import { dateForms } from "./enrichment-lib";
import { Fact, Kind, TestRow, againstTestRows, constellationFacts, findFact, linkedTitles, norm, nuclearFacts, parseCsv, rowDates, rowsFor, rowsUnderHeading, tableCells, tableRows, testRows } from "./list-lib";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k: string, d = "") => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const has = (k: string) => argv.includes(`--${k}`);

const OUT_DIR = "docs/paper/list-check";
const IMPORTERS = ["nuclear_tests_v1", "iau_constellations_v1", "solar_system_v1", "iau_v1", "stasi_v1"];
const CACHE = home(opt("cache", "~/er-export/list-check"));
const cache = new Cache(CACHE);

type Entry = { n: number; claimId: string; importer: string; subject: string; group: string; series: string; text: string; address: string; addressFrom: string; sourceRowUrl: string; facts: Fact[] };
/**
 * A reading of one particular: "same" (the page gives the entry's value, written another way), "rounded" (the
 * page's figure and the entry's are one figure at the coarser of their two precisions), "other_value" (the page
 * gives another value), "absent" (the page does not give it). All but "absent" quote the span they rest on.
 */
type Reading = { claimId: string; fact: string; page?: "other"; outcome: "same" | "rounded" | "other_value" | "absent"; quote?: string; note?: string };

/**
 * Other pages, for entries whose own page does not exist. One list article per country, and every article it
 * links whose title says it is about nuclear tests; the two lists of the constellations.
 */
const OTHER_START: Record<string, string[]> = {
  "Soviet Union": ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_the_Soviet_Union"],
  China: ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_China"],
  France: ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_France"],
  "United Kingdom": ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_the_United_Kingdom"],
  "United States": ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_the_United_States"],
  "North Korea": ["https://en.wikipedia.org/wiki/List_of_nuclear_weapons_tests_of_North_Korea"],
  constellations: ["https://en.wikipedia.org/wiki/IAU_designated_constellations", "https://en.wikipedia.org/wiki/IAU_designated_constellations_by_area"],
};
/**
 * Of the articles a list links: those about a series of tests or one test, by their title. Not other lists,
 * treaties, or missile tests. Every list carries one navigation box that links the other countries' series, so
 * a second pattern keeps each country to its own articles.
 */
const FOLLOW = /^Operation_|^Project_|nuclear_tests?\)?$|nuclear_(?:weapons_)?test(?:s|ing)_(?:at|in)_/i;
const NOT_FOLLOWED = /^List_of|Treaty|International_Day|missile|stockpiles|^Nuclear_(?:weapons_)?tests?$/i;
const OWN: Record<string, RegExp> = {
  "United States": /^Operation_|^Project_|\(nuclear_tests?\)$/i,
  "Soviet Union": /Soviet/i,
  France: /French|^Gerboise_Bleue|^Canopus_\(nuclear_test\)/i,
  "United Kingdom": /British|^Operation_/i,
  China: /^Project_|^596|^Operation_21/i,
  "North Korea": /North_Korean_nuclear_test/i,
};

// ── entries ──────────────────────────────────────────────────────────────────────
async function cmdEntries(dir: string) {
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  for (const t of ["claims", "edges", "sources"]) await c.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${path.join(dir, `${t}.parquet`).replace(/'/g, "''")}')`);
  const got = (await c.runAndReadAll(`
    SELECT c.id, c.ingestedBy, c.text, coalesce(c.metadata, ''), coalesce(string_agg(DISTINCT s.url, ' '), ''), coalesce(any_value(s.name), '')
    FROM claims c LEFT JOIN edges e ON e.claimId = c.id LEFT JOIN sources s ON s.id = e.sourceId
    WHERE c.ingestedBy IN (${IMPORTERS.map((x) => `'${x}'`).join(", ")})
    GROUP BY 1, 2, 3, 4 ORDER BY c.ingestedBy, c.id`)).getRows();
  const particulars = parseCsv(fs.readFileSync(path.join(OUT_DIR, "particulars.csv"), "utf8"));
  const entries: Entry[] = got.map((r, i) => {
    const [claimId, importer, text, mdText, sourceUrl, sourceName] = r.map((x) => String(x ?? ""));
    const md = mdText ? JSON.parse(mdText) : {};
    let facts: Fact[], subject: string, group = importer, series = "", address = sourceUrl, addressFrom = sourceUrl ? "the claim's source" : "none";
    if (importer === "nuclear_tests_v1") {
      facts = nuclearFacts(md); subject = `${md.country}: ${md.testName} (${md.date})`; group = String(md.country); series = String(md.series ?? "");
      address = String(md.sourceUrl ?? ""); addressFrom = address ? "the claim's metadata (sourceUrl)" : "none";
    } else if (importer === "iau_constellations_v1") {
      facts = constellationFacts(text, md); subject = facts[0]?.value ?? text.slice(0, 30); group = "constellations";
    } else {
      const mine = particulars.filter((p) => p.claimId === claimId);
      if (!mine.length) throw new Error(`${claimId} (${importer}) has no particulars in particulars.csv`);
      subject = mine[0].subject;
      facts = mine.map((p) => {
        const isDate = /^\d{4}-\d{2}-\d{2}$/.test(p.value) && !p.forms;
        return { fact: p.fact, kind: (isDate ? "date" : "text") as Kind, value: p.value, forms: isDate ? dateForms(p.value) : p.forms.split("|").map((x) => x.trim()).filter(Boolean) };
      });
    }
    return { n: i + 1, claimId, importer, subject: subject || sourceName, group, series, text, address, addressFrom, sourceRowUrl: sourceUrl, facts };
  });
  const stray = particulars.filter((p) => !entries.some((e) => e.claimId === p.claimId));
  if (stray.length) throw new Error(`particulars.csv names claims that are not in the release: ${stray.map((p) => p.claimId).join(", ")}`);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(path.join(CACHE, "entries.json"), JSON.stringify(entries, null, 1));
  const cols = ["n", "claimId", "importer", "subject", "address", "addressFrom", "sourceRowUrl", "particulars"];
  fs.writeFileSync(path.join(OUT_DIR, "entries.csv"), [cols.join(","), ...entries.map((e) => [e.n, e.claimId, e.importer, e.subject, e.address, e.addressFrom, e.sourceRowUrl, e.facts.map((f) => `${f.fact}=${f.value}`).join("; ")].map(csvCell).join(","))].join("\n") + "\n");
  const by = (f: (e: Entry) => string) => { const m = new Map<string, number>(); for (const e of entries) m.set(f(e), (m.get(f(e)) ?? 0) + 1); return Object.fromEntries(m); };
  console.log(`${entries.length} entries, ${entries.reduce((a, e) => a + e.facts.length, 0)} particulars, ${new Set(entries.map((e) => e.address).filter(Boolean)).size} addresses`, by((e) => e.importer));
}
function readEntries(): Entry[] {
  const f = path.join(CACHE, "entries.json");
  if (!fs.existsSync(f)) throw new Error(`${f} is missing: run "entries <export dir>" first`);
  return JSON.parse(fs.readFileSync(f, "utf8"));
}
type Alternate = { claimId: string; label: string; url: string; why: string };
const readAlternates = (): Alternate[] => (fs.existsSync(path.join(OUT_DIR, "alternates.csv")) ? (parseCsv(fs.readFileSync(path.join(OUT_DIR, "alternates.csv"), "utf8")) as unknown as Alternate[]) : []);
const readReadings = (): Reading[] => (fs.existsSync(path.join(OUT_DIR, "readings.jsonl")) ? fs.readFileSync(path.join(OUT_DIR, "readings.jsonl"), "utf8").split("\n").filter((l) => l.trim()).map((l, i) => { try { return JSON.parse(l) as Reading; } catch { throw new Error(`readings.jsonl: line ${i + 1} is not JSON`); } }) : []);

// ── fetch ────────────────────────────────────────────────────────────────────────
/** A fragment (#…) is never sent to a server: the page asked for is the address without it. */
const sent = (url: string) => url.replace(/#.*$/, "");
async function fetchAll(kind: string, urls: string[]) {
  const todo = [...new Set(urls)].filter((u) => has("refetch") || !cache.has(kind, key(u)));
  console.log(`${new Set(urls).size} addresses, ${todo.length} to fetch`);
  const queue = [...todo];
  let done = 0;
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      const m = await fetchPage(cache, sent(u), kind, key(u));
      console.log(`${++done}/${todo.length} ${m.status ?? m.error} ${u}${m.finalUrl !== sent(u) ? ` → ${m.finalUrl}` : ""}`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}
async function cmdFetch() {
  await fetchAll("pages", readEntries().map((e) => e.address).filter(Boolean));
  await fetchAll("alt", readAlternates().map((a) => a.url));
}
async function cmdOthers() {
  const entries = readEntries();
  const groups = [...new Set(entries.filter((e) => !readable(e.address)).map((e) => e.group))].filter((g) => OTHER_START[g]);
  const index: Record<string, string[]> = {};
  for (const g of groups) {
    await fetchAll("other", OTHER_START[g]);
    const linked = new Set<string>();
    if (g !== "constellations") for (const start of OTHER_START[g]) {
      const html = cache.body("other", key(start))?.toString("utf8") ?? "";
      for (const t of linkedTitles(html)) { const title = decodeURIComponent(t); if (FOLLOW.test(title) && !NOT_FOLLOWED.test(title) && OWN[g].test(title)) linked.add(`https://en.wikipedia.org/wiki/${t}`); }
    }
    for (const s of OTHER_START[g]) linked.delete(s);
    console.log(`${g}: ${linked.size} linked articles`);
    await fetchAll("other", [...linked]);
    index[g] = [...OTHER_START[g], ...[...linked].sort()];
  }
  fs.writeFileSync(path.join(CACHE, "others.json"), JSON.stringify(index, null, 1));
}

// ── what was fetched ─────────────────────────────────────────────────────────────
const pageOf = (kind: string, url: string) => (url ? cache.json<PageMeta>(kind, key(url)) : null);
/** A Wikipedia page that only lists the articles a title may mean. It is not the article, and nothing is compared with it. */
const disambiguation = (url: string, kind = "pages") => /This disambiguation page lists articles associated with the title/.test(cache.text(kind, key(url)) ?? "");
/** A page that can be compared with: HTTP 200, some text, and not a disambiguation page. */
function readable(url: string, kind = "pages"): boolean {
  const p = pageOf(kind, url);
  return !!p && p.status === 200 && (cache.text(kind, key(url))?.length ?? 0) >= 200 && !disambiguation(url, kind);
}
type Read = { readFrom: string; url: string; text: string; rows: string[] };
function readFor(e: Entry, alternates: Alternate[]): Read | null {
  const alt = alternates.find((a) => a.claimId === e.claimId);
  if (alt && readable(alt.url, "alt")) return { readFrom: `alt:${alt.label}`, url: alt.url, text: cache.text("alt", key(alt.url))!, rows: tableRows(cache.body("alt", key(alt.url))?.toString("utf8") ?? "") };
  if (!readable(e.address)) return null;
  return { readFrom: "page", url: e.address, text: cache.text("pages", key(e.address))!, rows: tableRows(cache.body("pages", key(e.address))?.toString("utf8") ?? "") };
}
const othersIndex = (): Record<string, string[]> => { const f = path.join(CACHE, "others.json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}; };
function othersFor(e: Entry): Read[] {
  const index = othersIndex();
  return (index[e.group] ?? []).filter((u) => readable(u, "other")).map((u) => ({ readFrom: "other", url: u, text: cache.text("other", key(u))!, rows: tableRows(cache.body("other", key(u))?.toString("utf8") ?? "") }));
}
type Second = { page: string; basis: string; none: string; row: string; text: string; findings: { fact: string; outcome: string; said: string }[] };
/** A constellation against Wikipedia's two lists: the rows whose cell under "Constellation" is its name, of both lists together. */
function secondConstellation(e: Entry, others: Read[]): Second {
  const rows = others.flatMap((o) => rowsUnderHeading(tableCells(cache.body("other", key(o.url))?.toString("utf8") ?? ""), /^Constellation\b/, e.facts[0].value));
  const text = others.map((o) => o.text).join("\n"), page = others.map((o) => o.url).join(" + ");
  if (!rows.length) return { page, basis: "", none: "no row for the name in either list", row: "", text, findings: [] };
  const findings = e.facts.map((f) => {
    const got = findFact(f, "", rows);
    if (got.found === "row") return { fact: f.fact, outcome: "agrees", said: got.form };
    // An area the entry gives in whole degrees agrees when rounded with the list's figure to three decimals.
    const area = f.fact === "area" ? rows.join(" ").match(/\| (\d{1,4}\.\d{3}) \|/)?.[1] : undefined;
    if (area && Math.round(Number(area)) === Number(f.forms[0])) return { fact: f.fact, outcome: "agrees when rounded", said: area };
    return { fact: f.fact, outcome: area ? "differs" : "not found in the row", said: area ?? "" };
  });
  return { page, basis: "name", none: "", row: rows.join(" ‖ "), text, findings };
}
/** A test against the rows of the tables on Wikipedia's pages for the country: those of the entry's series where a page bears its name, else all of them. */
const rowsOfPage = new Map<string, TestRow[]>();
function secondTest(e: Entry, others: Read[]): Second {
  const rowsOf = (o: Read) => { if (!rowsOfPage.has(o.url)) rowsOfPage.set(o.url, testRows(cache.body("other", key(o.url))?.toString("utf8") ?? "")); return rowsOfPage.get(o.url)!; };
  const series = /^Operation /.test(e.series) ? norm(e.series) : "";
  const title = (o: Read) => norm(decodeURIComponent(o.url.split("/wiki/")[1] ?? "").replace(/_/g, " "));
  const mine = series && others.some((o) => title(o).includes(series)) ? others.filter((o) => title(o).includes(series)) : others;
  const all = mine.flatMap((o) => rowsOf(o).map((r) => ({ r, o })));
  const got = againstTestRows(e.facts, all.map((x) => x.r));
  const text = mine.map((o) => o.text).join("\n");
  if (!got.row) {
    // No test of that date: the dates the pages give in the same month, for the reader.
    const month = e.facts.find((f) => f.kind === "date")?.value.slice(0, 7) ?? "";
    const near = [...new Set(all.flatMap((x) => rowDates(x.r)).filter((d) => month && d.startsWith(month)))].sort();
    return { page: mine.length === 1 ? mine[0].url : `${mine.length} pages`, basis: "", none: `no row of that name or date; the pages' dates in ${month}: ${near.join(", ") || "none"}`, row: "", text, findings: [] };
  }
  const from = all.find((x) => x.r === got.row)!.o;
  return { page: from.url, basis: `${got.basis}${got.basis === "date" && got.rowsOfDate > 1 ? ` (${got.rowsOfDate} rows of that date; the one that fits best)` : ""}`, none: "", row: got.row.text, text: from.text, findings: got.findings };
}
function status(e: Entry): string {
  if (!e.address) return "no address";
  const p = pageOf("pages", e.address);
  if (!p) return "not fetched";
  if (p.status === 200 && disambiguation(e.address)) return "200, a disambiguation page";
  if (p.status === 200) return readable(e.address) ? (hostOf(p.finalUrl) !== hostOf(sent(e.address)) || new URL(p.finalUrl).pathname !== new URL(sent(e.address)).pathname ? "200, at another address" : "200") : "200, no text";
  return String(p.status ?? p.error);
}

// ── compare ──────────────────────────────────────────────────────────────────────
type Line = Record<string, string | number>;
function compare(partial: boolean) {
  const entries = readEntries(), alternates = readAlternates(), readings = readReadings();
  const citedBy = new Map<string, number>();
  for (const e of entries) if (e.address) citedBy.set(e.address, (citedBy.get(e.address) ?? 0) + 1);
  const problems: string[] = [];
  const lines: Line[] = [];
  const used = new Set<Reading>();
  for (const e of entries) {
    const read = readFor(e, alternates);
    const st = status(e), p = pageOf("pages", e.address);
    const own = read ? rowsFor(e.facts, read.rows) : null;
    const pageNorm = read ? norm(read.text) : "";
    // The second comparison, for an entry whose own page does not exist: other pages, which the claim does not cite.
    const others = read ? [] : othersFor(e);
    const second = !others.length ? null : e.group === "constellations" ? secondConstellation(e, others) : secondTest(e, others);
    for (const f of e.facts) {
      const line: Line = { n: e.n, claimId: e.claimId, importer: e.importer, subject: e.subject, address: e.address, httpStatus: st, finalUrl: p && p.finalUrl !== sent(e.address) ? p.finalUrl : "", readFrom: read?.readFrom ?? "", rowBasis: own?.basis ?? "", fact: f.fact, value: f.value, found: "", form: "", context: "", outcome: "", reading: "", quote: "", note: "", otherPage: "", otherBasis: "", otherFound: "", otherContext: "", otherOutcome: "" };
      // A reading names one particular, or "*" for every particular of the entry that the code did not settle.
      const reading = (page?: "other", settled = false) => { const r = readings.find((x) => x.claimId === e.claimId && x.fact === f.fact && x.page === page) ?? (settled ? undefined : readings.find((x) => x.claimId === e.claimId && x.fact === "*" && x.page === page)); if (r) used.add(r); return r; };
      const settle = (found: string, weak: boolean, r: Reading | undefined, text: string, label: string): string => {
        if (r) {
          if ((r.outcome !== "absent" && !r.quote) || (r.quote && !spanInText(r.quote, text))) problems.push(`entry ${e.n} ${f.fact}${label}: the quoted span is not in the page`);
          return r.outcome === "same" ? "agrees" : r.outcome === "rounded" ? "agrees when rounded" : r.outcome === "other_value" ? "differs" : "not given";
        }
        if (found === "row" || (found === "page" && !weak)) return "agrees";
        problems.push(`entry ${e.n} (${e.subject}) ${f.fact}${label}: ${found === "page" ? "on the page but not in a row about the entry" : "not found by code"}; needs a reading`);
        return "unread";
      };
      if (!read) line.outcome = e.address ? "no page" : "no address";
      else {
        const got = findFact(f, pageNorm, own!.rows);
        // A date, a yield or a category found outside the entry's rows, on a page several entries cite, may be another entry's.
        // And where the page has the name in one row and the date in another, neither is settled by being on the page.
        const shared = (citedBy.get(e.address) ?? 0) > 1, split = shared && own!.split && (f.kind === "name" || f.kind === "date");
        const weak = (shared && (f.kind === "date" || f.kind === "yield" || f.kind === "type")) || split;
        const r = reading(undefined, !split && (got.found === "row" || (got.found === "page" && !weak)));
        Object.assign(line, { found: got.found, form: got.form, context: got.context, reading: r?.outcome ?? "", quote: r?.quote ?? "", note: r?.note ?? "", outcome: settle(split && got.found !== "no" ? "page" : got.found, weak, r, read.text, "") });
      }
      if (second) {
        const r = reading("other", true), mine = second.findings.find((x) => x.fact === f.fact);
        const outcome = !second.basis ? "no row" : r ? settle("row", false, r, second.text, " (other page)") : mine?.outcome ?? "not found in the row";
        Object.assign(line, { otherPage: second.page, otherBasis: second.basis || second.none, otherFound: mine?.said ?? "", otherContext: second.row.slice(0, 420), otherOutcome: outcome, ...(r ? { reading: r.outcome, quote: r.quote ?? "", note: r.note ?? "" } : {}) });
      }
      lines.push(line);
    }
  }
  for (const r of readings) if (!used.has(r)) problems.push(`a reading for ${r.claimId} ${r.fact}${r.page ? " (other page)" : ""} fits no particular`);
  if (problems.length) { console.error(problems.slice(0, Number(opt("show", "40"))).join("\n")); console.error(`${problems.length} problem(s)`); if (!partial) process.exit(1); }

  const cols = Object.keys(lines[0]);
  fs.writeFileSync(path.join(OUT_DIR, "results.csv"), [cols.join(","), ...lines.map((l) => cols.map((k) => csvCell(l[k])).join(","))].join("\n") + "\n");
  const tally = (list: string[]) => { const m = new Map<string, number>(); for (const x of list) m.set(x, (m.get(x) ?? 0) + 1); return Object.fromEntries([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); };
  const perEntry = (f: (ls: Line[], e: Entry) => string) => tally(entries.map((e) => f(lines.filter((l) => l.n === e.n), e)));
  const verdict = (ls: Line[], col: "outcome" | "otherOutcome") => { const o = ls.map((l) => String(l[col])).filter((x) => x !== "own label"); return o.includes("unread") ? "unread" : o.includes("differs") ? "a particular differs" : o.includes("not given") ? "a particular is not given" : o.includes("not found in the row") ? "a particular was not found in the row" : o.every((x) => x === "agrees" || x === "agrees when rounded") ? (o.includes("agrees when rounded") ? "every particular agrees, one or more when rounded" : "every particular agrees") : o[0]; };
  const fetched = entries.map((e) => pageOf("pages", e.address)).filter(Boolean) as PageMeta[];
  const days = fetched.map((x) => x.fetchedAt.slice(0, 10)).sort();
  const summary = {
    complete: !problems.length, fetchedFrom: days[0] ?? "", fetchedTo: days[days.length - 1] ?? "", userAgent: UA,
    entries: entries.length, particulars: lines.length, entriesByImporter: tally(entries.map((e) => e.importer)),
    addresses: new Set(entries.map((e) => e.address).filter(Boolean)).size,
    addressStatus: tally([...new Set(entries.map((e) => e.address).filter(Boolean))].map((u) => status(entries.find((e) => e.address === u)!))),
    entriesByAddressStatus: tally(entries.map(status)),
    entriesByAddressStatusAndImporter: Object.fromEntries(IMPORTERS.map((imp) => [imp, tally(entries.filter((e) => e.importer === imp).map(status))])),
    nuclearSourceRowsWithoutAddress: entries.filter((e) => e.importer === "nuclear_tests_v1" && !e.sourceRowUrl).length,
    // Against the page the claim cites.
    comparedWithOwnPage: { entries: entries.filter((e) => lines.some((l) => l.n === e.n && !["no page", "no address"].includes(String(l.outcome)))).length, particulars: lines.filter((l) => !["no page", "no address"].includes(String(l.outcome))).length, particularsSettledByReading: lines.filter((l) => l.reading && !l.otherOutcome).length },
    particularsByOutcome: tally(lines.map((l) => String(l.outcome))),
    particularsByOutcomeAndImporter: Object.fromEntries(IMPORTERS.map((imp) => [imp, tally(lines.filter((l) => l.importer === imp).map((l) => String(l.outcome)))])),
    particularsByFactAndOutcome: Object.fromEntries([...new Set(lines.map((l) => String(l.fact)))].filter((f) => ["name", "date", "yield", "location", "type", "abbreviation", "genitive", "area", "hemisphere"].includes(f)).map((f) => [f, tally(lines.filter((l) => l.fact === f).map((l) => String(l.outcome)))])),
    entriesByResult: perEntry((ls) => verdict(ls, "outcome")),
    entriesByResultAndImporter: Object.fromEntries(IMPORTERS.map((imp) => [imp, tally(entries.filter((e) => e.importer === imp).map((e) => verdict(lines.filter((l) => l.n === e.n), "outcome")))])),
    readings: readings.length, readingsByOutcome: tally(readings.map((r) => `${r.page === "other" ? "other page: " : ""}${r.outcome}`)),
    // Against another page, for the entries whose own page does not exist. Reported apart: the claim does not cite that page.
    otherPages: { entriesCompared: new Set(lines.filter((l) => l.otherOutcome).map((l) => l.n)).size, entriesByResult: tally(entries.filter((e) => lines.some((l) => l.n === e.n && l.otherOutcome)).map((e) => verdict(lines.filter((l) => l.n === e.n), "otherOutcome"))), particularsByOutcome: tally(lines.filter((l) => l.otherOutcome).map((l) => String(l.otherOutcome))), byImporter: Object.fromEntries(IMPORTERS.map((imp) => [imp, tally(entries.filter((e) => e.importer === imp && lines.some((l) => l.n === e.n && l.otherOutcome)).map((e) => verdict(lines.filter((l) => l.n === e.n), "otherOutcome")))]).filter(([, v]) => Object.keys(v as object).length)), particularsByFactAndOutcome: Object.fromEntries(["name", "date", "yield", "location", "type", "abbreviation", "genitive", "area", "hemisphere"].map((f) => [f, tally(lines.filter((l) => l.fact === f && l.otherOutcome).map((l) => String(l.otherOutcome)))])), pagesRead: Object.fromEntries(Object.entries(othersIndex()).map(([g, u]) => [g, u.filter((x) => readable(x, "other")).length])), byGroup: Object.fromEntries([...new Set(entries.map((e) => e.group))].map((g) => [g, tally(entries.filter((e) => e.group === g && lines.some((l) => l.n === e.n && l.otherOutcome)).map((e) => verdict(lines.filter((l) => l.n === e.n), "otherOutcome")))]).filter(([, v]) => Object.keys(v as object).length)) },
  };
  fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  fs.writeFileSync(path.join(OUT_DIR, "mismatches.md"), mismatches(entries, lines, status));
  console.log(JSON.stringify(summary, null, 2));
}

/** Every entry that does not agree on every particular, as a page to read, the two comparisons apart. Written by "compare" from the lines of results.csv. */
function mismatches(entries: Entry[], lines: Line[], statusOf: (e: Entry) => string): string {
  const cell = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
  const row = (...c: unknown[]) => `| ${c.map(cell).join(" | ")} |`;
  const head = (...c: string[]) => [row(...c), row(...c.map(() => "---"))];
  const count = (ls: Line[]) => `${new Set(ls.map((l) => l.n)).size} entries, ${ls.length} particulars`;
  // Lines of one entry that share an outcome and a reading are one row of the table.
  const grouped = (ls: Line[], k: (l: Line) => string) => { const m = new Map<string, Line[]>(); for (const l of ls) { const key = `${l.n}|${k(l)}`; m.set(key, [...(m.get(key) ?? []), l]); } return [...m.values()]; };
  const says = (g: Line[]) => g.map((l) => `${l.fact}: ${l.value}`).join("; ");
  const out = ["# Entries that do not agree on every particular", "", "Written by `scripts/paper/list-check.ts compare` from the lines of `results.csv`. Do not edit: change a reading or the code and run it again. The method, and what the outcomes mean, are in `README.md`.", ""];

  out.push("## 1. Against the page the claim cites", "");
  for (const [o, title] of [["differs", "A particular differs from the page"], ["not given", "A particular is not given on the page"], ["agrees when rounded", "A particular agrees when rounded"]] as const) {
    const ls = lines.filter((l) => l.outcome === o);
    out.push(`### ${title} (${count(ls)})`, "", ...head("n", "importer", "entry", "the entry says", "the page says", "note"));
    for (const g of grouped(ls, (l) => `${l.quote}|${l.note}`)) out.push(row(g[0].n, g[0].importer, g[0].subject, says(g), g[0].quote ? `"${g[0].quote}"` : "", g[0].note));
    out.push("");
  }
  const none = entries.filter((e) => lines.some((l) => l.n === e.n && (l.outcome === "no page" || l.outcome === "no address")));
  out.push(`### No page to compare with (${none.length} entries)`, "", ...head("address on the claim", "what it answers", "entries", "importer"));
  const byAddress = new Map<string, Entry[]>();
  for (const e of none) byAddress.set(e.address, [...(byAddress.get(e.address) ?? []), e]);
  for (const [a, es] of [...byAddress].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))) out.push(row(a || "(none)", statusOf(es[0]), es.length, [...new Set(es.map((e) => e.importer))].join(", ")));
  out.push("");

  const second = lines.filter((l) => l.otherOutcome);
  out.push("## 2. Against pages the claims do not cite", "", `The ${new Set(second.map((l) => l.n)).size} entries of section 1 without a page that have a list elsewhere on Wikipedia, compared by code alone with the rows of that list. These pages are not the claims' sources.`, "");
  for (const [o, title] of [["differs", "A particular differs from the row"], ["not found in the row", "A particular was not found in the row"], ["agrees when rounded", "A particular agrees when rounded"]] as const) {
    const ls = second.filter((l) => l.otherOutcome === o);
    out.push(`### ${title} (${count(ls)})`, "", ...head("n", "entry", "particular", "the entry says", "the row says", "row taken by", "the row", "page"));
    for (const l of ls) out.push(row(l.n, l.subject, l.fact, l.value, l.otherFound, l.otherBasis, String(l.otherContext).slice(0, 170), String(l.otherPage).replace("https://en.wikipedia.org/wiki/", "")));
    out.push("");
  }
  const noRow = entries.filter((e) => second.some((l) => l.n === e.n && l.otherOutcome === "no row"));
  out.push(`### No row of that name or date (${noRow.length} entries)`, "", ...head("n", "entry", "yield", "place", "what the pages have"));
  for (const e of noRow) { const l = second.find((x) => x.n === e.n)!; const f = (k: string) => e.facts.find((x) => x.fact === k)?.value ?? ""; out.push(row(e.n, e.subject, f("yield"), f("location"), `${l.otherBasis} (${l.otherPage})`)); }
  out.push("");
  return out.join("\n");
}

function cmdShow() {
  const e = readEntries().find((x) => x.n === Number(opt("n")));
  if (!e) throw new Error("no such entry");
  const read = readFor(e, readAlternates());
  console.log(`${e.n} · ${e.importer} · ${e.subject}\n${e.text}\naddress: ${e.address || "(none)"} · ${status(e)}${read ? ` · read from ${read.readFrom}, ${read.text.length} characters, ${read.rows.length} table rows` : ""}`);
  const sets: [string, Read, ReturnType<typeof rowsFor>][] = read ? [["", read, rowsFor(e.facts, read.rows)]] : othersFor(e).map((o) => ["other ", o, rowsFor(e.facts, o.rows)] as [string, Read, ReturnType<typeof rowsFor>]).filter((x) => x[2].basis);
  for (const [label, r, own] of sets) {
    console.log(`── ${label}${r.url} · rows about the entry: ${own.rows.length} (${own.basis || "none"})`);
    for (const row of own.rows.slice(0, Number(opt("rows", "3")))) console.log(`   row: ${row.trim().slice(0, Number(opt("width", "420")))}`);
    for (const f of e.facts) { const g = findFact(f, norm(r.text), own.rows); console.log(`   ${f.fact} = ${f.value} → ${g.found}${g.form ? ` ("${g.form}") …${g.context.slice(0, 200)}…` : ""}`); }
  }
}
function cmdGrep() {
  const e = readEntries().find((x) => x.n === Number(opt("n")));
  if (!e) throw new Error("no such entry");
  const reads = has("other") ? othersFor(e) : [readFor(e, readAlternates())].filter(Boolean) as Read[];
  const re = new RegExp(opt("re"), "gi"), width = Number(opt("width", "200"));
  for (const r of reads) {
    let n = 0;
    for (const m of r.text.matchAll(re)) { console.log(`${has("other") ? `${r.url.split("/").pop()} ` : ""}[${m.index}] …${r.text.slice(Math.max(0, m.index! - width), m.index! + m[0].length + width)}…`); if (++n >= Number(opt("max", "6"))) break; }
    if (!has("other")) console.log(`${n} shown · ${r.text.length} characters (${r.readFrom})`);
  }
}

async function main() {
  if (cmd === "entries") await cmdEntries(home(argv[1] ?? ""));
  else if (cmd === "fetch") await cmdFetch();
  else if (cmd === "others") await cmdOthers();
  else if (cmd === "compare") compare(has("partial"));
  else if (cmd === "show") cmdShow();
  else if (cmd === "grep") cmdGrep();
  else throw new Error("usage: list-check.ts entries|fetch|others|compare|show|grep … (see the header)");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
