/**
 * manuscript-check.ts — check docs/paper/manuscript.md against docs/paper/figures-for-paper.md.
 *
 *   npx tsx scripts/paper/manuscript-check.ts [--manuscript <file>] [--figures <file>] [--json]
 *
 * What it checks (an error stops with exit status 1):
 *   - every block of text, list or table carries a status marker: <!-- DRAFT: agent -->, <!-- OK: RC --> or
 *     <!-- STUB: … --> (a section a later build writes). The marker stands on the first line of the block, or
 *     alone in the block before it (needed before a table);
 *   - every number is followed, before the block ends, by <!-- fig: ID[, ID …] -->, every ID is a row (or a
 *     named table) of figures-for-paper.md, and the number occurs in one of the rows cited. A fig comment that
 *     stands before the block's text covers the whole block (used for tables);
 *   - the words the handoff bans, "T2" without "T1" in the same block, the first person plural, the title's
 *     length and colon, the abstract's length.
 * What it reports: words per section (running text; tables, headings and markers are not counted), the number
 * of DRAFT, OK and STUB blocks, every [ROBERT WRITES], [PENDING] and [UNVERIFIED] marker, the citation keys, every
 * occurrence of "first" (the handoff bans it as a claim of priority; as an ordinal it stays), and the rows of
 * the figures table that the text does not cite.
 *
 * Not a number: text in `code spans`, URLs and DOIs, citation keys, the markers themselves, "T1" and "T2",
 * "CC BY 4.0", "ISO 8601", "SHA-256", "UTF-8", an ORCID, an affiliation mark, and a reference to a table, a figure
 * or a supplementary note ("Table 2", "Supplementary Note 3").
 * A number written as a word ("seven") is not checked: its fig comment is the author's to keep right.
 */
import * as fs from "fs";
import { checkManuscript, readFigures, render } from "./manuscript-lib";

function main() {
  const arg = (name: string, dflt: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
  const manuscript = arg("--manuscript", "docs/paper/manuscript.md"), figs = arg("--figures", "docs/paper/figures-for-paper.md");
  const report = checkManuscript(fs.readFileSync(manuscript, "utf8"), readFigures(fs.readFileSync(figs, "utf8")));
  console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : `${manuscript} against ${figs}\n\n${render(report)}`);
  if (report.errors.length) process.exit(1);
}

main();
