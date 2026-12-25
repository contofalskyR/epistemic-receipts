/**
 * submission-lib.ts — what the submission folder (docs/paper/submission/) is held to.
 *
 * Two things, both read from committed files; no network, no database:
 *   1. the files of the folder that are copies of files made elsewhere (the rendered manuscript and the
 *      figure files), and the list of them that the folder's README carries between two markers;
 *   2. the final consistency pass that the writing handoff asks for (Phase 5, item 3): each item with what
 *      was found and whether it holds, is open until the author's own work is done, or fails.
 * Used by submission-package.ts, submission-check.ts and tests/unit/paper-submission.test.ts.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { blocks, checkManuscript, readFigures, visible, type Report } from "./manuscript-lib";

// ── 1. The copies ───────────────────────────────────────────────────────────────────────────────────────────

export const FOLDER = "docs/paper/submission";
export const FIGURE_STEMS = ["fig1-structure", "fig2-examples", "fig3-axis", "fig4-coverage"];
/** [the file it is a copy of, its name in the folder, what it is for]. */
export const COPIES: { from: string; as: string; what: string }[] = [
  { from: "docs/paper/manuscript.pdf", as: "manuscript.pdf", what: "the manuscript with its figures; the journal takes a single PDF in the first round" },
  { from: "docs/paper/manuscript.docx", as: "manuscript.docx", what: "the manuscript as a Word file, which a revision needs" },
  ...FIGURE_STEMS.flatMap((stem, i) => [
    { from: `docs/paper/figures/${stem}.svg`, as: `figures/${stem}.svg`, what: `Figure ${i + 1}, vector` },
    { from: `docs/paper/figures/${stem}.png`, as: `figures/${stem}.png`, what: `Figure ${i + 1}, 600 dpi` },
  ]),
];
const BEGIN = "<!-- BEGIN FILES by scripts/paper/submission-package.ts: do not edit between the markers -->";
const END = "<!-- END FILES -->";

const sha256 = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** The list of the copies as the README prints it: one row per file, from the files they are copies of. */
export function copiesList(root = "."): string {
  const rows = COPIES.map((c) => {
    const src = path.join(root, c.from);
    return `| \`${c.as}\` | \`${c.from}\` | ${fs.statSync(src).size.toLocaleString("en-US")} | \`${sha256(src).slice(0, 16)}\` | ${c.what} |`;
  });
  return ["| File in this folder | A copy of | Bytes | sha256 (first 16) | What it is |", "|---|---|---:|---|---|", ...rows].join("\n");
}

/** README text with the list between the markers written again. */
export function withCopiesList(readme: string, list: string): string {
  const a = readme.indexOf(BEGIN), b = readme.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${FOLDER}/README.md has no place for the list of files (${BEGIN} … ${END})`);
  return `${readme.slice(0, a + BEGIN.length)}\n\n${list}\n\n${readme.slice(b)}`;
}

/** What is wrong with the copies, in words; empty when every copy is its source byte for byte and the list is current. */
export function copiesProblems(root = "."): string[] {
  const out: string[] = [];
  for (const c of COPIES) {
    const src = path.join(root, c.from), dst = path.join(root, FOLDER, c.as);
    if (!fs.existsSync(src)) { out.push(`${c.from} does not exist`); continue; }
    if (!fs.existsSync(dst)) { out.push(`${FOLDER}/${c.as} does not exist`); continue; }
    if (!fs.readFileSync(src).equals(fs.readFileSync(dst))) out.push(`${FOLDER}/${c.as} is not ${c.from} as it stands`);
  }
  const figures = path.join(root, FOLDER, "figures");
  if (fs.existsSync(figures)) {
    const known = new Set(COPIES.map((c) => c.as));
    for (const f of fs.readdirSync(figures)) if (!known.has(`figures/${f}`)) out.push(`${FOLDER}/figures/${f} is not a file of the package`);
  }
  const readme = path.join(root, FOLDER, "README.md");
  if (!fs.existsSync(readme)) out.push(`${FOLDER}/README.md does not exist`);
  else if (!out.length && withCopiesList(fs.readFileSync(readme, "utf8"), copiesList(root)) !== fs.readFileSync(readme, "utf8")) out.push(`the list of files in ${FOLDER}/README.md is not current`);
  return out.map((p) => `${p}: run npx tsx scripts/paper/submission-package.ts`);
}

/** Copy every file and write the list. Returns the names written. */
export function writeCopies(root = "."): string[] {
  const written: string[] = [];
  for (const c of COPIES) {
    const src = path.join(root, c.from), dst = path.join(root, FOLDER, c.as);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (fs.existsSync(dst) && fs.readFileSync(src).equals(fs.readFileSync(dst))) continue;
    fs.copyFileSync(src, dst);
    written.push(c.as);
  }
  const readme = path.join(root, FOLDER, "README.md");
  const now = fs.readFileSync(readme, "utf8"), next = withCopiesList(now, copiesList(root));
  if (next !== now) { fs.writeFileSync(readme, next); written.push("README.md (the list of files)"); }
  return written;
}

// ── 2. The consistency pass ─────────────────────────────────────────────────────────────────────────────────

/** holds: true now. open: has to hold at submission and waits for the author. fails: wrong now. */
export type Item = { id: string; what: string; found: string; state: "holds" | "open" | "fails" };

/** Words and phrases that no sentence of the paper may hold (handoff §1.2, §1.5, §1.7, Phase 5; decisions.md 1c). */
export const PHRASES: [string, RegExp][] = [
  ["hand-curated", /\bhand-curated\b/gi], ["human-curated", /\bhuman-curated\b/gi],
  ["1.82M / 1.82 million", /\b1\.82 ?(?:M\b|million)/gi], ["241,501", /\b241,?501\b/g],
  ["settling curve", /\bsettling[- ]curves?\b/gi], ["novel", /\bnovel\b/gi], ["robust", /\brobust(?:ly|ness)?\b/gi],
  ["straightforward", /\bstraightforward(?:ly)?\b/gi], ["genuinely", /\bgenuine(?:ly)?\b/gi], ["honestly", /\bhonest(?:ly)?\b/gi],
  ["AI-ready", /\bAI-ready\b/gi], ["independent", /\bindependen\w*/gi], ["ER-Community", /\bER-Community\b/gi],
  ["a source of its own without \"dated\"", /(?<!\bdated )\bsource of its own\b/gi],
  ["first person plural", /\b(?:[Ww]e|[Oo]ur|[Oo]urs|us)\b/g],
];
/** "first" as a claim of priority, which only the author may write. As an ordinal ("the first row") it stays. */
export const PRIORITY = /\b(?:the|a|is|are|as|be) first (?:(?:open|public|cross-domain|large|such|of its kind)\b[ ,]*)*(?:dataset|corpus|resource|collection|database|benchmark|to\b|of its kind)/i;
/** The words the journal bars from a title as advertising, and what the handoff keeps out of it. */
const TITLE_WORDS: [string, RegExp][] = [
  ["novel", /\bnovel\b/i], ["first", /\bfirst\b/i], ["AI-ready", /\bAI-ready\b/i], ["open", /\bopen\b/i],
  ["the dataset's name", /\bEpistemic Receipts\b/i], ["settling curves", /\bsettling[- ]curves?\b/i],
];
/** The journal's order of sections, as far as the manuscript file holds them (journal-requirements.md). */
export const SECTION_ORDER = ["Abstract", "Background & Summary", "Methods", "Data Records", "Data Overview", "Technical Validation",
  "Usage Notes", "Data Availability", "Code Availability", "References", "Funding", "AI Declaration", "Figure legends"];
const FORM_ONLY = /^(?:Author contributions?|Competing interests?|Acknowledge?ments?)$/i;

/** Occurrences of each phrase in the running text (text and list blocks, code spans out) and in the tables. */
export function phraseCounts(md: string): { phrase: string; prose: number; tables: number; lines: number[] }[] {
  const bs = blocks(md).filter((b) => b.kind === "text" || b.kind === "list" || b.kind === "table");
  return PHRASES.map(([phrase, re]) => {
    let prose = 0, tables = 0;
    const lines: number[] = [];
    for (const b of bs) {
      const n = (visible(b.text).replace(/`[^`]*`/g, " ").match(re) ?? []).length;
      if (!n) continue;
      if (b.kind === "table") tables += n; else prose += n;
      lines.push(b.line);
    }
    return { phrase, prose, tables, lines };
  });
}

/** The text of a section (the blocks under its level-2 heading) as a reader sees it. */
function sectionText(md: string, name: string): string {
  const out: string[] = [];
  let inside = false;
  for (const b of blocks(md)) {
    if (b.kind === "heading") { const m = b.text.match(/^(#{1,6}) (.*)$/)!; if (m[1].length <= 2) inside = visible(m[2]).trim() === name; continue; }
    if (inside && b.kind !== "comment" && b.kind !== "code") out.push(b.text);
  }
  return out.join("\n\n");
}

/** Keys of the entries of a BibTeX file. */
export const bibKeys = (bib: string) => [...bib.matchAll(/^@\w+\{\s*([^,\s]+)\s*,/gm)].map((m) => m[1]);

export type PassInput = { manuscript: string; supplement: string; figures: string; bib: string; referencesCheck: string };

export function consistencyPass(input: PassInput): Item[] {
  const figures = readFigures(input.figures);
  const m = checkManuscript(input.manuscript, figures), s = checkManuscript(input.supplement, figures);
  const items: Item[] = [];
  const add = (id: string, what: string, found: string, ok: boolean, open = false) => items.push({ id, what, found, state: ok ? "holds" : open ? "open" : "fails" });
  const kinds = (r: Report, ...k: string[]) => r.errors.filter((e) => k.includes(e.kind));
  const lines = (r: Report, ...k: string[]) => kinds(r, ...k).map((e) => e.line).join(", ");

  // Numbers
  const mNum = kinds(m, "number", "unknown-figure"), sNum = kinds(s, "number", "unknown-figure");
  add("numbers", "every number of the manuscript and of the supplement stands in a row of figures-for-paper.md that its sentence cites",
    `manuscript: ${mNum.length} not in a cited row${mNum.length ? ` (lines ${lines(m, "number", "unknown-figure")})` : ""}, ${m.figuresCited.length} rows cited · supplement: ${sNum.length}${sNum.length ? ` (lines ${lines(s, "number", "unknown-figure")})` : ""}, ${s.figuresCited.length} rows cited`,
    !mNum.length && !sNum.length);

  // The commit of the export code stands in a code span, which the number check does not read.
  const exportRow = figures.get("MTH-33") ?? "";
  const namedCommits = [...input.manuscript.matchAll(/commit `([0-9a-f]{7,40})`/g)].map((x) => x[1]);
  add("export-commit", "the commit that the manuscript names as the code of the export is the one the manifest of the release records (MTH-33)",
    `named: ${namedCommits.length ? namedCommits.join(", ") : "none"} · MTH-33: ${exportRow.split(" | ")[2] ?? "no such row"}`,
    namedCommits.length > 0 && namedCommits.every((c) => exportRow.includes(c.slice(0, 7))));

  // Title
  const title = m.title?.text ?? "";
  const titleWords = TITLE_WORDS.filter(([, re]) => re.test(title)).map(([w]) => w);
  add("title", "title: at most 110 characters, no colon, no parenthesis, none of the words the journal bars (novel, first, AI-ready, open), not the dataset's name, not \"settling curves\"",
    `"${title}" · ${title.length} characters · ${/[:()]/.test(title) ? "has a colon or a parenthesis" : "no colon, no parenthesis"} · ${titleWords.length ? `has: ${titleWords.join(", ")}` : "none of those words"}`,
    !!title && title.length <= 110 && !/[:()]/.test(title) && !titleWords.length);

  // Abstract
  const abstract = sectionText(input.manuscript, "Abstract");
  const abstractWords = m.sections.find((x) => x.name === "Abstract")?.words ?? 0;
  const abstractUrl = /https?:\/\/|\bdoi\.org\b|\bwww\./i.test(visible(abstract));
  const abstractMarkers = m.markers.filter((x) => x.section === "Abstract").length;
  add("abstract", "abstract: at most 170 words, no address of a download, no marker left in it",
    `${abstractWords} words · ${abstractUrl ? "has an address" : "no address"} · ${abstractMarkers} markers`,
    abstractWords > 0 && abstractWords <= 170 && !abstractUrl && !abstractMarkers);

  // Methods
  const methods = m.sections.find((x) => x.name === "Methods")?.words ?? 0;
  add("methods", "Methods under 3,000 words (owner, 2026-12-24)", `${methods.toLocaleString("en-US")} words`, methods > 0 && methods < 3000);

  // Phrases
  for (const [doc, md] of [["manuscript", input.manuscript], ["supplement", input.supplement]] as const) {
    const counts = phraseCounts(md);
    const inProse = counts.filter((c) => c.prose), inTables = counts.filter((c) => c.tables);
    add(`phrases-${doc}`, `${doc}: none of the words and phrases the handoff keeps out of the paper (${PHRASES.map(([p]) => p).join("; ")})`,
      `${counts.map((c) => `${c.phrase} ${c.prose}`).join(" · ")}${inProse.length ? ` — at lines ${inProse.flatMap((c) => c.lines).join(", ")}` : ""}${inTables.length ? ` — in tables, as data: ${inTables.map((c) => `${c.phrase} ${c.tables} (line ${c.lines.join(", ")})`).join("; ")}` : ""}`,
      !inProse.length);
  }

  // "first"
  const priority = [...blocks(input.manuscript), ...blocks(input.supplement)].filter((b) => b.kind !== "comment" && b.kind !== "code" && PRIORITY.test(visible(b.text)));
  add("first", "\"first\" never as a claim of priority; as an ordinal it stays (the author decides any such sentence)",
    `manuscript ${m.firsts.length} occurrences, supplement ${s.firsts.length}; in a phrase of priority (first dataset, first corpus, first to …): ${priority.length}${priority.length ? ` (lines ${priority.map((b) => b.line).join(", ")})` : ""}. manuscript-check.ts prints every occurrence for a reader's eye`,
    !priority.length);

  // The other rules of the checker
  const other = ["marker", "banned-word", "first-person-plural", "t2-without-t1", "title", "abstract"];
  add("rules", "every block carries a status marker; T2 is never named without T1 in a block; no other error of manuscript-check.ts",
    `manuscript: ${kinds(m, ...other).length} errors · supplement: ${kinds(s, ...other).length} errors`, !kinds(m, ...other).length && !kinds(s, ...other).length);

  // Sections
  const h2 = m.sections.map((x) => x.name);
  const formOnly = h2.filter((n) => FORM_ONLY.test(n));
  add("sections", "sections in the journal's order; Author contributions, Competing interests and Acknowledgements are not in the file (they are entered on the submission form)",
    `${h2.join(" · ")}${formOnly.length ? ` — in the file and not allowed there: ${formOnly.join(", ")}` : ""}`,
    JSON.stringify(h2) === JSON.stringify(SECTION_ORDER) && !formOnly.length);

  // Figures and tables
  // A legend is one line of the section "Figure legends"; its words are counted as the test of the legends counts
  // them (tests/unit/paper-manuscript.test.ts): comments out, a marker counted as the words it holds.
  const legends = [...input.manuscript.slice(Math.max(0, input.manuscript.indexOf("\n## Figure legends"))).matchAll(/^\*\*Figure (\d+)\. [^\n]*$/gm)];
  const legendWords = legends.map((x) => (x[0].replace(/<!--[\s\S]*?-->/g, " ").match(/[A-Za-z0-9][A-Za-z0-9'’.,:/_-]*/g) ?? []).length);
  const tables = new Set([...input.manuscript.matchAll(/^\*\*Table (\d+)\.\*\*/gm)].map((x) => x[1]));
  add("figures", "at most 8 figures and 10 tables; each legend at most 350 words",
    `${legends.length} figures (legends of ${legendWords.join(", ")} words) · ${tables.size} tables`,
    legends.length > 0 && legends.length <= 8 && tables.size <= 10 && legendWords.every((w) => w <= 350));

  // Citations
  const keys = bibKeys(input.bib), cited = m.citationKeys;
  const missing = cited.filter((k) => !keys.includes(k)), unused = keys.filter((k) => !cited.includes(k));
  add("citations", "every citation key of the manuscript has an entry in references.bib, and every entry is cited",
    `${cited.length} keys cited · ${keys.length} entries · without an entry: ${missing.length ? missing.join(", ") : "none"} · not cited: ${unused.length ? unused.join(", ") : "none"}`,
    !missing.length && !unused.length);
  const check = input.referencesCheck.trim().split("\n").slice(1).map((l) => ({ key: l.split(",")[0], verified: /,yes\s*$/.test(l) }));
  const notChecked = keys.filter((k) => !check.some((c) => c.key === k));
  const unverified = check.filter((c) => !c.verified).map((c) => c.key);
  add("references", "every reference was fetched and confirmed (references-check.csv); none is marked [UNVERIFIED]",
    `${check.filter((c) => c.verified).length} of ${check.length} confirmed · not confirmed: ${unverified.length ? unverified.join(", ") : "none"}${notChecked.length ? ` · not in the check: ${notChecked.join(", ")}` : ""}`,
    !unverified.length && !notChecked.length, !notChecked.length);

  // What waits for the author
  const count = (r: Report, kind: string) => r.markers.filter((x) => x.kind === kind).length;
  add("draft", "every DRAFT marker replaced by the author's OK", `manuscript: ${m.blocks.draft} DRAFT, ${m.blocks.ok} OK, ${m.blocks.stub} STUB (the note under References, which the renderer replaces with the list) · supplement: ${s.blocks.draft} DRAFT, ${s.blocks.ok} OK`, !m.blocks.draft && !s.blocks.draft, true);
  add("robert-writes", "no [ROBERT WRITES] marker left", `manuscript ${count(m, "ROBERT WRITES")} (lines ${m.markers.filter((x) => x.kind === "ROBERT WRITES").map((x) => x.line).join(", ") || "none"}) · supplement ${count(s, "ROBERT WRITES")}`, !count(m, "ROBERT WRITES") && !count(s, "ROBERT WRITES"), true);
  add("pending", "no [PENDING] marker left (the version DOI, the annotation results, the choice of examples for Figure 2, the tag)", `manuscript ${count(m, "PENDING")} (lines ${m.markers.filter((x) => x.kind === "PENDING").map((x) => x.line).join(", ") || "none"}) · supplement ${count(s, "PENDING")}`, !count(m, "PENDING") && !count(s, "PENDING"), true);
  return items;
}

/** The pass as a Markdown table. */
export function renderPass(items: Item[]): string {
  const cell = (t: string) => t.replace(/\|/g, "\\|");
  return ["| Item | What has to hold | Found | State |", "|---|---|---|---|", ...items.map((i) => `| ${i.id} | ${cell(i.what)} | ${cell(i.found)} | **${i.state}** |`)].join("\n");
}
