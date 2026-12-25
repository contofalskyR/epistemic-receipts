/**
 * submission-check.ts — the final consistency pass of the Data Descriptor (writing handoff, Phase 5, item 3).
 *
 *   npx tsx scripts/paper/submission-check.ts            print the pass; exit 1 only if an item fails now
 *   npx tsx scripts/paper/submission-check.ts --final    exit 1 unless every item holds, the open ones included
 *
 * An item "holds", is "open" (it has to hold at submission and waits for the author: DRAFT markers, the
 * sentences only he writes, the values that are pending, the references he checks) or "fails" (wrong now).
 * Run with --final on the commit that is to be tagged and submitted.
 *
 * Reads docs/paper/manuscript.md, supplement.md, figures-for-paper.md, references.bib, references-check.csv,
 * rendered.json and the submission folder. No network, no database.
 */
import * as fs from "fs";
import { renderedState } from "./render-lib";
import { consistencyPass, copiesProblems, renderPass, type Item } from "./submission-lib";

const P = "docs/paper";
const read = (f: string) => fs.readFileSync(`${P}/${f}`, "utf8");
const items: Item[] = consistencyPass({
  manuscript: read("manuscript.md"), supplement: read("supplement.md"), figures: read("figures-for-paper.md"),
  bib: read("references.bib"), referencesCheck: read("references-check.csv"),
});
const rendered = renderedState();
items.push({ id: "rendered", what: "manuscript.docx, manuscript.pdf and Supplement.pdf are what their sources give now (rendered.json)",
  found: rendered.lines.map((l) => l.replace(/^docs\/paper\//, "")).join(" · "), state: rendered.stale.length ? "fails" : "holds" });
const copies = copiesProblems();
items.push({ id: "package", what: "the copies in docs/paper/submission/ are the rendered files and the figure files as they stand",
  found: copies.length ? copies.join(" · ") : "every copy is its source, and the list in the README is current", state: copies.length ? "fails" : "holds" });

console.log(renderPass(items));
const n = (s: Item["state"]) => items.filter((i) => i.state === s).length;
console.log(`\n${n("holds")} hold · ${n("open")} open · ${n("fails")} fail`);
const final = process.argv.includes("--final");
if (n("fails") || (final && n("open"))) process.exit(1);
