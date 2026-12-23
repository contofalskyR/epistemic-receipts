/**
 * annotation-lib.ts — the parts of the annotation study that run without a database or an export, so they can be
 * unit-tested: sample allocation, reading annotator files, Cohen's kappa, the comparison of the dataset's label
 * with the adjudicated human label, the bootstrap, and the report. Used by annotation-sample.ts and kappa.ts.
 *
 * Nothing here assigns a label. The labels come from the two annotator files and the adjudication file.
 */
import * as crypto from "crypto";
import * as fs from "fs";
import { parse } from "csv-parse/sync";

export const AXES = ["RECORDED", "SETTLED", "CONTESTED", "OPEN", "UNRESOLVABLE", "REVERSED", "ABANDONED"] as const;
export const CANNOT_JUDGE = "CANNOT_JUDGE";
export const LABELS: readonly string[] = [...AXES, CANNOT_JUDGE];
const isAxis = (l: string) => (AXES as readonly string[]).includes(l);

// ── Allocation ────────────────────────────────────────────────────────────────

export type Cell = { key: string; size: number };

/**
 * How many items to draw from each cell. Every cell gets min(size, floor) at least and its size at most; between
 * those bounds the allocation is proportional to size^power, scaled so the total is n.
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
  const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  if (n >= sum(cells.map((c) => c.size))) return new Map(cells.map((c) => [c.key, c.size]));
  const lo = cells.map((c) => Math.min(c.size, floor));
  if (sum(lo) > n) throw new Error(`a floor of ${floor} per cell needs ${sum(lo)} items, more than n = ${n}`);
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

/** Half-width of a 95 % interval for a stratified proportion, if the proportion were p in every stratum. A planning figure. */
export function plannedHalfWidth(strata: readonly { size: number; n: number }[], p = 0.9): number | null {
  const total = strata.reduce((s, h) => s + h.size, 0);
  if (!total || strata.some((h) => h.n < 1)) return null;
  const variance = strata.reduce((s, h) => s + (h.size / total) ** 2 * ((p * (1 - p)) / h.n) * (1 - h.n / h.size), 0);
  return 1.96 * Math.sqrt(variance);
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

// ── Key and annotator files ───────────────────────────────────────────────────

export type KeyRow = { item: number; claimId: string; frame: string; stratum: string; stratumSize: number; stratumSample: number; modelLabel: string; pipeline: string; domain: string };
export const KEY_COLUMNS = ["item", "claim_id", "frame", "stratum", "stratum_size", "stratum_sample", "model_label", "pipeline", "domain"] as const;
export const keyRecord = (k: KeyRow) => [k.item, k.claimId, k.frame, k.stratum, k.stratumSize, k.stratumSample, k.modelLabel, k.pipeline, k.domain];

export function readKey(file: string): KeyRow[] {
  const rows = readCsv(file, KEY_COLUMNS).map((r) => ({
    item: Number(r.item), claimId: r.claim_id, frame: r.frame, stratum: r.stratum, stratumSize: Number(r.stratum_size), stratumSample: Number(r.stratum_sample),
    modelLabel: r.model_label, pipeline: r.pipeline, domain: r.domain,
  }));
  const problems: string[] = [];
  if (!rows.length) problems.push("no rows");
  if (new Set(rows.map((r) => r.claimId)).size !== rows.length) problems.push("a claim id occurs twice");
  const perStratum = new Map<string, number>();
  for (const r of rows) {
    perStratum.set(r.stratum, (perStratum.get(r.stratum) ?? 0) + 1);
    if (!r.claimId) problems.push(`item ${r.item}: no claim id`);
    if (!isAxis(r.modelLabel)) problems.push(`item ${r.item}: model_label "${r.modelLabel}" is not a status value`);
    if (!(Number.isInteger(r.stratumSize) && Number.isInteger(r.stratumSample) && r.stratumSample >= 1 && r.stratumSize >= r.stratumSample)) problems.push(`item ${r.item}: stratum sizes ${r.stratumSize} / ${r.stratumSample}`);
  }
  for (const r of rows) if (perStratum.get(r.stratum) !== r.stratumSample) { problems.push(`stratum "${r.stratum}": ${perStratum.get(r.stratum)} rows, stratum_sample says ${r.stratumSample}`); break; }
  if (problems.length) throw new Error(`${file}: ${problems.slice(0, 8).join("; ")}`);
  return rows;
}

/** "settled" → SETTLED, "cannot judge" → CANNOT_JUDGE, blank → "", anything else → null. */
export function normaliseLabel(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (s === "") return "";
  return LABELS.includes(s) ? s : null;
}

export type Annotation = { label: string; notes: string };

/**
 * One annotator's file: columns claim_id and annotator_label (notes is optional; other columns are ignored).
 * It must hold every item of the key once and nothing else, with a valid label on every row. Any problem stops the run;
 * `allowIncomplete` lets blank labels through (they are left out of every count).
 */
export function readAnnotations(file: string, key: readonly KeyRow[], allowIncomplete = false): Map<string, Annotation> {
  const rows = readCsv(file, ["claim_id", "annotator_label"]);
  const known = new Set(key.map((k) => k.claimId));
  const out = new Map<string, Annotation>();
  const unknownIds: string[] = [], twice: string[] = [], badLabels: string[] = [], blanks: string[] = [];
  rows.forEach((r, i) => {
    const id = (r.claim_id ?? "").trim();
    const label = normaliseLabel(r.annotator_label);
    if (!known.has(id)) { unknownIds.push(`row ${i + 2}: "${id}"`); return; }
    if (out.has(id) || blanks.includes(id)) { twice.push(id); return; }
    if (label === null) { badLabels.push(`row ${i + 2}: "${r.annotator_label}"`); return; }
    if (label === "") { blanks.push(id); return; }
    out.set(id, { label, notes: (r.notes ?? "").trim() });
  });
  const missing = key.filter((k) => !out.has(k.claimId) && !blanks.includes(k.claimId) && !twice.includes(k.claimId)).map((k) => k.claimId);
  const problems: string[] = [];
  const some = (xs: string[]) => `${xs.slice(0, 5).join(", ")}${xs.length > 5 ? ", …" : ""}`;
  if (unknownIds.length) problems.push(`${unknownIds.length} row(s) with a claim id that is not in the key (${some(unknownIds)})`);
  if (twice.length) problems.push(`${twice.length} claim id(s) more than once (${some(twice)})`);
  if (badLabels.length) problems.push(`${badLabels.length} label(s) outside the vocabulary (${some(badLabels)}); allowed: ${LABELS.join(", ")}`);
  if (missing.length) problems.push(`${missing.length} item(s) of the key are not in the file (${some(missing)})`);
  if (blanks.length && !allowIncomplete) problems.push(`${blanks.length} item(s) have no label yet (${some(blanks)})`);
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

export type Disagreement = { item: number; claimId: string; a: string; notesA: string; b: string; notesB: string };

export function disagreements(key: readonly KeyRow[], a: Map<string, Annotation>, b: Map<string, Annotation>): Disagreement[] {
  return key.flatMap((k) => {
    const x = a.get(k.claimId), y = b.get(k.claimId);
    return x && y && x.label !== y.label ? [{ item: k.item, claimId: k.claimId, a: x.label, notesA: x.notes, b: y.label, notesB: y.notes }] : [];
  }).sort((p, q) => p.item - q.item);
}

export const ADJUDICATION_COLUMNS = ["item", "claim_id", "label_a", "notes_a", "label_b", "notes_b", "adjudicated_label", "notes"] as const;

/** The adjudication file must settle exactly the current disagreements; a file made for other labels is refused. */
export function readAdjudication(file: string, open: readonly Disagreement[]): Map<string, string> {
  const rows = readCsv(file, ["claim_id", "label_a", "label_b", "adjudicated_label"]);
  const want = new Map(open.map((d) => [d.claimId, d]));
  const out = new Map<string, string>();
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const id = (r.claim_id ?? "").trim(), d = want.get(id), label = normaliseLabel(r.adjudicated_label);
    if (!d) problems.push(`row ${i + 2}: "${id}" is not a current disagreement`);
    else if (normaliseLabel(r.label_a) !== d.a || normaliseLabel(r.label_b) !== d.b) problems.push(`row ${i + 2}: the labels in the file (${r.label_a} / ${r.label_b}) are not the annotators' current labels (${d.a} / ${d.b})`);
    else if (!label) problems.push(`row ${i + 2}: adjudicated_label "${r.adjudicated_label ?? ""}" is ${label === "" ? "blank" : "outside the vocabulary"}`);
    else if (out.has(id)) problems.push(`row ${i + 2}: "${id}" occurs twice`);
    else out.set(id, label);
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
export type Study = {
  items: number; replicates: number; seed: string; frames: string[];
  agreement: AgreementRow[]; table: { categories: string[]; counts: number[][] };
  disagreements: Disagreement[]; adjudicated: boolean; comparison: ComparisonRow[];
};

/**
 * The whole analysis. Agreement between the two annotators is always computed. The comparison of the dataset's label
 * with the human label needs a final label for every item, so it is computed only when every disagreement has been
 * adjudicated (`adjudicated` given) or there is none.
 */
export function analyse(key: readonly KeyRow[], a: Map<string, Annotation>, b: Map<string, Annotation>, adjudicated: Map<string, string> | null, replicates = 2000, seed = "er-annotation-2026"): Study {
  const frames = [...new Set(key.map((k) => k.frame))].sort();
  const sets: [string, (k: KeyRow) => boolean][] = [["all", () => true], ...frames.map((f): [string, (k: KeyRow) => boolean] => [f, (k) => k.frame === f])];
  const both = key.filter((k) => a.has(k.claimId) && b.has(k.claimId));
  const pair = (k: KeyRow): [string, string] => [a.get(k.claimId)!.label, b.get(k.claimId)!.label];
  const weight = (rows: KeyRow[]) => { const n = new Map<string, number>(); for (const k of rows) n.set(k.stratum, (n.get(k.stratum) ?? 0) + 1); return rows.map((k) => k.stratumSize / n.get(k.stratum)!); };

  const agreement = sets.map(([set, keep]): AgreementRow => {
    const rows = both.filter(keep);
    const status = rows.filter((k) => pair(k).every(isAxis));
    const plain = cohenKappa(status.map(pair));
    const [kappaCi] = bootstrap(status, (s) => [cohenKappa(s.map(pair)).kappa], replicates, `${seed}|kappa|${set}`);
    return {
      set, items: rows.length, bothStatus: status.length, cannotJudge: rows.length - status.length, agreement: plain.agreement, kappa: plain.kappa, kappaCi,
      kappaWithCannotJudge: cohenKappa(rows.map(pair)).kappa, kappaWeighted: cohenKappa(status.map(pair), weight(status)).kappa,
    };
  });
  const whole = cohenKappa(both.map(pair));
  const open = disagreements(key, a, b);
  const done = open.length === 0 || (adjudicated !== null && open.every((d) => adjudicated.has(d.claimId)));

  const comparison = !done ? [] : sets.map(([set, keep]): ComparisonRow => {
    const rows = both.filter(keep);
    const final = (k: KeyRow) => (a.get(k.claimId)!.label === b.get(k.claimId)!.label ? a.get(k.claimId)!.label : adjudicated!.get(k.claimId)!);
    const judged: (Judged & { claimId: string })[] = rows.filter((k) => isAxis(final(k))).map((k) => ({ claimId: k.claimId, stratum: k.stratum, stratumSize: k.stratumSize, model: k.modelLabel, human: final(k) }));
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
  });
  return { items: both.length, replicates, seed, frames, agreement, table: { categories: whole.categories, counts: whole.table }, disagreements: open, adjudicated: done, comparison };
}

// ── Report ────────────────────────────────────────────────────────────────────

const f2 = (x: number | null) => (x === null ? "n/a" : x.toFixed(2));
const pc = (x: number | null) => (x === null ? "n/a" : `${(100 * x).toFixed(1)} %`);
const ci = (i: Interval, asPercent = false) => (i === null ? "" : asPercent ? ` (${(100 * i.lo).toFixed(1)}–${(100 * i.hi).toFixed(1)})` : ` (${i.lo.toFixed(2)}–${i.hi.toFixed(2)})`);
const SET_NAME: Record<string, string> = { all: "All items", bulk: "Bulk records", curated: "Curated trajectories" };
const setName = (s: string) => SET_NAME[s] ?? s;

/** The Markdown report. `banner` lines go first (inputs, warnings). */
export function render(study: Study, banner: readonly string[] = []): string {
  const out: string[] = ["# Annotation study: results", "", ...banner, ""];
  out.push(`Items labelled by both annotators: ${study.items}. Intervals are 95 % percentile intervals from ${study.replicates} bootstrap replicates that resample items within their sampling stratum (seed \`${study.seed}\`).`, "");
  out.push("## 1. Agreement between the two annotators", "",
    "Cohen's κ over the seven status values, on the items to which both annotators gave a status. Items where either annotator answered CANNOT_JUDGE are counted in their own column.", "",
    "| Set | Items | Both gave a status | Either CANNOT_JUDGE | Raw agreement | Cohen's κ (95 % interval) | κ with CANNOT_JUDGE as a category | κ weighted to the release |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...study.agreement.map((r) => `| ${setName(r.set)} | ${r.items} | ${r.bothStatus} | ${r.cannotJudge} | ${pc(r.agreement)} | ${f2(r.kappa)}${ci(r.kappaCi)} | ${f2(r.kappaWithCannotJudge)} | ${f2(r.kappaWeighted)} |`), "",
    "### Annotator A (rows) by annotator B (columns), counts, all items", "",
    `| A \\ B | ${study.table.categories.join(" | ")} |`, `|---|${study.table.categories.map(() => "---:").join("|")}|`,
    ...study.table.categories.map((c, i) => `| ${c} | ${study.table.counts[i].join(" | ")} |`), "",
    `Disagreements: ${study.disagreements.length}.`, "");
  out.push("## 2. The dataset's label against the adjudicated human label", "");
  if (!study.adjudicated) {
    out.push(`**Not computed.** ${study.disagreements.length} disagreement(s) have no adjudicated label yet. Fill \`adjudicated_label\` in the adjudication file and run again with \`--adjudicated\`.`, "");
    return out.join("\n");
  }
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
  return out.join("\n");
}
