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
 *       --rewrite-prose. The owner's Overleaf project is the source of truth for the prose (docs/paper/decisions.md
 *       §1h); manuscript.tex here is the file he took the sections from, written for the last time on 2026-12-25
 *       at his word, for the article class. Without the flag this command only checks that every key the file
 *       uses is one that numbers.tex defines. Needs pandoc.
 *   npx tsx scripts/paper/review-packet.ts zip <latex dir> <out.zip>
 *       The folder as a zip for Overleaf, with the figures the text includes (from docs/paper/figures).
 *   npx tsx scripts/paper/review-packet.ts record <out.json> <file>...   name, size and checksum of each file
 *
 * No network, no database.
 */
import { execFileSync } from "child_process";
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { readCsv } from "./annotation-lib";
import { asciiLatex, authorOf, bibForLatex, captionTables, commandsOutside, crossReferences, definitionsOf, figureGroups, figuresForLatex, keysUsed, latexDocument, markNumbers, numbersTex, placeMacros, referencesForLatex, splitFront, tidyLatex, todoMarkers, summaryOfUses, unnumberedSections, type Tie } from "./latex-lib";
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
  return execFileSync("pandoc", ["--from", "markdown+autolink_bare_uris", "--to", "latex", "--natbib", "--shift-heading-level-by=-1", "--wrap=none", "--syntax-highlighting=none", "--lua-filter", "scripts/paper/render-filter.lua"], { input: markdown, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const README = [
  "The manuscript as LaTeX for the standard article class.",
  "",
  "manuscript.tex   the text, section by section. Its preamble is the author's, line for line, with one line added:",
  "                 \\input{numbers}. Nothing in the body needs a package that this preamble does not load, so a",
  "                 section can be copied into a project that has the preamble and reads numbers.tex.",
  "numbers.tex      every number of the text: the text says \\fignum{key}, this file says what the key prints.",
  "                 Written by a script from the table of figures. Do not edit it by hand.",
  "references.bib   the reference list.",
  "figures/         the four figures, as drawn by their scripts (PNG, 600 dots per inch).",
  "",
  "On Overleaf: upload numbers.tex, references.bib and the folder figures/ to the project, add the line",
  "\\input{numbers} to its preamble, and copy the sections out of manuscript.tex. A comment line of equal signs",
  "stands above each section. Compile with pdfLaTeX. manuscript.tex also compiles as it is.",
  "",
  "The author's Overleaf project is the source of truth for the prose. The scripts of the repository write",
  "numbers.tex, references.bib and the figure files again when a figure of the release or a reference changes, and",
  "they do not write manuscript.tex again.",
  "",
  "Tables are table floats with a tabular: each cell starts with \\raggedright or \\raggedleft and each row ends",
  "with \\tabularnewline, because the preamble loads no package for other columns. A table too long for a page is",
  "set in parts, the later ones under a line such as \"Table 4 (continued)\". The two examples of code are verbatim",
  "blocks; a straight quotation mark in them prints as a curly one unless the preamble loads the package upquote.",
  "A figure is printed no higher than half the height of the text, so that it and its legend stand on one page.",
  "",
  "The reference list as the style unsrtnat prints it:",
  "- The kinds of entry in references.bib are article, inproceedings, unpublished, dataset, report and online. The",
  "  style does not know the last three and prints such an entry as it prints the kind misc: authors, title, year,",
  "  address and note, without the publisher, the version or the day the address was read. BibTeX warns of each.",
  "- An article or a paper of a conference prints its DOI and then the same DOI once more as an address.",
  "- A preprint (kind unpublished) prints without the name of its archive, and BibTeX warns that it has no note.",
  "- A reference that the check could not confirm prints its note, \"[UNVERIFIED --- Robert to check] ...\", in the",
  "  list until the note is taken out of references.bib.",
  "",
  "Notes: [ROBERT WRITES] yellow, [PENDING] blue, [UNVERIFIED] orange. A note of a few words stands in the margin; a",
  "longer one stands under its paragraph, because margins of one inch leave a note 18 mm, and todonotes warns of",
  "that width when it is loaded. Delete a \\todo when it is done. A line \"% DRAFT: agent\" above a paragraph says",
  "that the paragraph was drafted by the assistant.",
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
  const body = unnumberedSections(crossReferences(tabled.text, tabled.tables, figures.length));
  const tex = asciiLatex(latexDocument({ ...pieces, body, author, made }));
  // Nothing in the text may need a line that the author's preamble does not have.
  const foreign = commandsOutside(tex.slice(tex.indexOf("\\begin{document}")));
  if (foreign.length) throw new Error("manuscript.tex would use command(s) that neither LaTeX nor the author's preamble defines: " + foreign.map((c) => "\\" + c).join(", "));
  const environments = [...new Set([...tex.matchAll(/\\begin\{([^}]+)\}/g)].map((m) => m[1]))].filter((e) => !["document", "abstract", "table", "tabular", "figure", "itemize", "enumerate", "verbatim", "quote"].includes(e));
  if (environments.length) throw new Error("manuscript.tex would use environment(s) that the author's preamble does not have: " + environments.join(", "));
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
  console.log("  " + String(c.notes) + " \\todo notes, " + String(c.tables) + " tables with a caption, " + String(c.figures.length) + " figures, " + String(count(/\\citep\{/g, c.tex)) + " \\citep commands, " + String(c.status) + " DRAFT or OK comments; numbers.tex defines " + String(defined) + " keys");
}

function pack(dir: string, out: string) {
  const entries: ZipEntry[] = [];
  const add = (name: string, file: string) => entries.push({ name, data: fs.readFileSync(file) });
  const tex = read(dir + "/manuscript.tex");
  for (const f of ["manuscript.tex", "numbers.tex", "references.bib", "README.txt"]) add(f, dir + "/" + f);
  // The figures that the text includes, from where their scripts drew them.
  const figures = [...new Set([...tex.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{(figures\/[^}]+)\}/g)].map((m) => m[1]))].sort();
  if (!figures.length) throw new Error(dir + "/manuscript.tex includes no figure");
  for (const f of figures) add(f, P + "/" + f);
  const list = "\nFiles of this folder: " + entries.map((e) => e.name).join(", ") + ".\n";
  entries[3] = { name: "README.txt", data: Buffer.from(read(dir + "/README.txt") + list, "utf8") };
  fs.writeFileSync(out, zip(entries));
  console.log(out + ": " + String(entries.length) + " files");
}

function record(out: string, files: string[]) {
  fs.writeFileSync(out, JSON.stringify({
    note: "The review packet as scripts/paper/review-packet.sh wrote it: each file with its size and checksum.",
    files: files.map((f) => ({ name: path.basename(f), bytes: fs.statSync(f).size, sha256: sha(fs.readFileSync(f)) })),
  }, null, 2) + "\n");
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flag = (name: string) => rest.includes(name), args = rest.filter((a) => !a.startsWith("--"));
  if (cmd === "annotation" && args[0]) annotation(args[0]);
  else if (cmd === "comments" && args[0] && args[1]) comments(args[0], args[1]);
  else if (cmd === "figure2" && args[0]) fs.writeFileSync(args[0], figure2ForReview(read(P + "/figure2-candidates.md")));
  else if (cmd === "references" && args[0]) {
    const check = readCsv(P + "/references-check.csv", ["key", "reason", "fetchedOn", "identifier", "answer", "verified"]) as unknown as CheckRow[];
    fs.writeFileSync(args[0], referencesToCheck(parseBib(read(BIB)), check, read(P + "/manuscript.md")));
  } else if (cmd === "latex" && args[0]) latex(args[0], flag("--rewrite-prose"));
  else if (cmd === "zip" && args[0] && args[1] && !flag("--class")) pack(args[0], args[1]);
  else if (cmd === "record" && args.length > 1) record(args[0], args.slice(1));
  else throw new Error("usage: review-packet.ts annotation <out.xlsx> | comments <docx> <prepared text> | figure2 <out.md> | references <out.md> | latex <dir> [--rewrite-prose] | zip <latex dir> <out.zip> | record <out.json> <file>...");
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
