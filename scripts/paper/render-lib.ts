/**
 * render-lib.ts — the manuscript or the supplement as pandoc is given it.
 *
 * Functions on text, and at the end the few that read files (the width of a picture, what a rendered file was
 * made from, whether a rendered file carries a path of the machine that made it). scripts/paper/render-prep.ts is the command line, and scripts/paper/build-manuscript.sh calls
 * pandoc on the result. No network, no database. Tested in tests/unit/paper-render.test.ts.
 *
 * The prepared text differs from the source in six ways, and in no word of the paper:
 *   1. HTML comments are removed: the header, the DRAFT / OK / STUB and fig markers, the suggested wordings.
 *   2. The markers for the author, [ROBERT WRITES: …], [PENDING: …] and [UNVERIFIED …], stay and are set in bold.
 *      For the copy that the author reviews in Word (scripts/paper/review-packet.sh), each marker also carries a
 *      Word comment that says in one line what is needed, with the wording suggested in the source, if any.
 *   3. Under "## References", the note on the reference check gives way to the place where pandoc writes the
 *      numbered list; an [UNVERIFIED …] marker of that note is kept under the list. A file that cites and has
 *      no such section gets one at its end.
 *   4. Under "## Figure legends", each figure is placed above its legend at the width it was drawn at, each on
 *      a page of its own. The legend names the script that drew the figure, and the picture is that script's.
 *   5. The rule under the header row of each table is rewritten, so that pandoc gives the columns widths that
 *      suit their contents (it reads the relative widths from the number of dashes).
 *   6. A table too wide for an upright page is set on landscape pages in the PDF, with its title.
 * Fenced code is passed through untouched.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as zlib from "zlib";
import { cells } from "./manuscript-lib";

export const MARKER = /\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\]/g;
const COMMENT = /<!--[\s\S]*?-->/g;
const FENCE = /^```/;
const SEPARATOR = /^\|(?:\s*:?-+:?\s*\|)+\s*$/;
const TABLE_TITLE = /^\*\*(?:Supplementary )?Table \d+\.\*\*/;
/**
 * The page of the PDF files, in points: the width of the text upright and on a landscape page (US Letter with
 * margins of 25 mm, as scripts/paper/build-manuscript.sh sets them), the room between two columns of a table,
 * and the width of an average lower-case letter at the size tables are set in (render-header.tex: 9 pt upright,
 * 8 pt on landscape pages). They turn "this column needs 14 letters" into a share of the line.
 */
export const PAGE = { upright: 470, landscape: 649, columnGap: 12, letter: { upright: 4.05, landscape: 3.6 } };
/** How many average letters the columns of a table of n columns hold together. */
export const lineOf = (n: number, landscape: boolean) =>
  ((landscape ? PAGE.landscape : PAGE.upright) - PAGE.columnGap * (n - 1)) / (landscape ? PAGE.letter.landscape : PAGE.letter.upright);
/**
 * A table goes on landscape pages when the pieces of its columns that cannot be broken would take more than
 * this share of an upright line.
 */
export const WIDE = 0.9;

export type Picture = { file: string; widthMm: number };
export type Options = {
  /** The picture of a figure, by the stem of its file ("fig1-structure"). */
  picture: (stem: string) => Picture;
  /** Set for the review copy: every marker gets a Word comment by this author, with this date (ISO 8601). */
  comments?: { author: string; date: string };
};

type Part = { code: boolean; text: string };

/** The text as alternating stretches of prose and fenced code; a fence line belongs to its code. */
export function parts(md: string): Part[] {
  const out: Part[] = [];
  let cur: string[] = [], code = false;
  const flush = (next: boolean) => { if (cur.length) out.push({ code, text: cur.join("\n") }); cur = []; code = next; };
  for (const line of md.split("\n")) {
    if (FENCE.test(line)) {
      if (code) { cur.push(line); flush(false); } else { flush(true); cur.push(line); }
    } else cur.push(line);
  }
  if (code) throw new Error("a fenced code block is not closed");
  flush(false);
  return out;
}

const outsideCode = (md: string, f: (text: string) => string) => parts(md).map((p) => (p.code ? p.text : f(p.text))).join("\n");

/** Run f on the text with every code span set aside, and put the spans back. */
function outsideSpans(text: string, f: (t: string) => string): string {
  const spans: string[] = [];
  const held = text.replace(/`[^`\n]*`/g, (m) => `\u0001${spans.push(m) - 1}\u0001`);
  return f(held).replace(/\u0001(\d+)\u0001/g, (_, i) => spans[Number(i)]);
}

/** 1. No HTML comment is left; a line that held nothing else becomes an empty line. */
export function stripComments(md: string): string {
  return outsideCode(md, (t) =>
    outsideSpans(t, (u) => u.replace(COMMENT, ""))
      .split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n")
      .replace(/\n{3,}/g, "\n\n"));
}

/** 2. The markers for the author, in bold. A marker quoted inside a code span is left alone. */
export function boldMarkers(md: string): string {
  return outsideCode(md, (t) => outsideSpans(t, (u) => u.replace(MARKER, (m) => `**${m}**`)));
}

/** A wording that the source suggests after a marker ("[ROBERT WRITES: …] <!-- suggested: … -->"), kept past stripComments between two marks. */
const SUGGESTED = /(\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\])[ \t]*<!-- suggested: ([\s\S]*?) -->/g;
const HELD = "\x02";
export function holdSuggestions(md: string): string {
  return outsideCode(md, (t) => outsideSpans(t, (u) => u.replace(SUGGESTED, (_, marker: string, wording: string) => `${marker}${HELD}${wording.replace(/\s+/g, " ").trim()}${HELD}`)));
}

/** What a marker asks for, in one line. */
export function markerNeed(marker: string, suggested?: string): string {
  const m = marker.match(/^\[(ROBERT WRITES|PENDING|UNVERIFIED)\s*[:—-]?\s*([\s\S]*)\]$/);
  if (!m) throw new Error(`not a marker: ${marker}`);
  const what = m[2].replace(/\s+/g, " ").trim().replace(/[.;]$/, "");
  const line = m[1] === "ROBERT WRITES" ? `For you to write${what && what !== "…" ? `: ${what}` : ""}.`
    : m[1] === "PENDING" ? `Pending${what ? `: ${what}` : ""}. Nothing to write here; the value is filled in when it exists.`
    : `Not yet confirmed against its page${what ? ` (${what.replace(/^Robert to check:?\s*/, "")})` : ""}. See references-to-check.pdf and answer "all good" or name the ones that are wrong.`;
  return suggested ? `${line} Suggested wording: ${suggested}` : line;
}

/**
 * 2, for the review copy. Call it last, on text whose markers are already bold: each "**[MARKER …]**" becomes the
 * range of a Word comment (pandoc writes one for a pair of spans of the classes comment-start and comment-end).
 * The words of the marker stay in the text as they are.
 */
export function commentMarkers(md: string, who: { author: string; date: string }): string {
  let id = 0;
  const plain = (s: string) => s.replace(/[!-\/:-@[-`{-~]/g, "\\$&");
  return outsideCode(md, (t) => {
    const spans: string[] = [];
    const held = t.replace(/`[^`\n]*`/g, (m) => `\x01${spans.push(m) - 1}\x01`);
    const shown = (s: string) => s.replace(/\x01(\d+)\x01/g, (_, i) => spans[Number(i)]);
    const told = (s: string) => s.replace(/\x01(\d+)\x01/g, (_, i) => spans[Number(i)].slice(1, -1));
    return shown(held.replace(/\*\*(\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\])\*\*(?:\x02([^\x02]*)\x02)?/g, (_, marker: string, wording?: string) => {
      id += 1;
      const need = plain(markerNeed(told(marker), wording === undefined ? undefined : told(wording)));
      return `[${need}]{.comment-start id="${id}" author="${who.author}" date="${who.date}"}**${marker}**[]{.comment-end id="${id}"}`;
    }));
  }).replace(/\x02[^\x02]*\x02/g, "");
}

const REFS = "::: {#refs}\n:::";

/** 3. The place of the reference list. Call it after stripComments and before boldMarkers. */
export function placeReferences(md: string): string {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => /^## References\s*$/.test(l));
  const cites = /\[@[A-Za-z]/.test(outsideCode(md, (t) => outsideSpans(t, (u) => u)).replace(/`[^`\n]*`/g, ""));
  if (at < 0) return cites ? `${md.replace(/\n+$/, "")}\n\n## References\n\n${REFS}\n` : md;
  let end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l));
  if (end < 0) end = lines.length;
  // The marker is kept; the citation keys it lists are set as code, so that the line can break between them.
  const kept = (lines.slice(at + 1, end).join("\n").match(MARKER)?.filter((m) => m.startsWith("[UNVERIFIED")) ?? [])
    .map((m) => m.replace(/(?<![`\w])[a-z][a-z0-9]*(?:_[a-z0-9]+)+(?![`\w])/g, (key) => `\`${key}\``));
  const body = ["", REFS, "", ...(kept.length ? [kept.join(" "), ""] : [])];
  return [...lines.slice(0, at + 1), ...body, ...lines.slice(end)].join("\n");
}

const NEW_PAGE = "```{=latex}\n\\clearpage\n```\n\n```{=openxml}\n<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n```";

/** 4. Each figure above its legend. The section starts a page, and so does every figure after the first. */
export function placeFigures(md: string, picture: Options["picture"]): string {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => /^## Figure legends\s*$/.test(l));
  if (at < 0) return md;
  let end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l));
  if (end < 0) end = lines.length;
  const out = [...lines.slice(0, at), NEW_PAGE, "", lines[at]];
  let seen = 0;
  for (const line of lines.slice(at + 1, end)) {
    const m = line.match(/^\*\*Figure (\d+)\. /);
    if (m) {
      const stem = line.match(/`scripts\/paper\/figures\/(fig\d+_[a-z]+)\.py`/)?.[1];
      if (!stem) throw new Error(`the legend of Figure ${m[1]} does not name the script that drew it`);
      if (!stem.startsWith(`fig${m[1]}_`)) throw new Error(`the legend of Figure ${m[1]} names the script of another figure (${stem}.py)`);
      const p = picture(stem.replace(/_/g, "-"));
      if (seen++) out.push(NEW_PAGE, "");
      out.push(`![](${p.file}){width=${p.widthMm.toFixed(1)}mm}`, "");
    }
    out.push(line);
  }
  if (!seen) throw new Error('"## Figure legends" holds no legend ("**Figure N. …")');
  return [...out, ...lines.slice(end)].join("\n");
}

/** What a cell takes on the page, roughly: the text without the signs of Markdown; a citation prints as a number. */
function shown(cell: string): string {
  return cell.replace(/\[@[^\]]*\]/g, "00").replace(/\*\*/g, "").replace(/`/g, "");
}
/**
 * Width of a piece of text in average lower-case letters. A capital takes about three quarters as much again
 * (measured: "RECORDED" at 8 pt is 49.4 pt wide, 1.72 letters to the capital), bold a little more.
 */
function measure(text: string, bold = false): number {
  let w = 0;
  for (const ch of text) w += /[A-Z]/.test(ch) ? 1.75 : /[mw]/.test(ch) ? 1.6 : 1;
  return w * (bold ? 1.1 : 1);
}
/** The longest piece of a cell that cannot be broken: a word, or the part of a name in code between two of / _ . - : = , */
function longestPiece(cell: string): number {
  let max = 0;
  const prose = cell.replace(/`[^`]*`/g, (code) => {
    for (const piece of code.slice(1, -1).split(/(?<=[/_.\-:=,])|\s+/)) max = Math.max(max, piece.length * 1.25); // a code font is wider
    return " ";
  });
  const bold = /\*\*/.test(prose);
  for (const word of shown(prose).split(/\s+/)) max = Math.max(max, measure(word, bold));
  return max;
}

/** What each column needs at the least: its longest unbreakable piece and a margin. */
export function columnNeeds(rows: string[][]): number[] {
  return Array.from({ length: rows[0].length }, (_, c) => Math.max(...rows.map((r) => longestPiece(r[c] ?? ""))) + 1.5);
}

/**
 * Relative widths of the columns of a table, as numbers of characters that add up to about `line`.
 * A column gets a share in proportion to the square root of its longest cell (so that a column of long text is
 * wide without starving the others), and never less than its longest unbreakable piece plus a margin.
 */
export function columnWidths(rows: string[][], line: number): number[] {
  const n = rows[0].length;
  const need = columnNeeds(rows);
  const root = Array.from({ length: n }, (_, c) => Math.sqrt(Math.max(1, ...rows.map((r) => shown(r[c] ?? "").length))));
  const width = new Array<number>(n).fill(0);
  const fixed = new Array<boolean>(n).fill(false);
  // Columns that need more than their share are given what they need; the rest share what is left.
  for (let pass = 0; pass < n; pass++) {
    const left = line - width.reduce((a, w, c) => a + (fixed[c] ? w : 0), 0);
    const roots = root.reduce((a, r, c) => a + (fixed[c] ? 0 : r), 0);
    let changed = false;
    for (let c = 0; c < n; c++) {
      if (fixed[c]) continue;
      width[c] = (Math.max(left, 0) * root[c]) / (roots || 1);
      if (width[c] < need[c]) { width[c] = need[c]; fixed[c] = true; changed = true; }
    }
    if (!changed) break;
  }
  return width.map((w) => Math.max(3, Math.round(w)));
}

const LANDSCAPE_BEGIN = "```{=latex}\n\\begin{landscape}\n\\renewcommand{\\tablefontsize}{\\scriptsize}\n```";
const LANDSCAPE_END = "```{=latex}\n\\end{landscape}\n```";

/** 5 and 6. Column widths for every table; landscape pages for a wide one, with the title before or after it. */
export function layTables(md: string): string {
  return outsideCode(md, (text) => {
    const lines = text.split("\n");
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith("|") || !SEPARATOR.test(lines[i + 1] ?? "")) { out.push(lines[i]); continue; }
      let end = i;
      while (end + 1 < lines.length && lines[end + 1].startsWith("|")) end++;
      const table = lines.slice(i, end + 1);
      const rows = [table[0], ...table.slice(2)].map(cells);
      const n = rows[0].length;
      const odd = rows.findIndex((r) => r.length !== n);
      if (odd >= 0) throw new Error(`a table row has ${rows[odd].length} cells where the header has ${n}: ${table[odd ? odd + 1 : 0].slice(0, 80)}`);
      const wide = columnNeeds(rows).reduce((a, b) => a + b, 0) > WIDE * lineOf(n, false);
      const widths = columnWidths(rows, lineOf(n, wide));
      const rule = cells(table[1]).map((c, k) => `${c.startsWith(":") ? ":" : ""}${"-".repeat(widths[k])}${c.endsWith(":") ? ":" : ""}`);
      const laid = [table[0], `|${rule.join("|")}|`, ...table.slice(2)];
      if (!wide) { out.push(...laid); i = end; continue; }
      // The title of a wide table goes on its landscape pages: the paragraph directly before it, or directly after.
      let before = out.length - 1;
      while (before >= 0 && out[before] === "") before--;
      let after = end + 1;
      while (after < lines.length && lines[after] === "") after++;
      if (before >= 0 && TABLE_TITLE.test(out[before]) && (before === 0 || out[before - 1] === "")) {
        const title = out.splice(before);
        out.push(LANDSCAPE_BEGIN, "", ...title, ...laid, "", LANDSCAPE_END);
        i = end;
      } else if (after < lines.length && TABLE_TITLE.test(lines[after])) {
        out.push(LANDSCAPE_BEGIN, "", ...laid, "", lines[after], "", LANDSCAPE_END);
        i = after;
      } else {
        out.push(LANDSCAPE_BEGIN, "", ...laid, "", LANDSCAPE_END);
        i = end;
      }
    }
    return out.join("\n");
  });
}

/** The text that pandoc is given. */
export function forRendering(md: string, opts: Options): string {
  const laid = layTables(placeFigures(boldMarkers(placeReferences(stripComments(opts.comments ? holdSuggestions(md) : md))), opts.picture));
  const text = opts.comments ? commentMarkers(laid, opts.comments) : laid;
  const left = outsideCode(text, (t) => outsideSpans(t, (u) => u)).match(/<!--|-->/);
  if (left) throw new Error("an HTML comment is left in the text to render");
  return text.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "");
}

/** Width in pixels of a PNG file, and its resolution in dots per inch if the file states one. */
export function pngSize(bytes: Uint8Array): { width: number; height: number; dpi: number | null } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) throw new Error("not a PNG file");
  const u32 = (o: number) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  let dpi: number | null = null;
  for (let o = 8; o + 8 <= bytes.length; ) {
    const len = u32(o), type = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
    if (type === "pHYs" && bytes[o + 16] === 1) dpi = Math.round(u32(o + 8) * 0.0254);
    if (type === "IDAT") break;
    o += 12 + len;
  }
  return { width: u32(16), height: u32(20), dpi };
}

// ── The functions that read files ───────────────────────────────────────────────────────────────────────────

/** The figure scripts save their PNG files at this resolution (scripts/paper/figures/common.py; dot -Gdpi). */
const FIGURE_DPI = 600;
export const FIGURES = "docs/paper/figures";
export const RECORD = "docs/paper/rendered.json";
export const BIB = "docs/paper/references.bib";
/** What is rendered, and from which text. */
export const MARKDOWN_OF: Record<string, string> = {
  "docs/paper/manuscript.docx": "docs/paper/manuscript.md",
  "docs/paper/manuscript.pdf": "docs/paper/manuscript.md",
  "docs/paper/Supplement.pdf": "docs/paper/supplement.md",
};
/** The code of the rendering: a change to any of it makes every rendered file stale. */
export const RENDER_CODE = ["scripts/paper/build-manuscript.sh", "scripts/paper/render-lib.ts", "scripts/paper/render-prep.ts", "scripts/paper/render-filter.lua", "scripts/paper/render-header.tex"];

const sha = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** The picture of a figure: its path as pandoc resolves it from docs/paper, and the width it was drawn at. */
export function picture(stem: string): Picture {
  const file = path.join(FIGURES, `${stem}.png`);
  if (!fs.existsSync(file)) throw new Error(`${file} is missing: run scripts/paper/figures/make-all.sh`);
  const size = pngSize(fs.readFileSync(file));
  if (size.dpi !== null && size.dpi !== FIGURE_DPI) throw new Error(`${file} states ${size.dpi} dots per inch, not ${FIGURE_DPI}`);
  return { file: `figures/${stem}.png`, widthMm: (size.width / FIGURE_DPI) * 25.4 };
}

/** The files a rendered document is made from: its Markdown, the reference list, and the pictures its legends name. */
export function sourcesOf(markdown: string): string[] {
  const md = fs.readFileSync(markdown, "utf8");
  const stems = [...md.matchAll(/^\*\*Figure \d+\. .*?`scripts\/paper\/figures\/(fig\d+_[a-z]+)\.py`/gm)].map((m) => m[1].replace(/_/g, "-"));
  return [markdown, BIB, ...stems.map((s) => path.join(FIGURES, `${s}.png`))];
}

type Hashed = { file: string; sha256: string };
export type RenderRecord = { note: string; tools: string; style: Hashed; code: Hashed[]; rendered: (Hashed & { bytes: number; from: Hashed[] })[] };

/** What the rendered files were made from, for docs/paper/rendered.json. */
export function renderRecord(style: string, tools: string, files: string[]): RenderRecord {
  return {
    note: "Written by scripts/paper/build-manuscript.sh: what each rendered file was made from. scripts/paper/manuscript-check.ts and scripts/paper/zenodo-version.ts read it to say whether a rendered file is stale.",
    tools,
    style: { file: path.basename(style), sha256: sha(style) },
    code: RENDER_CODE.map((file) => ({ file, sha256: sha(file) })),
    rendered: files.map((file) => {
      const markdown = MARKDOWN_OF[file];
      if (!markdown) throw new Error(`${file}: not one of ${Object.keys(MARKDOWN_OF).join(", ")}`);
      return { file, sha256: sha(file), bytes: fs.statSync(file).size, from: sourcesOf(markdown).map((f) => ({ file: f, sha256: sha(f) })) };
    }),
  };
}

/** Whether each rendered file is still what its sources give: one line per file, and the names of the stale ones. */
export function renderedState(record = RECORD, expected = Object.keys(MARKDOWN_OF)): { lines: string[]; stale: string[] } {
  if (!fs.existsSync(record)) return { lines: [`${record} is missing: nothing was rendered yet (scripts/paper/build-manuscript.sh)`], stale: expected };
  const rec = JSON.parse(fs.readFileSync(record, "utf8")) as RenderRecord;
  const changed = (s: Hashed) => !fs.existsSync(s.file) || sha(s.file) !== s.sha256;
  const lines: string[] = [], stale: string[] = [];
  for (const r of rec.rendered) {
    const why: string[] = [];
    if (!fs.existsSync(r.file)) why.push("the file is missing");
    else if (sha(r.file) !== r.sha256) why.push("the file is not the one that was recorded");
    for (const s of [...r.from, ...rec.code]) if (changed(s)) why.push(`${s.file} changed`);
    if (why.length) stale.push(r.file);
    lines.push(`${r.file}: ${why.length ? `STALE (${why.join("; ")}); render again with scripts/paper/build-manuscript.sh` : "in step with its sources"}`);
  }
  for (const f of expected) if (!rec.rendered.some((r) => r.file === f)) { stale.push(f); lines.push(`${f}: not in ${record}`); }
  return { lines, stale };
}

/**
 * Traces of the machine in a rendered file: which of the needles (a home folder, a user's name …) occur in its
 * bytes, in a member of it if it is a zip archive (a Word file), or in a deflated stream of it (a PDF file).
 * Returns the names of the needles found, never their values. A needle shorter than four characters is not
 * looked for: it would be found by chance.
 */
export function localTraces(bytes: Buffer, needles: Record<string, string>): string[] {
  const wanted = Object.entries(needles).filter(([, v]) => v.length >= 4);
  const found = new Set<string>();
  const look = (b: Buffer, where: string) => { for (const [name, v] of wanted) if (b.includes(v)) found.add(`${name} (${where})`); };
  look(bytes, "as written");
  if (bytes.subarray(0, 2).toString("latin1") === "PK") {
    // Zip: every local file header (PK\x03\x04) with its name and its data, stored or deflated.
    for (let at = bytes.indexOf("PK\u0003\u0004", 0, "latin1"); at >= 0; at = bytes.indexOf("PK\u0003\u0004", at + 4, "latin1")) {
      const method = bytes.readUInt16LE(at + 8), size = bytes.readUInt32LE(at + 18), nameLen = bytes.readUInt16LE(at + 26), extraLen = bytes.readUInt16LE(at + 28);
      const name = bytes.subarray(at + 30, at + 30 + nameLen).toString("utf8"), start = at + 30 + nameLen + extraLen;
      const data = bytes.subarray(start, size ? start + size : undefined);
      try { look(method === 8 ? zlib.inflateRawSync(data) : data.subarray(0, size), `in ${name}`); } catch { /* not a member that can be read: its bytes were looked at as written */ }
    }
  } else {
    // PDF: every stream that inflates.
    for (let at = bytes.indexOf("stream"); at >= 0; at = bytes.indexOf("stream", at + 6)) {
      if (bytes.subarray(at - 3, at).toString("latin1") === "end") continue;
      const start = at + 6 + (bytes[at + 6] === 0x0d ? 2 : 1), end = bytes.indexOf("endstream", start);
      if (end < 0) break;
      try { look(zlib.inflateSync(bytes.subarray(start, end)), "in a compressed stream"); } catch { /* not deflated */ }
    }
  }
  return [...found];
}
