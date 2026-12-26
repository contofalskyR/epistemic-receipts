/**
 * references-lib.ts — the pure parts of scripts/paper/references-check.ts: reading docs/paper/references.bib,
 * reading a record of a DOI registry (Crossref or DataCite), and comparing the two. No network, no file
 * access, so that the unit tests can call them (tests/unit/paper-references.test.ts).
 *
 * What "verified" means for a reference is decided here and nowhere else:
 *   - an entry with a DOI: the registry's record for that DOI has the same title, the same family name for
 *     every author in the same order, and the entry's year is one of the record's years. Where the record names
 *     one creator and "et al.", the first author is compared with it and every author's family name must stand
 *     on the page the entry names in `authorsfrom`, which is where the list was read;
 *   - an entry with an address and no DOI: the address answered 200, the page that was served carries the
 *     entry's title (in its own title, in its text, or in its source where a script sets the title), and every
 *     author the entry names stands on that page. An entry may name no author: then the page named none, and
 *     the reference is the title and the address;
 *   - the dataset's own entry: it agrees with the committed copy of its Zenodo record.
 */

export type BibEntry = { key: string; type: string; fields: Record<string, string> };
export type Name = { family: string; given: string };
export type RegistryRecord = { registry: "crossref" | "datacite"; doi: string; title: string; authors: Name[]; years: number[]; container: string; publisher: string; type: string; volume: string; issue: string; pages: string };

/** The entries of a BibTeX file: `@type{key, field = {value}, …}`. Braces may nest; a value may also stand in quotes or bare. */
export function parseBib(text: string): BibEntry[] {
  const out: BibEntry[] = [];
  let i = 0;
  while ((i = text.indexOf("@", i)) >= 0) {
    // Only an entry that opens a line counts: an "@" inside a value is text.
    if (i > 0 && text[i - 1] !== "\n") { i++; continue; }
    const head = text.slice(i).match(/^@(\w+)\s*\{\s*([^,\s]+)\s*,/);
    if (!head) { i++; continue; }
    let j = i + head[0].length;
    const fields: Record<string, string> = {};
    for (;;) {
      const m = text.slice(j).match(/^\s*([A-Za-z][\w-]*)\s*=\s*/);
      if (!m) break;
      j += m[0].length;
      let value = "";
      if (text[j] === "{") {
        let depth = 0, k = j;
        for (; k < text.length; k++) { if (text[k] === "{") depth++; else if (text[k] === "}") { depth--; if (!depth) break; } }
        value = text.slice(j + 1, k); j = k + 1;
      } else if (text[j] === '"') { const k = text.indexOf('"', j + 1); value = text.slice(j + 1, k); j = k + 1; }
      else { const k = text.slice(j).search(/[,}\n]/); value = text.slice(j, j + k); j += k; }
      fields[m[1].toLowerCase()] = value.replace(/\s+/g, " ").trim();
      const sep = text.slice(j).match(/^\s*,/);
      if (sep) j += sep[0].length;
    }
    out.push({ key: head[2], type: head[1].toLowerCase(), fields });
    i = j;
  }
  return out;
}

/** A BibTeX value as plain text: protecting braces and the commonest escapes out. */
export const plain = (s: string) => s.replace(/\\&/g, "&").replace(/\\%/g, "%").replace(/\\_/g, "_").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

/** The names of an author field. `{An Organisation}` is one name with no given part; "Family, Given" and "Given Family" are both read. */
export function bibNames(author: string): Name[] {
  const parts: string[] = [];
  let depth = 0, cur = "";
  const words = author.split(/(\s+and\s+)/);
  for (const w of words) {
    if (/^\s+and\s+$/.test(w) && depth === 0) { parts.push(cur); cur = ""; continue; }
    cur += w;
    depth += (w.match(/\{/g) ?? []).length - (w.match(/\}/g) ?? []).length;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => {
    const t = p.trim();
    if (/^\{.*\}$/.test(t)) return { family: plain(t), given: "" };
    if (t.includes(",")) { const [f, ...g] = t.split(","); return { family: plain(f), given: plain(g.join(",")) }; }
    const w = plain(t).split(" ");
    return { family: w[w.length - 1], given: w.slice(0, -1).join(" ") };
  });
}

/** Character references of HTML as characters: the numeric ones and the few named ones that titles use. */
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", rang: "⟩", lang: "⟨", raquo: "»", laquo: "«", middot: "·", hellip: "…" };
export const decodeRefs = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);

/** For comparison: lower case, accents and mark-up out, every run of characters that are not letters or digits one space. */
export const normText = (s: string) => decodeRefs(plain(s)).replace(/<[^>]+>/g, " ").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Two titles are one if they are equal once normalised, or if one is the other with a subtitle after it. */
export function sameTitle(a: string, b: string): boolean {
  const x = normText(a), y = normText(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.split(" ").length >= 4 && long.startsWith(`${short} `);
}

const family = (n: Name) => normText(n.family || n.given);

/** A record that names one creator followed by "et al." names the first author only. */
export const firstAuthorOnly = (r: RegistryRecord) => r.authors.length === 1 && /\bet al\.?$/i.test(`${r.authors[0].family} ${r.authors[0].given}`.trim());

/** What differs between an entry and the registry's record of its DOI; empty if nothing does. */
export function compareWithRecord(e: BibEntry, r: RegistryRecord): string[] {
  const problems: string[] = [];
  if (!sameTitle(e.fields.title ?? "", r.title)) problems.push(`title: the entry has "${plain(e.fields.title ?? "")}", the record "${r.title}"`);
  const mine = bibNames(e.fields.author ?? ""), theirs = r.authors;
  if (!theirs.length) problems.push("authors: the record names none");
  else if (/\band others$/.test(e.fields.author ?? "")) problems.push("authors: the entry ends in \"and others\"; list them");
  else if (firstAuthorOnly(r)) {
    if (!mine.length || !` ${normText(`${theirs[0].family} ${theirs[0].given}`)} `.includes(` ${family(mine[0])} `)) problems.push(`authors: the record names "${theirs[0].family}", the entry's first author is "${mine[0]?.family ?? ""}"`);
    if (!e.fields.authorsfrom) problems.push("authors: the record names only the first; the entry must say in authorsfrom where the list was read");
  }
  else if (mine.length !== theirs.length) problems.push(`authors: the entry has ${mine.length}, the record ${theirs.length}`);
  else { const k = mine.findIndex((n, i) => family(n) !== family(theirs[i])); if (k >= 0) problems.push(`authors: number ${k + 1} is "${mine[k].family}" in the entry and "${theirs[k].family || theirs[k].given}" in the record`); }
  const year = Number(e.fields.year);
  if (!r.years.includes(year)) problems.push(`year: the entry has ${e.fields.year ?? "none"}, the record ${r.years.join(" or ") || "none"}`);
  if (normText(e.fields.doi ?? "") !== normText(r.doi)) problems.push(`doi: the entry has ${e.fields.doi}, the record ${r.doi}`);
  return problems;
}

type Json = Record<string, unknown>;
const arr = (x: unknown): Json[] => (Array.isArray(x) ? (x as Json[]) : []);
const str = (x: unknown) => (typeof x === "string" ? x : Array.isArray(x) && typeof x[0] === "string" ? (x[0] as string) : "");

/** A Crossref work (the "message" of api.crossref.org/works/<doi>). */
export function crossrefRecord(message: Json): RegistryRecord {
  const years = ["issued", "published", "published-print", "published-online", "created"].map((k) => Number((((message[k] as Json | undefined)?.["date-parts"] as number[][] | undefined) ?? [[NaN]])[0][0])).filter((y) => Number.isFinite(y));
  const title = [str(message.title), str(message.subtitle)].filter(Boolean).join(": ");
  return {
    registry: "crossref", doi: str(message.DOI), title: title.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
    authors: arr(message.author).map((a) => ({ family: str(a.family) || str(a.name), given: str(a.given) })),
    years: [...new Set(years)], container: str(message["container-title"]).replace(/\s+/g, " "), publisher: str(message.publisher), type: str(message.type),
    volume: str(message.volume), issue: str(message.issue), pages: str(message.page) || str(message["article-number"]),
  };
}

/** A DataCite DOI (the "data.attributes" of api.datacite.org/dois/<doi>). */
export function dataciteRecord(attributes: Json): RegistryRecord {
  const creators = arr(attributes.creators).map((c) => {
    const name = str(c.name);
    if (str(c.familyName)) return { family: str(c.familyName), given: str(c.givenName) };
    if (name.includes(",")) { const [f, ...g] = name.split(","); return { family: f.trim(), given: g.join(",").trim() }; }
    return { family: name, given: "" };
  });
  const years = [Number(attributes.publicationYear), ...arr(attributes.dates).map((d) => Number(str(d.date).slice(0, 4)))].filter((y) => Number.isFinite(y) && y > 0);
  return {
    registry: "datacite", doi: str(attributes.doi), title: str((arr(attributes.titles)[0] ?? {}).title).replace(/\s+/g, " ").trim(),
    authors: creators, years: [...new Set(years)], container: str((attributes.container as Json | undefined)?.title), publisher: typeof attributes.publisher === "string" ? attributes.publisher : str((attributes.publisher as Json | undefined)?.name),
    type: str((attributes.types as Json | undefined)?.resourceTypeGeneral), volume: "", issue: "", pages: "",
  };
}

/**
 * The kind of BibTeX entry for a work, from the type its registry gives it (Crossref: "journal-article",
 * "proceedings-article", "book-chapter", "posted-content", "report", "dataset"; DataCite: "Preprint", "Dataset",
 * "Report", …). A type with no kind of its own gives "misc", which the reference list refuses (cslItems): a
 * person then says what the work is.
 */
export function bibKind(registryType: string): string {
  const t = registryType.toLowerCase();
  if (t === "journal-article" || t === "journalarticle") return "article";
  if (/proceedings|conferencepaper/.test(t)) return "inproceedings";
  if (t === "book-chapter" || t === "bookchapter") return "incollection";
  if (t === "preprint" || t === "posted-content") return "unpublished";
  if (t === "dataset") return "dataset";
  if (t === "report") return "report";
  return "misc";
}

/** A registry record written as a BibTeX entry: what `lookup` prints, so that an entry starts from the record and not from memory. */
export function toBib(key: string, r: RegistryRecord): string {
  const kind = bibKind(r.type);
  const authors = r.authors.map((a) => (a.given ? `${a.family}, ${a.given}` : `{${a.family}}`)).join(" and ");
  const lines = [
    `  title = {${r.title}}`, `  author = {${authors}}`, `  year = {${r.years[0] ?? ""}}`,
    ...(r.container ? [`  ${kind === "article" ? "journal" : kind === "inproceedings" || kind === "incollection" ? "booktitle" : "howpublished"} = {${r.container}}`] : []),
    ...(r.volume ? [`  volume = {${r.volume}}`] : []), ...(r.issue ? [`  number = {${r.issue}}`] : []), ...(r.pages ? [`  pages = {${r.pages.replace(/-+/g, "--")}}`] : []),
    ...(r.publisher ? [`  publisher = {${r.publisher}}`] : []),
    `  doi = {${r.doi}}`, `  url = {https://doi.org/${r.doi}}`,
  ];
  return `@${kind}{${key},\n${lines.join(",\n")}\n}`;
}

/** The title a page gives itself: its <title>, then what its metadata calls it. */
export function pageTitles(html: string): string[] {
  const out = [html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""];
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:title|og:site_name|twitter:title|citation_title|DC\.title|application-name)["'][^>]*>/gi)) out.push(m[0].match(/content=["']([^"']*)["']/i)?.[1] ?? "");
  return out.map((t) => decodeRefs(t).replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** Does a page that was served carry a phrase (a title, a name)? In one of its own titles, in its text, or only in its source (a script, a metadata element). */
export function pageCarries(phrase: string, titles: string[], text: string, source = ""): "title" | "text" | "source" | "" {
  const want = normText(phrase);
  if (!want) return "";
  if (titles.some((t) => ` ${normText(t)} `.includes(` ${want} `))) return "title";
  if (` ${normText(text)} `.includes(` ${want} `)) return "text";
  return source && ` ${normText(source)} `.includes(` ${want} `) ? "source" : "";
}

/** The names of an entry that a page does not carry: a person by the family name, an organisation by its whole name. */
export function namesMissing(author: string, titles: string[], text: string, source = ""): string[] {
  return bibNames(author).map((n) => n.family || n.given).filter((n) => !pageCarries(n, titles, text, source));
}

/** The character set a page declares, in its Content-Type header or in its own head; UTF-8 if it declares none. */
export function charsetOf(contentType: string, head: string): string {
  const m = contentType.match(/charset=["']?([\w-]+)/i) ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i);
  return (m?.[1] ?? "utf-8").toLowerCase();
}

/** The marker an entry carries while it is not verified. */
export const UNVERIFIED = "[UNVERIFIED — Robert to check]";

// ── The reference list as the citation processor reads it ──────────────────────────────────────────────────

/** CSL type of each kind of entry. The Nature style prints each of them with its address or DOI (see references.bib). */
const CSL_TYPE: Record<string, string> = {
  article: "article-journal", inproceedings: "paper-conference", unpublished: "article",
  dataset: "dataset", report: "webpage", online: "webpage",
};
export type CslName = { family: string; given: string } | { literal: string };
export type CslItem = {
  id: string; type: string; title: string; author?: CslName[]; issued?: { "date-parts": number[][] };
  accessed?: { "date-parts": number[][] }; "container-title"?: string; volume?: string; issue?: string; page?: string;
  publisher?: string; DOI?: string; URL?: string; version?: string;
};

/**
 * The entries as CSL items, for pandoc. Why not hand pandoc the .bib file: reading BibTeX, it rewrites every
 * title in sentence case ("World bank open data", "Apache parquet"), and it gives @misc a type for which the
 * Nature style prints no address. Here a title is passed as the entry has it, which is as its record has it.
 *
 *   - An entry of a kind that the list has no rule for (@misc, @book …) is an error, not a guess.
 *   - A page or a report is printed with its address; a DOI is left to the address if the address is its link.
 *   - An entry whose note opens with the UNVERIFIED marker carries the marker after its title, in bold, so that
 *     the rendered list shows which references are not confirmed.
 */
export function cslItems(entries: BibEntry[]): CslItem[] {
  return entries.map((e) => {
    const type = CSL_TYPE[e.type];
    if (!type) throw new Error(`${e.key}: the reference list has no rule for an entry of the kind @${e.type} (it knows ${Object.keys(CSL_TYPE).map((k) => "@" + k).join(", ")})`);
    // BibTeX writes an en dash as -- and an em dash as ---; page ranges are handled below.
    const f = (k: string) => plain(e.fields[k] ?? "").replace(/---/g, "—").replace(/--/g, "–");
    if (!f("title")) throw new Error(`${e.key}: no title`);
    if (/[<>]/.test(f("title"))) throw new Error(`${e.key}: the title holds < or >, which the citation processor would read as markup`);
    const date = (v: string) => { const m = v.match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/); return m ? { "date-parts": [[m[1], m[2], m[3]].filter(Boolean).map(Number)] } : undefined; };
    const doi = f("doi"), url = f("url");
    const byAddress = type === "webpage";
    if (byAddress && !url) throw new Error(`${e.key}: an entry of the kind @${e.type} needs a url`);
    if ((type === "dataset" || type === "article") && !doi) throw new Error(`${e.key}: an entry of the kind @${e.type} needs a doi (the Nature style prints nothing else that locates it)`);
    const unverified = (e.fields.note ?? "").trimStart().startsWith(UNVERIFIED);
    const item: CslItem = {
      id: e.key, type,
      title: f("title") + (unverified ? ` <b>${UNVERIFIED}</b>` : ""),
    };
    const names = bibNames(e.fields.author ?? "").filter((n) => n.family);
    if (names.length) item.author = names.map((n) => (n.given ? { family: n.family, given: n.given } : { literal: n.family }));
    const issued = date(f("year") || f("date"));
    if (issued) item.issued = issued;
    const accessed = date(f("urldate"));
    if (accessed) item.accessed = accessed;
    const container = f("journal") || f("booktitle");
    if (container) item["container-title"] = container;
    if (f("volume")) item.volume = f("volume");
    if (f("number")) item.issue = f("number");
    if (f("pages")) item.page = f("pages").replace(/[–—-]+/g, "-");
    if (f("publisher")) item.publisher = f("publisher");
    if (f("version")) item.version = f("version");
    if (byAddress) item.URL = url;
    else if (doi) item.DOI = doi;
    else if (url) item.URL = url;
    return item;
  });
}
