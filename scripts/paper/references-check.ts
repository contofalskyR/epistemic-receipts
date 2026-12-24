/**
 * references-check.ts — every entry of docs/paper/references.bib against the record it names.
 *
 *   npx tsx scripts/paper/references-check.ts lookup <doi> [key]   # the registry's record of a DOI, printed as an entry
 *   npx tsx scripts/paper/references-check.ts page <url>           # what an address serves: status, titles, opening text
 *   npx tsx scripts/paper/references-check.ts check [--offline]    # docs/paper/references-check.csv; exit 1 on a mismatch
 *
 * An entry is written from what `lookup` or `page` shows, never from memory, and `check` then asks again:
 *   - an entry with a DOI is compared with the DOI's record at Crossref, or at DataCite where Crossref has none
 *     (title, every author's family name in order, year);
 *   - an entry with an address and no DOI is verified if the address answers 200 and the page carries the entry's
 *     title;
 *   - the dataset's own entry (er_zenodo) is compared with the committed copy of its Zenodo record. Nothing is
 *     asked of Zenodo, and no DOI of Zenodo is resolved (fetch-lib.ts refuses the host).
 * An entry that is not verified must carry the note "[UNVERIFIED — Robert to check]" with the reason, and a
 * verified entry must not: `check` stops on either. What "verified" means is in references-lib.ts.
 *
 * Requests: one at a time per host, 1.5 s apart, the client name of fetch-lib.ts, which names no project and
 * gives no address. Records and pages are kept outside the repository (--cache, default
 * ~/er-export/references-check). No database access.
 */
import * as fs from "fs";
import { Cache, PageMeta, UA, csvCell, fetchPage, follow, home, key, textOf } from "./fetch-lib";
import { BibEntry, RegistryRecord, UNVERIFIED, bibNames, charsetOf, compareWithRecord, crossrefRecord, dataciteRecord, firstAuthorOnly, namesMissing, pageCarries, pageTitles, parseBib, plain, sameTitle, toBib } from "./references-lib";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k: string, d = "") => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const has = (k: string) => argv.includes(`--${k}`);
const BIB = "docs/paper/references.bib", OUT = "docs/paper/references-check.csv";
const ZENODO_COPY = "docs/paper/zenodo/record-23049992-2026-10-24.json";
const cache = new Cache(home(opt("cache", "~/er-export/references-check")));

type Kept = { registry: "crossref" | "datacite" | ""; raw: Record<string, unknown> | null; status: string; fetchedAt: string };

/** The record of a DOI: Crossref, else DataCite. The registry's answer is kept as it came, with the day it was fetched. */
async function registry(doi: string, offline: boolean): Promise<{ record: RegistryRecord | null; status: string; fetchedAt: string }> {
  const k = key(doi.toLowerCase());
  let kept = cache.json<Kept>("doi", k);
  if (!kept && !offline) {
    kept = { registry: "", raw: null, status: "", fetchedAt: new Date().toISOString() };
    const a = await follow(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, "application/json");
    if (a.status === 200) kept = { ...kept, registry: "crossref", raw: JSON.parse(a.body.toString("utf8")).message, status: "crossref 200" };
    else {
      const b = await follow(`https://api.datacite.org/dois/${encodeURIComponent(doi)}`, "application/vnd.api+json");
      kept = b.status === 200 ? { ...kept, registry: "datacite", raw: JSON.parse(b.body.toString("utf8")).data.attributes, status: `crossref ${a.status ?? a.error} · datacite 200` } : { ...kept, status: `crossref ${a.status ?? a.error} · datacite ${b.status ?? b.error}` };
    }
    // An answer is kept only if it settles the matter: a record, or two plain "not found". A timeout or a refusal is asked again.
    if (kept.raw || kept.status === "crossref 404 · datacite 404") cache.save("doi", k, kept, null, null);
  }
  if (!kept) return { record: null, status: "not fetched", fetchedAt: "" };
  return { record: kept.raw ? (kept.registry === "crossref" ? crossrefRecord(kept.raw) : dataciteRecord(kept.raw)) : null, status: kept.status, fetchedAt: kept.fetchedAt };
}

/** A page as it was served, read in the character set it declares. */
async function page(url: string, offline: boolean): Promise<{ meta: PageMeta | null; html: string; text: string }> {
  const k = key(url);
  let meta = cache.json<PageMeta>("pages", k);
  if (!meta && !offline) meta = await fetchPage(cache, url, "pages", k);
  const body = cache.body("pages", k);
  if (!meta || !body || !/html|xml|text/i.test(meta.contentType || "html")) return { meta, html: "", text: "" };
  const charset = charsetOf(meta.contentType, body.subarray(0, 2048).toString("latin1"));
  let html: string;
  try { html = new TextDecoder(charset).decode(body); } catch { html = body.toString("utf8"); }
  return { meta, html, text: textOf(html) };
}

type Line = { key: string; kind: string; identifier: string; askedOf: string; answer: string; titleInRecord: string; compared: string; verified: "yes" | "no"; reason: string; fetchedOn: string };

async function checkEntry(e: BibEntry, offline: boolean): Promise<Line> {
  const base = { key: e.key, titleInRecord: "", compared: "", reason: "", fetchedOn: "" };
  if (e.key === "er_zenodo") {
    const z = JSON.parse(fs.readFileSync(ZENODO_COPY, "utf8"));
    const problems: string[] = [];
    if (!sameTitle(e.fields.title ?? "", String(z.metadata.title))) problems.push(`title: the committed record has "${z.metadata.title}"`);
    const mine = bibNames(e.fields.author ?? "").map((n) => n.family), theirs = (z.metadata.creators as { name: string }[]).map((c) => c.name.split(",")[0].trim());
    if (mine.join("|") !== theirs.join("|")) problems.push(`authors: the committed record has ${theirs.join(", ")}`);
    if ((e.fields.doi ?? "").toLowerCase() !== String(z.conceptdoi).toLowerCase()) problems.push(`doi: the committed record's concept DOI is ${z.conceptdoi}`);
    return { ...base, kind: "the dataset itself", identifier: e.fields.doi ?? "", askedOf: `${ZENODO_COPY} (a copy of the public record; Zenodo was not asked)`, answer: "read from the repository", titleInRecord: String(z.metadata.title), compared: "title, creators, concept DOI", verified: problems.length ? "no" : "yes", reason: problems.join("; "), fetchedOn: "2026-10-24" };
  }
  if (e.fields.doi) {
    if (/zenodo/i.test(e.fields.doi)) return { ...base, kind: "doi", identifier: e.fields.doi, askedOf: "nothing", answer: "", verified: "no", reason: "a DOI of Zenodo: not asked without the owner's yes" };
    const r = await registry(e.fields.doi, offline);
    if (!r.record) return { ...base, kind: "doi", identifier: e.fields.doi, askedOf: "Crossref, then DataCite", answer: r.status, verified: "no", reason: `no record of the DOI (${r.status})`, fetchedOn: r.fetchedAt.slice(0, 10) };
    const problems = compareWithRecord(e, r.record);
    let compared = `title, ${r.record.authors.length} authors, year`;
    if (firstAuthorOnly(r.record) && e.fields.authorsfrom) {
      // The record names the first author and "et al.": the list is checked on the page it was read from.
      const p = await page(e.fields.authorsfrom, offline);
      const missing = p.meta?.status === 200 ? namesMissing(e.fields.author ?? "", pageTitles(p.html), p.text, p.html) : ["the page did not answer 200"];
      if (missing.length) problems.push(`authors: not on ${e.fields.authorsfrom}: ${missing.join(", ")}`);
      compared = `title, first author, year; the ${bibNames(e.fields.author ?? "").length} authors on ${e.fields.authorsfrom}`;
    }
    return { ...base, kind: "doi", identifier: e.fields.doi, askedOf: r.record.registry === "crossref" ? "Crossref" : "DataCite", answer: r.status, titleInRecord: r.record.title, compared, verified: problems.length ? "no" : "yes", reason: problems.join("; "), fetchedOn: r.fetchedAt.slice(0, 10) };
  }
  if (e.fields.url) {
    const p = await page(e.fields.url, offline);
    if (!p.meta) return { ...base, kind: "address", identifier: e.fields.url, askedOf: "the address", answer: "not fetched", verified: "no", reason: "not fetched" };
    const answer = `${p.meta.status ?? p.meta.error}${p.meta.finalUrl !== e.fields.url ? ` at ${p.meta.finalUrl}` : ""}`;
    const titles = pageTitles(p.html);
    const where = p.meta.status === 200 ? pageCarries(e.fields.title ?? "", titles, p.text, p.html) : "";
    const missing = p.meta.status === 200 && e.fields.author ? namesMissing(e.fields.author, titles, p.text, p.html) : [];
    const reason = p.meta.status !== 200 ? `the address answered ${p.meta.status ?? p.meta.error}` : !where ? `the page does not carry the entry's title; its own: "${titles[0] ?? ""}"` : missing.length ? `the page does not name ${missing.join(", ")}` : "";
    const compared = where ? `the entry's title stands in the page's ${where}; ${e.fields.author ? `it names ${bibNames(e.fields.author).length === 1 ? "the author" : `the ${bibNames(e.fields.author).length} authors`}` : "the page names no publisher and the entry no author"}` : "";
    return { ...base, kind: "address", identifier: e.fields.url, askedOf: "the address", answer, titleInRecord: titles[0] ?? "", compared, verified: reason ? "no" : "yes", reason, fetchedOn: p.meta.fetchedAt.slice(0, 10) };
  }
  return { ...base, kind: "none", identifier: "", askedOf: "nothing", answer: "", verified: "no", reason: "the entry has neither a DOI nor an address" };
}

async function main() {
  if (cmd === "lookup") {
    const r = await registry(argv[1], false);
    console.log(r.record ? `${toBib(argv[2] ?? "KEY", r.record)}\n% ${r.status} · type ${r.record.type} · years ${r.record.years.join(", ")}` : `no record: ${r.status}`);
  } else if (cmd === "page") {
    const p = await page(argv[1], false);
    console.log(`${p.meta?.status ?? p.meta?.error} ${p.meta?.finalUrl}\ntitles: ${[...new Set(pageTitles(p.html))].join(" | ")}\ntext: ${p.text.slice(0, Number(opt("chars", "400"))).replace(/\s+/g, " ")}`);
  } else if (cmd === "check") {
    const entries = parseBib(fs.readFileSync(BIB, "utf8"));
    const lines: Line[] = [];
    for (const e of entries) lines.push(await checkEntry(e, has("offline")));
    const cols = Object.keys(lines[0]) as (keyof Line)[];
    fs.writeFileSync(OUT, [cols.join(","), ...lines.map((l) => cols.map((c) => csvCell(l[c])).join(","))].join("\n") + "\n");
    const problems: string[] = [];
    const dup = entries.map((e) => e.key).filter((k, i, a) => a.indexOf(k) !== i);
    if (dup.length) problems.push(`keys that stand twice: ${[...new Set(dup)].join(", ")}`);
    for (const [i, e] of entries.entries()) {
      const marked = (e.fields.note ?? "").includes(UNVERIFIED), ok = lines[i].verified === "yes";
      if (!ok && !marked) problems.push(`${e.key}: not verified (${lines[i].reason}) and not marked ${UNVERIFIED}`);
      if (ok && marked) problems.push(`${e.key}: verified, and still marked ${UNVERIFIED}`);
      if (!plain(e.fields.title ?? "") || !e.fields.year) problems.push(`${e.key}: an entry needs a title and a year`);
      if (e.fields.doi && !plain(e.fields.author ?? "")) problems.push(`${e.key}: an entry with a DOI needs its authors`);
      if (!e.fields.doi && e.fields.url && !e.fields.urldate) problems.push(`${e.key}: an entry cited by its address needs the day it was read (urldate)`);
    }
    const yes = lines.filter((l) => l.verified === "yes").length;
    console.log(`${entries.length} entries · ${yes} verified · ${entries.length - yes} marked ${UNVERIFIED} · client ${UA}`);
    for (const l of lines.filter((x) => x.verified === "no")) console.log(`  ${l.key}: ${l.reason}`);
    if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
  } else throw new Error("usage: references-check.ts lookup <doi> [key] | page <url> | check [--offline]");
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
