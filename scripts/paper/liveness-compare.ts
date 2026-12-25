/**
 * liveness-compare.ts — the two runs of the link check on the release, side by side.
 *
 *   npx tsx scripts/paper/liveness-compare.ts [--before <dir>] [--after <dir>] [--out <file>]
 *
 * Reads the stored answers and the summaries of two runs (results-release[-markers].csv and
 * summary-release[-markers].md in each folder) and writes the comparison as a document. No request is made:
 * the answers are those the runs stored. The document itself is made by renderComparison in liveness-lib.ts,
 * and tests/unit/paper-liveness.test.ts holds the committed file to it.
 *
 * The owner asked for the link check to be run again on the release with page titles and for the figures that
 * change to be logged before and after (2026-12-25). The before is the run of 2026-12-24 (HEAD, no page read;
 * docs/paper/url-liveness/run-2026-12-24/), the after the run of 2026-12-25 (docs/paper/url-liveness/).
 */
import * as fs from "fs";
import * as path from "path";
import { parseCsv } from "./list-lib";
import { readExclusions } from "./release-inputs";
import { answersOf, renderComparison } from "./liveness-lib";

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const BEFORE = opt("before", "docs/paper/url-liveness/run-2026-12-24");
const AFTER = opt("after", "docs/paper/url-liveness");
const OUT = opt("out", "docs/paper/url-liveness/compare-2026-12-24.md");
const EXCLUSIONS = "docs/paper/release-exclusions.csv";

const run = (dir: string, tag: string) => ({ results: answersOf(parseCsv(fs.readFileSync(path.join(dir, `results-release${tag}.csv`), "utf8"))), summary: fs.readFileSync(path.join(dir, `summary-release${tag}.md`), "utf8"), file: path.join(dir, `results-release${tag}.csv`) });

const leftOut = new Set(readExclusions(fs.readFileSync(EXCLUSIONS, "utf8")).map((e) => e.pipeline));
const text = renderComparison([
  { name: "A", what: "sources linked to claims", before: run(BEFORE, ""), after: run(AFTER, "") },
  { name: "B", what: "sources that history rows after a claim's first name", before: run(BEFORE, "-markers"), after: run(AFTER, "-markers") },
], leftOut, "npx tsx scripts/paper/liveness-compare.ts");
fs.writeFileSync(OUT, text);
console.log(`wrote ${OUT}`);
