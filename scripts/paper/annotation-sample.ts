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
 *                         whether the claim is marked enrichedTrajectory (with the number of such claims in its
 *                         stratum), and whether it has a status row flagged unverifiedEnrichment. Not for the
 *                         annotators.
 *   sample-manifest.json  the export it was drawn from, the options, the allocation, the order of the items and
 *                         what each prefix of the file can show, and the file checksums.
 *
 * The items are numbered in a nested order (annotation-lib.ts, nestedOrder; owner, 2026-12-23): the first m items
 * are a stratified sample for every m, in the proportions of the whole draw. The annotator labels down the file and
 * stops at a size he decides; annotation-score.ts takes the labelled rows as the sample.
 *
 * Options: --n 850 · --curated 350 (owner, 2026-12-23) · --seed er-annotation-2026 · --power 0.5 · --floor 15 · --sources 6
 *          --rare-min 30 (items of each rare status value, or all there are; 0 switches it off)
 *          --rare-scope sample|part (the minimum counts the whole sample, or each part on its own; default sample)
 *          --show-pipeline (adds the pipeline column to sample.csv) · --include-human-reviewed
 *          --guidelines <file> (claim ids in it are kept out of the sample; default docs/paper/annotation/guidelines.md)
 *          --force (overwrite an existing sample.csv) · --allow-non-release (a sample or test export)
 *          --reorder (number an existing sample again: the draw must give the same claims with the same texts,
 *                     sources and strata as the sample.csv and key.csv that are there, or nothing is written)
 *          --rebase  (the release was exported again: the draw from the new export must give sample.csv byte for
 *                     byte as it is, and a key that differs only in the sizes of strata and in the flag of the
 *                     enrichment check, or nothing is written. Writes key.csv and sample-manifest.json; never
 *                     sample.csv)
 *          --refresh-texts <importer,importer> (a correction changed the text of claims of these importers in the
 *                     database, and the release was exported again: the draw from the new export must give the
 *                     same items with the same numbers, claim ids, dates and sources as the sample.csv that is
 *                     there, and a key that differs only as --rebase allows; only claim_text may differ, and only
 *                     on claims of the importers named. Writes the three files and records which items changed,
 *                     with the lengths of the two texts and no text. Not once labels.csv holds a label)
 *
 * The sample is drawn once. After the annotator has started, do not run this again: a second draw from another
 * export gives other items, and a new numbering moves the rows under his labels. The script refuses to overwrite
 * sample.csv without --force or --reorder, and with either of them once labels.csv holds a label. --rebase leaves
 * sample.csv alone and moves no item, so it may run while labelling is under way.
 */
import * as fs from "fs";
import * as path from "path";
import { AXES, guardFormula, KEY_COLUMNS, keyRecord, planMargins, plannedHalfWidth, prefixDeviation, readCsv, readKey, rebaseDifference, refreshDifference, sha256, toCsv, type GroupMinimum, type KeyRow } from "./annotation-lib";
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

/** Sizes at which the manifest says what a prefix of the file can show: every 50 items from 100, and the whole file. */
const prefixSizes = (n: number) => [...new Set([...Array.from({ length: Math.floor(n / 50) }, (_x, i) => 50 * (i + 1)).filter((m) => m >= 100), n])].sort((a, b) => a - b);

/**
 * The record of the item order for sample-manifest.json: the rule, how far any prefix is from proportional, and for
 * a range of sizes what the first n items hold and the half-width of a 95 % interval for a share (in percentage
 * points; null where a part has no item). Design figures only: no annotation exists when this is written.
 */
function orderRecord(key: readonly KeyRow[], seed: string, sameItemsAs: unknown) {
  const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
  const deviation = prefixDeviation(key);
  const byItem = [...key].sort((a, b) => a.item - b.item);
  const prefixes = prefixSizes(key.length).map((n) => {
    const plan = planMargins(key, byItem.slice(0, n));
    const parts = plan.filter((m) => m.axis === null && m.frame !== null);
    const sets = plan.filter((m) => m.axis === null);
    const pick = (f: (m: (typeof plan)[number]) => number | null) => Object.fromEntries(sets.map((m) => [m.set, f(m)]));
    return {
      n, items: Object.fromEntries(parts.map((m) => [m.set, m.items])),
      strataWithItems: parts.reduce((s2, m) => s2 + m.strataWithItems, 0), strata: parts.reduce((s2, m) => s2 + m.strata, 0),
      claimsInStrataWithoutAnItem: Object.fromEntries(parts.map((m) => [m.set, m.claims - m.claimsCovered])),
      halfWidth50: pick((m) => (m.halfWidth50 === null ? null : round(100 * m.halfWidth50, 1))),
      halfWidth90: pick((m) => (m.halfWidth90 === null ? null : round(100 * m.halfWidth90, 1))),
    };
  });
  return {
    design: "nested: every prefix of the file is a stratified sample in the proportions of the whole draw",
    rule: "Two steps. (1) Within each part of the sample (bulk, curated): within a stratum the items keep the order of the draw (md5 of 'id|seed', then id); the j-th of a stratum's n items stands at (2j − 1)/(2n) on a line from 0 to 1, and the items of the part are taken along that line. (2) The parts are merged the same way: the p-th of a part's items stands at (2p − 1)/(2 × items of the part). Positions are compared as exact fractions; items on the same position are ordered by md5 of 'seed|nested|name|rank'. The first m items therefore hold of each part its share of m rounded to the nearest whole number, and the first p items of a part are the part's allocation scaled down to p by the Webster (Sainte-Laguë) divisor rule: every stratum's share rounded to the nearest whole number at one common scale. maxDeviationFromProportional gives how far any prefix is from exact proportions.",
    use: "The annotator labels in the order of the file and may stop after any item. The labelled prefix is the sample: annotation-score.ts counts an item for the claims of its stratum divided by the labelled items of that stratum. The per-stratum minimum and the minimum per rare status value hold for the whole file and shrink in proportion in a prefix; a stratum with no item in the prefix is not represented.",
    seed, code: "scripts/paper/annotation-lib.ts, nestedOrder",
    maxDeviationFromProportional: { stratum: round(deviation.stratum, 2), part: round(deviation.frame, 2), label: round(deviation.label, 2), unit: "items, over every prefix" },
    halfWidthUnit: "percentage points, half-width of a 95 % interval for a share that is 50 % (halfWidth50) or 90 % (halfWidth90) in every stratum; design figures, computed before any label exists",
    prefixes,
    ...(sameItemsAs ? { sameItemsAs } : {}),
  };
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
  const unverifiedItems = draw.key.filter((k) => k.unverified).sort((a, b) => a.item - b.item);
  console.log(`items on a claim with a status row flagged unverifiedEnrichment: ${unverifiedItems.length}${unverifiedItems.length ? ` (items ${unverifiedItems.map((k) => k.item).join(", ")})` : ""}`);
  console.log(`sample: ${draw.sample.length} items (${draw.key.filter((k) => k.frame === "curated").length} curated); ${draw.sample.filter((s) => s.sourcesTotal === 0).length} without a source URL; longest text ${fmt(Math.max(0, ...draw.sample.map((s) => s.text.length)))} characters`);
  if (has("plan")) { console.log("\n--plan: nothing was written."); return; }

  if (!release && !has("allow-non-release")) throw new Error("this export is a sample or a test fixture; the study sample is drawn from the release (pass --allow-non-release and --out <dir> to write a trial sample elsewhere)");
  if (!release && path.resolve(OUT) === path.resolve("docs/paper/annotation")) throw new Error("a trial sample from a non-release export must not go to docs/paper/annotation; pass --out <dir>");
  const sampleFile = path.join(OUT, "sample.csv"), keyFile = path.join(OUT, "key.csv"), manifestFile = path.join(OUT, "sample-manifest.json"), labelsFile = path.join(OUT, "labels.csv");
  const reorder = has("reorder"), rebase = has("rebase"), refresh = has("refresh-texts");
  if (rebase && (reorder || has("force"))) throw new Error("--rebase goes alone: it changes no item and no number, so it takes neither --reorder nor --force");
  if (refresh && (reorder || rebase || has("force"))) throw new Error("--refresh-texts goes alone: it changes no item and no number, so it takes neither --reorder, --rebase nor --force");
  const refreshImporters = refresh ? opt("refresh-texts", "").split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("--")) : [];
  if (refresh && !refreshImporters.length) throw new Error("--refresh-texts needs the importers whose texts were corrected, separated by commas");
  if (fs.existsSync(sampleFile) && !has("force") && !reorder && !rebase && !refresh) throw new Error(`${sampleFile} exists; a new draw would replace the items the annotator is working on (pass --force only if no one has started, --reorder to number the same items again, or --rebase after a new export of the release)`);
  if (!rebase && fs.existsSync(labelsFile) && readCsv(labelsFile, ["claim_id", "annotator_label"]).some((r) => (r.annotator_label ?? "").trim() !== "")) throw new Error(`${labelsFile} holds labels; the sample is not drawn or numbered again once labelling has started`);
  fs.mkdirSync(OUT, { recursive: true });

  const sourceCols = Array.from({ length: options.maxSources }, (_x, i) => `source_${i + 1}`);
  const showPipeline = has("show-pipeline");
  const header = ["item", "claim_id", "claim_date", "claim_text", ...sourceCols, "sources_total", ...(showPipeline ? ["pipeline"] : []), "annotator_label", "source_supports", "notes"];
  const text = (s: string) => guardFormula(s.length > 30000 ? `${s.slice(0, 30000)} […]` : s);
  const sampleRows = draw.sample.map((s) => [s.item, s.claimId, s.claimDate, text(s.text), ...sourceCols.map((_x, i) => s.sources[i] ?? ""), s.sourcesTotal, ...(showPipeline ? [s.pipeline] : []), "", "", ""]);

  // --reorder: the files that are there must hold the same claims, texts, sources and strata; only the item numbers may differ.
  let sameItemsAs: unknown = null;
  if (reorder) {
    if (!fs.existsSync(sampleFile) || !fs.existsSync(keyFile) || !fs.existsSync(manifestFile)) throw new Error(`--reorder needs the sample.csv, key.csv and sample-manifest.json of the first draw in ${OUT}`);
    const before = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as { createdAt?: string; files?: unknown; order?: { sameItemsAs?: unknown } };
    const without = (record: readonly unknown[], columns: readonly string[]) => JSON.stringify(columns.map((c, i) => [c, String(record[i] ?? "")]).filter(([c]) => c !== "item"));
    const oldKey = new Map(readKey(keyFile).map((k) => [k.claimId, without(keyRecord(k), KEY_COLUMNS)]));
    const oldSample = new Map(readCsv(sampleFile, header).map((r) => [r.claim_id, without(header.map((c) => r[c] ?? ""), header)]));
    const problems: string[] = [];
    if (oldKey.size !== draw.key.length || oldSample.size !== draw.sample.length) problems.push(`the files hold ${oldKey.size} and ${oldSample.size} items, the draw gives ${draw.key.length}`);
    const keyDiffers = draw.key.filter((k) => oldKey.get(k.claimId) !== without(keyRecord(k), KEY_COLUMNS)).length;
    const sampleDiffers = sampleRows.filter((r) => oldSample.get(String(r[1])) !== without(r, header)).length;
    if (keyDiffers) problems.push(`${keyDiffers} item(s) are not in key.csv, or differ there in something other than the item number`);
    if (sampleDiffers) problems.push(`${sampleDiffers} item(s) are not in sample.csv, or differ there in something other than the item number`);
    if (problems.length) throw new Error(`--reorder: this draw is not the sample in ${OUT}: ${problems.join("; ")}. Nothing was written.`);
    sameItemsAs = before.order?.sameItemsAs ?? { createdAt: before.createdAt ?? null, files: before.files ?? null, note: "the same claims, texts, sources and strata as first drawn; only the item numbers changed" };
    console.log(`\n--reorder: the draw gives the ${draw.key.length} items that are in ${OUT}, with the same texts, sources and strata.`);
  }

  // --rebase: the release was exported again. The annotator's file must come out byte for byte as it is, and the
  // key may differ only in the sizes of strata and in the flag of the enrichment check. sample.csv is not written.
  let rebased: unknown[] | null = null;
  if (rebase) {
    if (!fs.existsSync(sampleFile) || !fs.existsSync(keyFile) || !fs.existsSync(manifestFile)) throw new Error(`--rebase needs the sample.csv, key.csv and sample-manifest.json of the draw in ${OUT}`);
    const before = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as { createdAt?: string; export?: unknown; frame?: unknown; files?: unknown; order?: { sameItemsAs?: unknown }; rebased?: unknown[] };
    if (fs.readFileSync(sampleFile, "utf8") !== toCsv(header, sampleRows, true)) throw new Error(`--rebase: drawn from ${path.basename(dir)}, sample.csv would not be the file that is in ${OUT} (other items, numbers, dates, texts or sources). Nothing was written.`);
    const diff = rebaseDifference(readKey(keyFile), draw.key);
    if (diff.problems.length) throw new Error(`--rebase: this draw is not the sample in ${OUT}: ${diff.problems.join("; ")}. Nothing was written.`);
    sameItemsAs = before.order?.sameItemsAs ?? null;
    rebased = [...(before.rebased ?? []), {
      at: new Date().toISOString(), from: before.export ?? null, fromFrame: before.frame ?? null, fromFiles: before.files ?? null, fromCreatedAt: before.createdAt ?? null,
      sampleCsv: `unchanged (sha256 ${sha256(sampleFile)}): the draw from the new export gives the file byte for byte`,
      strataResized: diff.strata, itemsMarkedUnverified: { before: diff.unverifiedBefore, after: diff.unverifiedAfter },
      note: "the same items with the same numbers, texts, dates and sources; only the number of claims in the strata listed, and the unverified_enrichment column of the key, changed",
    }];
    console.log(`\n--rebase: the draw from ${path.basename(dir)} gives sample.csv byte for byte as it is in ${OUT}; ${diff.strata.length} stratum/strata changed size (${diff.strata.map((s2) => `${s2.stratum}: ${fmt(s2.sizeBefore)} → ${fmt(s2.sizeAfter)} claims`).join("; ") || "none"}); items marked unverified_enrichment: ${diff.unverifiedBefore} → ${diff.unverifiedAfter}.`);
  }

  // --refresh-texts: the same items in the same order; only the text of claims of the importers named may differ.
  let refreshed: unknown[] | null = null, keptRebased: unknown[] | null = null;
  if (refresh) {
    if (!fs.existsSync(sampleFile) || !fs.existsSync(keyFile) || !fs.existsSync(manifestFile)) throw new Error(`--refresh-texts needs the sample.csv, key.csv and sample-manifest.json of the draw in ${OUT}`);
    const before = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as { createdAt?: string; export?: unknown; frame?: unknown; files?: unknown; order?: { sameItemsAs?: unknown }; rebased?: unknown[]; refreshed?: unknown[] };
    const tmpFile = path.join(OUT, ".sample.refresh.tmp");
    fs.writeFileSync(tmpFile, toCsv(header, sampleRows, true));
    const after = readCsv(tmpFile, header);
    fs.rmSync(tmpFile);
    const pipelineOf = new Map(draw.key.map((k) => [k.claimId, k.pipeline]));
    const texts = refreshDifference(header, readCsv(sampleFile, header), after, (id) => pipelineOf.get(id), refreshImporters);
    const diff = rebaseDifference(readKey(keyFile), draw.key);
    const problems = [...texts.problems, ...diff.problems];
    if (problems.length) throw new Error(`--refresh-texts: this draw is not the sample in ${OUT} with other texts of ${refreshImporters.join(", ")}: ${problems.join("; ")}${texts.problemCount > texts.problems.length ? `; and ${texts.problemCount - texts.problems.length} more` : ""}. Nothing was written.`);
    sameItemsAs = before.order?.sameItemsAs ?? null;
    keptRebased = before.rebased ?? null;
    const byImporter = refreshImporters.map((pl) => ({ importer: pl, itemsInSample: draw.key.filter((k) => k.pipeline === pl).length, itemsWithNewText: texts.changed.filter((x) => x.pipeline === pl).length }));
    refreshed = [...(before.refreshed ?? []), {
      at: new Date().toISOString(), from: before.export ?? null, fromFrame: before.frame ?? null, fromFiles: before.files ?? null, fromCreatedAt: before.createdAt ?? null,
      importers: byImporter, itemsWithNewText: texts.changed.length,
      items: texts.changed.map((x) => ({ item: x.item, claimId: x.claimId, charactersBefore: x.charactersBefore, charactersAfter: x.charactersAfter })),
      strataResized: diff.strata, itemsMarkedUnverified: { before: diff.unverifiedBefore, after: diff.unverifiedAfter },
      note: "the same items with the same numbers, claim ids, dates and sources; the text of the items listed was replaced in the database by a correction and is given here as the new export has it; the former texts are not kept",
    }];
    console.log(`\n--refresh-texts: the draw from ${path.basename(dir)} gives the ${draw.sample.length} items of ${OUT} in the same order; ${texts.changed.length} have a new text (${byImporter.map((x) => `${x.importer}: ${x.itemsWithNewText} of ${x.itemsInSample}`).join("; ")}); ${diff.strata.length} stratum/strata changed size; items marked unverified_enrichment: ${diff.unverifiedBefore} → ${diff.unverifiedAfter}.`);
  }

  if (!rebase) fs.writeFileSync(sampleFile, toCsv(header, sampleRows, true));
  fs.writeFileSync(keyFile, toCsv(KEY_COLUMNS, draw.key.map(keyRecord)));
  const order = orderRecord(draw.key, options.seed, sameItemsAs);
  fs.writeFileSync(manifestFile, JSON.stringify({
    createdAt: new Date().toISOString(), release,
    export: { dir: path.basename(dir), snapshot: manifest.snapshot?.at ?? null, claimsParquetSha256: (manifest.files as { path: string; sha256: string }[] | undefined)?.find((f) => f.path === "claims.parquet")?.sha256 ?? null },
    options: { ...options, excludeIds: undefined, guidelines: GUIDELINES, guidelineExampleIds: excludeIds.length, showPipeline },
    frame: draw.frame, excluded: draw.excluded, items: draw.sample.length, enrichedItems: enrichedItems.length, unverifiedEnrichmentItems: unverifiedItems.length, strata: draw.plan, rareValues: draw.rare,
    order,
    ...(rebased ? { rebased } : keptRebased ? { rebased: keptRebased } : {}),
    ...(refreshed ? { refreshed } : {}),
    // A list, checksum first: the repository's secret scan (gitleaks, generic-api-key) reads `"key.csv": "<64 hex>"` as a key.
    files: [{ sha256: sha256(sampleFile), file: "sample.csv" }, { sha256: sha256(keyFile), file: "key.csv" }],
  }, null, 2) + "\n");
  console.log(`\nnested order: over every prefix a stratum is at most ${order.maxDeviationFromProportional.stratum} items from its proportional share, a part ${order.maxDeviationFromProportional.part}, a label ${order.maxDeviationFromProportional.label}`);
  console.log("  first n   bulk  curated   strata with an item   ±95 % at a share of 50 % (bulk / curated)   at 90 % (bulk / curated)");
  for (const r of order.prefixes) console.log(`  ${String(r.n).padStart(7)} ${String(r.items.bulk ?? 0).padStart(6)} ${String(r.items.curated ?? 0).padStart(8)}   ${`${r.strataWithItems} of ${r.strata}`.padStart(19)}   ${`±${r.halfWidth50.bulk ?? "n/a"} / ±${r.halfWidth50.curated ?? "n/a"}`.padStart(40)}   ${`±${r.halfWidth90.bulk ?? "n/a"} / ±${r.halfWidth90.curated ?? "n/a"}`.padStart(22)}`);
  console.log(`\nwrote ${rebase ? "" : `${sampleFile}, `}${keyFile}, ${manifestFile}${rebase ? ` (${sampleFile} was not written)` : ""}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
