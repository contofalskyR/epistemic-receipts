/**
 * annotation-lib.ts — the parts of the annotation study that run without a database or an export, so they can be
 * unit-tested: sample allocation, reading annotator files, the comparison of the dataset's label with the human
 * label, the share of claims whose source supports them, the bootstrap, and the reports.
 *
 * Two designs share this file:
 *   one annotator, one pass (the study as it is run; owner, 2026-12-23): analyseSingle and renderSingle, used by
 *     annotation-score.ts. No measure of agreement between annotators is computed.
 *   two annotators and adjudication (kept in case a second annotator is added): cohenKappa, disagreements,
 *     readAdjudication, analyse and render, used by kappa.ts.
 * Both compute the comparison with the dataset's label and the source shares with the same two functions
 * (compareWithDataset, supportRate). annotation-sample.ts uses the allocation and the file helpers.
 *
 * The items are numbered in a nested order (nestedOrder; owner, 2026-12-23): the first m items are a stratified
 * sample for every m. The annotator works down the file and stops where he decides; the labelled prefix is the
 * sample (prefixState), and planMargins says what a prefix of that size can show before any label is compared.
 *
 * Nothing here assigns a label. The labels come from the annotator files and, with two annotators, the adjudication file.
 */
import * as crypto from "crypto";
import * as fs from "fs";
import { parse } from "csv-parse/sync";
import { recordsOf } from "./xlsx-lib";

export const AXES = ["RECORDED", "SETTLED", "CONTESTED", "OPEN", "UNRESOLVABLE", "REVERSED", "ABANDONED"] as const;
export const CANNOT_JUDGE = "CANNOT_JUDGE";
export const LABELS: readonly string[] = [...AXES, CANNOT_JUDGE];
const isAxis = (l: string) => (AXES as readonly string[]).includes(l);
/** The status values with few claims: the sample holds a minimum number of each (annotation-draw.ts). */
export const RARE_AXES: readonly string[] = ["CONTESTED", "REVERSED", "OPEN", "ABANDONED", "UNRESOLVABLE"];
/** The second question put to the annotators: does the linked source support the claim text? */
export const SUPPORT = ["YES", "NO", "CANNOT_OPEN"] as const;
const opened = (s: string) => s === "YES" || s === "NO";

// ── Allocation ────────────────────────────────────────────────────────────────

export type Cell = { key: string; size: number; floor?: number };

/**
 * How many items to draw from each cell. Every cell gets min(size, floor) at least and its size at most; between
 * those bounds the allocation is proportional to size^power, scaled so the total is n. A cell may carry its own
 * floor in place of the common one.
 *   power 0  equal allocation with a cap: small cells are taken whole, the rest share what is left equally
 *   power 1  proportional to cell size
 * Deterministic: the same cells and arguments give the same allocation.
 */
export function allocate(cells: readonly Cell[], n: number, power = 0, floor = 0): Map<string, number> {
  if (!Number.isInteger(n) || n < 0) throw new Error(`n must be a whole number, got ${n}`);
  if (!(power >= 0 && power <= 1)) throw new Error(`power must be between 0 and 1, got ${power}`);
  if (!Number.isInteger(floor) || floor < 0) throw new Error(`floor must be a whole number, got ${floor}`);
  if (new Set(cells.map((c) => c.key)).size !== cells.length) throw new Error("allocate: duplicate cell key");
  for (const c of cells) if (!Number.isInteger(c.size) || c.size < 1) throw new Error(`allocate: cell ${c.key} has size ${c.size}`);
  for (const c of cells) if (c.floor !== undefined && (!Number.isInteger(c.floor) || c.floor < 0)) throw new Error(`allocate: cell ${c.key} has floor ${c.floor}`);
  const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  if (n >= sum(cells.map((c) => c.size))) return new Map(cells.map((c) => [c.key, c.size]));
  const lo = cells.map((c) => Math.min(c.size, c.floor ?? floor));
  if (sum(lo) > n) throw new Error(`${cells.some((c) => c.floor !== undefined && c.floor !== floor) ? "the floors (a common floor of " + floor + ", raised for some cells)" : `a floor of ${floor} per cell`} needs ${sum(lo)} items, more than n = ${n}`);
  const share = cells.map((c) => Math.pow(c.size, power));
  const at = (lambda: number) => cells.map((c, i) => Math.min(c.size, Math.max(lo[i], lambda * share[i])));
  let a = 0, b = 1;
  while (sum(at(b)) < n) b *= 2;
  for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (sum(at(m)) < n) a = m; else b = m; }
  const real = at(b);
  const out = real.map((x) => Math.floor(x + 1e-9));
  // Hand out what rounding down left over, largest fraction first; ties go to the larger cell, then by key.
  const order = cells.map((c, i) => i).sort((i, j) => (real[j] - out[j]) - (real[i] - out[i]) || cells[j].size - cells[i].size || (cells[i].key < cells[j].key ? -1 : 1));
  let left = n - sum(out);
  for (let pass = 0; left > 0 && pass < 2; pass++) for (const i of order) { if (left > 0 && out[i] < cells[i].size) { out[i]++; left--; } }
  if (left !== 0 || sum(out) !== n) throw new Error(`allocate: could not reach n = ${n} (got ${sum(out)})`);
  return new Map(cells.map((c, i) => [c.key, out[i]]));
}

export type PartCell = { part: string; key: string; size: number; group: string | null };
export type GroupMinimum = { group: string; available: number; required: number; sampled: number; floor: number };

/**
 * Allocation over several parts of a sample, each with its own number of items, with a minimum for groups of cells
 * that can run across the parts ("at least 30 items labelled CONTESTED, or all there are").
 * Each part is allocated on its own (allocate). Where a group has fewer items than min(groupMin, claims in the
 * group), the floor of that group's cells is raised one item at a time, the same floor in every cell of the group,
 * until the group reaches its minimum. Within a part, what those cells gain comes from the cells above their floor.
 */
export function allocateParts(cells: readonly PartCell[], budgets: Readonly<Record<string, number>>, power: number, floor: number, groupMin: number): { n: Map<string, number>; groups: GroupMinimum[] } {
  if (!Number.isInteger(groupMin) || groupMin < 0) throw new Error(`the group minimum must be a whole number, got ${groupMin}`);
  if (new Set(cells.map((c) => c.key)).size !== cells.length) throw new Error("allocateParts: duplicate cell key");
  const parts = [...new Set(cells.map((c) => c.part))].sort();
  for (const p of parts) if (!Number.isInteger(budgets[p])) throw new Error(`allocateParts: no number of items for part "${p}"`);
  const names = [...new Set(cells.flatMap((c) => (c.group === null ? [] : [c.group])))].sort();
  const floors = new Map(names.map((g) => [g, floor]));
  const run = () => {
    const out = new Map<string, number>();
    for (const p of parts) {
      const mine = cells.filter((c) => c.part === p).map((c) => ({ key: c.key, size: c.size, floor: c.group === null ? floor : floors.get(c.group)! }));
      let got: Map<string, number>;
      try { got = allocate(mine, budgets[p], power, floor); } catch (e) {
        throw new Error(`part "${p}" (${budgets[p]} items): ${e instanceof Error ? e.message : e}${groupMin > 0 ? `; a minimum of ${groupMin} per group does not fit, give the part more items or lower the minimum` : ""}`);
      }
      for (const [k, v] of got) out.set(k, v);
    }
    return out;
  };
  const state = (n: Map<string, number>): GroupMinimum[] => names.map((group) => {
    const mine = cells.filter((c) => c.group === group);
    const available = mine.reduce((s, c) => s + c.size, 0);
    return { group, available, required: Math.min(groupMin, available), sampled: mine.reduce((s, c) => s + n.get(c.key)!, 0), floor: floors.get(group)! };
  });
  let n = run();
  // A floor never has to pass groupMin: at that floor every cell gives groupMin items or all it has.
  for (let round = 0; round <= names.length * (groupMin + 1); round++) {
    const short = state(n).filter((g) => g.sampled < g.required);
    if (!short.length) return { n, groups: state(n) };
    for (const g of short) floors.set(g.group, g.floor + 1);
    n = run();
  }
  throw new Error("allocateParts: the group minimum could not be reached");
}

/** Half-width of a 95 % interval for a stratified proportion, if the proportion were p in every stratum. A planning figure. */
export function plannedHalfWidth(strata: readonly { size: number; n: number }[], p = 0.9): number | null {
  const total = strata.reduce((s, h) => s + h.size, 0);
  if (!total || strata.some((h) => h.n < 1)) return null;
  const variance = strata.reduce((s, h) => s + (h.size / total) ** 2 * ((p * (1 - p)) / h.n) * (1 - h.n / h.size), 0);
  return 1.96 * Math.sqrt(variance);
}

// ── Nested order ──────────────────────────────────────────────────────────────

const md5 = (s: string) => crypto.createHash("md5").update(s).digest("hex");

/** The order in which annotation-draw.ts takes the claims of a stratum: by md5 of "id|seed", then by id. */
export const drawRank = (claimId: string, seed: string) => md5(`${claimId}|${seed}`);

/**
 * The order in which the items of the sample are numbered, such that every prefix is itself a stratified sample
 * with the allocation of the whole sample scaled down (owner, 2026-12-23). Two steps:
 *   1. Within each part of the sample (bulk, curated). Within a stratum the items keep the order of the draw
 *      (drawRank), so the first k items of a stratum are the k claims a draw of k from that stratum would have
 *      taken. The j-th of a stratum's n items stands at (2j − 1) / (2n) on a line from 0 to 1, and the items of the
 *      part are taken along that line. The first p items of a part are then the part's allocation scaled down to
 *      p by the Webster (Sainte-Laguë) divisor rule: every stratum's share is rounded to the nearest whole number
 *      at one common scale. Where many strata round the same way at once (all strata with one item stand at 1/2),
 *      a stratum's count differs from its exact share of p by more than a half; prefixDeviation measures it.
 *   2. The parts are merged the same way: the p-th of a part's items stands at (2p − 1) / (2 × items of the part).
 *      The first m items of the file then hold of each part its share of m rounded to the nearest whole number.
 * Positions are compared as exact fractions. Items on the same position are ordered by a hash of the seed, the
 * name of the stratum (or part) and the rank: it depends on the design alone, not on which claims were drawn and
 * not on any label.
 */
export function nestedOrder<T extends { claimId: string; stratum: string; frame: string }>(rows: readonly T[], seed: string): T[] {
  if (new Set(rows.map((r) => r.claimId)).size !== rows.length) throw new Error("nestedOrder: a claim id occurs twice");
  type Placed = { row: T; num: number; den: number; tie: string; name: string };
  const groups = (xs: readonly T[], by: (r: T) => string) => { const m = new Map<string, T[]>(); for (const r of xs) { if (!m.has(by(r))) m.set(by(r), []); m.get(by(r))!.push(r); } return m; };
  const along = (placed: Placed[]) => placed.sort((a, b) => a.num * b.den - b.num * a.den || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((x) => x.row);
  const place = (ordered: readonly T[], name: string): Placed[] => ordered.map((row, i) => ({ row, num: 2 * i + 1, den: 2 * ordered.length, tie: md5(`${seed}|nested|${name}|${i + 1}`), name }));
  const byDraw = (mine: readonly T[]) => mine.map((row) => ({ row, rk: drawRank(row.claimId, seed) })).sort((a, b) => (a.rk < b.rk ? -1 : a.rk > b.rk ? 1 : a.row.claimId < b.row.claimId ? -1 : 1)).map((x) => x.row);
  const parts = [...groups(rows, (r) => r.frame)].map(([frame, inPart]) => {
    for (const [stratum, mine] of groups(inPart, (r) => r.stratum)) if (rows.some((r) => r.stratum === stratum && r.frame !== frame)) throw new Error(`nestedOrder: stratum "${stratum}" (${mine.length} items) runs across parts`);
    return place(along([...groups(inPart, (r) => r.stratum)].flatMap(([stratum, mine]) => place(byDraw(mine), stratum))), frame);
  });
  return along(parts.flat());
}

/**
 * What a set of labelled items can show, from the design alone: for a part of the sample (or one status value in a
 * part), the labelled items, how many of its strata and claims they cover, and the half-width of a 95 % interval
 * for a share, at the worst case (a share of 50 %) and at 90 %. No label enters, so the figures may be read while
 * labelling and used to decide where to stop.
 */
export type PlanMargin = { set: string; frame: string | null; axis: string | null; items: number; strata: number; strataWithItems: number; claims: number; claimsCovered: number; halfWidth50: number | null; halfWidth90: number | null };

export function planMargins(key: readonly KeyRow[], labelled: readonly KeyRow[]): PlanMargin[] {
  const strata = new Map<string, { frame: string; axis: string; size: number; n: number }>();
  for (const k of key) if (!strata.has(k.stratum)) strata.set(k.stratum, { frame: k.frame, axis: k.modelLabel, size: k.stratumSize, n: 0 });
  for (const k of labelled) strata.get(k.stratum)!.n += 1;
  const all = [...strata.values()];
  const row = (set: string, frame: string | null, axis: string | null): PlanMargin => {
    const mine = all.filter((h) => (frame === null || h.frame === frame) && (axis === null || h.axis === axis));
    const covered = mine.filter((h) => h.n > 0);
    const sum = (hs: typeof mine, f: (h: (typeof mine)[number]) => number) => hs.reduce((s, h) => s + f(h), 0);
    return {
      set, frame, axis, items: sum(mine, (h) => h.n), strata: mine.length, strataWithItems: covered.length, claims: sum(mine, (h) => h.size), claimsCovered: sum(covered, (h) => h.size),
      halfWidth50: covered.length ? plannedHalfWidth(covered, 0.5) : null, halfWidth90: covered.length ? plannedHalfWidth(covered, 0.9) : null,
    };
  };
  const frames = [...new Set(all.map((h) => h.frame))].sort();
  return [
    row("all", null, null),
    ...frames.map((f) => row(f, f, null)),
    ...frames.flatMap((f) => AXES.filter((a) => all.some((h) => h.frame === f && h.axis === a)).map((a) => row(`${f}: ${a}`, f, a))),
  ];
}

/**
 * How far any prefix of the numbered items is from holding each group in proportion: the largest
 * |items of the group among the first m − m × (items of the group) / (items in all)| over every m, in items, for
 * the strata, the parts of the sample and the dataset's labels. A check on nestedOrder; it reads no annotation.
 */
export function prefixDeviation(key: readonly KeyRow[]): { stratum: number; frame: number; label: number } {
  const items = [...key].sort((a, b) => a.item - b.item), n = items.length;
  const worst = (group: (k: KeyRow) => string) => {
    const totals = new Map<string, number>(), seen = new Map<string, number>();
    for (const k of items) totals.set(group(k), (totals.get(group(k)) ?? 0) + 1);
    let max = 0;
    items.forEach((k, i) => {
      seen.set(group(k), (seen.get(group(k)) ?? 0) + 1);
      for (const [g, total] of totals) max = Math.max(max, Math.abs((seen.get(g) ?? 0) - ((i + 1) * total) / n));
    });
    return max;
  };
  return { stratum: worst((k) => k.stratum), frame: worst((k) => k.frame), label: worst((k) => k.modelLabel) };
}

/**
 * Where the annotator stands in the file. The sample is the labelled prefix: items 1 to `last`, each with a label
 * and, where the item lists a source, an answer about it. `gaps` are items before the last labelled one that have
 * no label; `noSourceAnswer` are labelled items that list a source and have no answer about it.
 */
export type PrefixState = { items: number; labelled: number; last: number; gaps: number[]; noSourceAnswer: number[] };

export function prefixState(key: readonly KeyRow[], labels: ReadonlyMap<string, Annotation>): PrefixState {
  const items = [...key].sort((a, b) => a.item - b.item);
  items.forEach((k, i) => { if (k.item !== i + 1) throw new Error(`the key's items are not numbered 1 to ${key.length} (item ${k.item} stands at place ${i + 1})`); });
  const has = (k: KeyRow) => labels.has(k.claimId);
  const last = items.reduce((m, k) => (has(k) ? k.item : m), 0);
  return {
    items: key.length, labelled: items.filter(has).length, last,
    gaps: items.filter((k) => k.item < last && !has(k)).map((k) => k.item),
    noSourceAnswer: items.filter((k) => has(k) && k.sourcesTotal > 0 && labels.get(k.claimId)!.supports === "").map((k) => k.item),
  };
}

// ── CSV ───────────────────────────────────────────────────────────────────────

/** A spreadsheet treats a cell that starts with = + - @ as a formula; a leading apostrophe makes it text. For display columns only. */
export const guardFormula = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

export function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 text. `bom` puts a byte-order mark first so that Excel reads the file as UTF-8. */
export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[], bom = false): string {
  return (bom ? "\uFEFF" : "") + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Reads a CSV with a header row. The delimiter (comma, semicolon or tab) is the one under which the required columns appear. */
export function readCsv(file: string, required: readonly string[]): Record<string, string>[] {
  const text = fs.readFileSync(file, "utf8");
  const first = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  const names = (d: string) => first.split(d).map((c) => c.trim().replace(/^"|"$/g, ""));
  const delimiter = [",", ";", "\t"].find((d) => required.every((r) => names(d).includes(r)));
  if (!delimiter) throw new Error(`${file}: the first row must name the columns ${required.join(", ")}; it reads: ${first.slice(0, 160)}`);
  return parse(text, { bom: true, columns: (h: string[]) => h.map((c) => c.trim()), delimiter, skip_empty_lines: true, relax_column_count: true }) as Record<string, string>[];
}

export const sha256 = (file: string) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/**
 * A table with a header row: a CSV file or, for a name that ends in .xlsx, the first sheet of the workbook whose
 * first row names the required columns (the filled annotation.xlsx of the review packet; owner, 2026-12-25).
 */
export function readTable(file: string, required: readonly string[]): Record<string, string>[] {
  if (!/\.xlsx$/i.test(file)) return readCsv(file, required);
  const found = recordsOf(fs.readFileSync(file), required);
  if (!found) throw new Error(`${file}: no sheet whose first row names the columns ${required.join(", ")}`);
  return found.records;
}

/**
 * The checksum that stands for an annotator's file. For a CSV file it is the file's own. A workbook's bytes change
 * each time it is saved, so for a workbook it is the checksum of its rows as text: claim id, label, answer, note.
 */
export function labelsChecksum(file: string): string {
  if (!/\.xlsx$/i.test(file)) return sha256(file);
  const rows = readTable(file, ["claim_id", "annotator_label", "source_supports"]);
  const text = toCsv(["claim_id", "annotator_label", "source_supports", "notes"], rows.map((r) => [r.claim_id ?? "", (r.annotator_label ?? "").trim(), (r.source_supports ?? "").trim(), (r.notes ?? "").trim()]));
  return crypto.createHash("sha256").update(text).digest("hex");
}

// ── Key and annotator files ───────────────────────────────────────────────────

/**
 * `enriched`: the claim is marked enrichedTrajectory in the release (a claim of a bulk importer for which a language
 * model drafted a per-claim script; not every script added a status row). `stratumEnriched`: the claims so marked
 * among the `stratumSize` claims of the item's stratum, so that the bulk part can be weighted with and without them.
 * `unverified`: the claim has a status row that the release flags unverifiedEnrichment (a row an enrichment script
 * wrote and whose source, when checked, did not bear it out). Such an item keeps its place in the sample; the report
 * lists these items apart, as plain counts. The field is set only where it is true; a key written before the release
 * carried the flag has no such column, and every item then reads as not flagged.
 */
export type KeyRow = { item: number; claimId: string; frame: string; stratum: string; stratumSize: number; stratumSample: number; modelLabel: string; pipeline: string; domain: string; sourcesTotal: number; enriched: boolean; stratumEnriched: number; unverified?: boolean };
export const KEY_COLUMNS = ["item", "claim_id", "frame", "stratum", "stratum_size", "stratum_sample", "model_label", "pipeline", "domain", "sources_total", "enriched_trajectory", "stratum_enriched", "unverified_enrichment"] as const;
/** The columns a key must have. `unverified_enrichment` came with the release of 2026-12-25 and may be missing in an older key. */
const KEY_REQUIRED = KEY_COLUMNS.filter((c) => c !== "unverified_enrichment");
export const keyRecord = (k: KeyRow) => [k.item, k.claimId, k.frame, k.stratum, k.stratumSize, k.stratumSample, k.modelLabel, k.pipeline, k.domain, k.sourcesTotal, k.enriched ? "yes" : "no", k.stratumEnriched, k.unverified ? "yes" : "no"];

export function readKey(file: string): KeyRow[] {
  const raw = readCsv(file, KEY_REQUIRED);
  const rows: KeyRow[] = raw.map((r) => ({
    item: Number(r.item), claimId: r.claim_id, frame: r.frame, stratum: r.stratum, stratumSize: Number(r.stratum_size), stratumSample: Number(r.stratum_sample),
    modelLabel: r.model_label, pipeline: r.pipeline, domain: r.domain, sourcesTotal: Number(r.sources_total),
    enriched: r.enriched_trajectory === "yes", stratumEnriched: Number(r.stratum_enriched), ...(r.unverified_enrichment === "yes" ? { unverified: true } : {}),
  }));
  const problems: string[] = [];
  if (!rows.length) problems.push("no rows");
  if (new Set(rows.map((r) => r.claimId)).size !== rows.length) problems.push("a claim id occurs twice");
  const perStratum = new Map<string, number>(), enrichedItems = new Map<string, number>();
  raw.forEach((r, i) => { if (r.enriched_trajectory !== "yes" && r.enriched_trajectory !== "no") problems.push(`item ${rows[i].item}: enriched_trajectory "${r.enriched_trajectory}" is not yes or no`); });
  raw.forEach((r, i) => { if (r.unverified_enrichment !== undefined && r.unverified_enrichment !== "yes" && r.unverified_enrichment !== "no") problems.push(`item ${rows[i].item}: unverified_enrichment "${r.unverified_enrichment}" is not yes or no`); });
  for (const r of rows) {
    perStratum.set(r.stratum, (perStratum.get(r.stratum) ?? 0) + 1);
    if (r.enriched) enrichedItems.set(r.stratum, (enrichedItems.get(r.stratum) ?? 0) + 1);
    if (r.enriched && r.frame !== "bulk") problems.push(`item ${r.item}: enriched_trajectory is yes outside the bulk part`);
    if (r.unverified && !r.enriched) problems.push(`item ${r.item}: unverified_enrichment is yes on a claim that is not marked enriched_trajectory`);
    if (!(Number.isInteger(r.stratumEnriched) && r.stratumEnriched >= 0 && r.stratumEnriched <= r.stratumSize)) problems.push(`item ${r.item}: stratum_enriched ${r.stratumEnriched} of ${r.stratumSize}`);
    if (!r.claimId) problems.push(`item ${r.item}: no claim id`);
    if (!isAxis(r.modelLabel)) problems.push(`item ${r.item}: model_label "${r.modelLabel}" is not a status value`);
    if (!(Number.isInteger(r.sourcesTotal) && r.sourcesTotal >= 0)) problems.push(`item ${r.item}: sources_total is not a count`);
    if (!(Number.isInteger(r.stratumSize) && Number.isInteger(r.stratumSample) && r.stratumSample >= 1 && r.stratumSize >= r.stratumSample)) problems.push(`item ${r.item}: stratum sizes ${r.stratumSize} / ${r.stratumSample}`);
  }
  for (const r of rows) if (perStratum.get(r.stratum) !== r.stratumSample) { problems.push(`stratum "${r.stratum}": ${perStratum.get(r.stratum)} rows, stratum_sample says ${r.stratumSample}`); break; }
  for (const r of rows) {
    const marked = enrichedItems.get(r.stratum) ?? 0, plain = perStratum.get(r.stratum)! - marked;
    if (marked > r.stratumEnriched || plain > r.stratumSize - r.stratumEnriched) { problems.push(`stratum "${r.stratum}": ${marked} enriched and ${plain} other items, from ${r.stratumEnriched} and ${r.stratumSize - r.stratumEnriched} claims`); break; }
  }
  if (problems.length) throw new Error(`${file}: ${problems.slice(0, 8).join("; ")}`);
  return rows;
}

/**
 * What a new draw may change in the key of a sample that is already with the annotator, when the release it was
 * drawn from has been exported again: the number of claims in a stratum (`stratum_size`, `stratum_enriched`) and the
 * flag of the enrichment check (`unverified_enrichment`). Nothing else: the items, their numbers, their strata, the
 * number sampled per stratum, the dataset's labels and the source counts must be the ones in the key that is there.
 * `problems` is empty when that holds; `strata` lists the strata whose size changed.
 */
export function rebaseDifference(before: readonly KeyRow[], after: readonly KeyRow[]) {
  const fixed = (k: KeyRow) => JSON.stringify([k.item, k.claimId, k.frame, k.stratum, k.stratumSample, k.modelLabel, k.pipeline, k.domain, k.sourcesTotal, k.enriched]);
  const old = new Map(before.map((k) => [k.claimId, k]));
  const problems: string[] = [];
  if (before.length !== after.length) problems.push(`the key holds ${before.length} items, the draw gives ${after.length}`);
  const missing = after.filter((k) => !old.has(k.claimId)).length;
  if (missing) problems.push(`${missing} item(s) of the draw are not in the key`);
  const moved = after.filter((k) => old.has(k.claimId) && fixed(old.get(k.claimId)!) !== fixed(k));
  if (moved.length) problems.push(`${moved.length} item(s) differ in their number, stratum, label, importer, domain or sources (first: item ${moved[0].item})`);
  const strata = new Map<string, { stratum: string; sizeBefore: number; sizeAfter: number; enrichedBefore: number; enrichedAfter: number }>();
  for (const k of after) {
    const o = old.get(k.claimId);
    if (o && (o.stratumSize !== k.stratumSize || o.stratumEnriched !== k.stratumEnriched)) strata.set(k.stratum, { stratum: k.stratum, sizeBefore: o.stratumSize, sizeAfter: k.stratumSize, enrichedBefore: o.stratumEnriched, enrichedAfter: k.stratumEnriched });
  }
  return {
    problems, strata: [...strata.values()].sort((a, b) => a.stratum.localeCompare(b.stratum)),
    unverifiedBefore: before.filter((k) => k.unverified).length, unverifiedAfter: after.filter((k) => k.unverified).length,
  };
}

/**
 * --refresh-texts: a correction changed the text of claims in the database, and the release was exported again.
 * The annotator's file as it is (`before`) against the file that the draw from the new export gives (`after`), row
 * by row. Every column but claim_text has to be the same on every row, and a text may differ only on a claim of an
 * importer named in `importers`. Returns what is wrong (at most 20 lines of it), and the items whose text changed
 * with the lengths of the two texts. No text is returned.
 */
export function refreshDifference(header: readonly string[], before: readonly Record<string, string>[], after: readonly Record<string, string>[], pipelineOf: (claimId: string) => string | undefined, importers: readonly string[]) {
  const problems: string[] = [];
  const changed: { item: number; claimId: string; pipeline: string; charactersBefore: number; charactersAfter: number }[] = [];
  if (before.length !== after.length) problems.push(`sample.csv holds ${before.length} items, the draw gives ${after.length}`);
  for (let i = 0; i < Math.min(before.length, after.length); i++) {
    const o = before[i], n = after[i];
    const other = header.filter((c) => c !== "claim_text" && (o[c] ?? "") !== (n[c] ?? ""));
    if (other.length) { problems.push(`row ${i + 1} (item ${o.item}): ${other.join(", ")} would change`); continue; }
    if ((o.claim_text ?? "") === (n.claim_text ?? "")) continue;
    const pipeline = pipelineOf(n.claim_id) ?? "";
    if (!importers.includes(pipeline)) problems.push(`item ${n.item}: the text of a claim of ${pipeline || "an importer the key does not name"} would change`);
    else changed.push({ item: Number(n.item), claimId: n.claim_id, pipeline, charactersBefore: (o.claim_text ?? "").length, charactersAfter: (n.claim_text ?? "").length });
  }
  return { problems: problems.slice(0, 20), problemCount: problems.length, changed };
}

/** "settled" → SETTLED, "cannot judge" → CANNOT_JUDGE, blank → "", anything else → null. */
export function normaliseLabel(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (s === "") return "";
  return LABELS.includes(s) ? s : null;
}

/** "yes" → YES, "cannot open" → CANNOT_OPEN, blank → "", anything else → null. */
export function normaliseSupport(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (s === "") return "";
  return (SUPPORT as readonly string[]).includes(s) ? s : null;
}

/** `supports` is YES, NO or CANNOT_OPEN, and "" where the item lists no source (or the answer is still missing). */
export type Annotation = { label: string; notes: string; supports: string };

/**
 * One annotator's file, a CSV file or a workbook (readTable): columns claim_id, annotator_label and source_supports
 * (notes is optional; other columns are ignored). It must hold every item of the key once and nothing else, with a valid label on every row and, on every
 * row that lists a source, an answer to "does the source support the claim" (yes / no / cannot open). A row without
 * a source keeps that cell empty. Any problem stops the run; `allowIncomplete` lets blank labels and blank answers
 * through (a row without a label is left out of every count, a blank answer out of the source counts).
 */
export function readAnnotations(file: string, key: readonly KeyRow[], allowIncomplete = false): Map<string, Annotation> {
  const rows = readTable(file, ["claim_id", "annotator_label", "source_supports"]);
  const byId = new Map(key.map((k) => [k.claimId, k]));
  const out = new Map<string, Annotation>();
  const seen = new Set<string>();
  const unknownIds: string[] = [], twice: string[] = [], badLabels: string[] = [], badSupports: string[] = [], blanks: string[] = [], blankSupports: string[] = [], unlinked: string[] = [];
  rows.forEach((r, i) => {
    const id = (r.claim_id ?? "").trim(), k = byId.get(id);
    if (!k) { unknownIds.push(`row ${i + 2}: "${id}"`); return; }
    if (seen.has(id)) { twice.push(id); return; }
    seen.add(id);
    const label = normaliseLabel(r.annotator_label), supports = normaliseSupport(r.source_supports);
    if (label === null) { badLabels.push(`row ${i + 2}: "${r.annotator_label}"`); return; }
    if (supports === null) { badSupports.push(`row ${i + 2}: "${r.source_supports}"`); return; }
    if (label === "") { blanks.push(id); return; }
    const linked = k.sourcesTotal > 0;
    if (!linked && opened(supports)) { unlinked.push(`row ${i + 2}: ${id}`); return; }
    if (linked && supports === "") blankSupports.push(id);
    out.set(id, { label, notes: (r.notes ?? "").trim(), supports: linked ? supports : "" });
  });
  const missing = key.filter((k) => !seen.has(k.claimId)).map((k) => k.claimId);
  const problems: string[] = [];
  const some = (xs: string[]) => `${xs.slice(0, 5).join(", ")}${xs.length > 5 ? ", …" : ""}`;
  if (unknownIds.length) problems.push(`${unknownIds.length} row(s) with a claim id that is not in the key (${some(unknownIds)})`);
  if (twice.length) problems.push(`${twice.length} claim id(s) more than once (${some(twice)})`);
  if (badLabels.length) problems.push(`${badLabels.length} label(s) outside the vocabulary (${some(badLabels)}); allowed: ${LABELS.join(", ")}`);
  if (badSupports.length) problems.push(`${badSupports.length} source_supports value(s) outside the vocabulary (${some(badSupports)}); allowed: yes, no, cannot open`);
  if (unlinked.length) problems.push(`source_supports says yes or no on ${unlinked.length} item(s) that list no source (${some(unlinked)}); leave it empty there`);
  if (missing.length) problems.push(`${missing.length} item(s) of the key are not in the file (${some(missing)})`);
  if (blanks.length && !allowIncomplete) problems.push(`${blanks.length} item(s) have no label yet (${some(blanks)})`);
  if (blankSupports.length && !allowIncomplete) problems.push(`${blankSupports.length} item(s) with a source have no source_supports answer yet (${some(blankSupports)})`);
  if (problems.length) throw new Error(`${file}: ${problems.join("; ")}`);
  return out;
}

// ── Agreement ─────────────────────────────────────────────────────────────────

export type Kappa = { n: number; agreement: number | null; expected: number | null; kappa: number | null; categories: string[]; table: number[][] };

/** Cohen's kappa for two raters over nominal categories. With weights, every proportion is weighted. kappa is null when undefined. */
export function cohenKappa(pairs: readonly (readonly [string, string])[], weights?: readonly number[]): Kappa {
  const used = new Set(pairs.flat());
  const categories = [...LABELS.filter((l) => used.has(l)), ...[...used].filter((l) => !LABELS.includes(l)).sort()];
  const index = new Map(categories.map((c, i) => [c, i]));
  const table = categories.map(() => categories.map(() => 0));
  pairs.forEach(([a, b], i) => { table[index.get(a)!][index.get(b)!] += weights ? weights[i] : 1; });
  const total = table.flat().reduce((s, x) => s + x, 0);
  if (!total) return { n: 0, agreement: null, expected: null, kappa: null, categories, table };
  const agreement = categories.reduce((s, _c, i) => s + table[i][i], 0) / total;
  const expected = categories.reduce((s, _c, i) => s + (table[i].reduce((x, y) => x + y, 0) / total) * (table.reduce((x, row) => x + row[i], 0) / total), 0);
  return { n: pairs.length, agreement, expected, kappa: expected >= 1 - 1e-12 ? null : (agreement - expected) / (1 - expected), categories, table };
}

// ── Dataset label against the human label ─────────────────────────────────────

export type Judged = { stratum: string; stratumSize: number; model: string; human: string };
export type AxisScore = { axis: string; modelItems: number; humanItems: number; agree: number; precision: number | null; recall: number | null };
export type Score = { n: number; accuracy: number | null; accuracyUnweighted: number | null; axes: AxisScore[]; matrix: number[][] };

/**
 * Precision and recall of the dataset's label per status value, and overall agreement, weighted to the population:
 * an item counts for (claims in its stratum) / (judged items of that stratum). `matrix` holds plain counts,
 * dataset label in rows and human label in columns, in the order of AXES.
 */
export function score(items: readonly Judged[]): Score {
  const judgedIn = new Map<string, number>();
  for (const it of items) judgedIn.set(it.stratum, (judgedIn.get(it.stratum) ?? 0) + 1);
  const index = new Map<string, number>(AXES.map((a, i) => [a, i]));
  const matrix = AXES.map(() => AXES.map(() => 0));
  const weighted = AXES.map(() => AXES.map(() => 0));
  for (const it of items) {
    const i = index.get(it.model), j = index.get(it.human);
    if (i === undefined || j === undefined) throw new Error(`score: "${it.model}" / "${it.human}" is not a status value`);
    matrix[i][j] += 1;
    weighted[i][j] += it.stratumSize / judgedIn.get(it.stratum)!;
  }
  const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
  const total = weighted.flat().reduce((s, x) => s + x, 0);
  const diagonal = (m: number[][]) => AXES.reduce((s, _a, i) => s + m[i][i], 0);
  return {
    n: items.length,
    accuracy: ratio(diagonal(weighted), total),
    accuracyUnweighted: ratio(diagonal(matrix), items.length),
    axes: AXES.map((axis, i) => ({
      axis,
      modelItems: matrix[i].reduce((s, x) => s + x, 0),
      humanItems: matrix.reduce((s, row) => s + row[i], 0),
      agree: matrix[i][i],
      precision: ratio(weighted[i][i], weighted[i].reduce((s, x) => s + x, 0)),
      recall: ratio(weighted[i][i], weighted.reduce((s, row) => s + row[i], 0)),
    })),
    matrix,
  };
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────

/** A seeded generator (mulberry32 on an FNV-1a hash of the seed), so intervals can be reproduced. */
export function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Interval = { lo: number; hi: number } | null;

/**
 * Percentile intervals (95 %) from a bootstrap that resamples items within their stratum. `stat` returns one or more
 * numbers; a component that is undefined (null) in more than a tenth of the replicates gets no interval.
 */
export function bootstrap<T extends { stratum: string }>(items: readonly T[], stat: (sample: readonly T[]) => (number | null)[], replicates: number, seed: string): Interval[] {
  const width = stat(items).length;
  if (!items.length || replicates < 1) return Array.from({ length: width }, () => null);
  const strata = new Map<string, T[]>();
  for (const it of items) { if (!strata.has(it.stratum)) strata.set(it.stratum, []); strata.get(it.stratum)!.push(it); }
  const groups = [...strata.keys()].sort().map((k) => strata.get(k)!);
  const next = rng(seed);
  const values: number[][] = Array.from({ length: width }, () => []);
  for (let r = 0; r < replicates; r++) {
    const sample: T[] = [];
    for (const g of groups) for (let i = 0; i < g.length; i++) sample.push(g[Math.floor(next() * g.length)]);
    stat(sample).forEach((v, i) => { if (v !== null && Number.isFinite(v)) values[i].push(v); });
  }
  const quantile = (xs: number[], q: number) => { const pos = (xs.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo); };
  return values.map((xs) => { if (xs.length < 0.9 * replicates) return null; xs.sort((x, y) => x - y); return { lo: quantile(xs, 0.025), hi: quantile(xs, 0.975) }; });
}

// ── The study ─────────────────────────────────────────────────────────────────

/** An item on which the annotators differ: in the label (`label`), in the answer about the source (`supports`), or in both. */
export type Disagreement = { item: number; claimId: string; a: string; notesA: string; b: string; notesB: string; supportsA: string; supportsB: string; label: boolean; supports: boolean };

export function disagreements(key: readonly KeyRow[], a: Map<string, Annotation>, b: Map<string, Annotation>): Disagreement[] {
  return key.flatMap((k) => {
    const x = a.get(k.claimId), y = b.get(k.claimId);
    if (!x || !y) return [];
    const label = x.label !== y.label, supports = x.supports !== "" && y.supports !== "" && x.supports !== y.supports;
    return label || supports ? [{ item: k.item, claimId: k.claimId, a: x.label, notesA: x.notes, b: y.label, notesB: y.notes, supportsA: x.supports, supportsB: y.supports, label, supports }] : [];
  }).sort((p, q) => p.item - q.item);
}

export const ADJUDICATION_COLUMNS = ["item", "claim_id", "label_a", "notes_a", "label_b", "notes_b", "adjudicated_label", "supports_a", "supports_b", "adjudicated_supports", "notes"] as const;
const supportText = (s: string) => s.toLowerCase().replace(/_/g, " ");
const agreedSupports = (d: Disagreement) => (d.supportsA === d.supportsB ? d.supportsA : "");

/** The rows of a new adjudication sheet. A cell on which the annotators do not differ is filled in already; the adjudicator fills the empty ones. */
export function adjudicationRows(open: readonly Disagreement[]): (string | number)[][] {
  return open.map((d) => [d.item, d.claimId, d.a, d.notesA, d.b, d.notesB, d.label ? "" : d.a, supportText(d.supportsA), supportText(d.supportsB), d.supports ? "" : supportText(agreedSupports(d)), ""]);
}

export type Adjudicated = { label: string; supports: string };

/** The adjudication file must settle exactly the current disagreements; a file made for other answers is refused. */
export function readAdjudication(file: string, open: readonly Disagreement[]): Map<string, Adjudicated> {
  const rows = readCsv(file, ["claim_id", "label_a", "label_b", "adjudicated_label", "supports_a", "supports_b", "adjudicated_supports"]);
  const want = new Map(open.map((d) => [d.claimId, d]));
  const out = new Map<string, Adjudicated>();
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const at = `row ${i + 2}`, id = (r.claim_id ?? "").trim(), d = want.get(id);
    if (!d) { problems.push(`${at}: "${id}" is not a current disagreement`); return; }
    if (out.has(id)) { problems.push(`${at}: "${id}" occurs twice`); return; }
    if (normaliseLabel(r.label_a) !== d.a || normaliseLabel(r.label_b) !== d.b) { problems.push(`${at}: the labels in the file (${r.label_a} / ${r.label_b}) are not the annotators' current labels (${d.a} / ${d.b})`); return; }
    if (normaliseSupport(r.supports_a) !== d.supportsA || normaliseSupport(r.supports_b) !== d.supportsB) { problems.push(`${at}: the source answers in the file (${r.supports_a} / ${r.supports_b}) are not the annotators' current answers (${supportText(d.supportsA)} / ${supportText(d.supportsB)})`); return; }
    const label = normaliseLabel(r.adjudicated_label), supports = normaliseSupport(r.adjudicated_supports), agreed = agreedSupports(d);
    if (d.label && !label) { problems.push(`${at}: adjudicated_label "${r.adjudicated_label ?? ""}" is ${label === "" ? "blank" : "outside the vocabulary"}`); return; }
    if (!d.label && label !== "" && label !== d.a) { problems.push(`${at}: the annotators agree on ${d.a}; adjudicated_label must stay ${d.a} or empty`); return; }
    if (d.supports && !supports) { problems.push(`${at}: adjudicated_supports "${r.adjudicated_supports ?? ""}" is ${supports === "" ? "blank" : "not yes, no or cannot open"}`); return; }
    if (!d.supports && supports !== "" && supports !== agreed) { problems.push(`${at}: the annotators do not differ on the source; adjudicated_supports must stay ${agreed ? `"${supportText(agreed)}"` : "empty"}`); return; }
    out.set(id, { label: d.label ? label! : d.a, supports: d.supports ? supports! : agreed });
  });
  const missing = open.filter((d) => !out.has(d.claimId)).length;
  if (missing && !problems.length) problems.push(`${missing} disagreement(s) are not in the file`);
  if (problems.length) throw new Error(`${file}: ${problems.slice(0, 8).join("; ")}${problems.length > 8 ? `; and ${problems.length - 8} more` : ""}`);
  return out;
}

export type AgreementRow = { set: string; items: number; bothStatus: number; cannotJudge: number; agreement: number | null; kappa: number | null; kappaCi: Interval; kappaWithCannotJudge: number | null; kappaWeighted: number | null };
export type ComparisonRow = {
  set: string; judged: number; cannotJudge: number; accuracy: number | null; accuracyCi: Interval; accuracyUnweighted: number | null;
  axes: (AxisScore & { precisionCi: Interval; recallCi: Interval })[]; matrix: number[][]; strataWithoutJudgedItems: { stratum: string; size: number }[];
};
/** Agreement on "does the source support the claim", over the items that list a source and that both annotators answered. */
export type SupportAgreementRow = { set: string; answered: number; bothOpened: number; eitherCannotOpen: number; agreement: number | null; kappa: number | null; kappaCi: Interval; kappaWithCannotOpen: number | null; kappaWeighted: number | null };
/** The final answers. `rate` is the share of YES among the items whose source was opened; both shares are weighted to the release. */
export type SupportRateRow = {
  set: string; answered: number; cannotOpen: number; cannotOpenShare: number | null; cannotOpenCi: Interval;
  opened: number; supported: number; rate: number | null; rateCi: Interval; rateUnweighted: number | null;
};
/** The bulk part without the claims marked enrichedTrajectory, and those claims alone (KeyRow.enriched). */
export const BULK_NOT_ENRICHED = "bulk-not-enriched", BULK_ENRICHED = "bulk-enriched";
export type Study = {
  items: number; replicates: number; seed: string; frames: string[];
  /** Items of the bulk part that are marked enrichedTrajectory. When there are any, the bulk part is also reported without them and for them alone. */
  enrichedBulkItems: number;
  agreement: AgreementRow[]; table: { categories: string[]; counts: number[][] };
  disagreements: Disagreement[]; adjudicated: boolean; comparison: ComparisonRow[];
  support: { withSource: number; withoutSource: number; agreement: SupportAgreementRow[]; rates: SupportRateRow[] };
};

// A set of items, and the number of claims an item's stratum holds for that set (the stratum size, unless the set
// is the bulk part without the enriched claims, or the enriched claims alone).
type SetDef = { set: string; keep: (k: KeyRow) => boolean; size?: (k: KeyRow) => number };

/**
 * The sets every table reports: all labelled items, each part of the sample and, when the bulk part holds enriched
 * claims, the bulk part without them and those claims alone. `rowsOf` gives the items of a set, each with the
 * stratum size that holds for that set.
 */
function studySets(labelled: readonly KeyRow[], frames: readonly string[]): { enrichedBulkItems: number; sets: SetDef[]; rowsOf: (d: SetDef) => KeyRow[] } {
  const enrichedBulkItems = labelled.filter((k) => k.frame === "bulk" && k.enriched).length;
  const sets: SetDef[] = [{ set: "all", keep: () => true }, ...frames.flatMap((f): SetDef[] => [
    { set: f, keep: (k) => k.frame === f },
    ...(f === "bulk" && enrichedBulkItems > 0 ? [
      { set: BULK_NOT_ENRICHED, keep: (k: KeyRow) => k.frame === "bulk" && !k.enriched, size: (k: KeyRow) => k.stratumSize - k.stratumEnriched },
      { set: BULK_ENRICHED, keep: (k: KeyRow) => k.frame === "bulk" && k.enriched, size: (k: KeyRow) => k.stratumEnriched },
    ] : []),
  ])];
  const rowsOf = (d: SetDef): KeyRow[] => labelled.filter(d.keep).map((k) => (d.size ? { ...k, stratumSize: d.size(k) } : k));
  return { enrichedBulkItems, sets, rowsOf };
}

/** What each item stands for: the claims of its stratum divided by the items of that stratum among `rows`. */
function stratumWeights(rows: readonly KeyRow[]): number[] {
  const n = new Map<string, number>();
  for (const k of rows) n.set(k.stratum, (n.get(k.stratum) ?? 0) + 1);
  return rows.map((k) => k.stratumSize / n.get(k.stratum)!);
}

/**
 * The dataset's label against the final human label of each item, for one set of items. `human` gives that label:
 * a status value, or CANNOT_JUDGE, which leaves the item out of the comparison and is counted.
 */
function compareWithDataset(set: string, rows: readonly KeyRow[], human: (k: KeyRow) => string, replicates: number, seed: string): ComparisonRow {
  const judged: (Judged & { claimId: string })[] = rows.filter((k) => isAxis(human(k))).map((k) => ({ claimId: k.claimId, stratum: k.stratum, stratumSize: k.stratumSize, model: k.modelLabel, human: human(k) }));
  const s = score(judged);
  const cis = bootstrap(judged, (sample) => { const r = score(sample); return [r.accuracy, ...r.axes.flatMap((x) => [x.precision, x.recall])]; }, replicates, `${seed}|score|${set}`);
  const present = new Set(judged.map((j) => j.stratum));
  const empty = new Map<string, number>();
  for (const k of rows) if (!present.has(k.stratum)) empty.set(k.stratum, k.stratumSize);
  return {
    set, judged: judged.length, cannotJudge: rows.length - judged.length, accuracy: s.accuracy, accuracyCi: cis[0], accuracyUnweighted: s.accuracyUnweighted,
    axes: s.axes.map((x, i) => ({ ...x, precisionCi: cis[1 + 2 * i], recallCi: cis[2 + 2 * i] })), matrix: s.matrix,
    strataWithoutJudgedItems: [...empty].map(([stratum, size]) => ({ stratum, size })).sort((p, q) => (p.stratum < q.stratum ? -1 : 1)),
  };
}

/**
 * The share of claims whose listed source supports them, for one set of items. `answer` gives the final answer of
 * an item: YES, NO, CANNOT_OPEN, or "" where there is none (the item lists no source, or the answer is missing).
 * An item stands for (claims of its stratum) / (labelled items of that stratum in the set), whether or not it lists
 * a source: the shares are then ratios of estimated claim counts in the release.
 */
function supportRate(set: string, rows: readonly KeyRow[], answer: (k: KeyRow) => string, replicates: number, seed: string): SupportRateRow {
  const w = stratumWeights(rows);
  const items = rows.map((k, i) => ({ stratum: k.stratum, w: w[i], answer: answer(k) }));
  const shares = (sample: readonly { w: number; answer: string }[]) => {
    let yes = 0, seen = 0, cannot = 0, answered = 0;
    for (const it of sample) {
      if (it.answer === "") continue;
      answered += it.w;
      if (it.answer === "CANNOT_OPEN") cannot += it.w; else { seen += it.w; if (it.answer === "YES") yes += it.w; }
    }
    return [seen > 0 ? yes / seen : null, answered > 0 ? cannot / answered : null];
  };
  const [rate, cannotOpenShare] = shares(items);
  const [rateCi, cannotOpenCi] = bootstrap(items, shares, replicates, `${seed}|support|${set}`);
  const count = (f: (answer: string) => boolean) => items.filter((it) => f(it.answer)).length;
  const seenItems = count(opened), supported = count((x) => x === "YES");
  return {
    set, answered: count((x) => x !== ""), cannotOpen: count((x) => x === "CANNOT_OPEN"), cannotOpenShare, cannotOpenCi,
    opened: seenItems, supported, rate, rateCi, rateUnweighted: seenItems ? supported / seenItems : null,
  };
}

/**
 * The whole analysis for two annotators. Agreement between them is always computed, for the status label and for the
 * answer about the source. The comparison of the dataset's label with the human label, and the share of claims whose
 * source supports them, need a final answer for every item, so they are computed only when every disagreement has
 * been adjudicated (`adjudicated` given) or there is none.
 */
export function analyse(key: readonly KeyRow[], a: Map<string, Annotation>, b: Map<string, Annotation>, adjudicated: Map<string, Adjudicated> | null, replicates = 2000, seed = "er-annotation-2026"): Study {
  const frames = [...new Set(key.map((k) => k.frame))].sort();
  const both = key.filter((k) => a.has(k.claimId) && b.has(k.claimId));
  const { enrichedBulkItems, sets, rowsOf } = studySets(both, frames);
  const pair = (k: KeyRow): [string, string] => [a.get(k.claimId)!.label, b.get(k.claimId)!.label];
  const supportPair = (k: KeyRow): [string, string] => [a.get(k.claimId)!.supports, b.get(k.claimId)!.supports];
  const weight = stratumWeights;

  const agreement = sets.map((d): AgreementRow => {
    const set = d.set, rows = rowsOf(d);
    const status = rows.filter((k) => pair(k).every(isAxis));
    const plain = cohenKappa(status.map(pair));
    const [kappaCi] = bootstrap(status, (s) => [cohenKappa(s.map(pair)).kappa], replicates, `${seed}|kappa|${set}`);
    return {
      set, items: rows.length, bothStatus: status.length, cannotJudge: rows.length - status.length, agreement: plain.agreement, kappa: plain.kappa, kappaCi,
      kappaWithCannotJudge: cohenKappa(rows.map(pair)).kappa, kappaWeighted: cohenKappa(status.map(pair), weight(status)).kappa,
    };
  });
  const supportAgreement = sets.map((d): SupportAgreementRow => {
    const set = d.set, rows = rowsOf(d).filter((k) => supportPair(k).every((x) => x !== ""));
    const two = rows.filter((k) => supportPair(k).every(opened));
    const plain = cohenKappa(two.map(supportPair));
    const [kappaCi] = bootstrap(two, (s) => [cohenKappa(s.map(supportPair)).kappa], replicates, `${seed}|support-kappa|${set}`);
    return {
      set, answered: rows.length, bothOpened: two.length, eitherCannotOpen: rows.length - two.length, agreement: plain.agreement, kappa: plain.kappa, kappaCi,
      kappaWithCannotOpen: cohenKappa(rows.map(supportPair)).kappa, kappaWeighted: cohenKappa(two.map(supportPair), weight(two)).kappa,
    };
  });
  const whole = cohenKappa(both.map(pair));
  const open = disagreements(key, a, b);
  const done = open.length === 0 || (adjudicated !== null && open.every((d) => adjudicated.has(d.claimId)));

  // The final answers: the one both annotators gave, or the adjudicated one where they differed.
  const finalLabel = (k: KeyRow) => (a.get(k.claimId)!.label === b.get(k.claimId)!.label ? a.get(k.claimId)!.label : adjudicated!.get(k.claimId)!.label);
  const finalSupports = (k: KeyRow) => { const [x, y] = supportPair(k); return x === "" || y === "" ? "" : x === y ? x : adjudicated!.get(k.claimId)!.supports; };
  const comparison = !done ? [] : sets.map((d) => compareWithDataset(d.set, rowsOf(d), finalLabel, replicates, seed));
  const rates = !done ? [] : sets.map((d) => supportRate(d.set, rowsOf(d), finalSupports, replicates, seed));
  const withSource = both.filter((k) => k.sourcesTotal > 0).length;
  return {
    items: both.length, replicates, seed, frames, enrichedBulkItems, agreement, table: { categories: whole.categories, counts: whole.table }, disagreements: open, adjudicated: done, comparison,
    support: { withSource, withoutSource: both.length - withSource, agreement: supportAgreement, rates },
  };
}

// ── One annotator, one pass ───────────────────────────────────────────────────

export const SINGLE_DESIGN = "one annotator, one pass";

/**
 * The study as it is run: every item labelled once by one person. `answers` and `sourceAnswers` are plain counts
 * of what the annotator typed. There is no second label, so nothing here measures agreement between annotators.
 */
export type SingleStudy = {
  design: typeof SINGLE_DESIGN;
  keyItems: number; items: number; replicates: number; seed: string; frames: string[];
  /** The labelled items as a sample: `prefix` is true when they are items 1 to `lastItem` without a gap. */
  sample: { labelled: number; of: number; lastItem: number; prefix: boolean; gaps: number };
  /** What a sample of this size can show, from the design alone (planMargins). */
  planning: PlanMargin[];
  /** Items of the bulk part that are marked enrichedTrajectory. When there are any, the bulk part is also reported without them and for them alone. */
  enrichedBulkItems: number;
  answers: { label: string; items: number }[];
  sourceAnswers: { answer: string; items: number }[];
  comparison: ComparisonRow[];
  support: { withSource: number; withoutSource: number; rates: SupportRateRow[] };
  /**
   * Items on a claim with a status row that the release flags unverifiedEnrichment: how many the key marks, and the
   * labelled ones with what the dataset says and what the annotator answered. Plain items, never weighted.
   */
  unverified: { inKey: number; items: { item: number; stratum: string; datasetLabel: string; annotatorLabel: string; sourceSupports: string }[] };
};

/**
 * The analysis for one annotator: the dataset's label against that person's label (precision and recall per status
 * value, overall agreement, the count matrix) and the share of claims whose listed source supports them, for all
 * items and for each part of the sample. The labelled items are the sample: an item stands for the claims of its
 * stratum divided by the labelled (or judged) items of that stratum, so a prefix of the nested order is weighted
 * as the stratified sample it is. A stratum with no labelled item is not represented; `planning` counts them.
 * CANNOT_JUDGE is counted and left out of the comparison. Same weighting, same bootstrap and same seeds as the
 * two-annotator analysis.
 */
export function analyseSingle(key: readonly KeyRow[], labels: Map<string, Annotation>, replicates = 2000, seed = "er-annotation-2026"): SingleStudy {
  const frames = [...new Set(key.map((k) => k.frame))].sort();
  const labelled = key.filter((k) => labels.has(k.claimId));
  const { enrichedBulkItems, sets, rowsOf } = studySets(labelled, frames);
  const label = (k: KeyRow) => labels.get(k.claimId)!.label;
  const supports = (k: KeyRow) => labels.get(k.claimId)!.supports;
  const tally = (values: readonly string[], order: readonly string[]) => order.map((v) => ({ v, items: values.filter((x) => x === v).length }));
  const withSource = labelled.filter((k) => k.sourcesTotal > 0).length;
  const state = prefixState(key, labels);
  return {
    design: SINGLE_DESIGN, keyItems: key.length, items: labelled.length, replicates, seed, frames, enrichedBulkItems,
    sample: { labelled: state.labelled, of: state.items, lastItem: state.last, prefix: state.gaps.length === 0, gaps: state.gaps.length },
    planning: planMargins(key, labelled),
    answers: tally(labelled.map(label), LABELS).map(({ v, items }) => ({ label: v, items })),
    sourceAnswers: tally(labelled.filter((k) => k.sourcesTotal > 0).map(supports), [...SUPPORT, ""]).map(({ v, items }) => ({ answer: v, items })),
    comparison: sets.map((d) => compareWithDataset(d.set, rowsOf(d), label, replicates, seed)),
    support: { withSource, withoutSource: labelled.length - withSource, rates: sets.map((d) => supportRate(d.set, rowsOf(d), supports, replicates, seed)) },
    unverified: {
      inKey: key.filter((k) => k.unverified).length,
      items: labelled.filter((k) => k.unverified).sort((a, b) => a.item - b.item).map((k) => ({ item: k.item, stratum: k.stratum, datasetLabel: k.modelLabel, annotatorLabel: label(k), sourceSupports: k.sourcesTotal > 0 ? supports(k) : "" })),
    },
  };
}

// ── Report ────────────────────────────────────────────────────────────────────

const f2 = (x: number | null) => (x === null ? "n/a" : x.toFixed(2));
const pc = (x: number | null) => (x === null ? "n/a" : `${(100 * x).toFixed(1)} %`);
const ci = (i: Interval, asPercent = false) => (i === null ? "" : asPercent ? ` (${(100 * i.lo).toFixed(1)}–${(100 * i.hi).toFixed(1)})` : ` (${i.lo.toFixed(2)}–${i.hi.toFixed(2)})`);
const SET_NAME: Record<string, string> = { all: "All items", bulk: "Bulk records", curated: "Curated trajectories", [BULK_NOT_ENRICHED]: "Bulk records without the enriched claims", [BULK_ENRICHED]: "Bulk records: the enriched claims alone" };
const setName = (s: string) => SET_NAME[s] ?? s;

/** The Markdown report. `banner` lines go first (inputs, warnings). */
export function render(study: Study, banner: readonly string[] = []): string {
  const out: string[] = ["# Annotation study: results", "", ...banner, ""];
  const onLabel = study.disagreements.filter((d) => d.label).length, onSource = study.disagreements.filter((d) => d.supports).length;
  out.push(`Items labelled by both annotators: ${study.items}. Intervals are 95 % percentile intervals from ${study.replicates} bootstrap replicates that resample items within their sampling stratum (seed \`${study.seed}\`).`, "");
  if (study.enrichedBulkItems > 0) {
    out.push(`${study.enrichedBulkItems} of the bulk items are enriched claims: claims of bulk importers for which a language model drafted a per-claim script (\`enrichedTrajectory\` in the release, \`enriched_trajectory\` in the key). Every table reports the bulk part with them, without them and for them alone. In the two subsets an item counts for the claims of its own kind in its sampling stratum.`, "");
  }
  out.push("## 1. Agreement between the two annotators", "",
    "Cohen's κ over the seven status values, on the items to which both annotators gave a status. Items where either annotator answered CANNOT_JUDGE are counted in their own column.", "",
    "| Set | Items | Both gave a status | Either CANNOT_JUDGE | Raw agreement | Cohen's κ (95 % interval) | κ with CANNOT_JUDGE as a category | κ weighted to the release |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...study.agreement.map((r) => `| ${setName(r.set)} | ${r.items} | ${r.bothStatus} | ${r.cannotJudge} | ${pc(r.agreement)} | ${f2(r.kappa)}${ci(r.kappaCi)} | ${f2(r.kappaWithCannotJudge)} | ${f2(r.kappaWeighted)} |`), "",
    "### Annotator A (rows) by annotator B (columns), counts, all items", "",
    `| A \\ B | ${study.table.categories.join(" | ")} |`, `|---|${study.table.categories.map(() => "---:").join("|")}|`,
    ...study.table.categories.map((c, i) => `| ${c} | ${study.table.counts[i].join(" | ")} |`), "",
    `Disagreements on the status: ${onLabel}.`, "");
  const pending = `${onLabel} disagreement(s) have no adjudicated label yet${onSource ? `, and ${onSource} have no adjudicated answer about the source` : ""}. Fill the empty cells of the adjudication file and run again with \`--adjudicated\`.`;
  out.push("## 2. The dataset's label against the adjudicated human label", "");
  if (!study.adjudicated) {
    out.push(`**Not computed.** ${pending}`, "");
  } else {
    out.push("The human label is the label both annotators gave, or the adjudicated label where they differed. Precision: of the claims the dataset labels X, the share the humans label X. Recall: of the claims the humans label X, the share the dataset labels X. Both are weighted to the release (an item counts for the claims of its sampling stratum divided by the judged items of that stratum); the item counts are plain counts.", "");
    for (const c of study.comparison) {
      out.push(`### ${setName(c.set)}`, "",
        `Judged items: ${c.judged} (${c.cannotJudge} left out as CANNOT_JUDGE). Agreement of the dataset's label with the human label: ${pc(c.accuracy)}${ci(c.accuracyCi, true)} weighted; ${pc(c.accuracyUnweighted)} of the sampled items.`, "",
        "| Status | Items the dataset labels so | Precision, % (95 % interval) | Items the humans label so | Recall, % (95 % interval) |", "|---|---:|---:|---:|---:|",
        ...c.axes.map((x) => `| ${x.axis} | ${x.modelItems} | ${x.precision === null ? "n/a" : (100 * x.precision).toFixed(1)}${ci(x.precisionCi, true)} | ${x.humanItems} | ${x.recall === null ? "n/a" : (100 * x.recall).toFixed(1)}${ci(x.recallCi, true)} |`), "",
        "Counts, dataset label (rows) by human label (columns):", "",
        `| | ${AXES.join(" | ")} |`, `|---|${AXES.map(() => "---:").join("|")}|`, ...AXES.map((x, i) => `| ${x} | ${c.matrix[i].join(" | ")} |`), "");
      if (c.strataWithoutJudgedItems.length) out.push(`Strata with no judged item (not represented in the weighted figures): ${c.strataWithoutJudgedItems.map((s) => `${s.stratum} (${s.size} claims)`).join("; ")}.`, "");
    }
  }
  out.push("## 3. Does the linked source support the claim?", "",
    `For every item that lists a source, each annotator answered yes, no or cannot open. ${study.support.withSource} of the ${study.items} items list a source; ${study.support.withoutSource} list none and have no answer.`, "",
    "Cohen's κ over yes and no, on the items whose source both annotators opened.", "",
    "| Set | Items answered by both | Both opened the source | Either could not open it | Raw agreement | Cohen's κ (95 % interval) | κ with \"cannot open\" as a category | κ weighted to the release |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...study.support.agreement.map((r) => `| ${setName(r.set)} | ${r.answered} | ${r.bothOpened} | ${r.eitherCannotOpen} | ${pc(r.agreement)} | ${f2(r.kappa)}${ci(r.kappaCi)} | ${f2(r.kappaWithCannotOpen)} | ${f2(r.kappaWeighted)} |`), "",
    `Disagreements on the source: ${onSource}.`, "");
  if (!study.adjudicated) {
    out.push(`**Shares not computed.** ${pending}`, "");
  } else {
    out.push("The final answer is the one both annotators gave, or the adjudicated one where they differed. The shares are weighted to the release (an item counts for the claims of its sampling stratum divided by the sampled items of that stratum); the item counts are plain counts.", "",
      "| Set | Items with a final answer | Source could not be opened | Share that could not be opened, % (95 % interval) | Source opened | Source supports the claim | Share supported, of the opened, % (95 % interval) | Of the sampled items |",
      "|---|---:|---:|---:|---:|---:|---:|---:|",
      ...study.support.rates.map((r) => `| ${setName(r.set)} | ${r.answered} | ${r.cannotOpen} | ${r.cannotOpenShare === null ? "n/a" : (100 * r.cannotOpenShare).toFixed(1)}${ci(r.cannotOpenCi, true)} | ${r.opened} | ${r.supported} | ${r.rate === null ? "n/a" : (100 * r.rate).toFixed(1)}${ci(r.rateCi, true)} | ${pc(r.rateUnweighted)} |`), "");
  }
  return out.join("\n");
}

const points = (x: number | null) => (x === null ? "n/a" : `±${(100 * x).toFixed(1)}`);
const whole = (n: number) => n.toLocaleString("en-US");

/** The lines of a table of planning margins: one row per part, then one per status value in each part. */
export function planTable(planning: readonly PlanMargin[]): string[] {
  const name = (m: PlanMargin) => (m.axis === null ? setName(m.set) : `${setName(m.frame!)}: claims the dataset labels ${m.axis}`);
  return [
    "| Set | Items | Strata with an item | Claims those strata hold | ± points, share of 50 % | ± points, share of 90 % |", "|---|---:|---:|---:|---:|---:|",
    ...planning.map((m) => `| ${name(m)} | ${m.items} | ${m.strataWithItems} of ${m.strata} | ${whole(m.claimsCovered)} of ${whole(m.claims)} | ${points(m.halfWidth50)} | ${points(m.halfWidth90)} |`),
  ];
}

/** The part of the report that says what the sample is: the labelled prefix, what it covers and how wide its intervals can be. */
function sampleSection(study: SingleStudy): string[] {
  const s = study.sample, out: string[] = ["## 0. The sample", ""];
  if (s.prefix) {
    out.push(s.labelled === s.of
      ? `Every one of the ${s.of} items is labelled: the sample is the whole draw.`
      : `The items are numbered in a nested order: the first m items are a stratified sample for every m, with the allocation of the whole draw scaled down (\`sample-manifest.json\`, \`order\`). The annotator labelled items 1 to ${s.lastItem} and stopped there, so the sample is those ${s.labelled} items. An item stands for the claims of its stratum divided by the labelled items of that stratum.`, "");
  } else {
    out.push(`**The labelled items are not a prefix of the file:** ${s.gaps} item(s) before item ${s.lastItem} have no label. The figures below weight the ${s.labelled} labelled items to their strata all the same; they are not the stratified sample the nested order gives.`, "");
  }
  const empty = study.planning.filter((m) => m.axis === null && m.frame !== null && m.strataWithItems < m.strata);
  if (empty.length) out.push(`Strata without a labelled item are not represented in any weighted figure: ${empty.map((m) => `${m.strata - m.strataWithItems} of the ${m.strata} strata of the ${setName(m.set).toLowerCase()} (${whole(m.claims - m.claimsCovered)} of ${whole(m.claims)} claims)`).join("; ")}.`, "");
  out.push("What a sample of this size can show, from the design alone: the half-width of a 95 % interval for a share, in percentage points, if the share were 50 % in every stratum (the widest case) and if it were 90 %. The intervals in sections 2 and 3 are the ones estimated from the labels; a status value in one part has few items and a wide interval.", "",
    ...planTable(study.planning), "");
  return out;
}

/** The Markdown report of the one-annotator study. `banner` lines go first (inputs, warnings). It names no measure of agreement between annotators, because there is none. */
export function renderSingle(study: SingleStudy, banner: readonly string[] = []): string {
  const out: string[] = ["# Annotation study: results", "", ...banner, ""];
  out.push(`Design: ${study.design}. One person labelled every item once. There is no second annotator and no adjudication, so this report has no measure of agreement between annotators; it compares the dataset's label with that one person's label.`, "",
    `Items labelled: ${study.items} of ${study.keyItems}. Intervals are 95 % percentile intervals from ${study.replicates} bootstrap replicates that resample items within their sampling stratum (seed \`${study.seed}\`). They cover the error of sampling; they do not cover the annotator's own errors.`, "",
    ...sampleSection(study));
  if (study.enrichedBulkItems > 0) {
    out.push(`${study.enrichedBulkItems} of the bulk items are enriched claims: claims of bulk importers for which a language model drafted a per-claim script (\`enrichedTrajectory\` in the release, \`enriched_trajectory\` in the key). Every table reports the bulk part with them, without them and for them alone. In the two subsets an item counts for the claims of its own kind in its sampling stratum.`, "");
  }
  const missingSource = study.sourceAnswers.find((x) => x.answer === "")?.items ?? 0;
  out.push("## 1. The annotator's answers", "",
    "Plain counts over the labelled items. CANNOT_JUDGE is not a status: those items are left out of section 2 and counted there.", "",
    "| Label | Items |", "|---|---:|", ...study.answers.map((x) => `| ${x.label} | ${x.items} |`), "",
    `Of the ${study.items} labelled items ${study.support.withSource} list a source and ${study.support.withoutSource} list none. Answers to "does the source support the claim": ${study.sourceAnswers.filter((x) => x.answer !== "").map((x) => `${x.answer.toLowerCase().replace(/_/g, " ")} ${x.items}`).join(", ")}${missingSource ? `; no answer yet ${missingSource}` : ""}.`, "");
  out.push("## 2. The dataset's label against the annotator's label", "",
    "Precision: of the claims the dataset labels X, the share the annotator labels X. Recall: of the claims the annotator labels X, the share the dataset labels X. Both are weighted to the release (an item counts for the claims of its sampling stratum divided by the judged items of that stratum); the item counts are plain counts.", "");
  for (const c of study.comparison) {
    out.push(`### ${setName(c.set)}`, "",
      `Judged items: ${c.judged} (${c.cannotJudge} left out as CANNOT_JUDGE). The dataset's label is the annotator's label for ${pc(c.accuracy)}${ci(c.accuracyCi, true)} of the claims, weighted; for ${pc(c.accuracyUnweighted)} of the sampled items.`, "",
      "| Status | Items the dataset labels so | Precision, % (95 % interval) | Items the annotator labels so | Recall, % (95 % interval) |", "|---|---:|---:|---:|---:|",
      ...c.axes.map((x) => `| ${x.axis} | ${x.modelItems} | ${x.precision === null ? "n/a" : (100 * x.precision).toFixed(1)}${ci(x.precisionCi, true)} | ${x.humanItems} | ${x.recall === null ? "n/a" : (100 * x.recall).toFixed(1)}${ci(x.recallCi, true)} |`), "",
      "Counts, dataset label (rows) by the annotator's label (columns):", "",
      `| | ${AXES.join(" | ")} |`, `|---|${AXES.map(() => "---:").join("|")}|`, ...AXES.map((x, i) => `| ${x} | ${c.matrix[i].join(" | ")} |`), "");
    if (c.strataWithoutJudgedItems.length) out.push(`Strata with no judged item (not represented in the weighted figures): ${c.strataWithoutJudgedItems.map((s) => `${s.stratum} (${s.size} claims)`).join("; ")}.`, "");
  }
  out.push("## 3. Does the linked source support the claim?", "",
    "For every item that lists a source, the annotator answered yes, no or cannot open. The shares are weighted to the release (an item counts for the claims of its sampling stratum divided by the labelled items of that stratum); the item counts are plain counts.", "",
    "| Set | Items with an answer | Source could not be opened | Share that could not be opened, % (95 % interval) | Source opened | Source supports the claim | Share supported, of the opened, % (95 % interval) | Of the sampled items |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...study.support.rates.map((r) => `| ${setName(r.set)} | ${r.answered} | ${r.cannotOpen} | ${r.cannotOpenShare === null ? "n/a" : (100 * r.cannotOpenShare).toFixed(1)}${ci(r.cannotOpenCi, true)} | ${r.opened} | ${r.supported} | ${r.rate === null ? "n/a" : (100 * r.rate).toFixed(1)}${ci(r.rateCi, true)} | ${pc(r.rateUnweighted)} |`), "");
  if (study.unverified.inKey > 0) {
    const u = study.unverified.items, judged = u.filter((x) => x.annotatorLabel !== CANNOT_JUDGE);
    out.push("## 4. Items on a claim with a status row its source did not bear out", "",
      `Items of the key on a claim with a status row that the release flags \`unverifiedEnrichment\`: ${study.unverified.inKey} of ${study.keyItems}. An enrichment script wrote such a row, and the check of its source did not support it (\`unverified_enrichment\` in the key). The release does not count the row as a change, and it leaves the claim's label as the database holds it, also where that label is the status the flagged row gave. These items are enriched claims, so they are in the tables above with the bulk records and with the enriched claims alone. They are listed here apart, as plain items: there are too few for a share with an interval.`, "",
      u.length ? `Labelled: ${u.length}. Given a status by the annotator: ${judged.length}; on ${judged.filter((x) => x.annotatorLabel === x.datasetLabel).length} of them the dataset's label is the annotator's label.` : "None of them is among the labelled items.", "");
    if (u.length) out.push("| Item | Stratum | Dataset's label | Annotator's label | Source supports the claim |", "|---:|---|---|---|---|",
      ...u.map((x) => `| ${x.item} | ${x.stratum} | ${x.datasetLabel} | ${x.annotatorLabel} | ${x.sourceSupports ? x.sourceSupports.toLowerCase().replace(/_/g, " ") : "no source listed"} |`), "");
  }
  return out.join("\n");
}
