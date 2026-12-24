/**
 * list-lib.ts — the parts of the list check (list-check.ts) that need no network and no file: the particulars
 * of an entry (a name, a date, a yield, a place, a category), the ways a page may write each, and where on a
 * page they are found. tests/unit/paper-list-check.test.ts pins them.
 */
import { textOf } from "./fetch-lib";
import { dateForms } from "./enrichment-lib";

export type Kind = "name" | "date" | "yield" | "place" | "type" | "text";
export type Fact = { fact: string; kind: Kind; value: string; forms: string[] };

/**
 * Lower case, accents out, every run of other characters one space, a space at each end: whole words can then be
 * looked for with includes(). A number stays one word: "1,210" is "1210" and "5.4" is "5d4", so that "210 kt" is
 * not found in "1,210 kt", nor "4 kt" in "5.4 kt".
 */
export const norm = (s: string) => ` ${s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d)\.(?=\d)/g, "$1d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Does the normalised text hold one of the forms as whole words? The form that was found, or "". */
export function formIn(hay: string, forms: string[]): string {
  for (const f of forms) { const n = norm(f); if (n.trim() && hay.includes(n)) return f; }
  return "";
}

const grouped = (x: number) => { const [i, f] = String(x).split("."); const g = Number(i).toLocaleString("en-US"); return [...new Set([String(x), f ? `${g}.${f}` : g])]; };
/** A yield in kilotons as pages write it: 15000 gives "15,000 kt", "15000 kilotons", "15 Mt", "15 megatons", …; 0.2 gives "0.2 kt" and "200 tons". */
export function yieldForms(kt: number): string[] {
  const out: string[] = [];
  for (const n of grouped(kt)) for (const u of ["kt", "kiloton", "kilotons", "kilotonne", "kilotonnes"]) out.push(`${n} ${u}`);
  if (kt >= 1000) for (const n of grouped(kt / 1000)) for (const u of ["Mt", "megaton", "megatons", "megatonne", "megatonnes"]) out.push(`${n} ${u}`);
  if (kt < 1) for (const n of grouped(Math.round(kt * 1000))) for (const u of ["t", "ton", "tons", "tonne", "tonnes"]) out.push(`${n} ${u}`);
  return out;
}
/**
 * The names a page may give a test: the entry's name, its parts in and out of brackets ("Joe-1 (RDS-1)" gives
 * "Joe-1" and "RDS-1"), the name without the series it opens with ("Crossroads Able" of Operation Crossroads
 * gives "Able"), and a name of several words written as one ("Frigate Bird", "Frigatebird").
 */
export function nameForms(name: string, series = ""): string[] {
  const out = new Set<string>([name]);
  const bracket = name.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (bracket) { out.add(bracket[1]); out.add(bracket[2]); }
  const s = series.replace(/^Operation\s+/i, "").trim();
  // A part of a name stands for the test only if it is a word of its own: not a numeral ("Argus I"), not one or two letters.
  const own = (x: string) => x.trim().length >= 3 && !/^[ivxlc\d\s]+$/i.test(x.trim());
  for (const n of [...out]) if (s && n.toLowerCase().startsWith(`${s.toLowerCase()} `)) {
    const rest = n.slice(s.length + 1);
    if (own(rest)) out.add(rest);
    // "Grapple Z Pennant" of Operation Grapple: the shot is "Pennant".
    const afterLetter = rest.match(/^[A-Za-z]\s+(.+)$/)?.[1];
    if (afterLetter && own(afterLetter)) out.add(afterLetter);
  }
  for (const n of [...out]) if (/\s/.test(n.trim()) && n.replace(/\s+/g, "").length >= 6) out.add(n.replace(/\s+/g, ""));
  return [...out].map((x) => x.trim()).filter(Boolean);
}
/** The place as far as its first comma or bracket, and its first word where that is a name of five letters or more ("Semipalatinsk Test Site, Kazakhstan" gives the site and "Semipalatinsk"). */
export function placeForms(place: string): string[] {
  const main = place.split(/[,(]/)[0].trim();
  const words = main.split(/\s+/), first = words[0];
  // Wikipedia's tables write some sites by their initials ("NTS Area 5" for the Nevada Test Site).
  const initials = words.length >= 3 && words.every((w) => /^[A-Z]/.test(w)) ? words.map((w) => w[0]).join("") : "";
  return [...new Set([main, ...(main.includes(" ") && first.length >= 5 ? [first] : []), ...(PLACE_ALSO[main] ?? []), ...(initials ? [initials] : [])])].filter(Boolean);
}
/** Places the pages write another way. Each line is a spelling or a second name of the same place, nothing else. */
export const PLACE_ALSO: Record<string, string[]> = {
  "Mururoa Atoll": ["Moruroa", "Mururoa", "Muroroa"],
  "Fangataufa Atoll": ["Fangataufa"],
  "In Ekker": ["In Ecker", "In Eker"],
  "In Ecker": ["In Ekker", "In Eker"],
  "Christmas Island": ["Kiritimati"],
  "Montebello Islands": ["Monte Bello Islands", "Montebello"],
};
/** The importer's five categories, and the words Wikipedia's tables of tests use for the same thing. */
export const TYPE_TERMS: Record<string, string[]> = {
  atmospheric: ["atmospheric", "atmosphere", "tower", "air drop", "airdrop", "free air drop", "balloon", "barge", "airburst", "air burst", "dry surface", "surface", "parachuted", "gun deployed", "cannon"],
  surface: ["surface", "dry surface", "tower", "barge", "crater"],
  underwater: ["underwater"],
  underground: ["underground", "shaft", "tunnel", "underground shaft", "gallery"],
  space: ["space", "space rocket", "outer space", "exoatmospheric", "high altitude", "high alt"],
};

/** The particulars of one nuclear test entry, from the claim's metadata. A yield the entry leaves empty is not a particular. */
export function nuclearFacts(md: { testName?: string; series?: string; date?: string; yieldKt?: number | null; location?: string; testType?: string }): Fact[] {
  const facts: Fact[] = [];
  if (md.testName) facts.push({ fact: "name", kind: "name", value: md.testName, forms: nameForms(md.testName, md.series ?? "") });
  if (md.date) facts.push({ fact: "date", kind: "date", value: md.date, forms: dateForms(md.date) });
  if (typeof md.yieldKt === "number") facts.push({ fact: "yield", kind: "yield", value: `${md.yieldKt} kt`, forms: yieldForms(md.yieldKt) });
  if (md.location) facts.push({ fact: "location", kind: "place", value: md.location, forms: placeForms(md.location) });
  if (md.testType) facts.push({ fact: "type", kind: "type", value: md.testType, forms: TYPE_TERMS[md.testType] ?? [md.testType] });
  return facts;
}
/** The particulars of one constellation entry: the name (from the sentence), the abbreviation, the genitive, the area and the hemisphere. */
export function constellationFacts(text: string, md: { abbr?: string; genitive?: string; areaSqDeg?: number; hemisphere?: string }): Fact[] {
  const name = text.match(/^(.+?)\s+\(/)?.[1] ?? "";
  const facts: Fact[] = [];
  if (name) facts.push({ fact: "name", kind: "name", value: name, forms: [name] });
  if (md.abbr) facts.push({ fact: "abbreviation", kind: "text", value: md.abbr, forms: [md.abbr] });
  if (md.genitive) facts.push({ fact: "genitive", kind: "text", value: md.genitive, forms: [md.genitive] });
  if (typeof md.areaSqDeg === "number") facts.push({ fact: "area", kind: "text", value: `${md.areaSqDeg} sq. deg.`, forms: grouped(md.areaSqDeg) });
  if (md.hemisphere) facts.push({ fact: "hemisphere", kind: "text", value: md.hemisphere, forms: md.hemisphere === "N" ? ["NQ1", "NQ2", "NQ3", "NQ4", "northern"] : md.hemisphere === "S" ? ["SQ1", "SQ2", "SQ3", "SQ4", "southern"] : [md.hemisphere] });
  return facts;
}

/** The text of every table row of a page. */
export function tableRows(html: string): string[] {
  return (html.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []).map((r) => textOf(r)).filter((r) => r.length > 0);
}
/** The cells of every table row of a page, and the rows that have one cell holding the name and nothing else (a list with one row per item). */
export function tableCells(html: string): string[][] {
  return (html.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []).map((r) => (r.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) ?? []).map((c) => textOf(c))).filter((r) => r.length > 0);
}
export function rowsWithCell(cells: string[][], name: string): string[] {
  return cells.filter((r) => r.some((c) => norm(c) === norm(name))).map((r) => r.join(" | "));
}
/** The rows of a list with one row per item that are about the item: those whose cell under the given heading holds the name, alone or before a pronunciation or a note. */
export function rowsUnderHeading(cells: string[][], heading: RegExp, name: string): string[] {
  const out: string[] = [];
  let col = -1;
  for (const r of cells) {
    const h = r.findIndex((c) => heading.test(c));
    if (h >= 0) { col = h; continue; }
    if (col < 0 || col >= r.length) continue;
    const c = r[col].trim();
    // The name alone, or the name and then something that is not a further word of a name ("Leo / ˈliːoʊ /", not "Leo Minor").
    if (c === name || (c.startsWith(`${name} `) && !/^[A-Za-z\u00c0-\u024f]/.test(c.slice(name.length).trim()))) out.push(r.join(" | "));
  }
  return out;
}

/** A row of one of Wikipedia's tables of nuclear tests, by the table's own column headings. A row of another width (part of a salvo) has only its text. */
export type TestRow = { name: string; when: string; zone: string; location: string; delivery: string; yield: string; text: string };
export function testRows(html: string): TestRow[] {
  const out: TestRow[] = [];
  let cols: Record<string, number> | null = null, width = 0;
  for (const cells of tableCells(html)) {
    const at = (re: RegExp) => cells.findIndex((c) => re.test(c));
    // The heading row: "Name" (or "Codename", or "Sequence"), "Date time (UT)", "Location", …, "Yield".
    if (at(/^Date\b/i) >= 0 && at(/^Yield\b/i) >= 0 && at(/^Location\b/i) >= 0) {
      cols = { name: Math.max(0, at(/^(?:Name|Codename|Sequence)\b/i)), when: at(/^Date\b/i), zone: at(/^Local time/i), location: at(/^Location\b/i), delivery: at(/^Delivery\b/i), yield: at(/^Yield\b/i) };
      width = cells.length;
      continue;
    }
    if (!cols) continue;
    const get = (k: string) => (cells.length === width && cols![k] >= 0 ? cells[cols![k]] : "");
    out.push({ name: get("name"), when: get("when"), zone: get("zone"), location: get("location"), delivery: get("delivery"), yield: get("yield"), text: cells.join(" | ") });
  }
  return out;
}
/** The dates a row of such a table gives: the date as written (universal time) and the local date, where the row names the zone. */
export function rowDates(r: TestRow): string[] {
  const src = r.when ? `${r.when} ${r.zone}` : r.text;
  const m = "(January|February|March|April|May|June|July|August|September|October|November|December)";
  const out = new Set<string>(localDates(src));
  for (const x of src.matchAll(new RegExp(`${m}\\s+(\\d{1,2}),?\\s+(\\d{4})|(\\d{1,2})\\s+${m}\\s+(\\d{4})`, "gi"))) {
    const month = MONTH_NAMES.indexOf((x[1] ?? x[5]).toLowerCase()) + 1, day = Number(x[2] ?? x[4]), year = Number(x[3] ?? x[6]);
    out.add(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  for (const x of src.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.add(x[0]);
  return [...out];
}

/** The yields a text gives, in kilotons: "21.1 Mt" is 21100, "300 t" is 0.3, "20–150 kt" the range 20 to 150, "< 20 kt" the range 0 to 20. With the digits each was written to. */
export function yieldsIn(text: string): { lo: number; hi: number; digits: number; written: string }[] {
  const num = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)";
  const re = new RegExp(`(?:([<>])\\s*)?(?:${num}\\s*(?:\u2013|-|to)\\s*)?${num}\\s*(kt|kilotons?|kilotonnes?|Mt|megatons?|megatonnes?|t|tons?|tonnes?)(?![A-Za-z])`, "gi");
  const out: { lo: number; hi: number; digits: number; written: string }[] = [];
  for (const m of text.matchAll(re)) {
    const u = m[4].toLowerCase(), factor = u.startsWith("m") ? 1000 : u.startsWith("k") ? 1 : 0.001;
    const hi = Number(m[3].replace(/,/g, "")) * factor, low = m[2] ? Number(m[2].replace(/,/g, "")) * factor : hi;
    out.push({ lo: m[1] === "<" ? 0 : low, hi: m[1] === ">" ? Infinity : hi, digits: significant(m[3]), written: m[0].trim() });
  }
  return out;
}
/** The digits a figure was written to: "24,000" has two, "45.5" three, "0.5" one. The zeros that end a whole number are not counted. */
export function significant(written: string): number {
  const s = written.replace(/,/g, "");
  const d = s.includes(".") ? s.replace(".", "").replace(/^0+/, "") : s.replace(/^0+/, "").replace(/0+$/, "");
  return Math.max(1, d.length);
}
export type FigureOutcome = "agrees" | "agrees when rounded" | "differs";
/**
 * Two figures for one quantity, each with the digits it was written to. They agree when rounded if, rounded to
 * the last place of the coarser of the two, they are one figure (0.93 kt and 1 kt; 24.2 Mt and 24,000 kt), and
 * they lie within a tenth of each other (so that 1,210 kt does not pass for 1,000 kt).
 */
export function compareFigures(a: number, aDigits: number, b: number, bDigits: number): FigureOutcome {
  if (Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1)) return "agrees";
  if (a <= 0 || b <= 0) return "differs";
  const place = (x: number, digits: number) => Math.floor(Math.log10(x) + 1e-12) - digits + 1;
  const p = 10 ** Math.max(place(a, aDigits), place(b, bDigits));
  const same = Math.round(a / p + 1e-9) === Math.round(b / p + 1e-9);
  return same && Math.abs(a - b) <= 0.1 * Math.max(a, b) ? "agrees when rounded" : "differs";
}
/** The importer's category a table's "Delivery" cell falls under, where the cell is plain about it; else "". */
export function categoryOf(delivery: string): string {
  const d = delivery.toLowerCase();
  if (/underwater/.test(d)) return "underwater";
  if (/underground|shaft|tunnel|gallery/.test(d)) return "underground";
  if (/space rocket|> ?80 ?km/.test(d)) return "space";
  if (/air ?drop|tower|balloon|barge|parachut|rocket|air ?burst|missile|atmospher|artillery|cannon/.test(d)) return "atmospheric";
  if (/surface/.test(d)) return "surface";
  return "";
}

export type OtherOutcome = FigureOutcome | "not found in the row" | "own label";
export type OtherFinding = { fact: string; outcome: OtherOutcome; said: string };
/** A name that is the entry's own label for a test, not a name the test has: "Test No. 147", "DPRK Test 4". Such a name is not compared. */
export const isLabel = (name: string) => /^(?:Test No\.|DPRK Test|Last Soviet Test)/.test(name);
/**
 * An entry against the rows of Wikipedia's tables of a country's tests (the second comparison, for entries whose
 * own page does not exist). The row about the entry: one whose name cell holds the entry's name and whose date
 * is the entry's; failing that the row with its name (the date then differs); failing that the row of its date
 * that fits the entry's other particulars best (the name then differs, unless it is a label of the entry's own).
 */
export function againstTestRows(facts: Fact[], rows: TestRow[]): { basis: RowBasis; row: TestRow | null; rowsOfDate: number; findings: OtherFinding[] } {
  const fact = (k: Kind) => facts.find((f) => f.kind === k);
  const name = fact("name"), date = fact("date"), yieldF = fact("yield"), place = fact("place"), type = fact("type");
  const label = !!name && isLabel(name.value);
  const cellOf = (r: TestRow) => norm(r.name);
  /** 2: the name cell is the name; 1: the name cell holds it among other words; 0: neither. */
  const named = (r: TestRow): 0 | 1 | 2 => (!name || label || !r.name ? 0 : name.forms.some((f) => cellOf(r) === norm(f)) ? 2 : formIn(cellOf(r), name.forms) ? 1 : 0);
  const dated = (r: TestRow) => !!date && rowDates(r).includes(date.value);
  const yieldOf = (r: TestRow): OtherFinding | null => {
    if (!yieldF) return null;
    const mine = Number(yieldF.value.replace(/ kt$/, "")), given = yieldsIn(r.yield || "");
    if (!given.length) return { fact: yieldF.fact, outcome: "not found in the row", said: r.yield ? `the row's yield cell: ${r.yield.slice(0, 60)}` : "the row gives no yield" };
    const order = ["agrees", "agrees when rounded", "differs"];
    const best = given.filter((g) => g.lo === g.hi).map((g) => ({ g, o: compareFigures(mine, significant(String(mine)), g.hi, g.digits) })).sort((a, b) => order.indexOf(a.o) - order.indexOf(b.o))[0];
    if (best) return { fact: yieldF.fact, outcome: best.o, said: best.g.written };
    const range = given[0];
    return mine >= range.lo && mine <= range.hi ? { fact: yieldF.fact, outcome: "not found in the row", said: `the row gives a range that holds the entry's figure: ${range.written}` } : { fact: yieldF.fact, outcome: "differs", said: range.written };
  };
  const placeOf = (r: TestRow): OtherFinding | null => (place ? (formIn(norm(r.location || r.text), place.forms) ? { fact: place.fact, outcome: "agrees", said: formIn(norm(r.location || r.text), place.forms) } : { fact: place.fact, outcome: "not found in the row", said: (r.location || "").slice(0, 80) }) : null);
  const typeOf = (r: TestRow): OtherFinding | null => {
    if (!type) return null;
    const form = formIn(norm(r.delivery || r.text), type.forms), cat = categoryOf(r.delivery);
    if (form || (cat && cat === type.value)) return { fact: type.fact, outcome: "agrees", said: form || r.delivery.slice(0, 60) };
    // Said to differ only where the two cannot both hold: under the ground against above it, or beyond the atmosphere against within it.
    const apart = (x: string) => (x === "underground" ? 0 : x === "underwater" ? 1 : x === "space" ? 2 : 3);
    return { fact: type.fact, outcome: cat && apart(cat) !== apart(type.value) ? "differs" : "not found in the row", said: (r.delivery || "").slice(0, 60) };
  };
  const rest = (r: TestRow) => [yieldOf(r), placeOf(r), typeOf(r)].filter(Boolean) as OtherFinding[];
  const fit = (r: TestRow) => rest(r).filter((x) => x.outcome === "agrees" || x.outcome === "agrees when rounded").length;
  const ofDate = rows.filter(dated);
  const pick = (list: TestRow[]) => [...list].sort((a, b) => named(b) - named(a) || fit(b) - fit(a))[0];
  const both = ofDate.filter((r) => named(r));
  const exact = rows.filter((r) => named(r) === 2), held = rows.filter((r) => named(r) === 1);
  const byName = exact.length ? exact : held.length === 1 ? held : [];
  const row = both.length ? pick(both) : byName.length ? pick(byName) : ofDate.length ? pick(ofDate) : null;
  const basis: RowBasis = both.length ? "name and date" : byName.length ? "name" : ofDate.length ? "date" : "";
  if (!row) return { basis, row: null, rowsOfDate: 0, findings: [] };
  const findings: OtherFinding[] = [];
  if (name) findings.push({ fact: name.fact, outcome: label ? "own label" : named(row) ? "agrees" : "differs", said: row.name.slice(0, 60) });
  if (date) findings.push({ fact: date.fact, outcome: dated(row) ? "agrees" : "differs", said: (row.when || row.text).slice(0, 60) });
  findings.push(...rest(row));
  return { basis, row, rowsOfDate: ofDate.length, findings };
}
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/**
 * Wikipedia's tables of tests give the time in universal time, with the site's zone beside it ("March 26, 1954
 * 18:30:00.4 MHT (11 hrs)"). The local dates such a row gives: universal time plus the zone's hours. An entry
 * dated the day after a test fired at 18:30 universal time, eleven hours behind the site, is dated right.
 */
export function localDates(row: string): string[] {
  const m = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
  // date, universal time, then (in some tables) the local time, the zone's letters, and its hours: "(11 hrs)", "(–8 hrs)", "(9.5 hrs)", "(+8:30 hrs)".
  const re = new RegExp(`(?:(${m})\\s+(\\d{1,2}),?\\s+(\\d{4})|(\\d{1,2})\\s+(${m})\\s+(\\d{4}))\\s+(\\d{1,2}):(\\d{2})(?::\\d{2}(?:\\.\\d+)?)?(?:\\s+\\d{1,2}:\\d{2})?\\s*[A-Za-z]{0,6}\\s*\\(\\s*([+\\-\u2212\u2013]?)\\s*(\\d{1,2})(?:([:.])(\\d{1,2}))?\\s*hrs?`, "gi");
  const out: string[] = [];
  for (const x of row.matchAll(re)) {
    const month = MONTH_NAMES.indexOf((x[1] ?? x[5]).toLowerCase()), day = Number(x[2] ?? x[4]), year = Number(x[3] ?? x[6]);
    const part = x[12] ? (x[11] === ":" ? Number(x[12]) / 60 : Number(`0.${x[12]}`)) : 0;
    const offset = (x[9] && x[9] !== "+" ? -1 : 1) * (Number(x[10]) + part);
    const t = Date.UTC(year, month, day, Number(x[7]), Number(x[8])) + offset * 3_600_000;
    if (Number.isFinite(t)) out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
/** The day before and the day after, for a table that gives universal time where the entry gives local time. */
export function adjacentDays(date: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const t = Date.parse(`${date}T12:00:00Z`);
  return [t - 86_400_000, t + 86_400_000].map((x) => new Date(x).toISOString().slice(0, 10));
}

export type RowBasis = "name and date" | "name and the day before or after" | "name" | "date" | "the day before or after" | "";
/**
 * The table rows that are about an entry: those that hold its name and its date; failing that its name and the
 * day before or after; then its name; then its date; then the day before or after. A page with no such row
 * (an article about one test, written in prose and an infobox) has none.
 */
export function rowsFor(facts: Fact[], rows: string[]): { basis: RowBasis; rows: string[]; split: boolean } {
  const name = facts.find((f) => f.kind === "name"), date = facts.find((f) => f.kind === "date");
  const named = name ? rows.filter((r) => formIn(norm(r), name.forms)) : [];
  // A row that opens with the name is about the test; a row that names it further on may only mention it, and counts only with the date.
  const opening = name ? named.filter((r) => name.forms.some((f) => norm(r).startsWith(norm(f)))) : [];
  const adjacent = date ? adjacentDays(date.value).flatMap(dateForms) : [];
  const dated = (r: string) => !!date && (!!formIn(norm(r), date.forms) || localDates(r).includes(date.value));
  const withDate = date ? rows.filter(dated) : [];
  const withAdjacent = adjacent.length ? rows.filter((r) => formIn(norm(r), adjacent)) : [];
  const both = named.filter((r) => withDate.includes(r)), near = named.filter((r) => withAdjacent.includes(r));
  // The name in one row and the date in another: the page may give this name to another test, or this date to another name.
  const split = named.length > 0 && withDate.length > 0 && !both.length && !near.length;
  if (both.length) return { basis: "name and date", rows: both, split };
  if (near.length) return { basis: "name and the day before or after", rows: near, split };
  if (opening.length) return { basis: "name", rows: opening, split };
  if (withDate.length) return { basis: "date", rows: withDate, split };
  if (withAdjacent.length) return { basis: "the day before or after", rows: withAdjacent, split };
  return { basis: "", rows: [], split };
}

export type Found = "row" | "page" | "no";
/** Where a particular is found: in a row about the entry, elsewhere on the page, or nowhere. With the words around it, for the reader. */
export function findFact(f: Fact, page: string, entryRows: string[]): { found: Found; form: string; context: string } {
  const context = (hay: string, form: string) => { const n = norm(form), i = hay.indexOf(n); return hay.slice(Math.max(0, i - 90), i + n.length + 90).trim(); };
  for (const r of entryRows) { const form = formIn(norm(r), f.forms); if (form) return { found: "row", form, context: context(norm(r), form) }; }
  if (f.kind === "date") for (const r of entryRows) if (localDates(r).includes(f.value)) return { found: "row", form: "the local date, from the row's universal time and zone", context: r.slice(0, 180) };
  const form = formIn(page, f.forms);
  return form ? { found: "page", form, context: context(page, form) } : { found: "no", form: "", context: "" };
}

/** The article titles a Wikipedia page links to (it writes its links three ways). Titles with a colon are not articles. */
export const linkedTitles = (html: string) => [...new Set([...html.matchAll(/href="(?:https:\/\/en\.wikipedia\.org\/wiki\/|\/wiki\/|\.\/)([^"#?]+)/g)].map((m) => m[1]).filter((t) => { try { return !decodeURIComponent(t).includes(":"); } catch { return false; } }))];

/** A CSV file with quoted cells, as csvCell writes them. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cell = "", row: string[] = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows[0] ?? [];
  return rows.slice(1).filter((r) => r.some((x) => x !== "")).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
