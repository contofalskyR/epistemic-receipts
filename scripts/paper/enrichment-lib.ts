/**
 * enrichment-lib.ts — the parts of the enrichment check (enrichment-check.ts) that need no network and no file:
 * what a verdict must hold, the text of a Crossref record that a verdict may quote, the dates a record gives,
 * and the test that a date stands in a text. tests/unit/paper-enrichment-check.test.ts pins them.
 */
import { spanInText, squash, textOf } from "./fetch-lib";

export type Row = {
  row: number; historyId: string; claimId: string; importer: string; script: string; fromAxis: string; toAxis: string;
  occurredAt: string; datePrecision: string; counted: string; sourceId: string; url: string;
  claimText: string; reason: string; sourceName: string; sourcePublishedAt: string;
};
export const OUTCOMES = ["supported", "dead", "unreachable", "refused_unread", "other_document", "event_not_on_page", "date_differs"] as const;
export type Outcome = (typeof OUTCOMES)[number];
/**
 * One verdict. `readFrom` is the text that was read: "page" (the row's address), "pubmed" or "crossref" (the
 * record of the row's DOI), or "alt:<label>" (another address of the same record, fetched with "alt").
 * `fullText: "unread"` marks a failure of step 3 that says less than the others: only the title and the abstract
 * of the document could be read, they do not state the event, and the full text was refused to the client.
 */
export type Verdict = { row: number; outcome: Outcome; readFrom?: string; dateOnPage?: string; date?: "agrees" | "coarser" | "differs" | "none"; quote?: string; note?: string; fullText?: "unread" };

const pad = (x: number | string) => String(x).padStart(2, "0");
/** A Crossref date ({"date-parts": [[2015, 1, 26]]}) as 2015-01-26, 2015-01 or 2015. */
export const dateParts = (d: unknown) => { const p = (d as { "date-parts"?: number[][] } | undefined)?.["date-parts"]?.[0]; return p && p[0] ? p.map((x, i) => (i ? pad(x) : String(x))).join("-") : ""; };

/**
 * The text of a Crossref record that a verdict may quote: the title, the abstract, and one line for every notice
 * that the record lists as updating the work (a retraction, a correction, an expression of concern), with the
 * notice's DOI, its date and who asserted it. The line is a rendering of the record's "updated-by" field.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function crossrefText(rec: any): string {
  const lines = [String(rec.title?.[0] ?? ""), textOf(String(rec.abstract ?? ""))];
  for (const u of rec["updated-by"] ?? []) lines.push(`update notice: ${u.label ?? ""} (${u.type ?? ""}), notice DOI ${u.DOI ?? ""}, dated ${dateParts(u.updated)}, asserted by ${u.source ?? ""}`);
  return lines.filter(Boolean).join("\n");
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** A date as PubMed writes it ("2018 Mar 01", "2011 Jul", "2011 06 28", "1997") as 2018-03-01, 2011-07, 2011-06-28, 1997; "" for anything else. */
export function recordDate(s: string): string {
  const m = s.trim().match(/^(\d{4})(?:[\s-]+([A-Za-z]{3,9}|\d{1,2}))?(?:[\s-]+(\d{1,2}))?$/);
  if (!m) return "";
  if (!m[2]) return m[1];
  const month = /^\d+$/.test(m[2]) ? Number(m[2]) : MONTHS.findIndex((x) => x.startsWith(m[2].toLowerCase().slice(0, 3))) + 1;
  if (month < 1 || month > 12) return "";
  return `${m[1]}-${pad(month)}${m[3] ? `-${pad(m[3])}` : ""}`;
}

export type RecordDate = { from: string; date: string };
/** The day a DOI was registered is a date of the record, not a date of publication; it is named apart so that a verdict that rests on it alone can be counted. */
export const REGISTERED = "crossref: DOI registered";
/** Every date that the Crossref and the PubMed record of a DOI give for the work, and for the notices that update it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function recordDates(crossref: any, pubmed: any): RecordDate[] {
  const out: RecordDate[] = [];
  const add = (from: string, date: string) => { if (date) out.push({ from, date }); };
  if (pubmed) { add("pubmed: issue", recordDate(String(pubmed.pubDate ?? ""))); add("pubmed: electronic publication", recordDate(String(pubmed.articleDate ?? ""))); }
  if (crossref) {
    add("crossref: print", dateParts(crossref["published-print"]));
    add("crossref: online", dateParts(crossref["published-online"]));
    add("crossref: issued", dateParts(crossref.issued));
    for (const u of crossref["updated-by"] ?? []) add("crossref: update notice", dateParts(u.updated));
    add(REGISTERED, dateParts(crossref.created));
  }
  return out;
}

/** Ways a date is written on a page, lower case with single spaces: 2012-11-26 gives "2012 11 26", "november 26 2012", "26 nov 2012", "11 26 2012", … */
export function dateForms(d: string): string[] {
  const [y, m, day] = d.split("-");
  if (!/^\d{4}$/.test(y ?? "")) return [];
  if (!m) return [y];
  const name = MONTHS[Number(m) - 1];
  if (!name) return [];
  const names = [name, name.slice(0, 3), ...(name === "september" ? ["sept"] : [])];
  const mm = String(Number(m));
  if (!day) return [...names.flatMap((n) => [`${n} ${y}`, `${y} ${n}`]), `${y} ${m}`, `${m} ${y}`, `${mm} ${y}`];
  const dd = String(Number(day));
  const days = [...new Set([dd, day])];
  const ordinal = `${dd}${dd.endsWith("1") && dd !== "11" ? "st" : dd.endsWith("2") && dd !== "12" ? "nd" : dd.endsWith("3") && dd !== "13" ? "rd" : "th"}`;
  return [
    `${y} ${m} ${day}`, `${y}${m}${day}`, `${m} ${day} ${y}`, `${mm} ${dd} ${y}`,
    ...names.flatMap((n) => [...days, ordinal].flatMap((x) => [`${n} ${x} ${y}`, `${x} ${n} ${y}`, `${y} ${n} ${x}`])),
  ];
}
const spaced = (s: string) => ` ${s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Does the text give this date, in one of the forms above, as whole words? Numeric day-first forms (26/11/2012) are not tried: they cannot be told from month-first ones. */
export function dateInText(d: string, text: string): boolean {
  // A time stamp (2012-11-26T00:00:00Z) carries its date as a word of its own.
  const hay = spaced(text.replace(/(\d{4}-\d{2}-\d{2})T(?=\d{2})/g, "$1 "));
  return dateForms(d).some((f) => hay.includes(` ${f} `));
}

/** How a date on a page stands to the row's date at the row's precision. */
export function dateAgreement(onPage: string, row: Pick<Row, "occurredAt" | "datePrecision">): "agrees" | "coarser" | "differs" {
  const d = onPage, r = row.occurredAt;
  const need = row.datePrecision === "DAY" ? 10 : row.datePrecision === "YEAR" ? 4 : 7;
  if (d.length >= need && d.slice(0, need) === r.slice(0, need)) return "agrees";
  if (d.length < need && r.startsWith(d)) return "coarser";
  return "differs";
}

/**
 * Where the code finds the date a verdict gives: in a date of the record, in the text that was read, in the
 * page's bibliographic tags, or in the page's source; "" when it finds it nowhere (then only the reading says so).
 * A record date counts when it equals the verdict's date as far as the verdict's date goes; the day of
 * registration is tried last, so that it is named only where no date of publication agrees.
 */
export function dateFoundIn(d: string, records: RecordDate[], texts: { from: string; text: string | null }[]): string {
  const hit = [...records.filter((x) => x.from !== REGISTERED), ...records.filter((x) => x.from === REGISTERED)].find((x) => x.date.startsWith(d));
  if (hit) return hit.from;
  for (const t of texts) if (t.text && dateInText(d, t.text)) return t.from;
  return "";
}

/** What is wrong with a verdict, or nothing. `text` is the text the verdict says it read (null if none was fetched). */
export function verdictProblems(v: Verdict, row: Row | undefined, text: string | null): string[] {
  const out: string[] = [];
  if (!row) return [`row ${v.row} is not in the list`];
  if (!OUTCOMES.includes(v.outcome)) out.push(`outcome "${v.outcome}" is not one of ${OUTCOMES.join(", ")}`);
  const read = v.outcome === "supported" || v.outcome === "other_document" || v.outcome === "event_not_on_page" || v.outcome === "date_differs";
  if (read && !v.readFrom) out.push("a verdict on a page that was read needs readFrom");
  // "dead" may name what it read: a page that answers 200 and says that the document is not there.
  if ((v.outcome === "unreachable" || v.outcome === "refused_unread") && v.readFrom) out.push(`${v.outcome} says nothing was read, yet names readFrom`);
  if (v.outcome === "supported") {
    if (!v.quote || squash(v.quote).length < 20) out.push("supported needs a quoted span of at least 20 letters or digits");
    else if (text === null) out.push(`no fetched text for readFrom ${v.readFrom}`);
    else if (!spanInText(v.quote, text)) out.push("the quoted span is not in the text that was fetched");
    if (v.date !== "agrees" && v.date !== "coarser") out.push('supported needs date "agrees" or "coarser"');
    if (!v.dateOnPage) out.push("supported needs dateOnPage");
  } else if (v.quote && text !== null && !spanInText(v.quote, text)) out.push("the quoted span is not in the text that was fetched");
  if (v.outcome === "date_differs" && !((v.date === "differs" && v.dateOnPage) || (v.date === "none" && !v.dateOnPage))) out.push('date_differs needs date "differs" with dateOnPage (the page dates the event otherwise), or date "none" without (the page gives the event no date)');
  if (v.fullText !== undefined && !(v.fullText === "unread" && v.outcome === "event_not_on_page" && v.readFrom && v.readFrom !== "page")) out.push('fullText "unread" goes only with event_not_on_page read from a record, not from the page');
  if (v.dateOnPage) {
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(v.dateOnPage)) out.push(`dateOnPage "${v.dateOnPage}" is not YYYY, YYYY-MM or YYYY-MM-DD`);
    else {
      const a = dateAgreement(v.dateOnPage, row);
      if (v.date === "agrees" && a !== "agrees") out.push(`date "agrees" but the row has ${row.occurredAt} (${row.datePrecision}) and the page ${v.dateOnPage}`);
      if (v.date === "coarser" && a !== "coarser") out.push(`date "coarser" but the page's ${v.dateOnPage} is not a coarser date that contains ${row.occurredAt}`);
      if (v.date === "differs" && a !== "differs") out.push(`date "differs" but ${v.dateOnPage} agrees with ${row.occurredAt} at ${row.datePrecision}`);
    }
  }
  return out;
}
