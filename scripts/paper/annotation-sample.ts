/**
 * annotation-sample.ts — draw the sample for the human annotation study from a finished export.
 *
 *   npx tsx scripts/paper/annotation-sample.ts --export ~/er-export/<date> --plan     # show the allocation, write nothing
 *   npx tsx scripts/paper/annotation-sample.ts --export ~/er-export/<date>            # write the three files
 *
 * Writes to docs/paper/annotation/ (or --out <dir>):
 *   sample.csv            what an annotator gets: item, claim_id, claim_date, claim_text, source_1 … source_6,
 *                         sources_total, annotator_label (blank), source_supports (blank), notes (blank).
 *                         No label of the dataset, no pipeline.
 *   key.csv               the dataset's label, the sampling stratum and the number of source links of each item,
 *                         and whether the claim is marked enrichedTrajectory (with the number of such claims in
 *                         its stratum). Not for the annotators.
 *   sample-manifest.json  the export it was drawn from, the options, the allocation and the file checksums.
 *
 * Options: --n 850 · --curated 350 (owner, 2026-12-23) · --seed er-annotation-2026 · --power 0.5 · --floor 15 · --sources 6
 *          --rare-min 30 (items of each rare status value, or all there are; 0 switches it off)
 *          --rare-scope sample|part (the minimum counts the whole sample, or each part on its own; default sample)
 *          --show-pipeline (adds the pipeline column to sample.csv) · --include-human-reviewed
 *          --guidelines <file> (claim ids in it are kept out of the sample; default docs/paper/annotation/guidelines.md)
 *          --force (overwrite an existing sample.csv) · --allow-non-release (a sample or test export)
 *
 * The sample is drawn once. After the annotators have started, do not run this again over their files: a second
 * draw from another export gives other items. The script refuses to overwrite sample.csv without --force.
 */
import * as fs from "fs";
import * as path from "path";
import { AXES, guardFormula, KEY_COLUMNS, keyRecord, plannedHalfWidth, sha256, toCsv, type GroupMinimum } from "./annotation-lib";
import { drawSample, type PlanRow } from "./annotation-draw";

const argv = process.argv.slice(2);
const has = (k: string) => argv.includes(`--${k}`);
const opt = (k: string, d: string) => (has(k) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const home = (p: string) => path.resolve(p.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
const OUT = opt("out", "docs/paper/annotation");
const GUIDELINES = opt("guidelines", "docs/paper/annotation/guidelines.md");
const ID = /`((?:c[a-z0-9]{24})|(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))`/g;
const fmt = (n: number) => n.toLocaleString("en-US");

function printRare(plan: PlanRow[], rare: GroupMinimum[], floor: number) {
  console.log("\nwhole sample, by label:");
  console.log("  label          strata   claims   sampled");
  for (const axis of AXES) {
    const cells = plan.filter((p) => p.axis === axis);
    if (cells.length) console.log(`  ${axis.padEnd(13)} ${String(cells.length).padStart(7)} ${fmt(cells.reduce((s, p) => s + p.size, 0)).padStart(8)} ${String(cells.reduce((s, p) => s + p.n, 0)).padStart(9)}`);
  }
  if (!rare.length) return;
  console.log("\nrare status values (minimum in the sample, or every claim that has the value):");
  for (const g of rare) console.log(`  ${g.group.padEnd(22)} ${fmt(g.available).padStart(7)} claims, minimum ${String(g.required).padStart(2)}, sampled ${String(g.sampled).padStart(3)}${g.floor > floor ? `  (per-stratum minimum raised from ${floor} to ${g.floor})` : ""}`);
}

function printPlan(plan: PlanRow[]) {
  for (const frame of ["bulk", "curated"]) {
    const mine = plan.filter((p) => p.frame === frame);
    const total = { size: mine.reduce((s, p) => s + p.size, 0), n: mine.reduce((s, p) => s + p.n, 0) };
    console.log(`\n${frame}: ${fmt(total.n)} of ${fmt(total.size)} claims in ${mine.length} strata`);
    console.log("  label          strata   claims   sampled   ±95 % if 90 % agree");
    for (const axis of AXES) {
      const cells = mine.filter((p) => p.axis === axis);
      if (!cells.length) continue;
      const hw = plannedHalfWidth(cells.filter((p) => p.n > 0));
      const unsampled = cells.filter((p) => p.n === 0).length;
      console.log(`  ${axis.padEnd(13)} ${String(cells.length).padStart(7)} ${fmt(cells.reduce((s, p) => s + p.size, 0)).padStart(8)} ${String(cells.reduce((s, p) => s + p.n, 0)).padStart(9)}   ${hw === null ? "n/a" : `±${(100 * hw).toFixed(1)} points`}${unsampled ? `  (${unsampled} strata not sampled)` : ""}`);
    }
    const hw = plannedHalfWidth(mine.filter((p) => p.n > 0));
    console.log(`  ${"all".padEnd(13)} ${String(mine.length).padStart(7)} ${fmt(total.size).padStart(8)} ${String(total.n).padStart(9)}   ${hw === null ? "n/a" : `±${(100 * hw).toFixed(1)} points`}`);
    for (const p of mine) console.log(`      ${p.group} × ${p.axis}: ${p.n} of ${fmt(p.size)}${p.enriched ? `  (${fmt(p.enriched)} of the claims are enriched)` : ""}`);
  }
}

async function main() {
  if (!has("export")) throw new Error("usage: annotation-sample.ts --export <export dir> [--plan]");
  const dir = home(opt("export", ""));
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
  const release = !manifest.sample && !/TEST FIXTURE/i.test(String(manifest.dataset ?? ""));
  const excludeIds = fs.existsSync(GUIDELINES) ? [...new Set([...fs.readFileSync(GUIDELINES, "utf8").matchAll(ID)].map((m) => m[1]))] : [];
  const options = {
    n: Number(opt("n", "850")), curated: Number(opt("curated", "350")), seed: opt("seed", "er-annotation-2026"), power: Number(opt("power", "0.5")), floor: Number(opt("floor", "15")),
    rareMin: Number(opt("rare-min", "30")), rareScope: opt("rare-scope", "sample") as "sample" | "part",
    excludeIds, includeHumanReviewed: has("include-human-reviewed"), maxSources: Number(opt("sources", "6")),
  };
  if (options.rareScope !== "sample" && options.rareScope !== "part") throw new Error(`--rare-scope is sample or part, got ${options.rareScope}`);
  const draw = await drawSample(dir, options);

  console.log(`export: ${path.basename(dir)} (snapshot ${manifest.snapshot?.at ?? "not recorded"})${release ? "" : " — NOT A RELEASE"}`);
  console.log(`claims ${fmt(draw.frame.claims)}; with a label ${fmt(draw.frame.labelled)}; in the sampling frame ${fmt(draw.frame.inFrame)} (bulk ${fmt(draw.frame.bulk)}, curated ${fmt(draw.frame.curated)})`);
  console.log(`left out of the frame: ${fmt(draw.excluded.noLabel)} without a label, ${fmt(draw.excluded.reviewedByPerson)} already reviewed by a person, ${fmt(draw.excluded.guidelineExamples)} guideline examples (${excludeIds.length} ids in ${GUIDELINES})`);
  console.log(`options: n ${options.n}, curated ${options.curated}, seed ${options.seed}, power ${options.power}, floor ${options.floor}, rare-min ${options.rareMin} (${options.rareScope})`);
  printPlan(draw.plan);
  printRare(draw.plan, draw.rare, options.floor);
  const enrichedItems = draw.key.filter((k) => k.enriched);
  console.log(`\nenriched claims (enrichedTrajectory) in the bulk frame: ${fmt(draw.frame.enriched)}; in the sample: ${enrichedItems.length}${enrichedItems.length ? ` (${AXES.filter((x) => enrichedItems.some((k) => k.modelLabel === x)).map((x) => `${x} ${enrichedItems.filter((k) => k.modelLabel === x).length}`).join(", ")})` : ""}`);
  console.log(`sample: ${draw.sample.length} items (${draw.key.filter((k) => k.frame === "curated").length} curated); ${draw.sample.filter((s) => s.sourcesTotal === 0).length} without a source URL; longest text ${fmt(Math.max(0, ...draw.sample.map((s) => s.text.length)))} characters`);
  if (has("plan")) { console.log("\n--plan: nothing was written."); return; }

  if (!release && !has("allow-non-release")) throw new Error("this export is a sample or a test fixture; the study sample is drawn from the release (pass --allow-non-release and --out <dir> to write a trial sample elsewhere)");
  if (!release && path.resolve(OUT) === path.resolve("docs/paper/annotation")) throw new Error("a trial sample from a non-release export must not go to docs/paper/annotation; pass --out <dir>");
  const sampleFile = path.join(OUT, "sample.csv"), keyFile = path.join(OUT, "key.csv"), manifestFile = path.join(OUT, "sample-manifest.json");
  if (fs.existsSync(sampleFile) && !has("force")) throw new Error(`${sampleFile} exists; a new draw would replace the items the annotators are working on (pass --force only if no one has started)`);
  fs.mkdirSync(OUT, { recursive: true });

  const sourceCols = Array.from({ length: options.maxSources }, (_x, i) => `source_${i + 1}`);
  const showPipeline = has("show-pipeline");
  const header = ["item", "claim_id", "claim_date", "claim_text", ...sourceCols, "sources_total", ...(showPipeline ? ["pipeline"] : []), "annotator_label", "source_supports", "notes"];
  const text = (s: string) => guardFormula(s.length > 30000 ? `${s.slice(0, 30000)} […]` : s);
  fs.writeFileSync(sampleFile, toCsv(header, draw.sample.map((s) => [s.item, s.claimId, s.claimDate, text(s.text), ...sourceCols.map((_x, i) => s.sources[i] ?? ""), s.sourcesTotal, ...(showPipeline ? [s.pipeline] : []), "", "", ""]), true));
  fs.writeFileSync(keyFile, toCsv(KEY_COLUMNS, draw.key.map(keyRecord)));
  fs.writeFileSync(manifestFile, JSON.stringify({
    createdAt: new Date().toISOString(), release,
    export: { dir: path.basename(dir), snapshot: manifest.snapshot?.at ?? null, claimsParquetSha256: (manifest.files as { path: string; sha256: string }[] | undefined)?.find((f) => f.path === "claims.parquet")?.sha256 ?? null },
    options: { ...options, excludeIds: undefined, guidelines: GUIDELINES, guidelineExampleIds: excludeIds.length, showPipeline },
    frame: draw.frame, excluded: draw.excluded, items: draw.sample.length, enrichedItems: enrichedItems.length, strata: draw.plan, rareValues: draw.rare,
    // A list, checksum first: the repository's secret scan (gitleaks, generic-api-key) reads `"key.csv": "<64 hex>"` as a key.
    files: [{ sha256: sha256(sampleFile), file: "sample.csv" }, { sha256: sha256(keyFile), file: "key.csv" }],
  }, null, 2) + "\n");
  console.log(`\nwrote ${sampleFile}, ${keyFile}, ${manifestFile}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
