/**
 * annotation-score.ts — the analysis of the annotation study as it is run: one annotator, one pass
 * (owner, 2026-12-23). No second annotator, no adjudication, no measure of agreement between annotators.
 *
 *   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv --check
 *   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv
 *
 * The labels file is a copy of sample.csv with annotator_label, source_supports and notes filled in, from the first
 * row down, or the filled annotation.xlsx of the review packet (the sheet "Items" has the same columns; the
 * checksum recorded for a workbook is that of its rows, not of the file, which changes each time it is saved). The items are numbered in a nested order (sample-manifest.json, order): the first m items are a
 * stratified sample for every m. The annotator may stop after any item; **the labelled rows are the sample**, and
 * every figure is weighted for that number of items (owner, 2026-12-23).
 *
 * --check   reads the file against the item list and says what is missing or misspelt, how many items carry
 *           each answer, and what a sample of the size reached can show (the half-width of a 95 % interval, from
 *           the design alone). It compares nothing with the dataset's labels and writes nothing, so it is safe to
 *           run at any time while labelling, and its margins are the figures to decide the stopping point on.
 * --plan n  the same margins for the first n items, without a labels file.
 * without   scores the labelled prefix and writes results.md and results.json to --out:
 *             · precision and recall of the dataset's label per status value against the annotator's label,
 *               weighted to the release, with bootstrap intervals; overall agreement; the count matrix
 *             · the share of claims whose listed source supports them, and the share whose source could not be opened
 *             · each for all items, the bulk records (with, without and only the enriched claims) and the curated
 *               trajectories
 *             · the items on a claim with a status row flagged unverifiedEnrichment, listed apart as plain items
 *           Scoring shows how the dataset's labels compare, so it is done once, on the final file. If results.json
 *           holds the score of another version of the labels file, the script stops; --rescore runs it anyway and
 *           the report says that the labels changed after they were first scored.
 *
 * Options: --key docs/paper/annotation/key.csv · --out docs/paper/annotation · --replicates 2000 · --seed er-annotation-2026
 *          --annotator <initials> (named in the report) · --guidelines <file> (its checksum is recorded; default guidelines.md beside the key)
 *          --allow-incomplete (labelled rows that are not a prefix of the file, or that lack an answer about the
 *                              source, are scored all the same; the report says so)
 *
 * Every figure comes from the labels file and the key; the script assigns no label itself.
 */
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { analyseSingle, CANNOT_JUDGE, LABELS, labelsChecksum, planMargins, planTable, prefixState, readAnnotations, readKey, renderSingle, sha256, SINGLE_DESIGN, SUPPORT, type Annotation, type KeyRow } from "./annotation-lib";

const argv = process.argv.slice(2);
const has = (k: string) => argv.includes(`--${k}`);
const opt = (k: string, d: string) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);

/** One line of git output, or null where git has no answer (not a repository, a file outside it). */
function git(args: string[]): string | null {
  try { return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}

/** Whether the labels file was committed, and unchanged since, when it was scored. */
function committedState(file: string): string {
  const last = git(["log", "-1", "--format=%H %cI", "--", file]);
  if (!last) return "not committed when scored";
  const [commit, date] = last.split(" ");
  return git(["status", "--porcelain", "--", file]) === "" ? `committed in ${commit.slice(0, 12)} (${date}), unchanged when scored` : `last committed in ${commit.slice(0, 12)} (${date}), changed since then when scored`;
}

const some = (items: readonly number[]) => `${items.slice(0, 10).join(", ")}${items.length > 10 ? ", …" : ""}`;

/** What the first n items can show, from the design alone. Reads the key for the strata; prints no item and no label of an item. */
function plan(key: readonly KeyRow[], n: number) {
  const first = [...key].sort((a, b) => a.item - b.item).slice(0, n);
  console.log(`\nWhat the first ${n} of ${key.length} items can show (half-width of a 95 % interval for a share, in percentage points; from the design alone, no label is read):\n`);
  for (const line of planTable(planMargins(key, first))) console.log(line);
}

/** --check: what is in the file, with nothing compared to the dataset's labels. */
function check(file: string, key: readonly KeyRow[], labels: Map<string, Annotation>) {
  const linked = key.filter((k) => k.sourcesTotal > 0);
  const state = prefixState(key, labels);
  const noNote = key.filter((k) => labels.get(k.claimId)?.label === CANNOT_JUDGE && labels.get(k.claimId)!.notes === "").map((k) => k.item).sort((a, b) => a - b);
  console.log(`${file}: the columns, claim ids and spellings are in order.`);
  console.log(`items with a label: ${labels.size} of ${key.length}${labels.size < key.length ? ` (${key.length - labels.size} to go for the whole file)` : ""}`);
  for (const l of LABELS) console.log(`  ${l.padEnd(13)} ${String([...labels.values()].filter((x) => x.label === l).length).padStart(4)}`);
  console.log(`items that list a source: ${linked.length}; with a label and no source_supports answer yet: ${state.noSourceAnswer.length}${state.noSourceAnswer.length ? ` (items ${some(state.noSourceAnswer)})` : ""}`);
  for (const s of SUPPORT) console.log(`  ${s.toLowerCase().replace(/_/g, " ").padEnd(13)} ${String([...labels.values()].filter((x) => x.supports === s).length).padStart(4)}`);
  if (noNote.length) console.log(`CANNOT_JUDGE without a note (the guidelines ask for one): ${noNote.length} (items ${some(noNote)})`);
  if (state.gaps.length) console.log(`items before item ${state.last} without a label: ${state.gaps.length} (items ${some(state.gaps)}). The sample is the labelled rows from the first row down, so these need a label.`);
  const complete = state.labelled > 0 && state.gaps.length === 0 && state.noSourceAnswer.length === 0;
  if (state.labelled > 0 && state.gaps.length === 0) plan(key, state.last);
  console.log(complete
    ? `\nItems 1 to ${state.last} are complete${state.last === key.length ? ": that is the whole file" : `. You can stop here or go on: the labelled rows are the sample. Decide from the margins above, not from a score`}. When you stop, commit the file, then run the script without --check.`
    : "\nNot complete yet. Nothing was compared with the dataset's labels and nothing was written.");
}

function main() {
  const keyFile = opt("key", "docs/paper/annotation/key.csv");
  if (has("plan")) {
    const key = readKey(keyFile), n = Number(opt("plan", ""));
    if (!Number.isInteger(n) || n < 1 || n > key.length) throw new Error(`--plan takes a number of items from 1 to ${key.length}`);
    plan(key, n);
    return;
  }
  if (!has("labels")) throw new Error("usage: annotation-score.ts --labels <filled copy of sample.csv> [--check] [--key <key.csv>] [--out <dir>] [--annotator <initials>]   or   --plan <number of items>");
  const labelsFile = opt("labels", ""), out = opt("out", "docs/paper/annotation");
  const sampleFile = path.join(path.dirname(keyFile), "sample.csv"), guidelinesFile = opt("guidelines", path.join(path.dirname(keyFile), "guidelines.md"));
  if (fs.existsSync(sampleFile) && path.resolve(labelsFile) === path.resolve(sampleFile)) throw new Error(`--labels is ${sampleFile} itself. Fill in a copy (its checksum is recorded in sample-manifest.json) and pass the copy.`);
  const key = readKey(keyFile);

  if (has("check")) { check(labelsFile, key, readAnnotations(labelsFile, key, true)); return; }

  // The sample is the labelled prefix: rows after the last labelled one may be empty; rows before it may not.
  const labels = readAnnotations(labelsFile, key, true);
  const state = prefixState(key, labels);
  if (state.labelled === 0) throw new Error(`${labelsFile}: no item has a label yet`);
  if (!has("allow-incomplete")) {
    const problems: string[] = [];
    if (state.gaps.length) problems.push(`${state.gaps.length} item(s) before item ${state.last} have no label yet (items ${some(state.gaps)}); the sample is the labelled rows from the first row down`);
    if (state.noSourceAnswer.length) problems.push(`${state.noSourceAnswer.length} item(s) with a label and a source have no source_supports answer yet (items ${some(state.noSourceAnswer)})`);
    if (problems.length) throw new Error(`${labelsFile}: ${problems.join("; ")}`);
  }
  const labelsSha = labelsChecksum(labelsFile);
  const sumOf = (name: string, f: string) => (name === "labels" ? labelsSha : sha256(f));
  const resultsFile = path.join(out, "results.json");
  let earlier: string | null = null;
  if (fs.existsSync(resultsFile)) {
    const before = JSON.parse(fs.readFileSync(resultsFile, "utf8")) as { design?: string; inputs?: Record<string, { sha256?: string }> };
    const scored = before.design === SINGLE_DESIGN ? before.inputs?.labels?.sha256 ?? null : null;
    if (scored !== labelsSha) {
      earlier = scored ? `another version of the labels file (sha256 ${scored.slice(0, 16)})` : "a file of another design";
      if (!has("rescore")) throw new Error(`${resultsFile} holds the score of ${earlier}. One pass means the labels are final before they are scored. To score this file all the same, pass --rescore; the report will say that the labels changed after they were first scored.`);
    }
  }
  const study = analyseSingle(key, labels, Number(opt("replicates", "2000")), opt("seed", "er-annotation-2026"));

  const inputs: [string, string][] = [["labels", labelsFile], ["key", keyFile], ...(fs.existsSync(sampleFile) ? [["sample", sampleFile] as [string, string]] : []), ...(fs.existsSync(guidelinesFile) ? [["guidelines", guidelinesFile] as [string, string]] : [])];
  const manifestFile = path.join(path.dirname(keyFile), "sample-manifest.json");
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : null;
  const annotator = has("annotator") ? opt("annotator", "") : null;
  const labelsInGit = committedState(labelsFile), head = git(["rev-parse", "HEAD"]);
  const banner = [
    ...(inputs.some(([, f]) => /synthetic/i.test(f)) ? ["> **SYNTHETIC TEST DATA. These are not study results.**", ""] : []),
    ...(manifest && manifest.release === false ? ["> **The sample was not drawn from a release export.** These are not study results.", ""] : []),
    ...(state.gaps.length || state.noSourceAnswer.length ? [`> **Incomplete:** ${state.gaps.length} item(s) before item ${state.last} have no label and ${state.noSourceAnswer.length} labelled item(s) have no answer about their source. The labelled rows are scored all the same (\`--allow-incomplete\`).`, ""] : []),
    ...(state.labelled < key.length ? [`> **Sample: ${state.labelled} of the ${key.length} items${state.gaps.length ? "" : `, items 1 to ${state.last}`}.** The annotator stopped there; labels given after this score would not be blind to it.`, ""] : []),
    ...(earlier ? [`> **Scored again.** The results this run replaces were the score of ${earlier}.`, ""] : []),
    `Run ${new Date().toISOString()}${annotator ? `. Annotator: ${annotator}` : ""}. Inputs:`, "",
    ...inputs.map(([name, f]) => `- ${name}: \`${f}\` (sha256 ${sumOf(name, f).slice(0, 16)}${name === "labels" && /\.xlsx$/i.test(f) ? ", of the rows of the workbook: claim id, label, answer, note" : ""})`),
    `- labels file in git: ${labelsInGit}`,
    ...(head ? [`- code at git commit ${head.slice(0, 12)}`] : []),
    ...(manifest ? [`- sample drawn from export \`${manifest.export?.dir}\` (snapshot ${manifest.export?.snapshot}), seed \`${manifest.options?.seed}\`, ${manifest.items} items${manifest.order ? ", numbered in the nested order" : ""}`] : []),
    ...(manifest && Array.isArray(manifest.rebased) && manifest.rebased.length ? [`- the sample was first drawn from export \`${manifest.rebased[0]?.from?.dir}\` (snapshot ${manifest.rebased[0]?.from?.snapshot}); the draw from the export named above gives the same items with the same numbers and the same sample.csv, and the strata are weighted by their sizes in that export`] : []),
  ];
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "results.md"), renderSingle(study, banner) + "\n");
  fs.writeFileSync(resultsFile, JSON.stringify({
    inputs: Object.fromEntries(inputs.map(([name, f]) => [name, { sha256: sumOf(name, f), file: f }])),
    annotator, labelsInGit, codeCommit: head, rescoredAfter: earlier, ...study,
  }, null, 2) + "\n");

  console.log(`design: ${study.design}; items labelled: ${study.items} of ${study.keyItems}`);
  for (const c of study.comparison) console.log(`  ${c.set}: the dataset's label is the annotator's label for ${c.accuracy === null ? "n/a" : (100 * c.accuracy).toFixed(1) + " %"} of the claims (weighted; ${c.judged} judged items, ${c.cannotJudge} CANNOT_JUDGE)`);
  for (const r of study.support.rates) console.log(`  ${r.set}: the source supports the claim on ${r.rate === null ? "n/a" : (100 * r.rate).toFixed(1) + " %"} (weighted; ${r.opened} items whose source was opened, ${r.cannotOpen} could not be opened)`);
  if (study.unverified.inKey) console.log(`  items on a claim with a status row flagged unverifiedEnrichment: ${study.unverified.inKey} in the key, ${study.unverified.items.length} labelled (listed apart in section 4 of the report)`);
  console.log(`\nwrote ${path.join(out, "results.md")} and ${resultsFile}`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
