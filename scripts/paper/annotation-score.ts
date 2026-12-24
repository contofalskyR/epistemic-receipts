/**
 * annotation-score.ts — the analysis of the annotation study as it is run: one annotator, one pass
 * (owner, 2026-12-23). No second annotator, no adjudication, no measure of agreement between annotators.
 *
 *   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv --check
 *   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv
 *
 * The labels file is a copy of sample.csv with annotator_label, source_supports and notes filled in.
 *
 * --check   reads the file against the item list and says what is missing or misspelt, and how many items carry
 *           each answer. It compares nothing with the dataset's labels and writes nothing, so it is safe to run at
 *           any time while labelling.
 * without   scores the finished file and writes results.md and results.json to --out:
 *             · precision and recall of the dataset's label per status value against the annotator's label,
 *               weighted to the release, with bootstrap intervals; overall agreement; the count matrix
 *             · the share of claims whose listed source supports them, and the share whose source could not be opened
 *             · each for all items, the bulk records (with, without and only the enriched claims) and the curated
 *               trajectories
 *           Scoring shows how the dataset's labels compare, so it is done once, on the final file. If results.json
 *           holds the score of another version of the labels file, the script stops; --rescore runs it anyway and
 *           the report says that the labels changed after they were first scored.
 *
 * Options: --key docs/paper/annotation/key.csv · --out docs/paper/annotation · --replicates 2000 · --seed er-annotation-2026
 *          --annotator <initials> (named in the report) · --guidelines <file> (its checksum is recorded; default guidelines.md beside the key)
 *          --allow-incomplete (items without a label are left out instead of stopping the run; the report says so)
 *
 * Every figure comes from the labels file and the key; the script assigns no label itself.
 */
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { analyseSingle, CANNOT_JUDGE, LABELS, readAnnotations, readKey, renderSingle, sha256, SINGLE_DESIGN, SUPPORT, type Annotation, type KeyRow } from "./annotation-lib";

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

/** --check: what is in the file, with nothing compared to the dataset's labels. */
function check(file: string, key: readonly KeyRow[], labels: Map<string, Annotation>) {
  const linked = key.filter((k) => k.sourcesTotal > 0);
  const noSourceAnswer = linked.filter((k) => labels.has(k.claimId) && labels.get(k.claimId)!.supports === "");
  const noNote = key.filter((k) => labels.get(k.claimId)?.label === CANNOT_JUDGE && labels.get(k.claimId)!.notes === "");
  const item = (ks: readonly KeyRow[]) => `${ks.slice(0, 10).map((k) => k.item).join(", ")}${ks.length > 10 ? ", …" : ""}`;
  console.log(`${file}: the columns, claim ids and spellings are in order.`);
  console.log(`items with a label: ${labels.size} of ${key.length}${labels.size < key.length ? ` (${key.length - labels.size} to go)` : ""}`);
  for (const l of LABELS) console.log(`  ${l.padEnd(13)} ${String([...labels.values()].filter((x) => x.label === l).length).padStart(4)}`);
  console.log(`items that list a source: ${linked.length}; with a label and no source_supports answer yet: ${noSourceAnswer.length}${noSourceAnswer.length ? ` (items ${item(noSourceAnswer)})` : ""}`);
  for (const s of SUPPORT) console.log(`  ${s.toLowerCase().replace(/_/g, " ").padEnd(13)} ${String([...labels.values()].filter((x) => x.supports === s).length).padStart(4)}`);
  if (noNote.length) console.log(`CANNOT_JUDGE without a note (the guidelines ask for one): ${noNote.length} (items ${item(noNote)})`);
  const done = labels.size === key.length && noSourceAnswer.length === 0;
  console.log(done ? "\nThe file is complete. Commit it, then run the script without --check." : "\nNot complete yet. Nothing was compared with the dataset's labels and nothing was written.");
}

function main() {
  if (!has("labels")) throw new Error("usage: annotation-score.ts --labels <filled copy of sample.csv> [--check] [--key <key.csv>] [--out <dir>] [--annotator <initials>]");
  const labelsFile = opt("labels", ""), keyFile = opt("key", "docs/paper/annotation/key.csv"), out = opt("out", "docs/paper/annotation");
  const sampleFile = path.join(path.dirname(keyFile), "sample.csv"), guidelinesFile = opt("guidelines", path.join(path.dirname(keyFile), "guidelines.md"));
  if (fs.existsSync(sampleFile) && path.resolve(labelsFile) === path.resolve(sampleFile)) throw new Error(`--labels is ${sampleFile} itself. Fill in a copy (its checksum is recorded in sample-manifest.json) and pass the copy.`);
  const key = readKey(keyFile);

  if (has("check")) { check(labelsFile, key, readAnnotations(labelsFile, key, true)); return; }

  const labels = readAnnotations(labelsFile, key, has("allow-incomplete"));
  const labelsSha = sha256(labelsFile);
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
    ...(labels.size < key.length ? [`> **Incomplete:** ${labels.size} of ${key.length} items are labelled. A score of part of the file shows how the dataset's labels compare; labels given after it are not blind to that.`, ""] : []),
    ...(earlier ? [`> **Scored again.** The results this run replaces were the score of ${earlier}.`, ""] : []),
    `Run ${new Date().toISOString()}${annotator ? `. Annotator: ${annotator}` : ""}. Inputs:`, "",
    ...inputs.map(([name, f]) => `- ${name}: \`${f}\` (sha256 ${sha256(f).slice(0, 16)})`),
    `- labels file in git: ${labelsInGit}`,
    ...(head ? [`- code at git commit ${head.slice(0, 12)}`] : []),
    ...(manifest ? [`- sample drawn from export \`${manifest.export?.dir}\` (snapshot ${manifest.export?.snapshot}), seed \`${manifest.options?.seed}\`, ${manifest.items} items`] : []),
  ];
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "results.md"), renderSingle(study, banner) + "\n");
  fs.writeFileSync(resultsFile, JSON.stringify({
    inputs: Object.fromEntries(inputs.map(([name, f]) => [name, { sha256: sha256(f), file: f }])),
    annotator, labelsInGit, codeCommit: head, rescoredAfter: earlier, ...study,
  }, null, 2) + "\n");

  console.log(`design: ${study.design}; items labelled: ${study.items} of ${study.keyItems}`);
  for (const c of study.comparison) console.log(`  ${c.set}: the dataset's label is the annotator's label for ${c.accuracy === null ? "n/a" : (100 * c.accuracy).toFixed(1) + " %"} of the claims (weighted; ${c.judged} judged items, ${c.cannotJudge} CANNOT_JUDGE)`);
  for (const r of study.support.rates) console.log(`  ${r.set}: the source supports the claim on ${r.rate === null ? "n/a" : (100 * r.rate).toFixed(1) + " %"} (weighted; ${r.opened} items whose source was opened, ${r.cannotOpen} could not be opened)`);
  console.log(`\nwrote ${path.join(out, "results.md")} and ${resultsFile}`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
