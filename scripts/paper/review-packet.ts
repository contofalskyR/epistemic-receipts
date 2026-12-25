/**
 * review-packet.ts — the parts of the owner's review packet that are not a call of pandoc or of the PDF engine.
 * scripts/paper/review-packet.sh runs them in order and says what the packet is.
 *
 *   npx tsx scripts/paper/review-packet.ts annotation <out.xlsx>
 *       annotation.xlsx from docs/paper/annotation/sample.csv and guidelines.md (review-lib.ts, annotationSheets).
 *       The workbook is read back and every cell compared with sample.csv before the command ends.
 *   npx tsx scripts/paper/review-packet.ts comments <docx> <the text pandoc was given>
 *       Stop unless the review copy carries one Word comment for each marker and shows no comment of the source.
 *   npx tsx scripts/paper/review-packet.ts figure2 <out.md>        the page of candidates, with how to answer
 *   npx tsx scripts/paper/review-packet.ts references <out.md>     the references the check could not confirm
 *   npx tsx scripts/paper/review-packet.ts latex <dir> [--rewrite-prose]
 *       The LaTeX folder: numbers.tex, references.bib (as BibTeX reads it) and README.txt are written each time.
 *       manuscript.tex and conversion.json are written only if the folder has no manuscript.tex, or with
 *       --rewrite-prose. Once the owner has the file its prose is his (docs/paper/decisions.md §1g): the flag is
 *       not to be used after the review packet of Build 6b, and without it this command only checks that every
 *       key the file uses is one that numbers.tex defines. Needs pandoc.
 *   npx tsx scripts/paper/review-packet.ts zip <latex dir> <out.zip> [--class <dir>]
 *       The folder as a zip for Overleaf, with the figures the text includes (from docs/paper/figures). With
 *       --class, sn-jnl.cls and the .bst files of that folder go in too.
 *   npx tsx scripts/paper/review-packet.ts record <out.json> <file>...   name, size and checksum of each file
 *
 * No network, no database.
 */
import { execFileSync } from "child_process";
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { readCsv } from "./annotation-lib";
import { authorOf, backMatter, bibForLatex, captionTables, crossReferences, definitionsOf, figureGroups, figuresForLatex, keysUsed, latexDocument, markNumbers, numbersTex, placeMacros, referencesForLatex, splitFront, tidyLatex, todoMarkers, summaryOfUses, type Tie } from "./latex-lib";
import { parseBib } from "./references-lib";
import { BIB, boldMarkers, holdSuggestions, layTables, picture, stripComments } from "./render-lib";
import { ITEM_COLUMNS, annotationSheets, figure2ForReview, referencesToCheck, type CheckRow } from "./review-lib";
import { recordsOf, unzip, writeWorkbook, zip, type ZipEntry } from "./xlsx-lib";

const P = "docs/paper";
/** Choices made by hand for the ties of numbers to rows (latex-lib.ts, Tie). */
const TIES = P + "/latex/ties.json";
const read = (f: string) => fs.readFileSync(f, "utf8");
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

function annotation(out: string) {
  const sample = readCsv(P + "/annotation/sample.csv", [...ITEM_COLUMNS]);
  const book = writeWorkbook(annotationSheets(sample, read(P + "/annotation/guidelines.md")));
  const back = recordsOf(book, [...ITEM_COLUMNS]);
  if (!back || back.sheet !== "Items" || back.records.length !== sample.length) throw new Error("annotation.xlsx does not read back as the " + String(sample.length) + " items");
  sample.forEach((r, i) => { for (const c of ITEM_COLUMNS) if ((back.records[i][c] ?? "") !== (r[c] ?? "")) throw new Error("annotation.xlsx, item " + r.item + ", column " + c + ": the cell read back is not the cell of sample.csv"); });
  fs.writeFileSync(out, book);
  const links = sample.reduce((n, r) => n + [1, 2, 3, 4, 5, 6].filter((k) => /^https?:\/\//.test(r["source_" + String(k)] ?? "")).length, 0);
  console.log(out + ": " + String(sample.length) + " items in their nested order, " + String(links) + " source links, two columns with a drop-down list; read back cell for cell");
}

/** The review copy carries one Word comment for each marker of the text it was made from, and shows no comment of the source. */
function comments(docx: string, prepared: string) {
  const parts = unzip(fs.readFileSync(docx)), xml = (name: string) => parts.get(name)?.toString("utf8") ?? "";
  const text = read(prepared), asked = count(/\{\.comment-start /g, text), inFile = count(/<w:comment /g, xml("word/comments.xml"));
  if (!asked || inFile !== asked) throw new Error(docx + " has " + String(inFile) + " Word comments for the " + String(asked) + " markers of the text");
  if (/DRAFT: agent|OK: RC|&lt;!--/.test(xml("word/document.xml"))) throw new Error(docx + " shows a DRAFT or OK marker, or a comment of the source");
  const kinds = ["ROBERT WRITES", "PENDING", "UNVERIFIED"].map((k) => String(count(new RegExp("\\{\\.comment-start [^}]*\\}\\*\\*\\[" + k, "g"), text)) + " at [" + k + "]");
  console.log(docx + ": " + String(inFile) + " Word comments (" + kinds.join(", ") + "); no DRAFT marker and no comment of the source in the text");
}

function pandoc(markdown: string): string {
  return execFileSync("pandoc", ["--from", "markdown+autolink_bare_uris", "--to", "latex", "--natbib", "--shift-heading-level-by=-1", "--wrap=none", "--syntax-highlighting=idiomatic", "--lua-filter", "scripts/paper/render-filter.lua"], { input: markdown, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const README = [
  "The manuscript as LaTeX for the Springer Nature class (sn-jnl, option sn-nature).",
  "",
  "manuscript.tex   the text. Its prose is the author's from the day of the review packet on.",
  "numbers.tex      every number of the text: the text says \\fignum{key}, this file says what the key prints.",
  "                 Written by a script from the table of figures. Do not edit it by hand.",
  "references.bib   the reference list.",
  "figures/         the four figures, as drawn by their scripts (PNG, 600 dots per inch).",
  "",
  "The class is not in this folder unless the list of files below names it: sn-jnl.cls and the .bst files",
  "(sn-nature.bst among them) come with the Springer Nature LaTeX template. Two ways to get them beside these files:",
  "  1. On Overleaf: open the template \"Springer Nature LaTeX Template\" as a new project, upload the files of this",
  "     folder into it (figures as a folder), and set manuscript.tex as the main document (Menu, Main document).",
  "  2. Download the template from Springer Nature, and copy sn-jnl.cls and its .bst files into this folder.",
  "Compile with pdfLaTeX.",
  "",
  "What a script writes again, and what it never touches: numbers.tex, references.bib and the figure files are",
  "written again whenever a figure of the release or a reference changes; manuscript.tex is not.",
  "A figure is printed no higher than \\erfigheight (set in the first lines of manuscript.tex), so that it and its",
  "legend stand on one page; lower it if a legend runs off the page under the journal's class.",
  "The kinds of entry in references.bib are article, inproceedings, unpublished, dataset, report and online. A",
  "style that does not know one of the last three prints the entry as it prints the kind misc, and BibTeX says so",
  "in a warning: read those entries in the compiled list.",
  "",
  "Notes in the margin: [ROBERT WRITES] yellow, [PENDING] blue, [UNVERIFIED] orange. Delete a \\todo when it is done.",
  "A line \"% DRAFT: agent\" above a paragraph says that the paragraph was drafted by the assistant.",
  "Dates written in words and years standing alone are plain text; every other number is a \\fignum, the version",
  "numbers of the dataset and the dates written as 2026-12-25 among them.",
  "",
].join("\n");

const STATUS_LINE = /^<!--\s*(DRAFT: agent|OK: RC)\s*-->[ \t]*(?:<!--\s*fig:[^>]*-->[ \t]*)*$/gm;
const count = (re: RegExp, s: string) => (s.match(re) ?? []).length;
const TODO = /\\todo(?:\[[^\]]*\])?\{/g, MACRO = /\\fignum\{/g;

/** manuscript.md as the text of manuscript.tex, with what the conversion did. */
function convert(md: string, groups: ReturnType<typeof figureGroups>, made: string, ties: readonly Tie[]) {
  // The note under "References" gives way to BibTeX's list before the numbers are tied: its own numbers go with it.
  const refs = referencesForLatex(md, "references");
  const marked = markNumbers(refs.text, groups, ties);
  // The DRAFT markers stay in the file as LaTeX comments; every other comment goes (the numbers carry their rows themselves).
  let status = 0;
  const kept = marked.text.replace(STATUS_LINE, (_, s: string) => { status += 1; return "\x60\x60\x60{=latex}\n% " + s + "\n\x60\x60\x60\n"; });
  const statusInSource = count(/<!--\s*(?:DRAFT: agent|OK: RC)\s*-->/g, md);
  if (status !== statusInSource) throw new Error(String(statusInSource) + " DRAFT or OK markers in the manuscript, and " + String(status) + " stand on a line of their own, where this script keeps them");
  const figs = figuresForLatex(boldMarkers(stripComments(holdSuggestions(kept))), picture);
  const todo = todoMarkers(layTables(figs.text));
  const front = splitFront(placeMacros(todo.text, marked.uses));
  const author = authorOf(front.authorLines.filter((l) => !/^\x60\x60\x60|^% /.test(l)));
  const inline = (s: string) => pandoc(s).trim();
  const raw = tidyLatex(pandoc(front.body));
  const pieces = { title: inline(front.title), correspondence: inline(author.rest), abstract: inline(front.abstract.replace(/^\x60\x60\x60\{=latex\}\n% [^\n]*\n\x60\x60\x60\n*/gm, "")), body: raw };
  // The numbers and the notes are counted on what pandoc wrote, before the tables get their second head.
  const macros = Object.values(pieces).reduce((n, s) => n + count(MACRO, s), 0), notes = Object.values(pieces).reduce((n, s) => n + count(TODO, s), 0);
  if (macros !== marked.uses.length) throw new Error("manuscript.tex would carry " + String(macros) + " number macros for " + String(marked.uses.length) + " numbers of the manuscript (" + Object.entries(pieces).map(([k, s]) => k + " " + String(count(MACRO, s))).join(", ") + ")");
  const markers = count(/\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\]/g, stripComments(md).replace(/\x60[^\x60\n]*\x60/g, " "));
  if (notes !== markers || notes !== refs.notes + figs.notes + todo.notes) throw new Error(String(markers) + " markers in the manuscript, " + String(notes) + " notes in the LaTeX (" + String(todo.notes) + " in the text and the tables, " + String(figs.notes) + " in legends, " + String(refs.notes) + " in the reference list)");
  const tabled = captionTables(pieces.body);
  const figures = [...pieces.body.matchAll(/\\includegraphics\[[^\]]*\]\{(figures\/[^}]+)\}/g)].map((m) => m[1]);
  const body = backMatter(crossReferences(tabled.text, tabled.tables, figures.length));
  const tex = latexDocument({ ...pieces, body, author, made });
  if (/[\x01-\x08]/.test(tex) || /<!--|-->/.test(tex)) throw new Error("manuscript.tex would carry a mark of the conversion or an HTML comment");
  if (count(/^% (?:DRAFT: agent|OK: RC)$/gm, tex) !== status - count(/^\x60\x60\x60\{=latex\}\n% /gm, front.abstract) - front.authorLines.filter((l) => /^% /.test(l)).length) console.log("note: not every DRAFT marker of the manuscript stands in manuscript.tex as a comment; look at both");
  return { tex, marked, notes, tables: tabled.tables, figures, status };
}

function latex(dir: string, rewrite: boolean) {
  const md = read(P + "/manuscript.md"), figuresMd = read(P + "/figures-for-paper.md");
  const groups = figureGroups(figuresMd);
  const release = JSON.parse(read(P + "/release-figures.json")) as { snapshot: string };
  const from = "Figures table of the snapshot " + release.snapshot + " (sha256 " + sha(figuresMd).slice(0, 16) + ").";
  fs.mkdirSync(dir, { recursive: true });
  const target = dir + "/manuscript.tex", kept = fs.existsSync(target) && !rewrite;
  // When numbers.tex is written again under a text that is kept: which of the keys the text uses print another number now.
  const before = fs.existsSync(dir + "/numbers.tex") ? definitionsOf(read(dir + "/numbers.tex")) : null;
  fs.writeFileSync(dir + "/numbers.tex", numbersTex(groups, from));
  fs.writeFileSync(dir + "/references.bib", bibForLatex(read(BIB)));
  fs.writeFileSync(dir + "/README.txt", README);
  const defined = [...groups.values()].reduce((n, g) => n + g.entries.length, 0);

  if (kept) {
    // The prose is the author's: nothing of it is written. Every key it uses must be one that numbers.tex defines.
    const keys = keysUsed(read(target), groups);
    if (keys.missing.length) throw new Error(target + " uses " + String(keys.missing.length) + " key(s) that numbers.tex does not define: " + keys.missing.slice(0, 12).join(", "));
    console.log(target + ": kept as it is (the prose is the author's); its " + String(keys.used.length) + " keys are all among the " + String(defined) + " that numbers.tex defines");
    const now = definitionsOf(read(dir + "/numbers.tex"));
    const changed = before ? keys.used.filter((k) => before.get(k) !== now.get(k)) : [];
    console.log(before ? "  of those keys, " + String(changed.length) + " print another number than before" + (changed.length ? ": look at each, because a key names a place in a row, and a row that changed its form can have another number at that place" : "") : "  no numbers.tex stood here before, so nothing to compare");
    for (const k of changed) console.log("    " + k + ": " + String(before!.get(k)) + " -> " + String(now.get(k)));
    return;
  }
  const ties = (JSON.parse(read(TIES)) as { ties: Tie[] }).ties;
  const c = convert(md, groups, "From docs/paper/manuscript.md (sha256 " + sha(md).slice(0, 16) + "). " + from, ties);
  fs.writeFileSync(target, c.tex);
  const keys = keysUsed(c.tex, groups);
  if (keys.missing.length) throw new Error(target + " uses key(s) that numbers.tex does not define: " + keys.missing.slice(0, 12).join(", "));
  const printed = new Map([...groups.values()].flatMap((g) => g.entries.map((e) => [e.key, e.printed] as const)));
  const uses = c.marked.uses, flag = (u: (typeof uses)[number]) => ({ line: u.line, number: u.token, key: u.key, before: u.context });
  fs.writeFileSync(dir + "/conversion.json", JSON.stringify({
    note: "What scripts/paper/review-packet.ts (latex) did when it wrote manuscript.tex from manuscript.md. The prose of manuscript.tex is the author's afterwards; this file is not written again while manuscript.tex is kept.",
    manuscriptMd: { sha256: sha(md) }, figuresTable: { sha256: sha(figuresMd), snapshot: release.snapshot },
    numbers: { macros: uses.length, keys: keys.used.length, defined },
    summary: summaryOfUses(uses, c.marked.left),
    spelledOtherwiseInTheTable: uses.filter((u) => printed.get(u.key) !== u.token).map((u) => ({ ...flag(u), tablePrints: printed.get(u.key) })),
    fromOtherCells: uses.filter((u) => u.cls === "other" || u.cls === "header").map(flag),
    fromTheDigitsOfAnId: uses.filter((u) => u.cls === "id").map(flag),
    chosenByHand: uses.filter((u) => u.tied).map(flag),
    decidedByTheOrderOfCitation: uses.filter((u) => u.byOrder).map((u) => ({ ...flag(u), otherRow: u.rival })),
    inMoreThanOneCitedRow: uses.filter((u) => u.rows > 1 && !u.tied && !u.byOrder).map((u) => ({ ...flag(u), otherRow: u.rival })),
    leftAsText: c.marked.left, todoNotes: c.notes, tables: c.tables, figures: c.figures, statusComments: c.status,
    uses: uses.map((u) => [u.line, u.token, u.key, u.cls, u.rows, u.context, u.rival]),
  }, null, 1) + "\n");
  console.log(target + ": written");
  for (const l of summaryOfUses(uses, c.marked.left)) console.log("  " + l);
  console.log("  " + String(c.notes) + " \\todo notes, " + String(c.tables) + " tables with a caption, " + String(c.figures.length) + " figures, " + String(count(/\\cite\{/g, c.tex)) + " \\cite commands, " + String(c.status) + " DRAFT or OK comments; numbers.tex defines " + String(defined) + " keys");
}

function pack(dir: string, out: string, classDir: string | null) {
  const entries: ZipEntry[] = [];
  const add = (name: string, file: string) => entries.push({ name, data: fs.readFileSync(file) });
  const tex = read(dir + "/manuscript.tex");
  for (const f of ["manuscript.tex", "numbers.tex", "references.bib", "README.txt"]) add(f, dir + "/" + f);
  // The figures that the text includes, from where their scripts drew them.
  const figures = [...new Set([...tex.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{(figures\/[^}]+)\}/g)].map((m) => m[1]))].sort();
  if (!figures.length) throw new Error(dir + "/manuscript.tex includes no figure");
  for (const f of figures) add(f, P + "/" + f);
  const classFiles = classDir && fs.existsSync(classDir + "/sn-jnl.cls") ? fs.readdirSync(classDir).filter((x) => x === "sn-jnl.cls" || /\.bst$/.test(x)).sort() : [];
  for (const f of classFiles) {
    if (/stand-?in/i.test(read(classDir + "/" + f).slice(0, 800))) throw new Error(classDir + "/" + f + " is the stand-in of the compile test, not the class: it does not go into the zip");
    add(f, classDir + "/" + f);
  }
  const list = "\nFiles of this folder: " + entries.map((e) => e.name).join(", ") + ".\n" + (classFiles.length ? "" : "The class is NOT among them: add sn-jnl.cls and the .bst files as said above.\n");
  entries[3] = { name: "README.txt", data: Buffer.from(read(dir + "/README.txt") + list, "utf8") };
  fs.writeFileSync(out, zip(entries));
  console.log(out + ": " + String(entries.length) + " files" + (classFiles.length ? ", the class among them (" + classFiles.join(", ") + ")" : "; the class is not among them (README.txt says how to add it)"));
}

function record(out: string, files: string[]) {
  fs.writeFileSync(out, JSON.stringify({
    note: "The review packet as scripts/paper/review-packet.sh wrote it: each file with its size and checksum.",
    files: files.map((f) => ({ name: path.basename(f), bytes: fs.statSync(f).size, sha256: sha(fs.readFileSync(f)) })),
  }, null, 2) + "\n");
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flag = (name: string) => rest.includes(name), args = rest.filter((a, i) => !a.startsWith("--") && rest[i - 1] !== "--class");
  if (cmd === "annotation" && args[0]) annotation(args[0]);
  else if (cmd === "comments" && args[0] && args[1]) comments(args[0], args[1]);
  else if (cmd === "figure2" && args[0]) fs.writeFileSync(args[0], figure2ForReview(read(P + "/figure2-candidates.md")));
  else if (cmd === "references" && args[0]) {
    const check = readCsv(P + "/references-check.csv", ["key", "reason", "fetchedOn", "identifier", "answer", "verified"]) as unknown as CheckRow[];
    fs.writeFileSync(args[0], referencesToCheck(parseBib(read(BIB)), check, read(P + "/manuscript.md")));
  } else if (cmd === "latex" && args[0]) latex(args[0], flag("--rewrite-prose"));
  else if (cmd === "zip" && args[0] && args[1]) pack(args[0], args[1], flag("--class") ? rest[rest.indexOf("--class") + 1] : null);
  else if (cmd === "record" && args.length > 1) record(args[0], args.slice(1));
  else throw new Error("usage: review-packet.ts annotation <out.xlsx> | comments <docx> <prepared text> | figure2 <out.md> | references <out.md> | latex <dir> [--rewrite-prose] | zip <latex dir> <out.zip> [--class <dir>] | record <out.json> <file>...");
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
