/**
 * latex-lib.ts — the manuscript as LaTeX for the standard article class, with every number a macro.
 *
 * The owner, 2026-12-25 (docs/paper/decisions.md §1g): "also produce manuscript.tex [...], with every number as a
 * macro from a generated numbers.tex, [ROBERT WRITES] and [PENDING] as \todo margin notes, references via the .bib,
 * figures included". Later that day, in a pasted message (§1h): "LaTeX: drop sn-jnl. Regenerate
 * manuscript-latex.zip for the standard article class with this preamble: [...]. Section headings as \section* in
 * the journal's order. Keep numbers.tex, references.bib and the figures as they are. [...] from now on my Overleaf
 * project is the source of truth and you edit only numbers.tex, references.bib and figure files when I send them
 * back." So manuscript.tex is the file he takes the sections from: its preamble is his (PREAMBLE), and nothing in
 * its body may need a package that this preamble does not load. The scripts write numbers.tex again, never the prose.
 *
 * Functions on text only. scripts/paper/review-packet.ts calls pandoc on what they prepare. No network, no database.
 * Tested in tests/unit/paper-latex.test.ts.
 *
 * How a number becomes a macro. The manuscript ties each number to rows of docs/paper/figures-for-paper.md with a
 * "fig:" comment, and manuscript-check.ts holds it to them. Here each number of each row gets a key, and the text
 * carries \fignum{key} where the number stood:
 *     ROW:k     the k-th number of the row's value            (COR-1:1 is 466,077)
 *     ROW:Lk    the k-th number of the row's label
 *     ROW:Xk    a number of the row's other cells (basis, source, section)
 *     ROW:Vk    a version number that the row names           ("2.0.1")
 *     ROW:Dk    a date in figures that the row names          ("2026-12-17")
 *     ROW:Ik    a digit of the row's id; kept only because the check accepts it, and reported when it is used
 *     TABLE/row:k   for the tables that have no ids (FIL, IMP, COV-D, …): the k-th number of the table row whose
 *               first cell is "row"; TABLE/header:Hk a number of the header row
 * Which row a number belongs to, when the same number stands in several of the rows cited (markNumbers): the row
 * that holds the most numbers of the same sentence or table row; in a table of the manuscript, then the row whose
 * name shares the most words with the first cell and the column head; then the value before the label; then the
 * order in which the comment cites the rows; a number that stands twice in a sentence takes the next place that
 * holds it. Where the rule chooses wrongly, a line of docs/paper/latex/ties.json says which key it is (Tie). Left
 * as text, and counted in the report: calendar dates in words ("25 December 2026"), a year standing alone (1500 to
 * 2099, no thousands separator), and a version number or a date in figures that no cited row names.
 */
import { blocks, cells, figComments, maskNotNumbers, numbers, visible } from "./manuscript-lib";

// ── The numbers of the figures table, by key ──────────────────────────────────────────────────────────────────

export type Cls = "value" | "label" | "table" | "version" | "date" | "other" | "header" | "id";
export type Entry = { key: string; printed: string; norm: string; cls: Cls; unit: string; words: string[] };
export type Group = { id: string; entries: Entry[]; lines: { comment: string; entries: Entry[] }[] };

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const VERSION = /\b\d+\.\d+\.\d+\b/g;
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/g;
const GENERATED = /<!-- BEGIN GENERATED[^>]*-->([\s\S]*?)<!-- END GENERATED -->/;
const STOP = new Set(["the", "and", "for", "with", "that", "this", "from", "was", "were", "are", "its", "not", "has", "have", "had", "what", "which", "each", "per", "all", "one", "two", "who", "how", "than", "then", "them", "they", "their", "into", "out", "but", "any", "been", "being", "also", "does", "did", "can"]);

/** A number as the table spells it, without a comma that only follows it. */
const tokensOf = (text: string): string[] => (text.match(NUMBER) ?? []).map((t) => t.replace(/,+$/, ""));
/** The words of a name or a label that can tell one row from another. */
export const wordsOf = (text: string): string[] => [...new Set((text.toLowerCase().match(/[a-z][a-z0-9_]*/g) ?? []).filter((w) => w.length >= 3 && !STOP.has(w)))];
/** A key may hold letters, digits and . _ - (and the / and : that this file sets), because it stands between braces in a LaTeX file. */
export const keyPart = (s: string): string => s.replace(/\x60/g, "").trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "") || "row";

/** The generated part of figures-for-paper.md as groups of numbers: one group for each row with an id, one for each table without ids. */
export function figureGroups(figuresMd: string): Map<string, Group> {
  const m = figuresMd.match(GENERATED);
  if (!m) throw new Error("the figures file has no generated part (BEGIN GENERATED … END GENERATED)");
  const groups = new Map<string, Group>();
  const entriesOf = (base: string, mark: string, cls: Cls, text: string, unit: string, words: string[]): Entry[] =>
    (cls === "version" ? text.match(VERSION) ?? [] : cls === "date" ? text.match(ISO_DATE) ?? [] : tokensOf(text)).map((printed, i) => ({ key: base + ":" + mark + String(i + 1), printed, norm: cls === "version" || cls === "date" ? printed : numbers(printed)[0], cls, unit, words }));
  let section: string | null = null, header: string[] | null = null;
  const rowNames = new Map<string, number>();
  for (const line of m[1].split("\n")) {
    const h = line.match(/^#{2,4} (.*)$/);
    if (h) { section = h[1].match(/\(([A-Z][A-Z0-9-]*)\)\s*$/)?.[1] ?? null; header = null; continue; }
    if (!line.trim().startsWith("|")) { header = null; continue; }
    const row = cells(line);
    if (row.every((c) => /^:?-+:?$/.test(c))) continue;
    const first = header === null;
    if (first) header = row;
    if (header![0] === "id") {
      if (first) continue;
      const [id, label = "", value = "", ...rest] = row;
      if (groups.has(id)) throw new Error("the figures table has two rows with the id " + id);
      const words = wordsOf(label), all = [label, value, ...rest].join(" | ");
      const made = [
        ...entriesOf(id, "", "value", value, id, words), ...entriesOf(id, "L", "label", label, id, words), ...entriesOf(id, "X", "other", rest.join(" | "), id, words),
        ...entriesOf(id, "V", "version", all, id, words), ...entriesOf(id, "D", "date", all, id, words), ...entriesOf(id, "I", "id", id, id, words),
      ];
      groups.set(id, { id, entries: made, lines: [{ comment: id + " — " + label.replace(/\s+/g, " "), entries: made }] });
    } else if (section) {
      const g = groups.get(section) ?? { id: section, entries: [], lines: [] };
      let name = first ? "header" : keyPart(row[0] ?? "");
      const seen = (rowNames.get(section + "/" + name) ?? 0) + 1;
      rowNames.set(section + "/" + name, seen);
      if (seen > 1) name += "--" + String(seen);
      const unit = section + "/" + name, words = wordsOf(row[0] ?? ""), text = row.join(" | ");
      const made = first ? entriesOf(unit, "H", "header", text, unit, []) : [...entriesOf(unit, "", "table", text, unit, words), ...entriesOf(unit, "V", "version", text, unit, words), ...entriesOf(unit, "D", "date", text, unit, words)];
      g.entries.push(...made);
      g.lines.push({ comment: section + (first ? ", the header row" : ", row " + (row[0] ?? "").replace(/\s+/g, " ")), entries: made });
      groups.set(section, g);
    }
  }
  if (!groups.size) throw new Error("no row was read from the figures file");
  return groups;
}

/** numbers.tex: the two macros and one definition for every number of every row. */
export function numbersTex(groups: Map<string, Group>, from: string): string {
  const out = [
    "% numbers.tex — generated by scripts/paper/review-packet.ts (latex) from docs/paper/figures-for-paper.md.",
    "% " + from,
    "% Do not edit a value here by hand: the script writes this file again from the figures table.",
    "% In the text, the macro fignum with a key prints a number: ROW:k is the k-th number of the value of row ROW of",
    "% that table, ROW:Lk a number of the row's label, ROW:Xk of its other cells, ROW:Vk a version number it names, and",
    "% TABLE/row:k the k-th number of a row of a table without ids. A key that this file does not define stops the run.",
    "\\makeatletter",
    "\\newcommand{\\erfigdef}[2]{\\expandafter\\gdef\\csname er@fig@\\detokenize{#1}\\endcsname{#2}}",
    "\\newcommand{\\fignum}[1]{\\ifcsname er@fig@\\detokenize{#1}\\endcsname\\csname er@fig@\\detokenize{#1}\\endcsname\\else\\errmessage{numbers.tex defines no number named \\detokenize{#1}}\\textbf{??}\\fi}",
    "\\makeatother",
  ];
  const seen = new Set<string>();
  for (const g of groups.values()) for (const l of g.lines) {
    if (!l.entries.length) continue;
    out.push("% " + l.comment.replace(/[\r\n]+/g, " "));
    for (const e of l.entries) {
      if (seen.has(e.key)) throw new Error("numbers.tex would define " + e.key + " twice");
      if (/[{}%#\\\s]/.test(e.key) || /[{}%#\\]/.test(e.printed)) throw new Error("a key or a number cannot stand in numbers.tex as it is: " + e.key + " = " + e.printed);
      seen.add(e.key);
      out.push("\\erfigdef{" + e.key + "}{" + e.printed + "}");
    }
  }
  return out.join("\n") + "\n";
}

/** What a numbers.tex defines: each key with the number it prints. */
export function definitionsOf(numbersTex: string): Map<string, string> {
  return new Map([...numbersTex.matchAll(/^\\erfigdef\{([^{}]*)\}\{([^{}]*)\}$/gm)].map((m) => [m[1], m[2]] as const));
}

/** The keys that a LaTeX text uses, and those of them that the groups do not define. A comment line is not read. */
export function keysUsed(tex: string, groups: Map<string, Group>): { used: string[]; missing: string[] } {
  const defined = new Set([...groups.values()].flatMap((g) => g.entries.map((e) => e.key)));
  const read = tex.split("\n").filter((l) => !l.trimStart().startsWith("%")).join("\n");
  const used = [...new Set([...read.matchAll(/\\fignum\{([^{}]*)\}/g)].map((m) => m[1]))];
  return { used, missing: used.filter((k) => !defined.has(k)) };
}

// ── The numbers of the manuscript, tied to keys ───────────────────────────────────────────────────────────────

const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const DATES = [new RegExp("\\b\\d{1,2} (?:and|to|or) \\d{1,2} " + MONTH + "(?: \\d{4})?\\b", "g"), new RegExp("\\b\\d{1,2} " + MONTH + "(?: \\d{4})?\\b", "g"), new RegExp("\\b" + MONTH + " \\d{4}\\b", "g")];
const YEAR = /^(?:1[5-9]\d\d|20\d\d)$/;
/** Marks around the index of a use, set after the number it belongs to; they never reach a rendered file. */
const OPEN = "\x03", CLOSE = "\x04";
const WEAK: ReadonlySet<Cls> = new Set<Cls>(["other", "header"]);
const STRONG: ReadonlySet<Cls> = new Set<Cls>(["value", "label", "table"]);

export type Use = { token: string; key: string; line: number; cls: Cls; context: string; rows: number; byOrder: boolean; rival: string | null; tied: boolean };
/** A choice made by hand: the number that follows the text "before" (as a reader sees it) is the key named, and why. */
export type Tie = { before: string; number: string; key: string; why: string };
export type Left = { what: "date" | "year" | "version"; text: string; line: number };

/**
 * The manuscript with a mark after every number that names its key (the index of the use, between two control
 * characters), the uses, and what was left as text. The number itself stays until placeMacros replaces it, so that
 * the steps between (the widths of table columns among them) still see the text as it is.
 */
export function markNumbers(md: string, groups: Map<string, Group>, ties: readonly Tie[] = []): { text: string; uses: Use[]; left: Left[] } {
  const tiesUsed = ties.map(() => 0);
  const uses: Use[] = [], left: Left[] = [];
  const edits: { at: number; insert: string }[] = [];
  const lineStart: number[] = [0];
  for (let i = 0; i < md.length; i++) if (md[i] === "\n") lineStart.push(i + 1);
  const known = (ids: string[], line: number) => ids.filter((id) => { if (!groups.has(id)) throw new Error("line " + line + ": fig: " + id + " is not a row of the figures table"); return true; });
  // For each row of the figures table, the numbers its value, label or table row holds.
  const strong = new Map<string, Set<string>>();
  for (const g of groups.values()) for (const e of g.entries) if (STRONG.has(e.cls)) strong.set(e.unit, (strong.get(e.unit) ?? new Set<string>()).add(e.norm));

  const tie = (text: string, offset: number, line: number, ids: string[], header: string[] | null) => {
    const pool = [...new Set(ids)].flatMap((id) => groups.get(id)!.entries);
    const before = (at: number) => visible(text.slice(Math.max(0, at - 48), at)).replace(/\s+/g, " ").trimStart();
    const used = new Set<string>();
    const take = (e: Entry, token: string, at: number, rows: number, byOrder: boolean, rival: string | null, tied = false) => {
      if (e.printed !== token) throw new Error("line " + line + ": the manuscript writes \"" + token + "\" and row " + e.key + " of the figures table writes \"" + e.printed + "\"; the macro would print the other spelling");
      used.add(e.key);
      uses.push({ token, key: e.key, line, cls: e.cls, context: before(at), rows, byOrder, rival, tied });
      edits.push({ at: offset + at + token.length, insert: OPEN + (uses.length - 1).toString(36) + CLOSE });
    };
    const literal = (cls: Cls, what: Left["what"]) => (m: string, at: number) => {
      const e = pool.find((x) => x.cls === cls && x.printed === m);
      if (e) take(e, m, at, 1, false, null); else left.push({ what, text: m, line });
      return " ".repeat(m.length);
    };
    let masked = maskNotNumbers(text);
    for (const re of DATES) masked = masked.replace(re, (m) => { left.push({ what: "date", text: m, line }); return " ".repeat(m.length); });
    masked = masked.replace(ISO_DATE, literal("date", "date")).replace(VERSION, literal("version", "version"));
    // The numbers of the text, each with the sentence or table row it stands in.
    const found = [...masked.matchAll(NUMBER)].map((m) => {
      const token = m[0].replace(/,+$/, ""), at = m.index!;
      const from = text.lastIndexOf("\n", at - 1) + 1, to = text.indexOf("\n", at);
      const rowText = text.slice(from, to < 0 ? text.length : to), isRow = rowText.trim().startsWith("|");
      const column = isRow ? (rowText.slice(0, at - from).match(/(?<!\\)\|/g) ?? []).length - 1 : -1;
      const words = isRow ? new Set([...wordsOf(cells(rowText)[0] ?? ""), ...wordsOf(header?.[column] ?? "")]) : new Set<string>();
      return { token, norm: numbers(token)[0], at, unit: isRow ? "row@" + String(from) : "text", words };
    }).filter((t) => { if (YEAR.test(t.token)) { left.push({ what: "year", text: t.token, line }); return false; } return true; });
    const unitNorms = new Map<string, Set<string>>();
    for (const t of found) unitNorms.set(t.unit, (unitNorms.get(t.unit) ?? new Set<string>()).add(t.norm));
    for (const t of found) {
      const candidates = pool.filter((e) => e.cls !== "version" && e.cls !== "date" && e.norm === t.norm);
      if (!candidates.length) throw new Error("line " + line + ": \"" + t.token + "\" is in none of the rows cited (" + (ids.join(", ") || "none") + "); run scripts/paper/manuscript-check.ts");
      const mine = unitNorms.get(t.unit)!;
      const rank = (e: Entry): number[] => {
        const held = strong.get(e.unit);
        let coherence = 0;
        if (held) for (const n of mine) if (held.has(n)) coherence += 1;
        return [e.cls === "id" ? 1 : 0, -coherence, WEAK.has(e.cls) ? 1 : 0, -e.words.filter((w) => t.words.has(w)).length, e.cls === "label" ? 1 : 0, e.printed === t.token ? 0 : 1];
      };
      const rows = new Set(candidates.filter((e) => e.cls !== "id").map((e) => e.unit)).size;
      // A choice made by hand comes before the rule.
      const context = before(t.at), hand = ties.findIndex((o) => o.number === t.token && context.endsWith(o.before));
      if (hand >= 0) {
        const e = candidates.find((x) => x.key === ties[hand].key);
        if (!e) throw new Error("line " + line + ": ties.json gives \"" + t.token + "\" after \"" + ties[hand].before + "\" the key " + ties[hand].key + ", which is not that number in a row cited there (" + ids.join(", ") + ")");
        tiesUsed[hand] += 1;
        take(e, t.token, t.at, rows, false, null, true);
        continue;
      }
      const compare = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
      // Among places that rank alike, one that this sentence has not used yet comes first.
      const ranked = candidates.map((e) => ({ e, r: rank(e) })).sort((a, b) => compare(a.r, b.r) || Number(used.has(a.e.key)) - Number(used.has(b.e.key)));
      const best = ranked[0], rival = ranked.find((x) => x.e.unit !== best.e.unit);
      take(best.e, t.token, t.at, rows, rival !== undefined && compare(best.r, rival.r) === 0, rival?.e.key ?? null);
    }
  };

  let pending: string[] | null = null;
  for (const b of blocks(md)) {
    const offset = lineStart[b.line - 1];
    if (b.kind === "heading") {
      // Only the title carries numbers that the check reads; its fig comments stand at its end.
      if (/^# /.test(b.text)) tie(b.text, offset, b.line, known(figComments(b.text).flatMap((c) => c.ids), b.line), null);
      pending = null;
      continue;
    }
    if (b.kind === "code") { pending = null; continue; }
    const comments = figComments(b.text);
    if (b.kind === "comment") { const ids = known(comments.flatMap((c) => c.ids), b.line); if (ids.length || /<!--\s*(DRAFT|OK|STUB)\b/.test(b.text)) pending = ids; continue; }
    const base = [...(pending ?? [])];
    const segments: { from: number; to: number; ids: string[] }[] = [];
    let pos = 0, lead = true;
    for (const c of comments) {
      const ids = known(c.ids, b.line);
      if (lead && !visible(b.text.slice(pos, c.index)).trim()) base.push(...ids);
      else { segments.push({ from: pos, to: c.index, ids }); lead = false; }
      pos = c.index + c.length;
    }
    segments.push({ from: pos, to: b.text.length, ids: [] });
    const headLine = b.text.split("\n").find((l) => l.trim().startsWith("|"));
    for (const s of segments) tie(b.text.slice(s.from, s.to), offset + s.from, b.line, [...s.ids, ...base], headLine ? cells(headLine) : null);
    pending = null;
  }
  ties.forEach((o, i) => { if (tiesUsed[i] !== 1) throw new Error("ties.json: \"" + o.number + "\" after \"" + o.before + "\" was found " + String(tiesUsed[i]) + " times in the manuscript, not once"); });
  let text = md;
  for (const e of edits.sort((a, b) => b.at - a.at)) text = text.slice(0, e.at) + e.insert + text.slice(e.at);
  return { text, uses, left };
}

/** Every marked number becomes \fignum{key}, given to pandoc as raw LaTeX. The number before the mark must be the one that was marked. */
export function placeMacros(text: string, uses: readonly Use[]): string {
  let placed = 0, out = "", from = 0;
  for (const m of text.matchAll(new RegExp(OPEN + "([0-9a-z]+)" + CLOSE, "g"))) {
    const use = uses[parseInt(m[1], 36)], at = m.index!;
    if (!use || text.slice(at - use.token.length, at) !== use.token || at - use.token.length < from) throw new Error("a number mark stands after \"" + text.slice(Math.max(from, at - 12), at) + "\" and names " + (use ? "\"" + use.token + "\"" : "no use"));
    out += text.slice(from, at - use.token.length) + "\x60\\fignum{" + use.key + "}\x60{=latex}";
    from = at + m[0].length;
    placed += 1;
  }
  out += text.slice(from);
  if (placed !== uses.length || out.includes(OPEN) || out.includes(CLOSE)) throw new Error("number marks: " + placed + " placed of " + uses.length + "; a mark was lost or left on the way");
  return out;
}

/** What a LaTeX text prints once every \fignum{key} is replaced by its number: for the check that the conversion changed no number. */
export function expandMacros(tex: string, groups: Map<string, Group>): string {
  const value = new Map([...groups.values()].flatMap((g) => g.entries.map((e) => [e.key, e.printed] as const)));
  return tex.replace(/\\fignum\{([^{}]*)\}/g, (_, key: string) => { const v = value.get(key); if (v === undefined) throw new Error("no number is named " + key); return v; });
}

// ── Markers as \todo notes ────────────────────────────────────────────────────────────────────────────────────

/** Text as LaTeX: the special characters escaped, a code span set in typewriter type. */
export function tex(s: string): string {
  const escape = (t: string) => t.replace(/[\\{}$&#%_^~]/g, (ch) => ({ "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "$": "\\$", "&": "\\&", "#": "\\#", "%": "\\%", "_": "\\_", "^": "\\^{}", "~": "\\textasciitilde{}" })[ch] as string);
  return s.split(/(\x60[^\x60\n]*\x60)/).map((part) => (/^\x60.*\x60$/.test(part) ? "\\texttt{" + escape(part.slice(1, -1)).replace(/(\/|\.|\\_|-)(?=[A-Za-z0-9])/g, "$1\\allowbreak{}") + "}" : escape(part))).join("")
    .replace(/\u{2026}/gu, "\\ldots{}").replace(/\u{2014}/gu, "---").replace(/\u{2013}/gu, "--").replace(/[\u{201C}\u{201D}]/gu, "\"").replace(/[\u{2018}\u{2019}]/gu, "'");
}

const MARKED = /\*\*\[(ROBERT WRITES|PENDING|UNVERIFIED)([^\]]*)\]\*\*(?:\x02([^\x02]*)\x02)?/g;
const COLOUR: Record<string, string> = { "ROBERT WRITES": "yellow!45", PENDING: "cyan!25", UNVERIFIED: "orange!40" };
const FENCE = "\x60\x60\x60";
const raw = (latex: string) => "\x60" + latex + "\x60{=latex}";
/** The short tag that stays in the text where a marker stood; raw LaTeX, so that no later step reads it as a marker again. */
const tag = (kind: string) => raw("\\textbf{{[}" + kind + "{]}}");
const rawBlock = (lines: string[]) => [FENCE + "{=latex}", ...lines, FENCE].join("\n");

/** The note of a marker: what it says, and the wording the source suggests. No number mark is kept inside it. */
function note(kind: string, body: string, suggested: string | undefined, margin = false): string {
  const clean = (t: string) => t.replace(new RegExp(OPEN + "[0-9a-z]+" + CLOSE, "g"), "").replace(/\s+/g, " ").trim();
  const what = clean(body).replace(/^[:\u{2014}-]\s*/u, "");
  // In the margin the kind is not set bold: at the width a margin of one inch leaves, "PENDING:" in bold is wider than the note.
  return (margin ? kind + (what ? ": " + tex(what) : "") : "\\textbf{" + kind + (what ? ":} " + tex(what) : "}")) + (suggested ? " \\emph{Suggested:} " + tex(clean(suggested)) : "");
}

/** A function on the text outside fenced blocks (code, raw LaTeX), which pass as they are. */
function outsideFences(md: string, f: (chunk: string) => string): string {
  const out: string[] = [];
  let held: string[] = [], fence = false;
  for (const line of md.split("\n")) {
    if (line.startsWith(FENCE)) { if (!fence) { out.push(f(held.join("\n"))); held = []; } out.push(line); fence = !fence; continue; }
    if (fence) out.push(line); else held.push(line);
  }
  if (fence) throw new Error("a fenced block is not closed");
  out.push(f(held.join("\n")));
  return out.join("\n");
}

/**
 * How long a note may be and still stand in the margin. The author's preamble sets margins of one inch, which leaves
 * a note about 18 mm: at that width a long note is a column that runs off the page.
 */
export const MARGIN_NOTE_MAX = 60;

/**
 * Bold markers (render-lib.ts, boldMarkers; a suggested wording held behind one by holdSuggestions) as todonotes.
 * In running text the marker gives way to a short bold tag and a note: in the margin if the note is short
 * (MARGIN_NOTE_MAX), under its paragraph as an inline note if it is long. In a table or the caption of one, where a
 * margin note cannot stand, the tag stays and the notes follow as inline notes. A marker in the legend of a figure
 * is taken out of the legend by figuresForLatex before this runs.
 */
export function todoMarkers(md: string): { text: string; notes: number } {
  let notes = 0;
  const length = (body: string, suggested: string | undefined) => (body + " " + (suggested ?? "")).replace(new RegExp(OPEN + "[0-9a-z]+" + CLOSE, "g"), "").replace(/\s+/g, " ").trim().length;
  const text = outsideFences(md, (chunk) => chunk.split(/\n{2,}/).map((block) => {
    const table = block.split("\n").some((l) => l.trim().startsWith("|")), caption = block.trimStart().match(/^\*\*Table (\d+)\.\*\*/);
    const list = /^\s*(?:[-*+]|\d+\.)\s/.test(block);
    const after: string[] = [];
    const changed = block.replace(MARKED, (_, kind: string, body: string, suggested?: string) => {
      notes += 1;
      const n = note(kind, body, suggested);
      if (!table && !caption && length(body, suggested) <= MARGIN_NOTE_MAX) return tag(kind) + raw("\\todo[color=" + COLOUR[kind] + ",size=\\scriptsize]{" + note(kind, body, suggested, true) + "}");
      after.push("\\todo[inline,color=" + COLOUR[kind] + "]{" + n + (caption ? " (in the caption of Table " + caption[1] + ")" : table ? " (in the table above)" : list ? " (in the list above)" : " (in the paragraph above)") + "}");
      return tag(kind);
    });
    // Under a paragraph or a list the notes get some space above them; under a table or its caption captionTables sets them into the float.
    return after.length ? changed.replace(/\n+$/, "") + "\n\n" + rawBlock(table || caption ? after : ["\\medskip", ...after]) + "\n" : changed;
  }).join("\n\n"));
  if (/\x02/.test(text.replace(/\x02[^\x02]*\x02/g, ""))) throw new Error("a held suggestion is not closed");
  return { text: text.replace(/\x02[^\x02]*\x02/g, ""), notes };
}

// ── Figures, references, front matter ─────────────────────────────────────────────────────────────────────────

export type Picture = { file: string; widthMm: number };

/** The width of the text under the author's preamble: A4 less two margins of one inch. */
export const TEXT_WIDTH_MM = 159.2;
/** No figure is printed higher than this, so that a figure and its legend stand on one page. */
export const FIGURE_HEIGHT = "0.5\\textheight";

/**
 * Under "## Figure legends": each legend ("**Figure 1. Title.** text", one line) becomes a figure with its picture
 * and the legend as caption. The heading goes: LaTeX numbers the figures. The picture is set at the width it was
 * drawn at, or at the width of the line if it was drawn wider than the text. A marker in a legend is set after the
 * legend as an inline note, because a note cannot stand in a caption.
 */
export function figuresForLatex(md: string, picture: (stem: string) => Picture): { text: string; notes: number } {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => /^## Figure legends\s*$/.test(l));
  if (at < 0) return { text: md, notes: 0 };
  let end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l));
  if (end < 0) end = lines.length;
  const out: string[] = [rawBlock(["\\clearpage"]), ""];
  let n = 0, fence = false, notes = 0;
  for (const line of lines.slice(at + 1, end)) {
    // A raw block (the DRAFT comment that stands above a legend) passes as it is.
    if (line.startsWith(FENCE)) { fence = !fence; out.push(line); if (!fence) out.push(""); continue; }
    if (fence) { out.push(line); continue; }
    const m = line.match(/^\*\*Figure (\d+)\. ([^*]*)\*\*\s*(.*)$/);
    if (!m) { if (line.trim()) throw new Error("under \"Figure legends\" a line is not a legend: " + line.slice(0, 60)); continue; }
    n += 1;
    const stem = line.match(/\x60scripts\/paper\/figures\/(fig\d+_[a-z]+)\.py\x60/)?.[1];
    if (Number(m[1]) !== n || !stem || !stem.startsWith("fig" + m[1] + "_")) throw new Error("the legends are not numbered 1, 2, … each naming the script that drew its figure (at Figure " + m[1] + ")");
    const p = picture(stem.replace(/_/g, "-")), after: string[] = [];
    const legend = m[3].replace(MARKED, (_, kind: string, body: string, suggested?: string) => {
      notes += 1;
      after.push("\\todo[inline,color=" + COLOUR[kind] + "]{" + note(kind, body, suggested) + " (in the legend of Figure " + String(n) + ")}");
      return tag(kind);
    });
    // The note of a marker stands inside the float, under the legend: text after the float would take a page of its own.
    out.push(rawBlock(["\\begin{figure}[p]", "\\centering", "\\includegraphics[width=" + (p.widthMm >= TEXT_WIDTH_MM ? "\\linewidth" : p.widthMm.toFixed(1) + "mm") + ",height=" + FIGURE_HEIGHT + ",keepaspectratio]{" + p.file + "}", "\\caption{%"]), "",
      "**" + m[2].trim() + "** " + legend, "", rawBlock(["}\\label{fig:" + String(n) + "}", ...after, "\\end{figure}"]), "");
  }
  if (!n) throw new Error("\"## Figure legends\" holds no legend");
  return { text: [...lines.slice(0, at), ...out, ...lines.slice(end)].join("\n"), notes };
}

/** Under "## References": the list is BibTeX's. A marker of the note that stood there stays, as an inline note. */
export function referencesForLatex(md: string, bibName: string): { text: string; notes: number } {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => /^## References\s*$/.test(l));
  if (at < 0) throw new Error("the manuscript has no section \"References\"");
  let end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l));
  if (end < 0) end = lines.length;
  const kept = lines.slice(at + 1, end).join("\n").replace(/<!--[\s\S]*?-->/g, " ").match(/\[(?:UNVERIFIED|ROBERT WRITES|PENDING)[^\]]*\]/g) ?? [];
  const notes = kept.map((k) => { const m = k.match(/^\[(UNVERIFIED|ROBERT WRITES|PENDING)([^\]]*)\]$/)!; return "\\todo[inline,color=" + COLOUR[m[1]] + "]{" + note(m[1], m[2], undefined) + " (in the reference list)}"; });
  return { text: [...lines.slice(0, at), rawBlock(["\\bibliography{" + bibName + "}", ...notes]), "", ...lines.slice(end)].join("\n"), notes: notes.length };
}

export type Front = { title: string; authorLines: string[]; abstract: string; body: string };

/** The prepared text in four parts: the title, the lines between it and the abstract, the abstract, and everything after it. */
export function splitFront(md: string): Front {
  const lines = md.split("\n");
  const t = lines.findIndex((l) => /^# /.test(l)), a = lines.findIndex((l) => /^## Abstract\s*$/.test(l));
  const next = lines.findIndex((l, i) => i > a && /^## /.test(l));
  if (t < 0 || a < t || next < 0) throw new Error("the manuscript does not start with a title, then \"## Abstract\", then a section");
  return {
    title: lines[t].replace(/^# /, "").trim(),
    authorLines: lines.slice(t + 1, a).map((l) => l.trim()).filter(Boolean),
    abstract: lines.slice(a + 1, next).join("\n").trim(),
    body: lines.slice(next).join("\n"),
  };
}

export type Author = { given: string; family: string; division: string; organisation: string; city: string; state: string; country: string; orcid: string | null; rest: string };

/** "Given Family^1^" and "^1^ Division, Organisation, City, State, Country. ORCID …. rest" as the template's author block wants them. */
export function authorOf(authorLines: readonly string[]): Author {
  const name = authorLines[0]?.match(/^(.+?)\s+(\S+)\^1\^$/), affil = authorLines[1]?.match(/^\^1\^\s*([^.]*)\.\s*(.*)$/);
  if (authorLines.length !== 2 || !name || !affil) throw new Error("the lines under the title are not one author and one affiliation in the form this script knows; write the author block of manuscript.tex by hand");
  const parts = affil[1].split(",").map((s) => s.trim());
  if (parts.length !== 5) throw new Error("the affiliation is not \"division, organisation, city, state, country\"");
  const orcid = affil[2].match(/ORCID (\d{4}-\d{4}-\d{4}-\d{3}[\dX])\.?\s*/);
  return { given: name[1], family: name[2], division: parts[0], organisation: parts[1], city: parts[2], state: parts[3], country: parts[4], orcid: orcid?.[1] ?? null, rest: affil[2].replace(orcid?.[0] ?? "", "").trim() };
}

// ── What pandoc wrote, as the article class and the author's preamble want it ──────────────────────────────────

/** A function on the text outside the verbatim blocks (the examples of code), which pass as they are. */
function outsideVerbatim(latex: string, f: (chunk: string) => string): string {
  return latex.split(/(\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\})/).map((part, i) => (i % 2 ? part : f(part))).join("");
}

/**
 * A caption without the empty lines around its text; a list without \tightlist, a command of pandoc's own template;
 * and an example of code as a verbatim block in a smaller size (the preamble loads no package for listings, so
 * pandoc is called without highlighting).
 */
export function tidyLatex(latex: string): string {
  if (/\\begin\{(?:lstlisting|Shaded|Highlighting)\}|\\passthrough\b|\\pandocbounded\b/.test(latex)) throw new Error("pandoc wrote something that needs a package of its own template (listings, highlighting or an image of its own)");
  return latex
    .replace(/\\caption\{%\n+([\s\S]*?)\n+\}\\label\{fig:/g, (_, caption: string) => "\\caption{" + caption.trim() + "}\\label{fig:")
    .replace(/^\\tightlist\n/gm, "")
    .replace(/^\\begin\{verbatim\}$/gm, "\\begingroup\\footnotesize\n\\begin{verbatim}")
    .replace(/^\\end\{verbatim\}$/gm, "\\end{verbatim}\n\\endgroup");
}

const COLUMN = />\{\\(raggedright|raggedleft|centering)\\arraybackslash\}p\{\(\\linewidth - (\d+)\\tabcolsep\) \* \\real\{(\d)\.(\d{4})\}\}/g;
const HEAD_CELL = /^\\begin\{minipage\}\[b\]\{\\linewidth\}\\(?:raggedright|raggedleft|centering)\n([\s\S]*?)\n?\\end\{minipage\}$/;

/** The rows that pandoc wrote between two rules: a row ends with \\ at the end of a line, and an & that is not escaped parts its cells. */
function tableRows(text: string, columns: number, where: string): string[][] {
  return text.trim().split(/\s*\\\\(?:\n|$)/).filter((row) => row.trim() !== "").map((row) => {
    const cells = row.split(/(?<!\\)&/).map((c) => c.trim());
    if (cells.length !== columns) throw new Error(where + ": a row has " + String(cells.length) + " cells for " + String(columns) + " columns: " + row.slice(0, 60));
    return cells;
  });
}

/**
 * How much of a page a table takes, counted roughly. Under the author's preamble a line of the text holds about
 * TABLE_LINE_CHARS characters of the small type of a table, and a page about TABLE_PAGE_LINES lines of a table under
 * its caption. A row counts as the lines of the cell that needs the most, and a fifth of a line for the space
 * between rows. Measured on Table 4 as compiled: 25 rows that this count puts at 56 lines filled a page.
 */
const TABLE_LINE_CHARS = 100, TABLE_PAGE_LINES = 50;
const seenLength = (cell: string) => cell.replace(/\\fignum\{[^{}]*\}/g, "0000000").replace(/\\citep?\{[^{}]*\}/g, "[00]").replace(/\\ref\{[^{}]*\}/g, "0").replace(/\\allowbreak\{\}/g, "")
  .replace(/\\[A-Za-z]+\*?(?:\[[^\]]*\])?/g, "").replace(/[{}]/g, "").replace(/\\(.)/g, "$1").replace(/\s+/g, " ").trim().length;
const rowLines = (row: string[], shares: number[]) => 0.2 + Math.max(...row.map((c, i) => Math.max(1, Math.ceil(seenLength(c) / Math.max(6, Math.floor(shares[i] * TABLE_LINE_CHARS))))));

/** The rows in as many parts as pages are needed, each part about as long as the others. */
function partsOf(rows: string[][], shares: number[], headLines: number): string[][][] {
  const lines = rows.map((r) => rowLines(r, shares)), total = lines.reduce((a, b) => a + b, 0);
  const parts = Math.max(1, Math.ceil((total + headLines) / TABLE_PAGE_LINES)), each = total / parts;
  const out: string[][][] = Array.from({ length: parts }, () => []);
  let before = 0;
  rows.forEach((row, i) => { out[Math.min(parts - 1, Math.floor((before + lines[i] / 2) / each))].push(row); before += lines[i]; });
  return out.filter((p) => p.length);
}

/**
 * Each table as a float with its caption. pandoc writes a longtable without one, and the manuscript has the caption
 * as the paragraph under the table ("Table 3. ..."). The author's preamble loads booktabs and no package for a
 * table that runs over pages, nor the two that pandoc's columns need (array, calc). So each table becomes a table
 * float with a tabular: the caption above it with a label; each column a paragraph column of the share of the line
 * that pandoc was given, written with \dimexpr; each cell set ragged by a command of its own; and each row ended by
 * \tabularnewline, which a ragged last cell needs. A table too long for a page is set in parts, each a float of its
 * own with the head of the table, the later ones under the line "Table N (continued)". The inline notes of the
 * markers of a table and of its caption stand inside the float, under the table. A table whose columns pandoc wrote
 * as l, r or c keeps them and is not parted.
 */
export function captionTables(latex: string): { text: string; tables: number } {
  let tables = 0;
  const inside = "(?:(?!\\\\begin\\{longtable\\})[\\s\\S])*?", inlineNotes = "(?:\\\\todo\\[inline[^\\n]*\\n)+";
  const re = new RegExp(
    "\\{\\\\def\\\\LTcaptype\\{none\\} % do not increment counter\\n\\\\begin\\{longtable\\}\\[\\]\\{@\\{\\}(" + inside + ")@\\{\\}\\}\\n\\\\toprule\\\\noalign\\{\\}\\n(" + inside + ")\\\\midrule\\\\noalign\\{\\}\\n\\\\endhead\\n\\\\bottomrule\\\\noalign\\{\\}\\n\\\\endlastfoot\\n(" + inside + ")\\\\end\\{longtable\\}\\n\\}\\n\\n" +
    "(" + inlineNotes + "\\n)?(% (?:DRAFT: agent|OK: RC)\\n\\n)?\\\\textbf\\{Table (\\d+)\\.\\} ([^\\n]*)\\n(\\n" + inlineNotes + ")?", "g");
  const text = latex.replace(re, (_, spec: string, head: string, rest: string, notes: string | undefined, status: string | undefined, n: string, caption: string, captionNotes: string | undefined) => {
    tables += 1;
    if (Number(n) !== tables) throw new Error("the tables are not numbered 1, 2, ... in their order (Table " + n + " is the " + String(tables) + ". table)");
    const where = "Table " + n, paragraphs = [...spec.matchAll(COLUMN)], simple = /^[lrc]+$/.test(spec.trim());
    if (!simple && (!paragraphs.length || spec.replace(COLUMN, "").trim() !== "")) throw new Error(where + ": its columns are not in a form this script knows: " + spec.trim().slice(0, 80));
    const columns = simple ? spec.trim().length : paragraphs.length;
    const line = (row: string[]) => (simple ? row.join(" & ") + " \\\\" : row.map((c, i) => ("\\" + paragraphs[i][1] + " " + c).trimEnd()).join(" & ") + " \\tabularnewline");
    const headRows = tableRows(head, columns, where).map((row) => row.map((c) => c.match(HEAD_CELL)?.[1].trim() ?? c));
    const bodyRows = tableRows(rest, columns, where);
    const shares = paragraphs.map((m) => Number(m[3] + m[4]) / 10000);
    const parts = simple ? [bodyRows] : partsOf(bodyRows, shares, headRows.reduce((a, r) => a + rowLines(r, shares), 0));
    const columnsSpec = simple ? spec.trim() : paragraphs.map((m) => "p{\\dimexpr(\\linewidth-" + m[2] + "\\tabcolsep)*" + String(Number(m[3] + m[4])) + "/10000\\relax}").join("");
    const under = [...(notes ? notes.trim().split("\n") : []), ...(captionNotes ? captionNotes.trim().split("\n") : [])];
    return parts.map((rows, k) => [
      "\\begin{table}[" + (parts.length > 1 ? "p" : "tbp") + "]", ...(status && k === 0 ? [status.trim()] : []),
      ...(k === 0 ? ["\\caption{" + caption.trim() + "}\\label{tab:" + n + "}"] : ["\\noindent Table~\\ref{tab:" + n + "} (continued)\\par"]),
      "\\medskip\\footnotesize\\renewcommand{\\arraystretch}{1.2}",
      "\\begin{tabular}{@{}" + columnsSpec + "@{}}", "\\toprule",
      ...headRows.map(line), "\\midrule", ...rows.map(line), "\\bottomrule", "\\end{tabular}",
      ...(k === parts.length - 1 && under.length ? ["\\par\\medskip\\normalsize", ...under] : []),
      "\\end{table}", "",
    ].join("\n")).join("\n");
  });
  const all = (latex.match(/\\begin\{longtable\}/g) ?? []).length;
  if (all !== tables) throw new Error(String(all) + " tables, and a caption (\"Table N. ...\" in the paragraph under the table) was found for " + String(tables));
  return { text, tables };
}

/** "Table 3" and "Figure 2" in the text as references to the labels, so that the numbers follow the floats. Not the tables of the supplement, and nothing inside an example of code. */
export function crossReferences(latex: string, tables: number, figures: number): string {
  return outsideVerbatim(latex, (chunk) => chunk.replace(/(Supplementary )?\b(Table|Figure|Fig\.) (\d+)\b(?!\.\d)/g, (all, supplement: string | undefined, word: string, n: string) => {
    const kind = word === "Table" ? "tab" : "fig";
    if (supplement || Number(n) < 1 || Number(n) > (kind === "tab" ? tables : figures)) return all;
    return word + "~\\ref{" + kind + ":" + n + "}";
  }));
}

/**
 * Every heading without a number, as the author asked ("Section headings as \section*"), and without the label
 * pandoc gave it, which would name the wrong thing under a heading that has no number. A comment line above each
 * section says where it starts, for the one who copies a section out of the file.
 */
export function unnumberedSections(latex: string): string {
  if (/\\(?:hyperref\[|autoref\{|nameref\{)/.test(latex)) throw new Error("the text refers to a heading by its label, and the headings lose their labels here");
  const text = latex.replace(/^\\(section|subsection|subsubsection)\{(.*)\}\\label\{[^{}\n]*\}$/gm, (_, level: string, title: string) =>
    (level === "section" ? "% " + "=".repeat(24) + " " + title.replace(/\\([&%#_$])/g, "$1").replace(/\\[A-Za-z]+\{([^{}]*)\}/g, "$1") + " " + "=".repeat(24) + "\n" : "") + "\\" + level + "*{" + title + "}");
  const left = text.match(/^\\(?:sub)*section\{.*$/m);
  if (left) throw new Error("a heading kept its number: " + left[0].slice(0, 60));
  return text;
}

const ACCENT: Record<string, string> = { "\u{0301}": "'", "\u{0300}": "\x60", "\u{0302}": "^", "\u{0308}": "\"", "\u{0303}": "~", "\u{030C}": "v", "\u{0327}": "c", "\u{0326}": "c", "\u{030A}": "r", "\u{0328}": "k", "\u{0306}": "u", "\u{0304}": "=", "\u{0307}": ".", "\u{030B}": "H" };
const SIGN: Record<string, string> = {
  "\u{2014}": "---", "\u{2013}": "--", "\u{2026}": "\\ldots{}", "\u{2018}": "\x60", "\u{2019}": "'", "\u{201C}": "\x60\x60", "\u{201D}": "''", "\u{00A0}": "~", "\u{2009}": "\\,", "\u{202F}": "\\,", "\u{2011}": "\\mbox{-}",
  "\u{00D7}": "$\\times$", "\u{2212}": "$-$", "\u{2265}": "$\\geq$", "\u{2264}": "$\\leq$", "\u{2248}": "$\\approx$", "\u{2192}": "$\\rightarrow$", "\u{00B1}": "$\\pm$", "\u{00B7}": "\\textperiodcentered{}", "\u{00A7}": "\\S{}", "\u{00B0}": "\\textdegree{}",
  "\u{00F8}": "{\\o}", "\u{00D8}": "{\\O}", "\u{0142}": "{\\l}", "\u{0141}": "{\\L}", "\u{00DF}": "{\\ss}", "\u{00E6}": "{\\ae}", "\u{00C6}": "{\\AE}", "\u{0153}": "{\\oe}", "\u{0152}": "{\\OE}", "\u{00E5}": "{\\aa}", "\u{00C5}": "{\\AA}",
};
const SIGN_IN_CODE: Record<string, string> = { "\u{2014}": "--", "\u{2013}": "-", "\u{2026}": "...", "\u{2018}": "'", "\u{2019}": "'", "\u{201C}": "\"", "\u{201D}": "\"", "\u{2192}": "->", "\u{00A0}": " " };

/**
 * The text in ASCII: a letter with an accent as LaTeX writes it, a sign as its command. The author's preamble reads
 * UTF-8 through inputenc, which knows only the characters of the fonts it has been told of, and an engine that
 * reads UTF-8 itself prints from other fonts; in ASCII the file is the same text for both. Inside an example of
 * code a sign becomes its plain spelling, because a command would be printed as it stands. Stops at a character it
 * does not know.
 */
export function asciiLatex(latex: string): string {
  return latex.split(/(\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\})/).map((part, i) => part.replace(/[^\x00-\x7F]/gu, (ch) => {
    const d = ch.normalize("NFD");
    const letter = d.length === 2 && ACCENT[d[1]] && /[A-Za-z]/.test(d[0]) ? "\\" + ACCENT[d[1]] + "{" + (d[0] === "i" ? "\\i" : d[0] === "j" ? "\\j" : d[0]) + "}" : undefined;
    const known = i % 2 ? SIGN_IN_CODE[ch] : SIGN[ch] ?? letter;
    if (known === undefined) throw new Error("the text has the character " + ch + " (U+" + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") + ")" + (i % 2 ? " in an example of code" : "") + ", which asciiLatex does not know how to write");
    return known;
  })).join("");
}

/**
 * The reference list for BibTeX: the letters outside ASCII as LaTeX writes them, so that an 8-bit BibTeX cuts no
 * name in the middle of a letter; no "@" in the comment lines; each title in a second pair of braces; and straight
 * quotation marks inside a field as LaTeX's opening and closing ones.
 */
export function bibForLatex(bib: string): string {
  const accent: Record<string, string> = { "\u{0301}": "'", "\u{0300}": "\x60", "\u{0302}": "^", "\u{0308}": "\"", "\u{0303}": "~", "\u{030C}": "v", "\u{0327}": "c", "\u{0326}": "c", "\u{030A}": "r", "\u{0328}": "k", "\u{0306}": "u", "\u{0304}": "=", "\u{0307}": ".", "\u{030B}": "H" };
  const single: Record<string, string> = { "\u{00F8}": "{\\o}", "\u{00D8}": "{\\O}", "\u{0142}": "{\\l}", "\u{0141}": "{\\L}", "\u{00DF}": "{\\ss}", "\u{00E6}": "{\\ae}", "\u{00C6}": "{\\AE}", "\u{0153}": "{\\oe}", "\u{0152}": "{\\OE}", "\u{00E5}": "{\\aa}", "\u{00C5}": "{\\AA}",
    "\u{2014}": "---", "\u{2013}": "--", "\u{2026}": "\\ldots{}", "\u{2019}": "'", "\u{2018}": "\x60", "\u{201C}": "\x60\x60", "\u{201D}": "''", "\u{00A0}": "~" };
  const letter = (ch: string): string => {
    if (single[ch]) return single[ch];
    const d = ch.normalize("NFD");
    if (d.length === 2 && accent[d[1]] && /[A-Za-z]/.test(d[0])) {
      const base = d[0] === "i" ? "\\i" : d[0] === "j" ? "\\j" : d[0], a = accent[d[1]];
      return "{\\" + a + (/[a-zA-Z]/.test(a) || base.startsWith("\\") ? "{" + base + "}" : base) + "}";
    }
    throw new Error("references.bib has the character " + ch + " (U+" + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") + "), which bibForLatex does not know how to write for BibTeX");
  };
  return bib.split("\n").map((line) => {
    // BibTeX has no comment sign: outside an entry it reads everything but an "@", which starts an entry for it.
    if (line.trimStart().startsWith("%")) return line.replace(/@/g, "").replace(/[\u{2500}-\u{257F}]/gu, "-").replace(/\u{2014}/gu, "--").replace(/\u{2026}/gu, "...").replace(/[^\x00-\x7F]/g, "?");
    // A title keeps the capitals its record gives it: a second pair of braces stops the style from lowering them.
    const title = line.match(/^(\s*title\s*=\s*)\{(.*)\}(,?)\s*$/);
    const braced = title && !/^\{.*\}$/.test(title[2]) ? title[1] + "{{" + title[2] + "}}" + title[3] : line;
    // Inside a field in braces a pair of straight quotation marks is an opening and a closing one.
    const quoted = /^\s*[A-Za-z]+\s*=\s*\{.*\},?\s*$/.test(braced) ? braced.replace(/"([^"]*)"/g, "\x60\x60$1''") : braced;
    return quoted.replace(/[^\x00-\x7F]/g, letter);
  }).join("\n");
}

export type Parts = { title: string; author: Author; correspondence: string; abstract: string; body: string; made: string };

/**
 * The preamble the owner gave on 2026-12-25, line for line and in his order: "article 11pt a4paper; inputenc utf8,
 * fontenc T1, lmodern, geometry margin 1in, setspace onehalfspacing, graphicx, booktabs, siunitx (group-separator
 * comma, group-minimum-digits 4), natbib numbers sort&compress with unsrtnat, lineno with \linenumbers, hyperref
 * colorlinks, orcidlink, todonotes." Nothing is added to it here but the input of numbers.tex (latexDocument).
 */
export const PREAMBLE: readonly string[] = [
  "\\documentclass[11pt,a4paper]{article}",
  "\\usepackage[utf8]{inputenc}",
  "\\usepackage[T1]{fontenc}",
  "\\usepackage{lmodern}",
  "\\usepackage[margin=1in]{geometry}",
  "\\usepackage{setspace}",
  "\\onehalfspacing",
  "\\usepackage{graphicx}",
  "\\usepackage{booktabs}",
  "\\usepackage{siunitx}",
  "\\sisetup{group-separator={,}, group-minimum-digits=4}",
  "\\usepackage[numbers,sort&compress]{natbib}",
  "\\bibliographystyle{unsrtnat}",
  "\\usepackage{lineno}",
  "\\linenumbers",
  "\\usepackage[colorlinks]{hyperref}",
  "\\usepackage{orcidlink}",
  "\\usepackage{todonotes}",
];

/**
 * The commands the body may use: those of LaTeX itself and of the packages of PREAMBLE, and fignum of numbers.tex.
 * commandsOutside says which commands of a text are not among them, so that no section needs a line that the
 * author's project does not have.
 */
export const KNOWN_COMMANDS: ReadonlySet<string> = new Set([
  "begin", "end", "maketitle", "section", "subsection", "subsubsection", "label", "ref", "caption", "item", "par", "noindent", "centering", "clearpage", "newpage",
  "medskip", "smallskip", "textbf", "emph", "textit", "texttt", "textsuperscript", "textsubscript", "footnotesize", "scriptsize", "small", "normalsize", "allowbreak", "mbox", "ldots", "textquotesingle", "textbackslash", "textasciitilde", "textperiodcentered", "textdegree", "S", "i", "j", "o", "O", "l", "L", "ss", "ae", "AE", "oe", "OE", "aa", "AA",
  "begingroup", "endgroup", "relax", "dimexpr", "linewidth", "textheight", "tabcolsep", "renewcommand", "arraystretch", "raggedright", "raggedleft", "tabularnewline",
  "times", "geq", "leq", "approx", "rightarrow", "pm",
  "toprule", "midrule", "bottomrule", "includegraphics", "citep", "citet", "bibliography", "url", "href", "nolinkurl", "todo", "fignum",
]);
export function commandsOutside(latex: string): string[] {
  const body = latex.replace(/\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}/g, "").split("\n").filter((l) => !l.startsWith("%")).join("\n");
  return [...new Set([...body.matchAll(/\\([A-Za-z@]+)/g)].map((m) => m[1]))].filter((c) => !KNOWN_COMMANDS.has(c)).sort();
}

/** manuscript.tex: the author's preamble, the input of numbers.tex, the title block of the article class, and the sections. */
export function latexDocument(p: Parts): string {
  const a = p.author;
  return [
    "% manuscript.tex - the manuscript as LaTeX for the standard article class, written by",
    "% scripts/paper/review-packet.ts (latex) from docs/paper/manuscript.md.",
    "% " + p.made,
    "% The preamble is the author's, line for line (2026-12-25). One line is added to it: the input of numbers.tex,",
    "% which defines the macro fignum. Every number of the text is that macro with a key, and numbers.tex says what",
    "% each key prints. Nothing in the body needs a package that the preamble does not load, so a section can be",
    "% copied into a project that has this preamble and reads numbers.tex.",
    "% The author's Overleaf project is the source of truth for the prose. The scripts write numbers.tex,",
    "% references.bib and the figure files again; they do not read this file back.",
    ...PREAMBLE,
    "\\input{numbers}", "",
    "\\title{" + p.title + "}",
    "\\author{" + tex(a.given) + " " + tex(a.family) + (a.orcid ? "\\,\\orcidlink{" + a.orcid + "}" : "") + "\\\\",
    "  {\\normalsize " + [a.division, a.organisation, a.city, a.state, a.country].map(tex).join(", ") + "}}",
    "\\date{}", "", "\\begin{document}", "", "\\maketitle", "",
    "\\noindent " + (a.orcid ? "ORCID " + a.orcid + ". " : "") + p.correspondence, "",
    "\\begin{abstract}", p.abstract.trim(), "\\end{abstract}", "",
    p.body.trim(), "", "\\end{document}", "",
  ].join("\n");
}

/** How the numbers were tied, for the report of the build. */
export function summaryOfUses(uses: readonly Use[], left: readonly Left[]): string[] {
  const by = (...c: Cls[]) => uses.filter((u) => c.includes(u.cls)).length, of = (w: Left["what"]) => left.filter((l) => l.what === w);
  const distinct = (w: Left["what"]) => [...new Set(of(w).map((l) => l.text))];
  return [
    String(uses.length) + " numbers are macros (" + String(new Set(uses.map((u) => u.key)).size) + " keys): " + String(by("value")) + " from a row's value, " + String(by("label")) + " from a row's label, " + String(by("table")) + " from a table without ids, " + String(by("version")) + " version numbers, " + String(by("date")) + " dates in figures, " + String(by("other", "header")) + " from a row's other cells, " + String(by("id")) + " from the digits of a row's id",
    "the same number stood in more than one of the rows cited for " + String(uses.filter((u) => u.rows > 1).length) + " of them: " + String(uses.filter((u) => u.tied).length) + " chosen by hand (ties.json), " + String(uses.filter((u) => u.byOrder).length) + " by the order of the citation, the others by the rule",
    "left as text: " + String(of("date").length) + " dates (" + String(of("date").filter((l) => /^\d{4}-/.test(l.text)).length) + " of them in figures, which no cited row names), " + String(of("year").length) + " years standing alone (" + distinct("year").join(", ") + "), " + String(of("version").length) + " version numbers that no cited row names (" + distinct("version").join(", ") + ")",
  ];
}
