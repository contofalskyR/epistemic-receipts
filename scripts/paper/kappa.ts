/**
 * kappa.ts — the analysis of the annotation study.
 *
 *   npx tsx scripts/paper/kappa.ts --a <annotator A csv> --b <annotator B csv>
 *   npx tsx scripts/paper/kappa.ts --a … --b … --adjudicated docs/paper/annotation/adjudication.csv
 *
 * Step 1 (no --adjudicated): checks both files against key.csv, reports Cohen's κ between the annotators, and
 * writes adjudication.csv with one row per disagreement and a blank adjudicated_label. The comparison with the
 * dataset's label is NOT computed at this step, because it needs a final human label for every item.
 * Step 2 (--adjudicated): reads the filled adjudication file and adds precision and recall of the dataset's label
 * per status value, the overall agreement and the confusion matrix, for all items and for each part of the sample.
 *
 * Options: --key docs/paper/annotation/key.csv · --out docs/paper/annotation · --sample <sample.csv> (claim text for
 *          the adjudication sheet; default: sample.csv beside the key) · --replicates 2000 · --seed er-annotation-2026
 *          --allow-incomplete (blank labels are left out instead of stopping the run) · --force (overwrite adjudication.csv)
 *
 * Writes results.md and results.json to --out. Every figure comes from the three or four input files; the script
 * assigns no label itself.
 */
import * as fs from "fs";
import * as path from "path";
import { ADJUDICATION_COLUMNS, analyse, readAdjudication, readAnnotations, readCsv, readKey, render, sha256, toCsv, disagreements } from "./annotation-lib";

const argv = process.argv.slice(2);
const has = (k: string) => argv.includes(`--${k}`);
const opt = (k: string, d: string) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);

function main() {
  if (!has("a") || !has("b")) throw new Error("usage: kappa.ts --a <annotator A csv> --b <annotator B csv> [--adjudicated <csv>] [--key <key.csv>] [--out <dir>]");
  const fileA = opt("a", ""), fileB = opt("b", ""), keyFile = opt("key", "docs/paper/annotation/key.csv"), out = opt("out", "docs/paper/annotation");
  if (path.resolve(fileA) === path.resolve(fileB)) throw new Error("--a and --b are the same file");
  const key = readKey(keyFile);
  const a = readAnnotations(fileA, key, has("allow-incomplete")), b = readAnnotations(fileB, key, has("allow-incomplete"));
  const open = disagreements(key, a, b);
  const adjudicationFile = has("adjudicated") ? opt("adjudicated", "") : null;
  const adjudicated = adjudicationFile ? readAdjudication(adjudicationFile, open) : null;
  const study = analyse(key, a, b, adjudicated, Number(opt("replicates", "2000")), opt("seed", "er-annotation-2026"));

  const inputs: [string, string][] = [["annotator A", fileA], ["annotator B", fileB], ["key", keyFile], ...(adjudicationFile ? [["adjudication", adjudicationFile] as [string, string]] : [])];
  const manifestFile = path.join(path.dirname(keyFile), "sample-manifest.json");
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : null;
  const banner = [
    ...(inputs.some(([, f]) => /synthetic/i.test(f)) ? ["> **SYNTHETIC TEST DATA. These are not study results.**", ""] : []),
    ...(manifest && manifest.release === false ? ["> **The sample was not drawn from a release export.** These are not study results.", ""] : []),
    ...(a.size < key.length || b.size < key.length ? [`> **Incomplete:** annotator A has labelled ${a.size} and annotator B ${b.size} of ${key.length} items.`, ""] : []),
    `Run ${new Date().toISOString()}. Inputs:`, "",
    ...inputs.map(([name, f]) => `- ${name}: \`${f}\` (sha256 ${sha256(f).slice(0, 16)})`),
    ...(manifest ? [`- sample drawn from export \`${manifest.export?.dir}\` (snapshot ${manifest.export?.snapshot}), seed \`${manifest.options?.seed}\`, ${manifest.items} items`] : []),
  ];
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "results.md"), render(study, banner) + "\n");
  fs.writeFileSync(path.join(out, "results.json"), JSON.stringify({ inputs: Object.fromEntries(inputs.map(([name, f]) => [name, { file: f, sha256: sha256(f) }])), ...study }, null, 2) + "\n");

  const all = study.agreement[0];
  console.log(`items labelled by both: ${study.items} of ${key.length}`);
  for (const r of study.agreement) console.log(`  ${r.set}: ${r.bothStatus} items with two status labels, raw agreement ${r.agreement === null ? "n/a" : (100 * r.agreement).toFixed(1) + " %"}, Cohen's kappa ${r.kappa === null ? "n/a" : r.kappa.toFixed(3)}${r.kappaCi ? ` (${r.kappaCi.lo.toFixed(3)} to ${r.kappaCi.hi.toFixed(3)})` : ""}`);
  console.log(`disagreements: ${open.length}; items where either annotator answered CANNOT_JUDGE: ${all.cannotJudge}`);

  if (!study.adjudicated) {
    const file = path.join(out, "adjudication.csv");
    if (fs.existsSync(file) && !has("force")) {
      console.log(`\n${file} exists and was left as it is (pass --force to write a new one). When it is filled in, run again with --adjudicated ${file}`);
    } else {
      const sampleFile = opt("sample", path.join(path.dirname(keyFile), "sample.csv"));
      const texts = fs.existsSync(sampleFile) ? new Map(readCsv(sampleFile, ["claim_id", "claim_text"]).map((r) => [r.claim_id, r.claim_text])) : null;
      fs.writeFileSync(file, toCsv([...ADJUDICATION_COLUMNS, ...(texts ? ["claim_text"] : [])], open.map((d) => [d.item, d.claimId, d.a, d.notesA, d.b, d.notesB, "", "", ...(texts ? [texts.get(d.claimId) ?? ""] : [])]), true));
      console.log(`\nwrote ${file}: ${open.length} disagreements to settle. Fill adjudicated_label, then run again with --adjudicated ${file}`);
    }
    console.log("The comparison with the dataset's label was not computed (it needs the adjudicated labels).");
  } else {
    for (const c of study.comparison) console.log(`  ${c.set}: dataset label agrees with the human label on ${c.accuracy === null ? "n/a" : (100 * c.accuracy).toFixed(1) + " %"} (weighted; ${c.judged} judged items)`);
  }
  console.log(`\nwrote ${path.join(out, "results.md")} and ${path.join(out, "results.json")}`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
