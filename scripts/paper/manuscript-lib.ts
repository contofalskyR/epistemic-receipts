/**
 * manuscript-lib.ts — the checks that scripts/paper/manuscript-check.ts runs on docs/paper/manuscript.md
 * against docs/paper/figures-for-paper.md. Pure functions over the two texts, so that the unit tests can
 * call them (tests/unit/paper-manuscript.test.ts). What is checked and what is reported is described in
 * manuscript-check.ts.
 */

export type Figures = Map<string, string>;
export type Issue = { kind: string; section: string; line: number; message: string };
export type Marker = { kind: string; section: string; line: number; text: string };
export type Report = {
  title: { text: string; length: number } | null;
  sections: { name: string; words: number; subsections: { name: string; words: number }[] }[];
  blocks: { draft: number; ok: number; stub: number };
  markers: Marker[];
  citationKeys: string[];
  firsts: { section: string; line: number; context: string }[];
  figuresCited: string[];
  figuresNotCited: string[];
  errors: Issue[];
  warnings: Issue[];
};

const GENERATED = /<!-- BEGIN GENERATED[^>]*-->([\s\S]*?)<!-- END GENERATED -->/;

/** Cells of a Markdown table row; an escaped pipe (\|) stays in its cell. */
export function cells(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\" && body[i + 1] === "|") { cur += "|"; i++; }
    else if (body[i] === "|") { out.push(cur.trim()); cur = ""; }
    else cur += body[i];
  }
  out.push(cur.trim());
  return out;
}

/**
 * The rows of the generated part of figures-for-paper.md. A table whose first column is "id" gives one entry
 * per row; any other table belongs to the id its heading names in parentheses ("### G1. … (COV-D)") and is one
 * entry as a whole.
 */
export function readFigures(md: string): Figures {
  const m = md.match(GENERATED);
  if (!m) throw new Error("the figures file has no generated part (BEGIN GENERATED … END GENERATED)");
  const figures: Figures = new Map();
  let section: string | null = null;
  let header: string[] | null = null;
  for (const line of m[1].split("\n")) {
    const h = line.match(/^#{2,4} (.*)$/);
    if (h) { section = h[1].match(/\(([A-Z][A-Z0-9-]*)\)\s*$/)?.[1] ?? null; header = null; continue; }
    if (!line.trim().startsWith("|")) { header = null; continue; }
    const row = cells(line);
    if (row.every((c) => /^:?-+:?$/.test(c))) continue;
    if (!header) { header = row; if (header[0] !== "id" && section) figures.set(section, (figures.get(section) ?? "") + row.join(" | ") + "\n"); continue; }
    if (header[0] === "id") figures.set(row[0], row.join(" | "));
    else if (section) figures.set(section, (figures.get(section) ?? "") + row.join(" | ") + "\n");
  }
  if (!figures.size) throw new Error("no row was read from the figures file");
  return figures;
}

/** The numbers in a text, in one spelling: no thousands separators, no leading zeros. */
export function numbers(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((t) => {
    const [int, dec] = t.replace(/,/g, "").split(".");
    return (int.replace(/^0+(?=\d)/, "") || "0") + (dec !== undefined ? `.${dec}` : "");
  });
}

const FIG = /<!--\s*fig:\s*([^>]*?)\s*-->/g;
const STATUS = /<!--\s*(DRAFT|OK|STUB)\b[^>]*-->/;
const ANY_COMMENT = /<!--[\s\S]*?-->/g;
const NOT_NUMBERS: RegExp[] = [
  /`[^`]*`/g,                                             // code spans
  /\[@[^\]]*\]/g,                                         // citation keys
  /\[(?:ROBERT WRITES|PENDING|UNVERIFIED|Build)[^\]]*\]/g, // markers
  /https?:\/\/\S+/g,
  /\b10\.\d{4,9}\/[^\s)\]]+/g,                            // DOIs
  /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/g,                    // ORCID
  /\^\d+\^/g,                                            // a superscript: an affiliation mark
  /\bT[12]\b/g,
  /\bCC BY 4\.0\b/g,
  /\bISO 8601\b/g,
  /\bSHA-256\b/g,
  /\bUTF-8\b/g,
  /\b(?:Tables?|Figs?\.|Figures?|Notes?) \d+(?:(?:, | and | to |–|-)\d+)*/g, // a reference to a table, a figure or a supplementary note
];
/** Words that the handoff bans in the text (§1.2, §1.7). */
const BANNED: [RegExp, string][] = [
  [/\bhand-curated\b/i, "hand-curated"], [/\bhuman-curated\b/i, "human-curated"], [/\bnovel\b/i, "novel"],
  [/\brobust(?:ly|ness)?\b/i, "robust"], [/\bstraightforward(?:ly)?\b/i, "straightforward"],
  [/\bgenuine(?:ly)?\b/i, "genuinely"], [/\bhonest(?:ly)?\b/i, "honestly"], [/\bAI-ready\b/i, "AI-ready"],
];
const PLURAL = /\b(?:we|our|ours|us)\b/i;

/** Text a reader sees: comments and markers out, code spans kept. */
export function visible(text: string): string {
  return text.replace(ANY_COMMENT, " ").replace(/\[(?:ROBERT WRITES|PENDING|UNVERIFIED|Build)[^\]]*\]/g, " ");
}
export function wordCount(text: string): number {
  return (visible(text).replace(/\[@[^\]]*\]/g, " ").match(/[A-Za-z0-9][A-Za-z0-9'’.,:/_-]*/g) ?? []).length;
}
export function stripNotNumbers(text: string): string {
  return NOT_NUMBERS.reduce((t, re) => t.replace(re, " "), text);
}
/**
 * The same text with everything that the number check does not read blanked out, character for character
 * (comments, markers, code spans, addresses, citation keys, names such as T1 and "Table 2"), so that the place of
 * each number stays what it is in the text. Used by scripts/paper/latex-lib.ts to turn the numbers into macros;
 * a test holds it to stripNotNumbers.
 */
export function maskNotNumbers(text: string): string {
  const blank = (m: string) => " ".repeat(m.length);
  const seen = text.replace(ANY_COMMENT, blank).replace(/\[(?:ROBERT WRITES|PENDING|UNVERIFIED|Build)[^\]]*\]/g, blank);
  return NOT_NUMBERS.reduce((t, re) => t.replace(re, blank), seen);
}
/** The row ids that a "fig:" comment names, and the place of each such comment in a text. */
export function figComments(text: string): { index: number; length: number; ids: string[] }[] {
  return [...text.matchAll(new RegExp(FIG.source, "g"))].map((m) => ({ index: m.index!, length: m[0].length, ids: m[1].split(",").map((s) => s.trim()).filter(Boolean) }));
}

type Block = { kind: "heading" | "comment" | "table" | "list" | "text" | "code"; line: number; text: string };

/** Blocks of a Markdown file: separated by blank lines; a heading is a block of its own. */
export function blocks(md: string): Block[] {
  const out: Block[] = [];
  const lines = md.split("\n");
  let cur: string[] = [], start = 0, fence = false, comment = false;
  const flush = () => {
    if (!cur.length) return;
    const text = cur.join("\n");
    const content = text.replace(ANY_COMMENT, "").trim();
    const first = content.split("\n").find((l) => l.trim()) ?? "";
    const kind: Block["kind"] = text.startsWith("```") ? "code" : !content ? "comment"
      : first.trim().startsWith("|") ? "table" : /^\s*(?:[-*+] |\d+\. )/.test(first) ? "list" : "text";
    out.push({ kind, line: start + 1, text });
    cur = [];
  };
  lines.forEach((l, i) => {
    if (fence) { cur.push(l); if (l.startsWith("```")) { fence = false; flush(); } return; }
    // A comment that is still open at the end of a line runs on, over blank lines too, until it closes.
    if (comment) { cur.push(l); comment = l.lastIndexOf("-->") < 0 || l.lastIndexOf("<!--") > l.lastIndexOf("-->"); return; }
    if (l.startsWith("```")) { flush(); fence = true; start = i; cur.push(l); return; }
    if (/^#{1,6} /.test(l)) { flush(); out.push({ kind: "heading", line: i + 1, text: l }); return; }
    if (!l.trim()) { flush(); return; }
    if (!cur.length) start = i;
    cur.push(l);
    comment = l.lastIndexOf("<!--") > l.lastIndexOf("-->");
  });
  flush();
  return out;
}

export function checkManuscript(md: string, figures: Figures): Report {
  const report: Report = { title: null, sections: [], blocks: { draft: 0, ok: 0, stub: 0 }, markers: [], citationKeys: [], firsts: [], figuresCited: [], figuresNotCited: [], errors: [], warnings: [] };
  const cited = new Set<string>(), keys = new Set<string>();
  let section = "(before the first section)", sub: string | null = null;
  let pending: { status: string | null; figs: string[] } | null = null; // a comment-only block, for the block after it
  const err = (kind: string, line: number, message: string) => report.errors.push({ kind, section: sub ? `${section} / ${sub}` : section, line, message });
  const warn = (kind: string, line: number, message: string) => report.warnings.push({ kind, section: sub ? `${section} / ${sub}` : section, line, message });
  const idsOf = (list: string, line: number): string[] => list.split(",").map((s) => s.trim()).filter(Boolean).filter((id) => {
    if (figures.has(id)) { cited.add(id); return true; }
    err("unknown-figure", line, `fig: ${id} is not a row of the figures table`);
    return false;
  });
  const rowNumbers = (ids: string[]) => new Set(ids.flatMap((id) => numbers(figures.get(id) ?? "")));
  const addWords = (n: number) => {
    const s = report.sections[report.sections.length - 1];
    if (!s) return;
    s.words += n;
    if (sub) s.subsections[s.subsections.length - 1].words += n;
  };

  for (const b of blocks(md)) {
    if (b.kind === "heading") {
      const [, hashes, name] = b.text.match(/^(#{1,6}) (.*)$/)!;
      const text = visible(name).trim();
      if (hashes.length === 1) {
        report.title = { text, length: text.length };
        if (text.length > 110) err("title", b.line, `the title has ${text.length} characters (limit 110)`);
        if (/[:()]/.test(text)) err("title", b.line, "the title has a colon or a parenthesis");
        const covered = rowNumbers([...name.matchAll(FIG)].flatMap((m) => idsOf(m[1], b.line)));
        for (const n of numbers(stripNotNumbers(text))) if (!covered.has(n)) err("number", b.line, `"${n}" in the title is in no row it cites`);
      } else if (hashes.length === 2) { section = text; sub = null; report.sections.push({ name: text, words: 0, subsections: [] }); }
      else { sub = text; report.sections[report.sections.length - 1]?.subsections.push({ name: text, words: 0 }); }
      pending = null;
      continue;
    }
    if (b.kind === "code") { pending = null; continue; }
    const status = b.text.match(STATUS)?.[1] ?? null;
    if (b.kind === "comment") {
      const figs = [...b.text.matchAll(FIG)].flatMap((m) => idsOf(m[1], b.line));
      if (status || figs.length) pending = { status, figs };
      continue;
    }

    // A block of content: its marker, its words, its numbers.
    const marker = status ?? pending?.status ?? null;
    if (!marker) err("marker", b.line, `no DRAFT, OK or STUB marker on: ${visible(b.text).trim().slice(0, 70)}`);
    else report.blocks[marker.toLowerCase() as "draft" | "ok" | "stub"]++;
    if (b.kind !== "table" && marker !== "STUB") addWords(wordCount(b.text));
    for (const m of b.text.replace(ANY_COMMENT, " ").matchAll(/\[(ROBERT WRITES|PENDING|UNVERIFIED)([^\]]*)\]/g)) report.markers.push({ kind: m[1], section: sub ? `${section} / ${sub}` : section, line: b.line, text: m[0] });
    for (const group of visible(b.text).matchAll(/\[([^\]]*@[^\]]*)\]/g)) for (const m of group[1].matchAll(/@([A-Za-z][\w:.-]*)/g)) keys.add(m[1].replace(/[.:]$/, ""));

    // Numbers: the text up to each fig comment must be in the rows that comment cites. A fig comment before
    // any text of the block (or in a comment-only block before it) covers the whole block.
    const base = [...(pending?.figs ?? [])];
    let rest = b.text, lead = true;
    const segments: { text: string; ids: string[] }[] = [];
    for (;;) {
      FIG.lastIndex = 0;
      const m = FIG.exec(rest);
      if (!m) break;
      const before = rest.slice(0, m.index);
      const ids = idsOf(m[1], b.line);
      if (lead && !visible(before).trim()) base.push(...ids);
      else { segments.push({ text: before, ids }); lead = false; }
      rest = rest.slice(m.index + m[0].length);
    }
    segments.push({ text: rest, ids: [] });
    const baseNumbers = rowNumbers(base);
    for (const seg of segments) {
      const allowed = rowNumbers(seg.ids);
      for (const n of numbers(stripNotNumbers(visible(seg.text)))) {
        if (allowed.has(n) || baseNumbers.has(n)) continue;
        if (!seg.ids.length && !base.length) err("number", b.line, `"${n}" has no fig comment after it: ${visible(seg.text).trim().slice(-80)}`);
        else err("number", b.line, `"${n}" is not in ${[...base, ...seg.ids].join(", ") || "any cited row"}: ${visible(seg.text).trim().slice(-80)}`);
      }
    }
    pending = null;

    // Words and rules of wording, on what a reader sees outside code spans.
    const prose = visible(b.text).replace(/`[^`]*`/g, " ");
    for (const [re, word] of BANNED) if (re.test(prose)) err("banned-word", b.line, `"${word}" is not to be used`);
    if (PLURAL.test(prose.replace(/\bUS\b/g, " "))) err("first-person-plural", b.line, `first person plural in: ${prose.trim().slice(0, 70)}`);
    if (/\bT2\b/.test(prose) && !/\bT1\b/.test(prose)) err("t2-without-t1", b.line, "T2 is named without T1 in this block");
    if (/\bpipelines?\b/i.test(prose)) warn("pipeline", b.line, `"pipeline" outside a code span: ${prose.trim().slice(0, 70)}`);
    for (const m of prose.matchAll(/\bfirst\b/gi)) report.firsts.push({ section: sub ? `${section} / ${sub}` : section, line: b.line, context: prose.slice(Math.max(0, m.index! - 30), m.index! + 40).replace(/\s+/g, " ").trim() });
  }

  const abstract = report.sections.find((s) => /^abstract$/i.test(s.name));
  if (abstract && abstract.words > 170) report.errors.push({ kind: "abstract", section: "Abstract", line: 0, message: `the abstract has ${abstract.words} words (limit 170)` });
  report.citationKeys = [...keys].sort();
  report.figuresCited = [...cited].sort();
  report.figuresNotCited = [...figures.keys()].filter((id) => !cited.has(id));
  return report;
}

export function render(r: Report): string {
  const out: string[] = [];
  out.push(`Title: ${r.title ? `${r.title.length} characters` : "none"}`);
  out.push("", "Words of running text (tables, headings, markers and stubs not counted):");
  for (const s of r.sections) {
    out.push(`  ${s.name}: ${s.words}`);
    for (const x of s.subsections) out.push(`    ${x.name}: ${x.words}`);
  }
  out.push("", `Blocks: ${r.blocks.draft} DRAFT · ${r.blocks.ok} OK · ${r.blocks.stub} STUB`);
  for (const kind of ["ROBERT WRITES", "PENDING", "UNVERIFIED"]) {
    const list = r.markers.filter((m) => m.kind === kind);
    out.push("", `[${kind}]: ${list.length}`);
    for (const m of list) out.push(`  line ${m.line} (${m.section}): ${m.text.replace(/\s+/g, " ").slice(0, 110)}`);
  }
  out.push("", `Citation keys: ${r.citationKeys.length}${r.citationKeys.length ? ` (${r.citationKeys.join(", ")})` : ""}`);
  out.push("", `"first": ${r.firsts.length} occurrence(s)`);
  for (const f of r.firsts) out.push(`  line ${f.line} (${f.section}): … ${f.context} …`);
  out.push("", `Rows of the figures table cited: ${r.figuresCited.length}; not cited: ${r.figuresNotCited.length}`);
  out.push("", `Warnings: ${r.warnings.length}`);
  for (const w of r.warnings) out.push(`  line ${w.line} (${w.section}) ${w.kind}: ${w.message}`);
  out.push("", `Errors: ${r.errors.length}`);
  for (const e of r.errors) out.push(`  line ${e.line} (${e.section}) ${e.kind}: ${e.message}`);
  return out.join("\n");
}
