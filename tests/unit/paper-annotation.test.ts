/**
 * The annotation kit (scripts/paper/annotation-*.ts, kappa.ts): allocation, file checks, Cohen's kappa, the comparison
 * with the dataset's label, and one run from a synthetic export to a report.
 *
 * Every label in this file is made up by the test (claim ids syn-0001 …). Nothing here is a study result.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ADJUDICATION_COLUMNS, AXES, CANNOT_JUDGE, KEY_COLUMNS, allocate, analyse, bootstrap, cohenKappa, csvCell, disagreements, guardFormula, keyRecord, normaliseLabel,
  plannedHalfWidth, readAdjudication, readAnnotations, readCsv, readKey, render, rng, score, toCsv, type Annotation, type KeyRow,
} from "../../scripts/paper/annotation-lib";
import { drawSample } from "../../scripts/paper/annotation-draw";

const duckdb = await import("@duckdb/node-api").catch(() => null);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "er-annotation-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
const write = (name: string, text: string) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
const total = (m: Map<string, number>) => [...m.values()].reduce((s, x) => s + x, 0);

describe("allocate", () => {
  it("power 0 is equal allocation with a cap: small cells whole, the rest share equally", () => {
    const got = allocate([{ key: "a", size: 3 }, { key: "b", size: 10 }, { key: "c", size: 1000 }], 13);
    expect(Object.fromEntries(got)).toEqual({ a: 3, b: 5, c: 5 });
  });
  it("power 1 is proportional", () => {
    expect(Object.fromEntries(allocate([{ key: "a", size: 100 }, { key: "b", size: 300 }, { key: "c", size: 600 }], 10, 1))).toEqual({ a: 1, b: 3, c: 6 });
  });
  it("honours the floor, takes a cell smaller than the floor whole, and never exceeds a cell", () => {
    const cells = [{ key: "tiny", size: 2 }, { key: "small", size: 50 }, { key: "huge", size: 10000 }];
    const got = allocate(cells, 20, 1, 5);
    expect(got.get("tiny")).toBe(2);
    expect(got.get("small")).toBe(5);
    expect(got.get("huge")).toBe(13);
  });
  it("always sums to n within the bounds, for any power", () => {
    const cells = [1, 4, 7, 39, 63, 115, 272, 4372, 38002, 405266].map((size, i) => ({ key: `c${i}`, size }));
    for (const power of [0, 0.25, 0.5, 0.75, 1]) for (const n of [10, 57, 300, 500, 4000]) for (const floor of [0, 1, 5]) {
      if (cells.reduce((s, c) => s + Math.min(c.size, floor), 0) > n) continue;
      const got = allocate(cells, n, power, floor);
      expect(total(got)).toBe(n);
      for (const c of cells) { expect(got.get(c.key)!).toBeGreaterThanOrEqual(Math.min(c.size, floor)); expect(got.get(c.key)!).toBeLessThanOrEqual(c.size); }
      expect([...allocate(cells, n, power, floor)]).toEqual([...got]);
    }
  });
  it("takes everything when n covers the frame, and refuses a floor that cannot be met", () => {
    expect(Object.fromEntries(allocate([{ key: "a", size: 3 }, { key: "b", size: 4 }], 10))).toEqual({ a: 3, b: 4 });
    expect(() => allocate([{ key: "a", size: 30 }, { key: "b", size: 40 }], 10, 0, 8)).toThrow(/floor of 8 per cell needs 16/);
    expect(() => allocate([{ key: "a", size: 3 }, { key: "a", size: 4 }], 5)).toThrow(/duplicate/);
  });
  it("gives the planning half-width of a stratified proportion", () => {
    expect(plannedHalfWidth([{ size: 1_000_000, n: 100 }])).toBeCloseTo(1.96 * Math.sqrt((0.09 / 100) * (1 - 100 / 1_000_000)), 10);
    expect(plannedHalfWidth([{ size: 7, n: 7 }])).toBe(0); // a stratum taken whole has no sampling error
    expect(plannedHalfWidth([{ size: 7, n: 0 }])).toBeNull();
  });
});

describe("CSV", () => {
  it("quotes what needs quoting and keeps ids as they are", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(" padded")).toBe('" padded"');
    expect(csvCell("cmq5l0zit5oyfsal83wd26glu")).toBe("cmq5l0zit5oyfsal83wd26glu");
    expect(csvCell(null)).toBe("");
  });
  it("turns a formula-like cell into text", () => {
    expect(guardFormula("=HYPERLINK(\"http://x\")")).toBe("'=HYPERLINK(\"http://x\")");
    expect(guardFormula("-1 is a number")).toBe("'-1 is a number");
    expect(guardFormula("(−)-voacangine")).toBe("(−)-voacangine");
  });
  it("reads what a spreadsheet saves: byte-order mark, CRLF, quoted commas and line breaks, semicolons", () => {
    const comma = write("comma.csv", toCsv(["claim_id", "annotator_label", "notes"], [["syn-1", "SETTLED", 'said "yes", twice'], ["syn-2", "REVERSED", "two\nlines"]], true));
    expect(readCsv(comma, ["claim_id", "annotator_label"])).toEqual([
      { claim_id: "syn-1", annotator_label: "SETTLED", notes: 'said "yes", twice' },
      { claim_id: "syn-2", annotator_label: "REVERSED", notes: "two\nlines" },
    ]);
    const semi = write("semi.csv", "\uFEFFclaim_id;annotator_label;notes\r\nsyn-1;settled;a, b\r\n");
    expect(readCsv(semi, ["claim_id", "annotator_label"])).toEqual([{ claim_id: "syn-1", annotator_label: "settled", notes: "a, b" }]);
    expect(() => readCsv(write("bad.csv", "id,label\n1,SETTLED\n"), ["claim_id", "annotator_label"])).toThrow(/must name the columns claim_id, annotator_label/);
  });
  it("normalises labels and refuses the rest", () => {
    expect(normaliseLabel(" settled ")).toBe("SETTLED");
    expect(normaliseLabel("cannot judge")).toBe(CANNOT_JUDGE);
    expect(normaliseLabel("Cannot-Judge")).toBe(CANNOT_JUDGE);
    expect(normaliseLabel("")).toBe("");
    expect(normaliseLabel(undefined)).toBe("");
    expect(normaliseLabel("TRUE")).toBeNull();
    expect(normaliseLabel("SETTLED?")).toBeNull();
  });
});

const key4: KeyRow[] = [
  { item: 1, claimId: "syn-1", frame: "bulk", stratum: "bulk: courts × SETTLED", stratumSize: 100, stratumSample: 2, modelLabel: "SETTLED", pipeline: "p1", domain: "courts" },
  { item: 2, claimId: "syn-2", frame: "bulk", stratum: "bulk: courts × SETTLED", stratumSize: 100, stratumSample: 2, modelLabel: "SETTLED", pipeline: "p1", domain: "courts" },
  { item: 3, claimId: "syn-3", frame: "bulk", stratum: "bulk: courts × RECORDED", stratumSize: 10, stratumSample: 2, modelLabel: "RECORDED", pipeline: "p2", domain: "courts" },
  { item: 4, claimId: "syn-4", frame: "bulk", stratum: "bulk: courts × RECORDED", stratumSize: 10, stratumSample: 2, modelLabel: "RECORDED", pipeline: "p2", domain: "courts" },
];
const labels = (xs: string[]) => new Map<string, Annotation>(xs.map((label, i) => [`syn-${i + 1}`, { label, notes: "" }]));
const annotatorFile = (name: string, rows: [string, string][]) => write(name, toCsv(["item", "claim_id", "claim_text", "annotator_label", "notes"], rows.map(([id, label], i) => [i + 1, id, "synthetic text", label, ""]), true));

describe("key and annotator files", () => {
  it("round-trips the key and checks it", () => {
    const file = write("key.csv", toCsv(KEY_COLUMNS, key4.map(keyRecord)));
    expect(readKey(file)).toEqual(key4);
    expect(() => readKey(write("key-bad1.csv", toCsv(KEY_COLUMNS, [...key4, key4[0]].map(keyRecord))))).toThrow(/occurs twice/);
    expect(() => readKey(write("key-bad2.csv", toCsv(KEY_COLUMNS, key4.map((k) => keyRecord({ ...k, modelLabel: "TRUE" })))))).toThrow(/not a status value/);
    expect(() => readKey(write("key-bad3.csv", toCsv(KEY_COLUMNS, key4.slice(0, 3).map(keyRecord))))).toThrow(/1 rows, stratum_sample says 2/);
  });
  it("accepts a complete file in any row order and letter case", () => {
    const got = readAnnotations(annotatorFile("ok.csv", [["syn-3", "recorded"], ["syn-1", "Settled"], ["syn-4", "cannot judge"], ["syn-2", "REVERSED"]]), key4);
    expect([...got].sort()).toEqual([["syn-1", { label: "SETTLED", notes: "" }], ["syn-2", { label: "REVERSED", notes: "" }], ["syn-3", { label: "RECORDED", notes: "" }], ["syn-4", { label: CANNOT_JUDGE, notes: "" }]]);
  });
  it("stops on every kind of defect and names it", () => {
    const run = (rows: [string, string][]) => () => readAnnotations(annotatorFile("defect.csv", rows), key4);
    expect(run([["syn-1", "SETTLED"], ["syn-2", "SETTLED"], ["syn-3", "RECORDED"]])).toThrow(/1 item\(s\) of the key are not in the file \(syn-4\)/);
    expect(run([["syn-1", "SETTLED"], ["syn-2", "SETTLED"], ["syn-3", "RECORDED"], ["syn-4", "RECORDED"], ["syn-9", "OPEN"]])).toThrow(/1 row\(s\) with a claim id that is not in the key/);
    expect(run([["syn-1", "SETTLED"], ["syn-1", "REVERSED"], ["syn-2", "SETTLED"], ["syn-3", "RECORDED"], ["syn-4", "RECORDED"]])).toThrow(/1 claim id\(s\) more than once \(syn-1\)/);
    expect(run([["syn-1", "SETTLED"], ["syn-2", "TRUE"], ["syn-3", "RECORDED"], ["syn-4", "RECORDED"]])).toThrow(/1 label\(s\) outside the vocabulary \(row 3: "TRUE"\)/);
    expect(run([["syn-1", "SETTLED"], ["syn-2", ""], ["syn-3", "RECORDED"], ["syn-4", "RECORDED"]])).toThrow(/1 item\(s\) have no label yet \(syn-2\)/);
  });
  it("lets blanks through only when asked, and leaves them out", () => {
    const file = annotatorFile("blank.csv", [["syn-1", "SETTLED"], ["syn-2", ""], ["syn-3", "RECORDED"], ["syn-4", "RECORDED"]]);
    expect([...readAnnotations(file, key4, true).keys()].sort()).toEqual(["syn-1", "syn-3", "syn-4"]);
  });
});

describe("cohenKappa", () => {
  const pairs = (cells: [string, string, number][]) => cells.flatMap(([a, b, n]) => Array.from({ length: n }, (): [string, string] => [a, b]));
  it("matches a worked 2 × 2 example", () => {
    // 50 items: both SETTLED 20, A SETTLED / B RECORDED 5, A RECORDED / B SETTLED 10, both RECORDED 15.
    // observed 35/50 = 0.7; expected 0.5·0.6 + 0.5·0.4 = 0.5; kappa (0.7 − 0.5) / (1 − 0.5) = 0.4
    const k = cohenKappa(pairs([["SETTLED", "SETTLED", 20], ["SETTLED", "RECORDED", 5], ["RECORDED", "SETTLED", 10], ["RECORDED", "RECORDED", 15]]));
    expect(k.n).toBe(50);
    expect(k.agreement).toBeCloseTo(0.7, 12);
    expect(k.expected).toBeCloseTo(0.5, 12);
    expect(k.kappa).toBeCloseTo(0.4, 12);
    expect(k.categories).toEqual(["RECORDED", "SETTLED"]);
    expect(k.table).toEqual([[15, 10], [5, 20]]);
  });
  it("matches a worked 3 × 3 example", () => {
    // rows A, columns B: [[25, 5, 0], [3, 40, 7], [2, 5, 13]]; n = 100; observed 0.78
    // row totals 30, 50, 20; column totals 30, 50, 20; expected 0.09 + 0.25 + 0.04 = 0.38; kappa 0.40 / 0.62
    const cats = ["RECORDED", "SETTLED", "REVERSED"], m = [[25, 5, 0], [3, 40, 7], [2, 5, 13]];
    const k = cohenKappa(pairs(m.flatMap((row, i) => row.map((n, j): [string, string, number] => [cats[i], cats[j], n]))));
    expect(k.kappa).toBeCloseTo(0.4 / 0.62, 12);
  });
  it("is 1 for full agreement over several categories, 0 or less without agreement beyond chance, undefined with one category", () => {
    expect(cohenKappa(pairs([["SETTLED", "SETTLED", 5], ["OPEN", "OPEN", 3]])).kappa).toBeCloseTo(1, 12);
    expect(cohenKappa(pairs([["SETTLED", "SETTLED", 25], ["SETTLED", "RECORDED", 25], ["RECORDED", "SETTLED", 25], ["RECORDED", "RECORDED", 25]])).kappa).toBeCloseTo(0, 12);
    expect(cohenKappa(pairs([["SETTLED", "RECORDED", 5], ["RECORDED", "SETTLED", 5]])).kappa).toBeCloseTo(-1, 12);
    expect(cohenKappa(pairs([["SETTLED", "SETTLED", 9]])).kappa).toBeNull();
    expect(cohenKappa([]).kappa).toBeNull();
  });
  it("weights every proportion when weights are given", () => {
    // one agreeing pair of weight 3 and one disagreeing pair of weight 1 is the same as 3 + 1 unweighted pairs
    const weighted = cohenKappa([["SETTLED", "SETTLED"], ["SETTLED", "RECORDED"]], [3, 1]);
    const expanded = cohenKappa(pairs([["SETTLED", "SETTLED", 3], ["SETTLED", "RECORDED", 1]]));
    expect(weighted.agreement).toBeCloseTo(expanded.agreement!, 12);
    expect(weighted.kappa).toBeCloseTo(expanded.kappa!, 12);
  });
});

describe("score", () => {
  it("weights items to their stratum and reports plain counts", () => {
    // Stratum S (100 claims), 2 judged: SETTLED→SETTLED, SETTLED→RECORDED: each stands for 50 claims.
    // Stratum R (10 claims), 2 judged: RECORDED→RECORDED twice: each stands for 5.
    const s = score([
      { stratum: "S", stratumSize: 100, model: "SETTLED", human: "SETTLED" },
      { stratum: "S", stratumSize: 100, model: "SETTLED", human: "RECORDED" },
      { stratum: "R", stratumSize: 10, model: "RECORDED", human: "RECORDED" },
      { stratum: "R", stratumSize: 10, model: "RECORDED", human: "RECORDED" },
    ]);
    const axis = (a: string) => s.axes.find((x) => x.axis === a)!;
    expect(axis("SETTLED").precision).toBeCloseTo(0.5, 12);       // 50 of the 100 claims labelled SETTLED
    expect(axis("SETTLED").recall).toBeCloseTo(1, 12);            // all 50 claims the humans call SETTLED
    expect(axis("RECORDED").precision).toBeCloseTo(1, 12);
    expect(axis("RECORDED").recall).toBeCloseTo(10 / 60, 12);     // 10 of the 60 claims the humans call RECORDED
    expect(s.accuracy).toBeCloseTo(60 / 110, 12);
    expect(s.accuracyUnweighted).toBeCloseTo(0.75, 12);
    expect(axis("SETTLED")).toMatchObject({ modelItems: 2, humanItems: 1, agree: 1 });
    expect(axis("OPEN")).toMatchObject({ modelItems: 0, humanItems: 0, precision: null, recall: null });
    expect(s.matrix[AXES.indexOf("SETTLED")][AXES.indexOf("RECORDED")]).toBe(1);
  });
  it("reweights a stratum by the items that were judged", () => {
    // one of the two sampled items of S was left out as CANNOT_JUDGE: the remaining one stands for all 100
    const s = score([{ stratum: "S", stratumSize: 100, model: "SETTLED", human: "RECORDED" }, { stratum: "R", stratumSize: 10, model: "RECORDED", human: "RECORDED" }]);
    expect(s.accuracy).toBeCloseTo(10 / 110, 12);
    expect(() => score([{ stratum: "S", stratumSize: 1, model: "SETTLED", human: CANNOT_JUDGE }])).toThrow(/not a status value/);
  });
});

describe("bootstrap", () => {
  it("is reproducible from its seed and differs between seeds", () => {
    const a = rng("x"), b = rng("x"), c = rng("y");
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect([c(), c(), c()]).not.toEqual(xs);
    for (const x of xs) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it("resamples within strata, so a stratum never changes size", () => {
    const items = [...Array.from({ length: 7 }, () => ({ stratum: "a", v: 1 })), ...Array.from({ length: 3 }, () => ({ stratum: "b", v: 0 }))];
    const [share] = bootstrap(items, (s) => [s.filter((x) => x.stratum === "a").length / s.length], 200, "seed");
    expect(share).toEqual({ lo: 0.7, hi: 0.7 });
  });
  it("gives an interval around the estimate, and none where the statistic is mostly undefined", () => {
    const items = Array.from({ length: 200 }, (_x, i) => ({ stratum: i % 2 ? "a" : "b", v: i % 10 === 0 ? 0 : 1 }));
    const [mean, never] = bootstrap(items, (s) => [s.reduce((t, x) => t + x.v, 0) / s.length, null], 500, "seed");
    expect(mean!.lo).toBeLessThan(0.9);
    expect(mean!.hi).toBeGreaterThan(0.9);
    expect(mean!.hi - mean!.lo).toBeLessThan(0.12);
    expect(never).toBeNull();
    expect(bootstrap(items, (s) => [s.length], 500, "seed")).toEqual(bootstrap(items, (s) => [s.length], 500, "seed"));
  });
});

describe("adjudication and the analysis", () => {
  const a = labels(["SETTLED", "SETTLED", "RECORDED", "RECORDED"]);
  const b = labels(["SETTLED", "RECORDED", "RECORDED", CANNOT_JUDGE]);
  const open = disagreements(key4, a, b);
  const sheet = (rows: (string | number)[][]) => write("adjudication.csv", toCsv(ADJUDICATION_COLUMNS, rows, true));

  it("lists the disagreements, CANNOT_JUDGE against a status included", () => {
    expect(open.map((d) => [d.item, d.claimId, d.a, d.b])).toEqual([[2, "syn-2", "SETTLED", "RECORDED"], [4, "syn-4", "RECORDED", CANNOT_JUDGE]]);
  });
  it("does not compare with the dataset's label until every disagreement is settled", () => {
    const study = analyse(key4, a, b, null, 50);
    expect(study.adjudicated).toBe(false);
    expect(study.comparison).toEqual([]);
    expect(study.agreement[0]).toMatchObject({ set: "all", items: 4, bothStatus: 3, cannotJudge: 1 });
    const text = render(study);
    expect(text).toContain("**Not computed.** 2 disagreement(s) have no adjudicated label yet");
    expect(text).not.toMatch(/Precision/);
  });
  it("reads a filled adjudication sheet and refuses a stale, partial or blank one", () => {
    const good = sheet([[2, "syn-2", "SETTLED", "", "RECORDED", "", "recorded", ""], [4, "syn-4", "RECORDED", "", CANNOT_JUDGE, "", "CANNOT_JUDGE", ""]]);
    expect([...readAdjudication(good, open)]).toEqual([["syn-2", "RECORDED"], ["syn-4", CANNOT_JUDGE]]);
    expect(() => readAdjudication(sheet([[2, "syn-2", "SETTLED", "", "RECORDED", "", "RECORDED", ""]]), open)).toThrow(/1 disagreement\(s\) are not in the file/);
    expect(() => readAdjudication(sheet([[2, "syn-2", "SETTLED", "", "REVERSED", "", "RECORDED", ""], [4, "syn-4", "RECORDED", "", CANNOT_JUDGE, "", "RECORDED", ""]]), open)).toThrow(/are not the annotators' current labels \(SETTLED \/ RECORDED\)/);
    expect(() => readAdjudication(sheet([[2, "syn-2", "SETTLED", "", "RECORDED", "", "", ""], [4, "syn-4", "RECORDED", "", CANNOT_JUDGE, "", "RECORDED", ""]]), open)).toThrow(/adjudicated_label "" is blank/);
    expect(() => readAdjudication(sheet([[1, "syn-1", "SETTLED", "", "SETTLED", "", "SETTLED", ""]]), open)).toThrow(/"syn-1" is not a current disagreement/);
  });
  it("uses the agreed label, or the adjudicated one, and leaves CANNOT_JUDGE out of the comparison", () => {
    const study = analyse(key4, a, b, new Map([["syn-2", "RECORDED"], ["syn-4", CANNOT_JUDGE]]), 50);
    expect(study.adjudicated).toBe(true);
    const all = study.comparison.find((c) => c.set === "all")!;
    // final labels: syn-1 SETTLED, syn-2 RECORDED, syn-3 RECORDED, syn-4 left out. Weights: 50, 50, 10 (one judged item for 10 claims).
    expect(all).toMatchObject({ judged: 3, cannotJudge: 1 });
    expect(all.accuracy).toBeCloseTo(60 / 110, 12);
    expect(all.axes.find((x) => x.axis === "SETTLED")!.precision).toBeCloseTo(0.5, 12);
    expect(all.axes.find((x) => x.axis === "RECORDED")!.recall).toBeCloseTo(10 / 60, 12);
    expect(all.strataWithoutJudgedItems).toEqual([]);
    const text = render(study, ["> banner"]);
    expect(text).toContain("> banner");
    expect(text).toContain("| SETTLED | 2 | 50.0");
    expect(text).toContain("### Bulk records");
  });
  it("reports a stratum that ends with no judged item", () => {
    const study = analyse(key4, labels(["SETTLED", "SETTLED", CANNOT_JUDGE, CANNOT_JUDGE]), labels(["SETTLED", "SETTLED", CANNOT_JUDGE, CANNOT_JUDGE]), null, 20);
    expect(study.adjudicated).toBe(true); // no disagreement, so nothing to adjudicate
    expect(study.comparison[0].strataWithoutJudgedItems).toEqual([{ stratum: "bulk: courts × RECORDED", size: 10 }]);
  });
});

// ── From a synthetic export to a report ─────────────────────────────────────────

describe.skipIf(!duckdb)("drawSample and the whole run, on a synthetic export", () => {
  let dir: string;
  const base = { n: 120, curated: 40, seed: "test-seed", power: 0.5, floor: 3, excludeIds: [] as string[], includeHumanReviewed: false, maxSources: 3 };

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(tmp, "export-"));
    const c = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    // 2,000 synthetic claims: 1,800 bulk over 3 domains and 4 labels, 200 curated over 2 seed scripts and 5 labels;
    // every 50th has no label, two were reviewed by a person, every 7th has no source.
    await c.run(`
      CREATE TABLE claims AS
      SELECT 'syn-' || lpad(i::VARCHAR, 4, '0') AS id, 'Synthetic claim ' || i || CASE WHEN i % 97 = 0 THEN ', with a comma and a "quote"' ELSE '' END AS text,
        CASE WHEN i % 50 = 0 THEN NULL
             WHEN i > 1800 THEN (['SETTLED', 'SETTLED', 'SETTLED', 'REVERSED', 'CONTESTED', 'RECORDED', 'OPEN'])[1 + i % 7]
             ELSE (['SETTLED', 'SETTLED', 'RECORDED', 'RECORDED', 'RECORDED', 'REVERSED', 'SETTLED', 'RECORDED', 'CONTESTED'])[1 + (i * 7) % 9] END AS epistemicAxis,
        CASE WHEN i > 1800 THEN 'curated_editorial' ELSE (['legislation', 'archives', 'literature'])[1 + i % 3] END AS domain,
        CASE WHEN i > 1800 THEN (['seed:history', 'seed:medicine'])[1 + i % 2] ELSE 'pipeline_' || (i % 3) || '_v1' END AS ingestedBy,
        i > 1800 AS curatedTrajectory,
        CASE WHEN i % 11 = 0 THEN NULL ELSE TIMESTAMP '1900-01-01' + INTERVAL (i) DAY END AS claimEmergedAt,
        CASE WHEN i % 11 = 0 THEN NULL WHEN i % 3 = 0 THEN 'YEAR' WHEN i % 3 = 1 THEN 'MONTH' ELSE 'DAY' END AS claimEmergedPrecision,
        false AS claimEmergedPlaceholder,
        i IN (1801, 3) AS humanReviewed,
        CASE WHEN i IN (1801, 3) THEN 'robert' WHEN i % 40 = 1 THEN 'pipeline_auto' ELSE NULL END AS reviewedBy
      FROM range(1, 2001) t(i)`);
    await c.run(`CREATE TABLE sources AS SELECT 'src-' || i AS id, CASE WHEN i % 13 = 0 THEN 'not a url' ELSE 'https://example.org/source/' || i END AS url FROM range(1, 2401) t(i)`);
    await c.run(`CREATE TABLE edges AS SELECT 'syn-' || lpad(i::VARCHAR, 4, '0') AS claimId, 'src-' || i AS sourceId FROM range(1, 2001) t(i) WHERE i % 7 <> 0`);
    await c.run(`CREATE TABLE status_history AS SELECT 'syn-' || lpad(i::VARCHAR, 4, '0') AS claimId, CASE WHEN i > 1800 THEN 'src-' || (i + 400) ELSE NULL END AS sourceId FROM range(1, 2001) t(i)`);
    for (const t of ["claims", "sources", "edges", "status_history"]) await c.run(`COPY ${t} TO '${path.join(dir, `${t}.parquet`)}' (FORMAT PARQUET)`);
  });

  it("draws the asked numbers from the two parts, each stratum within its size", async () => {
    const d = await drawSample(dir, base);
    expect(d.sample).toHaveLength(120);
    expect(d.key.filter((k) => k.frame === "curated")).toHaveLength(40);
    expect(d.sample.map((s) => s.item)).toEqual(Array.from({ length: 120 }, (_x, i) => i + 1));
    expect(new Set(d.sample.map((s) => s.claimId)).size).toBe(120);
    expect(d.frame).toMatchObject({ claims: 2000, labelled: 1960 });
    expect(d.excluded).toEqual({ noLabel: 40, reviewedByPerson: 2, guidelineExamples: 0 });
    expect(d.frame.inFrame).toBe(1958);
    for (const p of d.plan) { expect(p.n).toBeLessThanOrEqual(p.size); expect(p.n).toBeGreaterThanOrEqual(Math.min(3, p.size)); }
    for (const k of d.key) {
      const p = d.plan.find((x) => x.stratum === k.stratum)!;
      expect([k.stratumSize, k.stratumSample]).toEqual([p.size, p.n]);
      expect(d.key.filter((x) => x.stratum === k.stratum)).toHaveLength(p.n);
      expect(k.stratum).toBe(`${k.frame}: ${k.frame === "curated" ? k.pipeline : k.domain} × ${k.modelLabel}`);
    }
    expect(d.sample.some((s) => s.claimId === "syn-1801" || s.claimId === "syn-0003")).toBe(false); // reviewed by a person
  });

  it("is the same for the same seed, different for another, and keeps the guideline examples out", async () => {
    const one = await drawSample(dir, base), two = await drawSample(dir, base), other = await drawSample(dir, { ...base, seed: "another" });
    expect(two.sample).toEqual(one.sample);
    expect(two.key).toEqual(one.key);
    expect(other.sample.map((s) => s.claimId)).not.toEqual(one.sample.map((s) => s.claimId));
    const examples = one.sample.slice(0, 5).map((s) => s.claimId);
    const without = await drawSample(dir, { ...base, excludeIds: examples });
    expect(without.excluded.guidelineExamples).toBe(5);
    expect(without.sample.filter((s) => examples.includes(s.claimId))).toEqual([]);
    expect(without.sample).toHaveLength(120);
  });

  it("gives the annotator the text, the date and the source URLs, and nothing that tells the label", async () => {
    const d = await drawSample(dir, base);
    for (const s of d.sample) {
      expect(Object.keys(s).sort()).toEqual(["claimDate", "claimId", "item", "pipeline", "sources", "sourcesTotal", "text"]);
      expect(s.text).toMatch(/^Synthetic claim \d+/);
      expect(s.claimDate).toMatch(/^$|^\d{4}$|^\d{4}-\d{2}$|^\d{4}-\d{2}-\d{2}$/);
      for (const u of s.sources) expect(u).toMatch(/^https:\/\/example\.org\/source\/\d+$/);
      expect(s.sources.length).toBeLessThanOrEqual(3);
    }
    const curated = d.sample.find((s) => d.key.find((k) => k.claimId === s.claimId)!.frame === "curated" && s.sourcesTotal === 2);
    expect(curated).toBeDefined(); // a curated claim shows its marker source as well as its edge source
    expect(d.sample.some((s) => s.sourcesTotal === 0)).toBe(true);
  });

  it("runs from the sample to a report with made-up annotators", async () => {
    const d = await drawSample(dir, base);
    const keyFile = write("e2e-key.csv", toCsv(KEY_COLUMNS, d.key.map(keyRecord)));
    const key = readKey(keyFile);
    expect(key).toEqual(d.key);
    // Annotators that copy the dataset's label: perfect agreement everywhere.
    const copy = (name: string) => annotatorFile(name, key.map((k): [string, string] => [k.claimId, k.modelLabel]));
    const same = analyse(key, readAnnotations(copy("synthetic-a0.csv"), key), readAnnotations(copy("synthetic-b0.csv"), key), null, 100, "t");
    expect(same.agreement[0].kappa).toBeCloseTo(1, 12);
    expect(same.adjudicated).toBe(true);
    for (const c of same.comparison) { expect(c.accuracy).toBeCloseTo(1, 12); for (const x of c.axes) if (x.modelItems) { expect(x.precision).toBeCloseTo(1, 12); expect(x.recall).toBeCloseTo(1, 12); } }

    // Made-up annotators that depart from the dataset's label at random, B more often than A.
    const next = rng("made-up annotators");
    const noisy = (name: string, rate: number) => annotatorFile(name, key.map((k): [string, string] => [k.claimId, next() < rate ? (next() < 0.1 ? CANNOT_JUDGE : AXES[Math.floor(next() * AXES.length)]) : k.modelLabel]));
    const a = readAnnotations(noisy("synthetic-a1.csv", 0.1), key), b = readAnnotations(noisy("synthetic-b1.csv", 0.2), key);
    const first = analyse(key, a, b, null, 200, "t");
    expect(first.adjudicated).toBe(false);
    expect(first.disagreements.length).toBeGreaterThan(5);
    expect(first.agreement[0].kappa!).toBeGreaterThan(0.4);
    expect(first.agreement[0].kappa!).toBeLessThan(1);
    expect(first.agreement[0].kappaCi!.lo).toBeLessThanOrEqual(first.agreement[0].kappa!);
    expect(first.agreement[0].kappaCi!.hi).toBeGreaterThanOrEqual(first.agreement[0].kappa!);
    expect(first.agreement.map((r) => r.set)).toEqual(["all", "bulk", "curated"]);

    // The adjudication sheet, filled by taking annotator A's label, read back like a real one.
    const sheet = write("synthetic-adjudication.csv", toCsv(ADJUDICATION_COLUMNS, first.disagreements.map((x) => [x.item, x.claimId, x.a, x.notesA, x.b, x.notesB, x.a, "synthetic"]), true));
    const study = analyse(key, a, b, readAdjudication(sheet, first.disagreements), 200, "t");
    expect(study.adjudicated).toBe(true);
    const all = study.comparison.find((c) => c.set === "all")!;
    expect(all.judged + all.cannotJudge).toBe(120);
    expect(all.accuracy!).toBeGreaterThan(0.6);
    expect(all.accuracy!).toBeLessThan(1);
    expect(all.accuracyCi!.lo).toBeLessThanOrEqual(all.accuracy!);
    expect(all.accuracyCi!.hi).toBeGreaterThanOrEqual(all.accuracy!);
    expect(all.matrix.flat().reduce((s, x) => s + x, 0)).toBe(all.judged);
    expect(study.comparison.map((c) => c.judged).slice(1).reduce((s, x) => s + x, 0)).toBe(all.judged);
    expect(analyse(key, a, b, readAdjudication(sheet, first.disagreements), 200, "t")).toEqual(study); // reproducible
    const text = render(study, ["> **SYNTHETIC TEST DATA. These are not study results.**"]);
    expect(text).toContain("SYNTHETIC TEST DATA");
    expect(text).toContain("### Curated trajectories");
    expect(text).toContain("Counts, dataset label (rows) by human label (columns):");
  });
});
