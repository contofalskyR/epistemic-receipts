/**
 * The annotation kit (scripts/paper/annotation-*.ts, kappa.ts): allocation, file checks, the comparison with the
 * dataset's label, the one-annotator analysis the study uses (annotation-score.ts), Cohen's kappa and adjudication
 * for the two-annotator design that is kept beside it, and runs from a synthetic export to a report.
 *
 * Every label in this file is made up by the test (claim ids syn-0001 …). Nothing here is a study result.
 */
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ADJUDICATION_COLUMNS, BULK_ENRICHED, BULK_NOT_ENRICHED, AXES, CANNOT_JUDGE, KEY_COLUMNS, RARE_AXES, SINGLE_DESIGN, adjudicationRows, allocate, allocateParts, analyse, analyseSingle, bootstrap, cohenKappa, csvCell, disagreements, guardFormula,
  keyRecord, normaliseLabel, normaliseSupport, plannedHalfWidth, readAdjudication, readAnnotations, readCsv, readKey, render, renderSingle, rng, score, toCsv, type Annotation, type KeyRow, type PartCell,
  drawRank, nestedOrder, planMargins, planTable, prefixDeviation, prefixState, rebaseDifference, refreshDifference, sha256,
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
  it("lets a cell carry its own floor", () => {
    const got = allocate([{ key: "rare", size: 50, floor: 12 }, { key: "small", size: 50 }, { key: "huge", size: 10000 }], 30, 1, 5);
    expect(Object.fromEntries(got)).toEqual({ rare: 12, small: 5, huge: 13 });
    expect(() => allocate([{ key: "rare", size: 50, floor: 28 }, { key: "huge", size: 10000 }], 30, 1, 5)).toThrow(/raised for some cells\) needs 33 items, more than n = 30/);
  });
  it("gives the planning half-width of a stratified proportion", () => {
    expect(plannedHalfWidth([{ size: 1_000_000, n: 100 }])).toBeCloseTo(1.96 * Math.sqrt((0.09 / 100) * (1 - 100 / 1_000_000)), 10);
    expect(plannedHalfWidth([{ size: 7, n: 7 }])).toBe(0); // a stratum taken whole has no sampling error
    expect(plannedHalfWidth([{ size: 7, n: 0 }])).toBeNull();
  });
});

describe("allocateParts", () => {
  // Two parts with their own numbers of items; three rare values, one of them with fewer claims than the minimum.
  const cells: PartCell[] = [
    { part: "bulk", key: "b: x × SETTLED", size: 10000, group: null },
    { part: "bulk", key: "b: x × CONTESTED", size: 100, group: "CONTESTED" },
    { part: "bulk", key: "b: y × CONTESTED", size: 4, group: "CONTESTED" },
    { part: "bulk", key: "b: x × ABANDONED", size: 7, group: "ABANDONED" },
    { part: "curated", key: "c: s × SETTLED", size: 3000, group: null },
    { part: "curated", key: "c: s × CONTESTED", size: 50, group: "CONTESTED" },
    { part: "curated", key: "c: s × ABANDONED", size: 19, group: "ABANDONED" },
    { part: "curated", key: "c: t × ABANDONED", size: 5, group: "ABANDONED" },
    { part: "curated", key: "c: s × OPEN", size: 3, group: "OPEN" },
  ];
  it("without a group minimum it is the allocation of each part on its own", () => {
    const got = allocateParts(cells, { bulk: 40, curated: 50 }, 0.5, 5, 0);
    expect(Object.fromEntries(got.n)).toEqual({
      "b: x × SETTLED": 26, "b: x × CONTESTED": 5, "b: y × CONTESTED": 4, "b: x × ABANDONED": 5,
      "c: s × SETTLED": 32, "c: s × CONTESTED": 5, "c: s × ABANDONED": 5, "c: t × ABANDONED": 5, "c: s × OPEN": 3,
    });
    expect(got.groups.every((g) => g.required === 0 && g.floor === 5)).toBe(true);
  });
  it("raises the floor of a short group, the same in each of its cells, until the group has its minimum or all it has", () => {
    // CONTESTED: 5 + 4 + 5 = 14 at the common floor; a floor of 13 gives 13 + 4 + 13 = 30.
    // ABANDONED: 31 claims in all; 7 + 18 + 5 = 30 needs a floor of 18. OPEN: 3 claims, all taken.
    const got = allocateParts(cells, { bulk: 40, curated: 50 }, 0.5, 5, 30);
    expect(Object.fromEntries(got.n)).toEqual({
      "b: x × SETTLED": 16, "b: x × CONTESTED": 13, "b: y × CONTESTED": 4, "b: x × ABANDONED": 7,
      "c: s × SETTLED": 11, "c: s × CONTESTED": 13, "c: s × ABANDONED": 18, "c: t × ABANDONED": 5, "c: s × OPEN": 3,
    });
    expect(got.groups).toEqual([
      { group: "ABANDONED", available: 31, required: 30, sampled: 30, floor: 18 },
      { group: "CONTESTED", available: 154, required: 30, sampled: 30, floor: 13 },
      { group: "OPEN", available: 3, required: 3, sampled: 3, floor: 5 },
    ]);
    expect(total(got.n)).toBe(90);
    expect([...allocateParts(cells, { bulk: 40, curated: 50 }, 0.5, 5, 30).n]).toEqual([...got.n]);
  });
  it("a group can be one part's cells only, and a minimum the part cannot hold is refused", () => {
    const perPart = cells.map((c) => ({ ...c, group: c.group === null ? null : `${c.part}: ${c.group}` }));
    const got = allocateParts(perPart, { bulk: 60, curated: 80 }, 0.5, 5, 30);
    expect(got.groups.find((g) => g.group === "bulk: CONTESTED")).toEqual({ group: "bulk: CONTESTED", available: 104, required: 30, sampled: 30, floor: 26 });
    expect(got.groups.find((g) => g.group === "bulk: ABANDONED")).toMatchObject({ available: 7, required: 7, sampled: 7 });
    expect(got.groups.find((g) => g.group === "curated: ABANDONED")).toMatchObject({ available: 24, required: 24, sampled: 24 });
    expect(() => allocateParts(cells, { bulk: 40, curated: 30 }, 0.5, 5, 30)).toThrow(/more than n = 30/);
    expect(() => allocateParts(cells, { bulk: 40 }, 0.5, 5, 30)).toThrow(/no number of items for part "curated"/);
  });
  it("names the rare status values the owner listed", () => {
    expect([...RARE_AXES].sort()).toEqual(["ABANDONED", "CONTESTED", "OPEN", "REVERSED", "UNRESOLVABLE"]);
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
  it("normalises the answer about the source and refuses the rest", () => {
    expect(normaliseSupport(" Yes ")).toBe("YES");
    expect(normaliseSupport("no")).toBe("NO");
    expect(normaliseSupport("cannot open")).toBe("CANNOT_OPEN");
    expect(normaliseSupport("Cannot-Open")).toBe("CANNOT_OPEN");
    expect(normaliseSupport("")).toBe("");
    expect(normaliseSupport(undefined)).toBe("");
    expect(normaliseSupport("partly")).toBeNull();
    expect(normaliseSupport("y")).toBeNull();
  });
});

const key4: KeyRow[] = [
  { item: 1, claimId: "syn-1", frame: "bulk", stratum: "bulk: courts × SETTLED", stratumSize: 100, stratumSample: 2, modelLabel: "SETTLED", pipeline: "p1", domain: "courts", sourcesTotal: 1, enriched: false, stratumEnriched: 0 },
  { item: 2, claimId: "syn-2", frame: "bulk", stratum: "bulk: courts × SETTLED", stratumSize: 100, stratumSample: 2, modelLabel: "SETTLED", pipeline: "p1", domain: "courts", sourcesTotal: 2, enriched: false, stratumEnriched: 0 },
  { item: 3, claimId: "syn-3", frame: "bulk", stratum: "bulk: courts × RECORDED", stratumSize: 10, stratumSample: 2, modelLabel: "RECORDED", pipeline: "p2", domain: "courts", sourcesTotal: 1, enriched: false, stratumEnriched: 0 },
  { item: 4, claimId: "syn-4", frame: "bulk", stratum: "bulk: courts × RECORDED", stratumSize: 10, stratumSample: 2, modelLabel: "RECORDED", pipeline: "p2", domain: "courts", sourcesTotal: 0, enriched: false, stratumEnriched: 0 }, // syn-4 lists no source
];
// Unless a test says otherwise, an annotator answers "yes" about the source of syn-1 to syn-3 and leaves syn-4 (no source) empty.
const labels = (xs: string[], supports = ["YES", "YES", "YES", ""]) => new Map<string, Annotation>(xs.map((label, i) => [`syn-${i + 1}`, { label, notes: "", supports: supports[i] }]));
const annotatorFile = (name: string, rows: [string, string, string?][]) =>
  write(name, toCsv(["item", "claim_id", "claim_text", "annotator_label", "source_supports", "notes"], rows.map(([id, label, supports], i) => [i + 1, id, "synthetic text", label, supports ?? (id === "syn-4" ? "" : "yes"), ""]), true));

describe("key and annotator files", () => {
  it("round-trips the key and checks it", () => {
    const file = write("key.csv", toCsv(KEY_COLUMNS, key4.map(keyRecord)));
    expect(readKey(file)).toEqual(key4);
    expect(() => readKey(write("key-bad1.csv", toCsv(KEY_COLUMNS, [...key4, key4[0]].map(keyRecord))))).toThrow(/occurs twice/);
    expect(() => readKey(write("key-bad2.csv", toCsv(KEY_COLUMNS, key4.map((k) => keyRecord({ ...k, modelLabel: "TRUE" })))))).toThrow(/not a status value/);
    expect(() => readKey(write("key-bad3.csv", toCsv(KEY_COLUMNS, key4.slice(0, 3).map(keyRecord))))).toThrow(/1 rows, stratum_sample says 2/);
  });
  it("reads the mark of an enriched claim and checks it against the stratum", () => {
    const marked = key4.map((k, i) => ({ ...k, enriched: i === 0, stratumEnriched: i < 2 ? 20 : 0 }));
    expect(readKey(write("key-enriched.csv", toCsv(KEY_COLUMNS, marked.map(keyRecord))))).toEqual(marked);
    const cells = (rows: KeyRow[], change: (cells: (string | number)[], i: number) => (string | number)[]) => toCsv(KEY_COLUMNS, rows.map((k, i) => change(keyRecord(k), i)));
    expect(() => readKey(write("key-bad4.csv", cells(key4, (c, i) => (i === 0 ? [...c.slice(0, 10), "maybe", c[11]] : c))))).toThrow(/enriched_trajectory "maybe" is not yes or no/);
    expect(() => readKey(write("key-bad5.csv", toCsv(KEY_COLUMNS, key4.map((k, i) => keyRecord({ ...k, enriched: i === 0 })))))).toThrow(/1 enriched and 1 other items, from 0 and 100 claims/);
    expect(() => readKey(write("key-bad6.csv", toCsv(KEY_COLUMNS, key4.map((k) => keyRecord({ ...k, stratumEnriched: 101 })))))).toThrow(/stratum_enriched 101 of 100/);
    expect(() => readKey(write("key-bad7.csv", toCsv(KEY_COLUMNS, key4.map((k, i) => keyRecord({ ...k, frame: "curated", enriched: i === 0, stratumEnriched: 5 })))))).toThrow(/enriched_trajectory is yes outside the bulk part/);
  });
  it("reads the flag of the enrichment check, and a key written before the release carried it", () => {
    const flagged: KeyRow[] = key4.map((k, i) => ({ ...k, enriched: i === 0, stratumEnriched: i < 2 ? 20 : 0, ...(i === 0 ? { unverified: true } : {}) }));
    const file = write("key-flag.csv", toCsv(KEY_COLUMNS, flagged.map(keyRecord)));
    expect(fs.readFileSync(file, "utf8").split("\r\n").slice(0, 3).map((l) => l.split(",").at(-1))).toEqual(["unverified_enrichment", "yes", "no"]);
    expect(readKey(file)).toEqual(flagged);
    // Twelve columns, as the key was written before 2026-12-25: every item reads as not flagged.
    expect(readKey(write("key-before-flag.csv", toCsv(KEY_COLUMNS.slice(0, 12), key4.map((k) => keyRecord(k).slice(0, 12)))))).toEqual(key4);
    expect(() => readKey(write("key-bad8.csv", toCsv(KEY_COLUMNS, key4.map((k, i) => [...keyRecord(k).slice(0, 12), i === 0 ? "perhaps" : "no"]))))).toThrow(/unverified_enrichment "perhaps" is not yes or no/);
    expect(() => readKey(write("key-bad9.csv", toCsv(KEY_COLUMNS, key4.map((k, i) => keyRecord({ ...k, unverified: i === 0 })))))).toThrow(/unverified_enrichment is yes on a claim that is not marked enriched_trajectory/);
  });
  it("tells what a new export of the release may change in the key of a sample that is with the annotator", () => {
    const smaller = key4.map((k) => (k.stratum === "bulk: courts × SETTLED" ? { ...k, stratumSize: 90 } : k));
    expect(rebaseDifference(key4, smaller)).toEqual({ problems: [], strata: [{ stratum: "bulk: courts × SETTLED", sizeBefore: 100, sizeAfter: 90, enrichedBefore: 0, enrichedAfter: 0 }], unverifiedBefore: 0, unverifiedAfter: 0 });
    const enriched = key4.map((k, i) => ({ ...k, enriched: i === 0, stratumEnriched: i < 2 ? 20 : 0 }));
    expect(rebaseDifference(enriched, enriched.map((k, i) => (i === 0 ? { ...k, unverified: true } : k)))).toEqual({ problems: [], strata: [], unverifiedBefore: 0, unverifiedAfter: 1 });
    expect(rebaseDifference(key4, key4)).toEqual({ problems: [], strata: [], unverifiedBefore: 0, unverifiedAfter: 0 });
    // Anything else is another sample: an item under another number, another claim, a missing item, another label, another count of sources, another number drawn in a stratum.
    expect(rebaseDifference(key4, key4.map((k) => ({ ...k, item: 5 - k.item }))).problems).toEqual(["4 item(s) differ in their number, stratum, label, importer, domain or sources (first: item 4)"]);
    expect(rebaseDifference(key4, key4.map((k, i) => (i === 3 ? { ...k, claimId: "syn-9" } : k))).problems).toEqual(["1 item(s) of the draw are not in the key"]);
    expect(rebaseDifference(key4, key4.slice(0, 3)).problems).toEqual(["the key holds 4 items, the draw gives 3"]);
    expect(rebaseDifference(key4, key4.map((k, i) => (i === 0 ? { ...k, modelLabel: "REVERSED" } : k))).problems[0]).toMatch(/^1 item\(s\) differ/);
    expect(rebaseDifference(key4, key4.map((k, i) => (i === 1 ? { ...k, sourcesTotal: 5 } : k))).problems[0]).toMatch(/^1 item\(s\) differ/);
    expect(rebaseDifference(key4, key4.map((k) => ({ ...k, stratumSample: 3 }))).problems[0]).toMatch(/^4 item\(s\) differ/);
  });
  it("lets a new export change the text of an item only on the importers whose texts were corrected, and nothing else", () => {
    const header = ["item", "claim_id", "claim_date", "claim_text", "source_1", "sources_total", "annotator_label", "source_supports", "notes"];
    const row = (item: number, id: string, text: string, source = "https://example.org/a") => ({ item: String(item), claim_id: id, claim_date: "2001-05-16", claim_text: text, source_1: source, sources_total: "1", annotator_label: "", source_supports: "", notes: "" });
    const before = [row(1, "syn-1", "The opening of an abstract, cut short"), row(2, "syn-2", "A sentence the importer built."), row(3, "syn-3", "A title that was a title before")];
    const importerOf = (id: string) => ({ "syn-1": "papers_v1", "syn-2": "votes_v1", "syn-3": "papers_v1" } as Record<string, string>)[id];
    const titled = before.map((r, i) => (i === 0 ? { ...r, claim_text: "The title" } : r));
    expect(refreshDifference(header, before, titled, importerOf, ["papers_v1"])).toEqual({ problems: [], problemCount: 0, changed: [{ item: 1, claimId: "syn-1", pipeline: "papers_v1", charactersBefore: 37, charactersAfter: 9 }] });
    expect(refreshDifference(header, before, before, importerOf, ["papers_v1"])).toEqual({ problems: [], problemCount: 0, changed: [] });
    // A text of another importer, another source, another order, a missing item: each is refused, and no text is in the message.
    expect(refreshDifference(header, before, before.map((r, i) => (i === 1 ? { ...r, claim_text: "Another sentence." } : r)), importerOf, ["papers_v1"]).problems).toEqual(["item 2: the text of a claim of votes_v1 would change"]);
    expect(refreshDifference(header, before, titled.map((r, i) => (i === 0 ? { ...r, source_1: "https://example.org/b" } : r)), importerOf, ["papers_v1"]).problems).toEqual(["row 1 (item 1): source_1 would change"]);
    expect(refreshDifference(header, before, [titled[1], titled[0], titled[2]], importerOf, ["papers_v1"]).problems).toEqual(["row 1 (item 1): item, claim_id would change", "row 2 (item 2): item, claim_id would change"]);
    expect(refreshDifference(header, before, titled.slice(0, 2), importerOf, ["papers_v1"]).problems).toEqual(["sample.csv holds 3 items, the draw gives 2"]);
    expect(refreshDifference(header, before, titled, () => undefined, ["papers_v1"]).problems).toEqual(["item 1: the text of a claim of an importer the key does not name would change"]);
    const many = Array.from({ length: 30 }, (_x, i) => row(i + 1, `syn-${i + 1}`, "before"));
    const all = refreshDifference(header, many, many.map((r) => ({ ...r, claim_text: "after" })), () => "votes_v1", ["papers_v1"]);
    expect([all.problems.length, all.problemCount, all.changed.length]).toEqual([20, 30, 0]);
  });
  it("accepts a complete file in any row order and letter case", () => {
    const got = readAnnotations(annotatorFile("ok.csv", [["syn-3", "recorded"], ["syn-1", "Settled"], ["syn-4", "cannot judge"], ["syn-2", "REVERSED"]]), key4);
    expect([...got].sort()).toEqual([
      ["syn-1", { label: "SETTLED", notes: "", supports: "YES" }], ["syn-2", { label: "REVERSED", notes: "", supports: "YES" }],
      ["syn-3", { label: "RECORDED", notes: "", supports: "YES" }], ["syn-4", { label: CANNOT_JUDGE, notes: "", supports: "" }],
    ]);
  });
  it("reads the answer about the source, and keeps it empty where the item lists none", () => {
    const got = readAnnotations(annotatorFile("support.csv", [["syn-1", "SETTLED", "No"], ["syn-2", "SETTLED", "cannot open"], ["syn-3", "RECORDED", "YES"], ["syn-4", "RECORDED", "Cannot open"]]), key4);
    expect([...got.values()].map((x) => x.supports)).toEqual(["NO", "CANNOT_OPEN", "YES", ""]); // "cannot open" on an item without a source is no answer
    const run = (rows: [string, string, string?][], allowIncomplete = false) => () => readAnnotations(annotatorFile("support-defect.csv", rows), key4, allowIncomplete);
    const rest: [string, string, string?][] = [["syn-3", "RECORDED"], ["syn-4", "RECORDED"]];
    expect(run([["syn-1", "SETTLED", "partly"], ["syn-2", "SETTLED"], ...rest])).toThrow(/1 source_supports value\(s\) outside the vocabulary \(row 2: "partly"\); allowed: yes, no, cannot open/);
    expect(run([["syn-1", "SETTLED", ""], ["syn-2", "SETTLED"], ...rest])).toThrow(/1 item\(s\) with a source have no source_supports answer yet \(syn-1\)/);
    expect(run([["syn-1", "SETTLED"], ["syn-2", "SETTLED"], ["syn-3", "RECORDED"], ["syn-4", "RECORDED", "yes"]])).toThrow(/says yes or no on 1 item\(s\) that list no source \(row 5: syn-4\)/);
    expect(run([["syn-1", "SETTLED", ""], ["syn-2", "SETTLED"], ...rest], true)().get("syn-1")).toEqual({ label: "SETTLED", notes: "", supports: "" });
    expect(() => readAnnotations(write("old-format.csv", toCsv(["claim_id", "annotator_label"], [["syn-1", "SETTLED"]])), key4)).toThrow(/must name the columns claim_id, annotator_label, source_supports/);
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
    // columns: item, claim_id, label_a, notes_a, label_b, notes_b, adjudicated_label, supports_a, supports_b, adjudicated_supports, notes
    const two = (label2: string, label4: string, b2 = "RECORDED") => sheet([[2, "syn-2", "SETTLED", "", b2, "", label2, "yes", "yes", "yes", ""], [4, "syn-4", "RECORDED", "", CANNOT_JUDGE, "", label4, "", "", "", ""]]);
    expect([...readAdjudication(two("recorded", "CANNOT_JUDGE"), open)]).toEqual([["syn-2", { label: "RECORDED", supports: "YES" }], ["syn-4", { label: CANNOT_JUDGE, supports: "" }]]);
    expect(() => readAdjudication(sheet([[2, "syn-2", "SETTLED", "", "RECORDED", "", "RECORDED", "yes", "yes", "yes", ""]]), open)).toThrow(/1 disagreement\(s\) are not in the file/);
    expect(() => readAdjudication(two("RECORDED", "RECORDED", "REVERSED"), open)).toThrow(/are not the annotators' current labels \(SETTLED \/ RECORDED\)/);
    expect(() => readAdjudication(two("", "RECORDED"), open)).toThrow(/adjudicated_label "" is blank/);
    expect(() => readAdjudication(sheet([[1, "syn-1", "SETTLED", "", "SETTLED", "", "SETTLED", "yes", "yes", "yes", ""]]), open)).toThrow(/"syn-1" is not a current disagreement/);
    expect(adjudicationRows(open)).toEqual([[2, "syn-2", "SETTLED", "", "RECORDED", "", "", "yes", "yes", "yes", ""], [4, "syn-4", "RECORDED", "", CANNOT_JUDGE, "", "", "", "", "", ""]]);
  });
  it("uses the agreed label, or the adjudicated one, and leaves CANNOT_JUDGE out of the comparison", () => {
    const study = analyse(key4, a, b, new Map([["syn-2", { label: "RECORDED", supports: "YES" }], ["syn-4", { label: CANNOT_JUDGE, supports: "" }]]), 50);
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
  it("reports the bulk part with and without the enriched claims, each weighted to its own claims", () => {
    expect(analyse(key4, a, b, null, 20).agreement.map((r) => r.set)).toEqual(["all", "bulk"]); // no enriched item, no extra rows
    // syn-1 is an enriched claim; 20 of the 100 claims of its stratum are enriched.
    const keyE = key4.map((k, i) => ({ ...k, enriched: i === 0, stratumEnriched: i < 2 ? 20 : 0 }));
    const a2 = labels(["SETTLED", "SETTLED", "RECORDED", "RECORDED"]), b2 = labels(["RECORDED", "SETTLED", "RECORDED", "RECORDED"]);
    const study = analyse(keyE, a2, b2, new Map([["syn-1", { label: "RECORDED", supports: "YES" }]]), 50);
    expect(study.enrichedBulkItems).toBe(1);
    expect(study.agreement.map((r) => [r.set, r.items])).toEqual([["all", 4], ["bulk", 4], [BULK_NOT_ENRICHED, 3], [BULK_ENRICHED, 1]]);
    const accuracy = (set: string) => study.comparison.find((c) => c.set === set)!.accuracy;
    expect(accuracy("bulk")).toBeCloseTo(60 / 110, 12);          // syn-1 wrong for 50 claims; syn-2 right for 50; syn-3 and syn-4 right for 5 each
    expect(accuracy(BULK_NOT_ENRICHED)).toBeCloseTo(1, 12);      // syn-2 stands for the 80 other claims of its stratum
    expect(accuracy(BULK_ENRICHED)).toBeCloseTo(0, 12);          // syn-1 stands for the 20 enriched claims
    expect(study.support.rates.map((r) => r.set)).toEqual(["all", "bulk", BULK_NOT_ENRICHED, BULK_ENRICHED]);
    const text = render(study);
    expect(text).toContain("1 of the bulk items are enriched claims");
    expect(text).toContain("### Bulk records without the enriched claims");
    expect(text).toContain("| Bulk records: the enriched claims alone | 1 |");
  });
  it("reports a stratum that ends with no judged item", () => {
    const study = analyse(key4, labels(["SETTLED", "SETTLED", CANNOT_JUDGE, CANNOT_JUDGE]), labels(["SETTLED", "SETTLED", CANNOT_JUDGE, CANNOT_JUDGE]), null, 20);
    expect(study.adjudicated).toBe(true); // no disagreement, so nothing to adjudicate
    expect(study.comparison[0].strataWithoutJudgedItems).toEqual([{ stratum: "bulk: courts × RECORDED", size: 10 }]);
  });
});

describe("does the source support the claim", () => {
  // Both annotators give the dataset's label, so only the source answers differ.
  // Stratum S (100 claims): syn-1, syn-2. Stratum R (10 claims): syn-3, and syn-4, which lists no source.
  const same = ["SETTLED", "SETTLED", "RECORDED", "RECORDED"];
  const a = labels(same, ["YES", "NO", "YES", ""]);
  const b = labels(same, ["YES", "YES", "CANNOT_OPEN", ""]);
  const open = disagreements(key4, a, b);
  const sheet = (rows: (string | number)[][]) => write("adjudication-support.csv", toCsv(ADJUDICATION_COLUMNS, rows, true));

  it("lists items that differ in the source answer only, with the agreed label filled in", () => {
    expect(open.map((d) => [d.claimId, d.label, d.supports, d.supportsA, d.supportsB])).toEqual([["syn-2", false, true, "NO", "YES"], ["syn-3", false, true, "YES", "CANNOT_OPEN"]]);
    expect(adjudicationRows(open)).toEqual([
      [2, "syn-2", "SETTLED", "", "SETTLED", "", "SETTLED", "no", "yes", "", ""],
      [3, "syn-3", "RECORDED", "", "RECORDED", "", "RECORDED", "yes", "cannot open", "", ""],
    ]);
  });
  it("measures agreement on the items whose source both opened", () => {
    const study = analyse(key4, a, b, null, 50);
    // answered by both: syn-1, syn-2, syn-3. Both opened: syn-1 (yes / yes) and syn-2 (no / yes): raw agreement 1/2;
    // A says yes on half, B on all: expected 0.5 · 1 + 0.5 · 0 = 0.5, so kappa is 0.
    expect(study.support).toMatchObject({ withSource: 3, withoutSource: 1, rates: [] });
    expect(study.support.agreement[0]).toMatchObject({ set: "all", answered: 3, bothOpened: 2, eitherCannotOpen: 1 });
    expect(study.support.agreement[0].agreement).toBeCloseTo(0.5, 12);
    expect(study.support.agreement[0].kappa).toBeCloseTo(0, 12);
    expect(study.adjudicated).toBe(false);
    const text = render(study);
    expect(text).toContain("## 3. Does the linked source support the claim?");
    expect(text).toContain("**Not computed.** 0 disagreement(s) have no adjudicated label yet, and 2 have no adjudicated answer about the source");
    expect(text).toContain("**Shares not computed.**");
  });
  it("reads the settled answers and refuses a sheet that changes an agreed cell or leaves the open one blank", () => {
    const rows = (s2: string, s3: string, label2 = "SETTLED") => sheet([[2, "syn-2", "SETTLED", "", "SETTLED", "", label2, "no", "yes", s2, ""], [3, "syn-3", "RECORDED", "", "RECORDED", "", "", "yes", "cannot open", s3, ""]]);
    expect([...readAdjudication(rows("no", "Yes"), open)]).toEqual([["syn-2", { label: "SETTLED", supports: "NO" }], ["syn-3", { label: "RECORDED", supports: "YES" }]]);
    expect(() => readAdjudication(rows("", "yes"), open)).toThrow(/adjudicated_supports "" is blank/);
    expect(() => readAdjudication(rows("maybe", "yes"), open)).toThrow(/adjudicated_supports "maybe" is not yes, no or cannot open/);
    expect(() => readAdjudication(rows("no", "yes", "REVERSED"), open)).toThrow(/the annotators agree on SETTLED; adjudicated_label must stay SETTLED or empty/);
    expect(() => readAdjudication(sheet([[2, "syn-2", "SETTLED", "", "SETTLED", "", "", "yes", "yes", "no", ""], [3, "syn-3", "RECORDED", "", "RECORDED", "", "", "yes", "cannot open", "yes", ""]]), open)).toThrow(/the source answers in the file \(yes \/ yes\) are not the annotators' current answers \(no \/ yes\)/);
  });
  it("weights the share of supported claims to the release", () => {
    // Final answers: syn-1 yes, syn-2 no (adjudicated), syn-3 yes (adjudicated), syn-4 none.
    // Each item of S stands for 100 / 2 = 50 claims, each item of R for 10 / 2 = 5 (syn-4 is sampled, so it counts in the 2).
    const study = analyse(key4, a, b, new Map([["syn-2", { label: "SETTLED", supports: "NO" }], ["syn-3", { label: "RECORDED", supports: "YES" }]]), 200);
    const all = study.support.rates.find((r) => r.set === "all")!;
    expect(all).toMatchObject({ answered: 3, cannotOpen: 0, opened: 3, supported: 2 });
    expect(all.rate).toBeCloseTo(55 / 105, 12);
    expect(all.rateUnweighted).toBeCloseTo(2 / 3, 12);
    expect(all.cannotOpenShare).toBeCloseTo(0, 12);
    // If the adjudicator finds the source of syn-3 cannot be opened: 50 of the 100 opened claims, and 5 of 105 not opened.
    const closed = analyse(key4, a, b, new Map([["syn-2", { label: "SETTLED", supports: "NO" }], ["syn-3", { label: "RECORDED", supports: "CANNOT_OPEN" }]]), 200).support.rates[0];
    expect(closed).toMatchObject({ answered: 3, cannotOpen: 1, opened: 2, supported: 1 });
    expect(closed.rate).toBeCloseTo(0.5, 12);
    expect(closed.cannotOpenShare).toBeCloseTo(5 / 105, 12);
    const text = render(study);
    expect(text).toContain("| All items | 3 | 0 | 0.0");
    expect(text).toContain("Disagreements on the source: 2.");
    expect(study.comparison[0].accuracy).toBeCloseTo(1, 12); // the labels were never in question
  });
});

// ── One annotator, one pass: the study as it is run ─────────────────────────────

const ROOT = path.resolve(__dirname, "../..");
/** Runs scripts/paper/annotation-score.ts as the owner will; returns its exit status and what it printed. */
function scoreCli(args: string[]): { status: number; text: string } {
  try {
    return { status: 0, text: execFileSync(path.join(ROOT, "node_modules", ".bin", "tsx"), [path.join(ROOT, "scripts/paper/annotation-score.ts"), ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) {
    const x = e as { status?: number; stdout?: string; stderr?: string };
    return { status: x.status ?? -1, text: `${x.stdout ?? ""}${x.stderr ?? ""}` };
  }
}

describe("one annotator, one pass", () => {
  // Stratum S (100 claims, dataset label SETTLED): syn-1, syn-2. Stratum R (10 claims, RECORDED): syn-3, and syn-4, which lists no source.
  const one = labels(["SETTLED", "RECORDED", "RECORDED", CANNOT_JUDGE], ["YES", "NO", "CANNOT_OPEN", ""]);

  it("compares the dataset's label with the annotator's label, weighted to the release", () => {
    const study = analyseSingle(key4, one, 200, "t");
    expect(study).toMatchObject({ design: "one annotator, one pass", keyItems: 4, items: 4, enrichedBulkItems: 0, frames: ["bulk"] });
    expect(SINGLE_DESIGN).toBe("one annotator, one pass");
    expect(study.answers.filter((x) => x.items > 0)).toEqual([{ label: "RECORDED", items: 2 }, { label: "SETTLED", items: 1 }, { label: CANNOT_JUDGE, items: 1 }]);
    expect(study.answers.map((x) => x.label)).toEqual([...AXES, CANNOT_JUDGE]);
    const all = study.comparison.find((c) => c.set === "all")!;
    // Judged: syn-1 and syn-2 (50 claims each) and syn-3 (the one judged item of R, so all 10 of its claims). syn-4 is left out.
    expect(all).toMatchObject({ judged: 3, cannotJudge: 1, strataWithoutJudgedItems: [] });
    expect(all.accuracy).toBeCloseTo(60 / 110, 12);
    expect(all.accuracyUnweighted).toBeCloseTo(2 / 3, 12);
    const axis = (name: string) => all.axes.find((x) => x.axis === name)!;
    expect(axis("SETTLED")).toMatchObject({ modelItems: 2, humanItems: 1, agree: 1 });
    expect(axis("SETTLED").precision).toBeCloseTo(0.5, 12);
    expect(axis("SETTLED").recall).toBeCloseTo(1, 12);
    expect(axis("RECORDED")).toMatchObject({ modelItems: 1, humanItems: 2, agree: 1 });
    expect(axis("RECORDED").precision).toBeCloseTo(1, 12);
    expect(axis("RECORDED").recall).toBeCloseTo(10 / 60, 12);
    expect(axis("REVERSED")).toMatchObject({ modelItems: 0, humanItems: 0, precision: null, recall: null });
    // Counts, dataset label in rows and the annotator's in columns, in the order of AXES (RECORDED first, SETTLED second).
    expect(all.matrix[0].slice(0, 2)).toEqual([1, 0]);
    expect(all.matrix[1].slice(0, 2)).toEqual([1, 1]);
    expect(all.matrix.flat().reduce((sum, x) => sum + x, 0)).toBe(3);
  });

  it("gives the share of claims whose source supports them, and the share that could not be opened", () => {
    const study = analyseSingle(key4, one, 200, "t");
    expect(study.support).toMatchObject({ withSource: 3, withoutSource: 1 });
    expect(study.sourceAnswers).toEqual([{ answer: "YES", items: 1 }, { answer: "NO", items: 1 }, { answer: "CANNOT_OPEN", items: 1 }, { answer: "", items: 0 }]);
    // An item of S stands for 50 claims, an item of R for 5 (syn-4 is labelled, so R has two labelled items).
    const all = study.support.rates.find((r) => r.set === "all")!;
    expect(all).toMatchObject({ answered: 3, cannotOpen: 1, opened: 2, supported: 1 });
    expect(all.rate).toBeCloseTo(50 / 100, 12);
    expect(all.rateUnweighted).toBeCloseTo(1 / 2, 12);
    expect(all.cannotOpenShare).toBeCloseTo(5 / 105, 12);
  });

  it("is the two-annotator analysis of two annotators who answer alike, less everything about agreement", () => {
    const single = analyseSingle(key4, one, 300, "same-seed");
    const twin = analyse(key4, one, one, null, 300, "same-seed");
    expect(twin.adjudicated).toBe(true);
    expect(single.comparison).toEqual(twin.comparison);
    expect(single.support.rates).toEqual(twin.support.rates);
    expect(analyseSingle(key4, one, 300, "same-seed")).toEqual(single); // reproducible from its seed
    // No agreement between annotators, no disagreement list, no adjudication: the design has none of them.
    expect(Object.keys(single).sort()).toEqual(["answers", "comparison", "design", "enrichedBulkItems", "frames", "items", "keyItems", "planning", "replicates", "sample", "seed", "sourceAnswers", "support", "unverified"]);
    expect(single.unverified).toEqual({ inKey: 0, items: [] });
    expect(Object.keys(single.support).sort()).toEqual(["rates", "withSource", "withoutSource"]);
    expect(JSON.stringify(single)).not.toMatch(/kappa|adjudicat|disagree/i);
  });

  it("leaves out the items without a label, and reports the bulk part with and without the enriched claims", () => {
    const partial = new Map([...one].filter(([id]) => id === "syn-1" || id === "syn-3"));
    const part = analyseSingle(key4, partial, 50, "t");
    expect(part).toMatchObject({ keyItems: 4, items: 2 });
    expect(part.comparison[0]).toMatchObject({ judged: 2, cannotJudge: 0 });
    expect(part.comparison[0].accuracy).toBeCloseTo(1, 12); // syn-1 for the 100 claims of S, syn-3 for the 10 of R
    // syn-1 is an enriched claim; 20 of the 100 claims of its stratum are enriched.
    const keyE = key4.map((k, i) => ({ ...k, enriched: i === 0, stratumEnriched: i < 2 ? 20 : 0 }));
    const study = analyseSingle(keyE, labels(["RECORDED", "SETTLED", "RECORDED", "RECORDED"]), 50, "t");
    expect(study.enrichedBulkItems).toBe(1);
    expect(study.comparison.map((c) => [c.set, c.judged])).toEqual([["all", 4], ["bulk", 4], [BULK_NOT_ENRICHED, 3], [BULK_ENRICHED, 1]]);
    const accuracy = (set: string) => study.comparison.find((c) => c.set === set)!.accuracy;
    expect(accuracy("bulk")).toBeCloseTo(60 / 110, 12);     // syn-1 differs for 50 claims; syn-2 agrees for 50; syn-3 and syn-4 for 5 each
    expect(accuracy(BULK_NOT_ENRICHED)).toBeCloseTo(1, 12); // syn-2 stands for the 80 other claims of its stratum
    expect(accuracy(BULK_ENRICHED)).toBeCloseTo(0, 12);     // syn-1 stands for the 20 enriched claims
    expect(study.support.rates.map((r) => r.set)).toEqual(["all", "bulk", BULK_NOT_ENRICHED, BULK_ENRICHED]);
    expect(analyseSingle(key4, labels(["SETTLED", "SETTLED", CANNOT_JUDGE, CANNOT_JUDGE]), 20, "t").comparison[0].strataWithoutJudgedItems).toEqual([{ stratum: "bulk: courts × RECORDED", size: 10 }]);
  });

  it("writes a report that names the design and no measure of agreement between annotators", () => {
    const text = renderSingle(analyseSingle(key4, one, 50, "t"), ["> banner"]);
    expect(text).toContain("> banner");
    expect(text).toContain("Design: one annotator, one pass.");
    expect(text).toContain("Items labelled: 4 of 4.");
    expect(text).toContain("## 2. The dataset's label against the annotator's label");
    expect(text).toContain("Judged items: 3 (1 left out as CANNOT_JUDGE).");
    expect(text).toContain("| SETTLED | 2 | 50.0");
    expect(text).toContain("Counts, dataset label (rows) by the annotator's label (columns):");
    expect(text).toContain("## 3. Does the linked source support the claim?");
    expect(text).toContain("| All items | 3 | 1 | 4.8");
    expect(text).toContain("yes 1, no 1, cannot open 1.");
    expect(text).not.toMatch(/κ|kappa|Cohen|adjudicated|\bannotator [AB]\b|both annotators/i);
    expect(text.match(/agreement between annotators/g)).toHaveLength(1); // the one sentence that says there is none
  });

  it("annotation-score.ts: checks a file without comparing it, scores a finished file once, and says so when it is scored again", () => {
    const dir = fs.mkdtempSync(path.join(tmp, "score-"));
    const keyFile = path.join(dir, "key.csv"), out = path.join(dir, "out");
    fs.writeFileSync(keyFile, toCsv(KEY_COLUMNS, key4.map(keyRecord)));
    const file = (name: string, rows: [string, string, string, string][]) => {
      const f = path.join(dir, name);
      fs.writeFileSync(f, toCsv(["item", "claim_id", "claim_text", "annotator_label", "source_supports", "notes"], rows.map(([id, label, supports, notes], i) => [i + 1, id, "synthetic text", label, supports, notes]), true));
      return f;
    };
    const args = (labelsFile: string, ...more: string[]) => ["--labels", labelsFile, "--key", keyFile, "--out", out, "--replicates", "50", ...more];
    const partial = file("synthetic-partial.csv", [["syn-1", "settled", "yes", ""], ["syn-2", "", "", ""], ["syn-3", "recorded", "", ""], ["syn-4", "cannot judge", "", ""]]);
    const done = file("synthetic-labels.csv", [["syn-1", "settled", "yes", ""], ["syn-2", "recorded", "no", ""], ["syn-3", "recorded", "cannot open", ""], ["syn-4", "cannot judge", "", "made up"]]);

    // --check: progress only. It writes nothing and prints nothing that depends on the dataset's labels.
    const checked = scoreCli(args(partial, "--check"));
    expect(checked.status).toBe(0);
    expect(checked.text).toContain("items with a label: 3 of 4 (1 to go for the whole file)");
    expect(checked.text).toContain("with a label and no source_supports answer yet: 1 (items 3)");
    expect(checked.text).toContain("CANNOT_JUDGE without a note (the guidelines ask for one): 1 (items 4)");
    expect(checked.text).toContain("items before item 4 without a label: 1 (items 2). The sample is the labelled rows from the first row down, so these need a label.");
    expect(checked.text).toContain("Nothing was compared with the dataset's labels and nothing was written.");
    expect(checked.text).not.toMatch(/precision|recall|agree|%/i); // with a gap not even the margins are printed
    expect(fs.existsSync(out)).toBe(false);
    const whole = scoreCli(args(done, "--check"));
    expect(whole.text).toContain("Items 1 to 4 are complete: that is the whole file. When you stop, commit the file, then run the script without --check.");
    expect(whole.text).toContain("What the first 4 of 4 items can show");
    expect(whole.text).not.toMatch(/precision|recall|agree/i);
    expect(fs.existsSync(out)).toBe(false);
    const misspelt = scoreCli(args(file("synthetic-misspelt.csv", [["syn-1", "settld", "yes", ""], ["syn-2", "", "", ""], ["syn-3", "", "", ""], ["syn-4", "", "", ""]]), "--check"));
    expect(misspelt.status).toBe(1);
    expect(misspelt.text).toContain('1 label(s) outside the vocabulary (row 2: "settld")');

    // A file with a gap, or with a labelled row that lacks its answer about the source, is not scored.
    const early = scoreCli(args(partial));
    expect(early.status).toBe(1);
    expect(early.text).toContain("1 item(s) before item 4 have no label yet (items 2); the sample is the labelled rows from the first row down");
    expect(early.text).toContain("1 item(s) with a label and a source have no source_supports answer yet (items 3)");
    expect(fs.existsSync(out)).toBe(false);
    const none = scoreCli(args(file("synthetic-empty.csv", [["syn-1", "", "", ""], ["syn-2", "", "", ""], ["syn-3", "", "", ""], ["syn-4", "", "", ""]])));
    expect(none.status).toBe(1);
    expect(none.text).toContain("no item has a label yet");

    // The annotator may stop after any item: the labelled rows from the first row down are the sample.
    const stopped = file("synthetic-stopped.csv", [["syn-1", "settled", "yes", ""], ["syn-2", "recorded", "no", ""], ["syn-3", "", "", ""], ["syn-4", "", "", ""]]);
    const stoppedCheck = scoreCli(args(stopped, "--check"));
    expect(stoppedCheck.text).toContain("Items 1 to 2 are complete. You can stop here or go on: the labelled rows are the sample. Decide from the margins above, not from a score. When you stop, commit the file");
    expect(stoppedCheck.text).toContain("What the first 2 of 4 items can show");
    expect(stoppedCheck.text).toContain("| Bulk records | 2 | 1 of 2 | 100 of 110 |");
    expect(stoppedCheck.text).not.toMatch(/precision|recall|agree/i);
    const planned = scoreCli(["--plan", "2", "--key", keyFile]);
    expect(planned.status).toBe(0);
    expect(planned.text).toContain("| Bulk records | 2 | 1 of 2 | 100 of 110 |");
    expect(scoreCli(["--plan", "5", "--key", keyFile]).text).toContain("--plan takes a number of items from 1 to 4");
    const out3 = path.join(dir, "out3");
    const half = scoreCli(["--labels", stopped, "--key", keyFile, "--out", out3, "--replicates", "50"]);
    expect(half.status).toBe(0);
    expect(half.text).toContain("design: one annotator, one pass; items labelled: 2 of 4");
    const halfReport = fs.readFileSync(path.join(out3, "results.md"), "utf8");
    expect(halfReport).toContain("**Sample: 2 of the 4 items, items 1 to 2.** The annotator stopped there; labels given after this score would not be blind to it.");
    expect(halfReport).toContain("The annotator labelled items 1 to 2 and stopped there, so the sample is those 2 items.");
    expect(halfReport).toContain("Strata without a labelled item are not represented in any weighted figure: 1 of the 2 strata of the bulk records (10 of 110 claims).");
    expect(halfReport).not.toContain("**Incomplete:**");
    expect(JSON.parse(fs.readFileSync(path.join(out3, "results.json"), "utf8")).sample).toEqual({ labelled: 2, of: 4, lastItem: 2, prefix: true, gaps: 0 });
    expect(fs.existsSync(out)).toBe(false);

    // The finished file.
    const scored = scoreCli(args(done, "--annotator", "SYN"));
    expect(scored.status).toBe(0);
    expect(scored.text).toContain("design: one annotator, one pass; items labelled: 4 of 4");
    const report = fs.readFileSync(path.join(out, "results.md"), "utf8");
    expect(report).toContain("SYNTHETIC TEST DATA. These are not study results.");
    expect(report).toContain("Annotator: SYN.");
    expect(report).toContain("- labels file in git: not committed when scored");
    expect(report).toContain("| SETTLED | 2 | 50.0");
    expect(report).not.toMatch(/κ|kappa|Cohen/i);
    expect(report).not.toContain("Scored again");
    const json = JSON.parse(fs.readFileSync(path.join(out, "results.json"), "utf8"));
    expect(json).toMatchObject({ design: "one annotator, one pass", annotator: "SYN", items: 4, keyItems: 4, rescoredAfter: null });
    expect(Object.keys(json.inputs)).toEqual(["labels", "key"]);
    expect(json.comparison[0].accuracy).toBeCloseTo(60 / 110, 12);
    expect(json.support.rates[0].rate).toBeCloseTo(0.5, 12);
    expect(JSON.stringify(json)).not.toMatch(/kappa/i);
    // Checksums stand first in their object, on a line of their own without the word "key" (the secret scanner's rule).
    expect(fs.readFileSync(path.join(out, "results.json"), "utf8")).toMatch(/"key": \{\n\s+"sha256": "[0-9a-f]{64}",\n\s+"file": /);

    // The same file again is the same score; another version of the labels is refused unless asked for, and then flagged.
    expect(scoreCli(args(done, "--annotator", "SYN")).status).toBe(0);
    const changed = file("synthetic-changed.csv", [["syn-1", "settled", "yes", ""], ["syn-2", "settled", "no", ""], ["syn-3", "recorded", "cannot open", ""], ["syn-4", "cannot judge", "", "made up"]]);
    const refused = scoreCli(args(changed));
    expect(refused.status).toBe(1);
    expect(refused.text).toContain("holds the score of another version of the labels file");
    expect(JSON.parse(fs.readFileSync(path.join(out, "results.json"), "utf8")).comparison[0].accuracy).toBeCloseTo(60 / 110, 12); // untouched
    expect(scoreCli(args(changed, "--rescore")).status).toBe(0);
    expect(fs.readFileSync(path.join(out, "results.md"), "utf8")).toContain("**Scored again.** The results this run replaces were the score of another version of the labels file");
    expect(JSON.parse(fs.readFileSync(path.join(out, "results.json"), "utf8")).rescoredAfter).toMatch(/^another version of the labels file \(sha256 [0-9a-f]{16}\)$/);

    // An unfinished file can be scored when asked; the report says what that means.
    const out2 = path.join(dir, "out2");
    expect(scoreCli(["--labels", partial, "--key", keyFile, "--out", out2, "--replicates", "50", "--allow-incomplete"]).status).toBe(0);
    const gappy = fs.readFileSync(path.join(out2, "results.md"), "utf8");
    expect(gappy).toContain("**Incomplete:** 1 item(s) before item 4 have no label and 1 labelled item(s) have no answer about their source.");
    expect(gappy).toContain("**The labelled items are not a prefix of the file:** 1 item(s) before item 4 have no label.");

    // sample.csv itself is never the labels file.
    fs.writeFileSync(path.join(dir, "sample.csv"), fs.readFileSync(done));
    const itself = scoreCli(["--labels", path.join(dir, "sample.csv"), "--key", keyFile, "--out", out2]);
    expect(itself.status).toBe(1);
    expect(itself.text).toContain("Fill in a copy");
  });
});

// ── The nested order and the labelled prefix ────────────────────────────────────

describe("items on a claim with a flagged status row", () => {
  const one = labels(["SETTLED", "REVERSED", "RECORDED", "RECORDED"]);
  const flagged: KeyRow[] = key4.map((k, i) => (i < 2 ? { ...k, enriched: true, stratumEnriched: 20, ...(i === 1 ? { unverified: true } : {}) } : k));

  it("says nothing of them when the key marks none", () => {
    const plain = analyseSingle(key4, one, 50, "s");
    expect(plain.unverified).toEqual({ inKey: 0, items: [] });
    expect(renderSingle(plain)).not.toMatch(/## 4\./);
  });
  it("lists the labelled ones apart, as plain items, and leaves every other figure as it is", () => {
    const study = analyseSingle(flagged, one, 50, "s");
    expect(study.unverified).toEqual({ inKey: 1, items: [{ item: 2, stratum: "bulk: courts × SETTLED", datasetLabel: "SETTLED", annotatorLabel: "REVERSED", sourceSupports: "YES" }] });
    // The flag moves no item between sets and changes no weight: the analysis without the flag gives the same tables.
    const unflagged = analyseSingle(flagged.map((k) => ({ ...k, unverified: undefined })), one, 50, "s");
    expect(study.comparison).toEqual(unflagged.comparison);
    expect(study.support).toEqual(unflagged.support);
    const report = renderSingle(study);
    expect(report).toMatch(/## 4\. Items on a claim with a status row its source did not bear out/);
    expect(report).toContain("Items of the key on a claim with a status row that the release flags `unverifiedEnrichment`: 1 of 4.");
    expect(report).toContain("Labelled: 1. Given a status by the annotator: 1; on 0 of them the dataset's label is the annotator's label.");
    expect(report).toContain("| 2 | bulk: courts × SETTLED | SETTLED | REVERSED | yes |");
  });
  it("counts one that is not labelled yet, and lists none", () => {
    const partial = analyseSingle(flagged, new Map([...one].slice(0, 1)), 50, "s");
    expect(partial.unverified).toEqual({ inKey: 1, items: [] });
    expect(renderSingle(partial)).toContain("None of them is among the labelled items.");
  });
  it("counts CANNOT_JUDGE as an answer that is not a status", () => {
    const study = analyseSingle(flagged, labels(["SETTLED", CANNOT_JUDGE, "RECORDED", "RECORDED"]), 50, "s");
    expect(renderSingle(study)).toContain("Labelled: 1. Given a status by the annotator: 0; on 0 of them the dataset's label is the annotator's label.");
  });
});

describe("nested order", () => {
  type Row = { claimId: string; stratum: string; frame: string };
  const make = (sizes: Record<string, Record<string, number>>): Row[] =>
    Object.entries(sizes).flatMap(([frame, strata]) => Object.entries(strata).flatMap(([stratum, n]) => Array.from({ length: n }, (_x, i) => ({ claimId: `${frame}-${stratum}-${i}`, stratum: `${frame}: ${stratum}`, frame }))));
  const count = <T,>(xs: readonly T[], f: (x: T) => boolean) => xs.filter(f).length;
  /** Every property the order promises, for one set of rows. */
  function holds(rows: Row[], seed: string) {
    const order = nestedOrder(rows, seed), n = rows.length;
    expect(order).toHaveLength(n);
    expect(new Set(order.map((r) => r.claimId)).size).toBe(n);
    const frames = [...new Set(rows.map((r) => r.frame))], strata = [...new Set(rows.map((r) => r.stratum))];
    // Within a stratum: the order of the draw, so its first k items are the k a smaller draw would have taken.
    for (const h of strata) {
      const mine = order.filter((r) => r.stratum === h).map((r) => r.claimId);
      expect(mine).toEqual([...mine].sort((a, b) => (drawRank(a, seed) < drawRank(b, seed) ? -1 : 1)));
    }
    // Within a part: the items run along the line of (2j − 1) / (2n) positions without ever stepping back.
    for (const f of frames) {
      const part = order.filter((r) => r.frame === f), seen = new Map<string, number>();
      let last = 0;
      for (const r of part) {
        const j = (seen.get(r.stratum) ?? 0) + 1, size = count(rows, (x) => x.stratum === r.stratum);
        seen.set(r.stratum, j);
        const position = (2 * j - 1) / (2 * size);
        expect(position).toBeGreaterThanOrEqual(last - 1e-12);
        last = position;
      }
    }
    // Every prefix holds each part's share rounded to the nearest whole number.
    for (let m = 1; m <= n; m++) for (const f of frames) expect(Math.abs(count(order.slice(0, m), (r) => r.frame === f) - (m * count(rows, (r) => r.frame === f)) / n)).toBeLessThanOrEqual(0.5 + 1e-9);
    return order;
  }

  it("keeps the draw's order within a stratum and holds the parts and strata in proportion in every prefix", () => {
    const rows = make({ bulk: { A: 6, B: 3, C: 1 }, curated: { D: 4, E: 2 } });
    const order = holds(rows, "seed-1");
    expect(nestedOrder(rows, "seed-1")).toEqual(order);                 // the same for the same seed
    expect(nestedOrder([...rows].reverse(), "seed-1")).toEqual(order);  // and whatever order the rows come in
    expect(nestedOrder(rows, "seed-2").map((r) => r.claimId)).not.toEqual(order.map((r) => r.claimId));
    // The first 8 of 16: 5 bulk and 3 curated; of the bulk part A 3 of 6, B 1 or 2 of 3; C, with one item, stands at 1/2.
    const first = order.slice(0, 8);
    expect([count(first, (r) => r.frame === "bulk"), count(first, (r) => r.frame === "curated")]).toEqual([5, 3]);
    expect(count(first, (r) => r.stratum === "bulk: A")).toBe(3);
    expect(count(first, (r) => r.stratum === "curated: D")).toBe(2);
    expect(count(first, (r) => r.stratum === "curated: E")).toBe(1);
  });

  it("holds for allocations of any shape", () => {
    const next = rng("nested shapes");
    for (let round = 0; round < 25; round++) {
      const part = () => Object.fromEntries(Array.from({ length: 1 + Math.floor(next() * 12) }, (_x, i) => [`S${i}`, 1 + Math.floor(next() * next() * 40)]));
      holds(make({ bulk: part(), curated: part() }), `seed-${round}`);
    }
    holds(make({ only: { A: 5 } }), "one part, one stratum");
  });

  it("refuses a claim that occurs twice and a stratum that runs across parts", () => {
    expect(() => nestedOrder([{ claimId: "a", stratum: "s", frame: "bulk" }, { claimId: "a", stratum: "s", frame: "bulk" }], "x")).toThrow(/occurs twice/);
    expect(() => nestedOrder([{ claimId: "a", stratum: "s", frame: "bulk" }, { claimId: "b", stratum: "s", frame: "curated" }], "x")).toThrow(/runs across parts/);
  });

  it("measures how far any prefix is from proportional", () => {
    const rows = make({ bulk: { A: 6, B: 3, C: 1 }, curated: { D: 4, E: 2 } });
    const key = nestedOrder(rows, "seed-1").map((r, i): KeyRow => ({ ...key4[0], item: i + 1, claimId: r.claimId, frame: r.frame, stratum: r.stratum, modelLabel: r.stratum.endsWith("A") || r.stratum.endsWith("D") ? "SETTLED" : "RECORDED" }));
    const d = prefixDeviation(key);
    expect(d.frame).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(d.stratum).toBeLessThan(1.5);
    // Items in a block by part are as far from proportional as an order can be.
    const blocked = [...key].sort((a, b) => (a.frame < b.frame ? -1 : a.frame > b.frame ? 1 : a.item - b.item)).map((k, i) => ({ ...k, item: i + 1 }));
    expect(prefixDeviation(blocked).frame).toBeCloseTo(10 * 6 / 16, 9); // after the 10 bulk items, 3.75 curated items are due
  });
});

describe("the labelled prefix as the sample", () => {
  it("says where the annotator stands: the last labelled item, the gaps before it, the missing answers about a source", () => {
    expect(prefixState(key4, labels(["SETTLED", "SETTLED", "RECORDED", "RECORDED"]))).toEqual({ items: 4, labelled: 4, last: 4, gaps: [], noSourceAnswer: [] });
    const two = new Map([...labels(["SETTLED", "SETTLED", "", ""])].slice(0, 2));
    expect(prefixState(key4, two)).toEqual({ items: 4, labelled: 2, last: 2, gaps: [], noSourceAnswer: [] });
    const gap = new Map([...labels(["SETTLED", "", "RECORDED", ""], ["YES", "", "", ""])].filter(([id]) => id === "syn-1" || id === "syn-3"));
    expect(prefixState(key4, gap)).toEqual({ items: 4, labelled: 2, last: 3, gaps: [2], noSourceAnswer: [3] });
    expect(prefixState(key4, new Map())).toEqual({ items: 4, labelled: 0, last: 0, gaps: [], noSourceAnswer: [] });
    expect(() => prefixState(key4.map((k) => ({ ...k, item: k.item + 1 })), two)).toThrow(/not numbered 1 to 4/);
  });

  it("gives the margins a prefix allows from the design alone", () => {
    const plan = planMargins(key4, key4.slice(0, 2));
    expect(plan.map((m) => m.set)).toEqual(["all", "bulk", "bulk: RECORDED", "bulk: SETTLED"]);
    const half = plannedHalfWidth([{ size: 100, n: 2 }], 0.5)!;
    expect(plan[0]).toMatchObject({ items: 2, strata: 2, strataWithItems: 1, claims: 110, claimsCovered: 100 });
    expect(plan[0].halfWidth50).toBeCloseTo(half, 12);
    expect(plan[0].halfWidth90).toBeCloseTo(plannedHalfWidth([{ size: 100, n: 2 }], 0.9)!, 12);
    expect(plan[2]).toMatchObject({ frame: "bulk", axis: "RECORDED", items: 0, strataWithItems: 0, claimsCovered: 0, halfWidth50: null, halfWidth90: null });
    expect(plan[3]).toMatchObject({ frame: "bulk", axis: "SETTLED", items: 2, strata: 1, claims: 100, claimsCovered: 100 });
    // More items, narrower margin; every stratum taken whole, no margin left.
    const all = planMargins(key4, key4);
    expect(all[0].halfWidth50!).toBeLessThan(plan[0].halfWidth50!);
    const census = key4.map((k) => ({ ...k, stratumSize: 2 }));
    expect(planMargins(census, census)[0].halfWidth50).toBeCloseTo(0, 12);
    const table = planTable(plan).join("\n");
    expect(table).toContain("| All items | 2 | 1 of 2 | 100 of 110 |");
    expect(table).toContain("| Bulk records: claims the dataset labels RECORDED | 0 | 0 of 1 | 0 of 10 | n/a | n/a |");
  });

  it("weights a prefix as the stratified sample it is, and says what it leaves out", () => {
    const two = new Map([...labels(["SETTLED", "RECORDED", "", ""], ["YES", "NO", "", ""])].slice(0, 2));
    const study = analyseSingle(key4, two, 50, "t");
    expect(study.sample).toEqual({ labelled: 2, of: 4, lastItem: 2, prefix: true, gaps: 0 });
    expect(study.comparison[0]).toMatchObject({ judged: 2 });
    expect(study.comparison[0].accuracy).toBeCloseTo(0.5, 12); // each of the two items stands for 50 of the 100 claims of S
    expect(study.planning[0]).toMatchObject({ set: "all", items: 2, strataWithItems: 1, claimsCovered: 100 });
    const text = renderSingle(study);
    expect(text).toContain("## 0. The sample");
    expect(text).toContain("The annotator labelled items 1 to 2 and stopped there, so the sample is those 2 items.");
    expect(text).toContain("Strata without a labelled item are not represented in any weighted figure: 1 of the 2 strata of the bulk records (10 of 110 claims).");
    expect(text).not.toMatch(/κ|kappa|Cohen|adjudicated/i);
    const whole = renderSingle(analyseSingle(key4, labels(["SETTLED", "RECORDED", "RECORDED", "RECORDED"]), 50, "t"));
    expect(whole).toContain("Every one of the 4 items is labelled: the sample is the whole draw.");
    expect(whole).not.toContain("Strata without a labelled item");
    const gap = new Map([...labels(["SETTLED", "", "RECORDED", ""])].filter(([id]) => id === "syn-1" || id === "syn-3"));
    const gappy = analyseSingle(key4, gap, 50, "t");
    expect(gappy.sample).toEqual({ labelled: 2, of: 4, lastItem: 3, prefix: false, gaps: 1 });
    expect(renderSingle(gappy)).toContain("**The labelled items are not a prefix of the file:** 1 item(s) before item 3 have no label.");
  });
});

describe("the committed sample (docs/paper/annotation)", () => {
  const dir = path.join(ROOT, "docs/paper/annotation");
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "sample-manifest.json"), "utf8"));
  const key = readKey(path.join(dir, "key.csv"));
  const sample = readCsv(path.join(dir, "sample.csv"), ["item", "claim_id", "annotator_label", "source_supports", "notes"]);

  it("is numbered in the nested order of its seed, and the annotator's file follows the key", () => {
    expect(key.map((k) => k.item)).toEqual(Array.from({ length: key.length }, (_x, i) => i + 1));
    expect(nestedOrder(key, manifest.options.seed).map((k) => k.item)).toEqual(key.map((k) => k.item));
    expect(sample.map((r) => [Number(r.item), r.claim_id])).toEqual(key.map((k) => [k.item, k.claimId]));
    expect(key).toHaveLength(manifest.items);
  });

  it("carries no answer: the labels go into a copy", () => {
    expect(sample.filter((r) => `${r.annotator_label}${r.source_supports}${r.notes}`.trim() !== "")).toEqual([]);
    expect(Object.keys(sample[0])).not.toContain("pipeline");
    expect(Object.keys(sample[0]).some((c) => /label|stratum|axis/i.test(c) && c !== "annotator_label")).toBe(false);
  });

  it("matches its manifest: checksums, the allocation, the deviation of every prefix and what each prefix holds", () => {
    for (const f of manifest.files as { sha256: string; file: string }[]) expect(sha256(path.join(dir, f.file))).toBe(f.sha256);
    for (const p of manifest.strata as { stratum: string; n: number; size: number }[]) {
      expect(key.filter((k) => k.stratum === p.stratum)).toHaveLength(p.n);
      if (p.n) expect(key.find((k) => k.stratum === p.stratum)!.stratumSize).toBe(p.size);
    }
    const d = prefixDeviation(key), round = (x: number) => Math.round(x * 100) / 100;
    expect(manifest.order.maxDeviationFromProportional).toMatchObject({ stratum: round(d.stratum), part: round(d.frame), label: round(d.label) });
    expect(d.frame).toBeLessThanOrEqual(0.5 + 1e-9); // each part's share of every prefix, rounded to the nearest item
    expect(d.stratum).toBeLessThan(2);
    for (const row of manifest.order.prefixes as { n: number; items: Record<string, number>; strataWithItems: number; halfWidth50: Record<string, number | null> }[]) {
      const first = key.slice(0, row.n), plan = planMargins(key, first);
      for (const [part, items] of Object.entries(row.items)) expect(first.filter((k) => k.frame === part)).toHaveLength(items);
      expect(new Set(first.map((k) => k.stratum)).size).toBe(row.strataWithItems);
      for (const m of plan.filter((x) => x.axis === null)) expect(row.halfWidth50[m.set]).toBeCloseTo(100 * m.halfWidth50!, 1);
    }
    expect((manifest.order.prefixes as { n: number }[]).at(-1)!.n).toBe(key.length);
  });
});

// ── From a synthetic export to a report ─────────────────────────────────────────

describe.skipIf(!duckdb)("drawSample and the whole run, on a synthetic export", () => {
  let dir: string;
  const base = { n: 120, curated: 40, seed: "test-seed", power: 0.5, floor: 3, rareMin: 0, rareScope: "sample" as const, excludeIds: [] as string[], includeHumanReviewed: false, maxSources: 3 };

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
        -- enriched: bulk claims spread over the strata, and every bulk claim labelled CONTESTED (a stratum of its own, so some are always drawn)
        (i <= 1800 AND (i % 25 = 4 OR (i * 7) % 9 = 8)) AS enrichedTrajectory,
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
    // The items are numbered in the nested order: the sample file and the key follow it, and every prefix holds the two parts in proportion.
    expect(d.key.map((k) => [k.item, k.claimId])).toEqual(d.sample.map((s) => [s.item, s.claimId]));
    expect(nestedOrder(d.key, base.seed).map((k) => k.claimId)).toEqual(d.key.map((k) => k.claimId));
    expect(prefixDeviation(d.key).frame).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(d.key.slice(0, 60).filter((k) => k.frame === "curated")).toHaveLength(20);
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
    for (const k of d.key) expect(k.sourcesTotal).toBe(d.sample.find((s) => s.claimId === k.claimId)!.sourcesTotal);
    // The mark of an enriched claim, and the number of such claims in the item's stratum.
    const enriched = (i: number) => i <= 1800 && (i % 25 === 4 || (i * 7) % 9 === 8);
    expect(d.frame.enriched).toBe(Array.from({ length: 2000 }, (_x, j) => j + 1).filter((i) => i % 50 !== 0 && enriched(i)).length);
    expect(d.plan.reduce((sum, p) => sum + p.enriched, 0)).toBe(d.frame.enriched);
    for (const k of d.key) {
      expect(k.enriched).toBe(enriched(Number(k.claimId.slice(4))));
      expect(k.stratumEnriched).toBe(d.plan.find((x) => x.stratum === k.stratum)!.enriched);
    }
    expect(d.key.filter((k) => k.enriched).length).toBeGreaterThanOrEqual(3); // the all-enriched stratum is sampled at the floor
    expect(d.key.filter((k) => k.enriched && k.frame !== "bulk")).toEqual([]);
  });
  it("marks the items on a claim with a flagged status row, and a new export that only shrinks a stratum gives the same sample", async () => {
    const plain = await drawSample(dir, base);
    expect(plain.key.some((k) => k.unverified)).toBe(false); // the export of this suite has no unverifiedEnrichment column
    const c = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    const file = (d: string, t: string) => path.join(d, `${t}.parquet`);

    // The same export with the flag: a status row of every second bulk claim labelled CONTESTED (all of them are enriched).
    const withFlag = fs.mkdtempSync(path.join(tmp, "export-flag-"));
    for (const t of ["claims", "sources", "edges"]) fs.copyFileSync(file(dir, t), file(withFlag, t));
    await c.run(`COPY (SELECT h.*, (k.epistemicAxis = 'CONTESTED' AND NOT k.curatedTrajectory AND CAST(right(k.id, 4) AS INTEGER) % 2 = 0) IS TRUE AS unverifiedEnrichment
                       FROM read_parquet('${file(dir, "status_history")}') h JOIN read_parquet('${file(dir, "claims")}') k ON k.id = h.claimId) TO '${file(withFlag, "status_history")}' (FORMAT PARQUET)`);
    const d = await drawSample(withFlag, base);
    expect(d.sample).toEqual(plain.sample);
    const marked = d.key.filter((k) => k.unverified);
    expect(marked.length).toBeGreaterThan(0);
    for (const k of d.key) expect(k.unverified === true).toBe(k.frame === "bulk" && k.modelLabel === "CONTESTED" && Number(k.claimId.slice(4)) % 2 === 0);
    expect(marked.every((k) => k.enriched)).toBe(true);
    expect(rebaseDifference(plain.key, d.key)).toEqual({ problems: [], strata: [], unverifiedBefore: 0, unverifiedAfter: marked.length });
    expect(readKey(write("key-drawn-flag.csv", toCsv(KEY_COLUMNS, d.key.map(keyRecord))))).toEqual(d.key);

    // A later export leaves out two claims that were not sampled, from the largest bulk stratum: the items, their
    // numbers and the annotator's file stay; only the size of that stratum changes.
    const big = [...plain.plan].filter((p) => p.frame === "bulk").sort((a, b) => b.size - a.size)[0];
    const sampled = new Set(plain.key.map((k) => k.claimId));
    const stratumOf = (i: number) => `bulk: ${["legislation", "archives", "literature"][i % 3]} × ${["SETTLED", "SETTLED", "RECORDED", "RECORDED", "RECORDED", "REVERSED", "SETTLED", "RECORDED", "CONTESTED"][(i * 7) % 9]}`;
    const gone = Array.from({ length: 1800 }, (_x, j) => j + 1).filter((i) => i % 50 !== 0 && i !== 3 && stratumOf(i) === big.stratum).map((i) => `syn-${String(i).padStart(4, "0")}`).filter((id) => !sampled.has(id)).slice(0, 2);
    expect(gone).toHaveLength(2);
    const smaller = fs.mkdtempSync(path.join(tmp, "export-smaller-"));
    for (const t of ["sources", "edges", "status_history"]) fs.copyFileSync(file(dir, t), file(smaller, t));
    await c.run(`COPY (SELECT * FROM read_parquet('${file(dir, "claims")}') WHERE id NOT IN (${gone.map((id) => `'${id}'`).join(", ")})) TO '${file(smaller, "claims")}' (FORMAT PARQUET)`);
    const s = await drawSample(smaller, base);
    expect(s.sample).toEqual(plain.sample);
    expect(rebaseDifference(plain.key, s.key)).toEqual({ problems: [], strata: [{ stratum: big.stratum, sizeBefore: big.size, sizeAfter: big.size - 2, enrichedBefore: big.enriched, enrichedAfter: s.plan.find((p) => p.stratum === big.stratum)!.enriched }], unverifiedBefore: 0, unverifiedAfter: 0 });
    // Leaving out a claim that was sampled is another sample, and the comparison says so.
    const lost = plain.key.find((k) => k.stratum === big.stratum)!.claimId;
    const other = fs.mkdtempSync(path.join(tmp, "export-other-"));
    for (const t of ["sources", "edges", "status_history"]) fs.copyFileSync(file(dir, t), file(other, t));
    await c.run(`COPY (SELECT * FROM read_parquet('${file(dir, "claims")}') WHERE id <> '${lost}') TO '${file(other, "claims")}' (FORMAT PARQUET)`);
    expect(rebaseDifference(plain.key, (await drawSample(other, base)).key).problems.length).toBeGreaterThan(0);
  });
  it("refuses an export from before the enrichedTrajectory column", async () => {
    const old = fs.mkdtempSync(path.join(tmp, "export-old-"));
    const c = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    await c.run(`COPY (SELECT * EXCLUDE (enrichedTrajectory) FROM read_parquet('${path.join(dir, "claims.parquet")}')) TO '${path.join(old, "claims.parquet")}' (FORMAT PARQUET)`);
    for (const t of ["sources", "edges", "status_history"]) fs.copyFileSync(path.join(dir, `${t}.parquet`), path.join(old, `${t}.parquet`));
    await expect(drawSample(old, base)).rejects.toThrow(/no enrichedTrajectory column/);
  });

  it("holds the minimum for each rare status value across the two parts", async () => {
    const plain = await drawSample(dir, base);
    const d = await drawSample(dir, { ...base, rareMin: 12 });
    const sampled = (x: typeof d, axis: string) => x.key.filter((k) => k.modelLabel === axis).length;
    expect(sampled(plain, "OPEN")).toBeLessThan(12); // the minimum is what raises it
    expect(d.rare.map((g) => g.group)).toEqual(["CONTESTED", "OPEN", "REVERSED"]); // the rare values this export has
    for (const g of d.rare) {
      expect(g.required).toBe(Math.min(12, g.available));
      expect(g.sampled).toBeGreaterThanOrEqual(g.required);
      expect(sampled(d, g.group)).toBe(g.sampled);
    }
    expect(d.sample).toHaveLength(120);
    expect(d.key.filter((k) => k.frame === "curated")).toHaveLength(40);
    for (const p of d.plan) expect(p.n).toBeGreaterThanOrEqual(Math.min(3, p.size));
    const perPart = await drawSample(dir, { ...base, rareMin: 8, rareScope: "part" });
    expect(perPart.rare.map((g) => g.group)).toEqual(["bulk: CONTESTED", "bulk: REVERSED", "curated: CONTESTED", "curated: OPEN", "curated: REVERSED"]);
    for (const g of perPart.rare) expect(g.sampled).toBeGreaterThanOrEqual(Math.min(8, g.available));
    await expect(drawSample(dir, { ...base, rareMin: 25 })).rejects.toThrow(/part "curated" \(40 items\): .* more than n = 40; a minimum of 25 per group does not fit/);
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
    const linked = key.filter((k) => k.sourcesTotal > 0).length;
    expect(linked).toBeGreaterThan(80);
    expect(linked).toBeLessThan(120);
    const copy = (name: string) => annotatorFile(name, key.map((k): [string, string, string] => [k.claimId, k.modelLabel, k.sourcesTotal ? "yes" : ""]));
    const same = analyse(key, readAnnotations(copy("synthetic-a0.csv"), key), readAnnotations(copy("synthetic-b0.csv"), key), null, 100, "t");
    expect(same.agreement[0].kappa).toBeCloseTo(1, 12);
    expect(same.adjudicated).toBe(true);
    for (const c of same.comparison) { expect(c.accuracy).toBeCloseTo(1, 12); for (const x of c.axes) if (x.modelItems) { expect(x.precision).toBeCloseTo(1, 12); expect(x.recall).toBeCloseTo(1, 12); } }
    expect(same.support).toMatchObject({ withSource: linked, withoutSource: 120 - linked });
    expect(same.support.rates[0]).toMatchObject({ set: "all", answered: linked, cannotOpen: 0, opened: linked, supported: linked, rate: 1, cannotOpenShare: 0 });

    // Made-up annotators that depart from the dataset's label at random, B more often than A.
    const next = rng("made-up annotators");
    const answer = () => { const x = next(); return x < 0.8 ? "yes" : x < 0.92 ? "no" : "cannot open"; };
    const noisy = (name: string, rate: number) => annotatorFile(name, key.map((k): [string, string, string] => [
      k.claimId, next() < rate ? (next() < 0.1 ? CANNOT_JUDGE : AXES[Math.floor(next() * AXES.length)]) : k.modelLabel, k.sourcesTotal ? answer() : "",
    ]));
    const a = readAnnotations(noisy("synthetic-a1.csv", 0.1), key), b = readAnnotations(noisy("synthetic-b1.csv", 0.2), key);
    const first = analyse(key, a, b, null, 200, "t");
    expect(first.adjudicated).toBe(false);
    expect(first.disagreements.length).toBeGreaterThan(5);
    expect(first.agreement[0].kappa!).toBeGreaterThan(0.4);
    expect(first.agreement[0].kappa!).toBeLessThan(1);
    expect(first.agreement[0].kappaCi!.lo).toBeLessThanOrEqual(first.agreement[0].kappa!);
    expect(first.agreement[0].kappaCi!.hi).toBeGreaterThanOrEqual(first.agreement[0].kappa!);
    expect(first.agreement.map((r) => r.set)).toEqual(["all", "bulk", BULK_NOT_ENRICHED, BULK_ENRICHED, "curated"]);
    const items = (set: string) => first.agreement.find((r) => r.set === set)!.items;
    expect(items(BULK_NOT_ENRICHED) + items(BULK_ENRICHED)).toBe(items("bulk"));
    expect(items(BULK_ENRICHED)).toBe(key.filter((k) => k.enriched).length);
    expect(first.disagreements.some((x) => x.label)).toBe(true);
    expect(first.disagreements.some((x) => x.supports)).toBe(true);
    expect(first.support.agreement[0]).toMatchObject({ set: "all", answered: linked });
    expect(first.support.agreement[0].bothOpened + first.support.agreement[0].eitherCannotOpen).toBe(linked);
    expect(first.support.rates).toEqual([]);

    // The adjudication sheet, filled by taking annotator A's label, read back like a real one.
    const filled = adjudicationRows(first.disagreements).map((row, i) => {
      const x = first.disagreements[i];
      return row.map((cell, col) => (ADJUDICATION_COLUMNS[col] === "adjudicated_label" && x.label ? x.a : ADJUDICATION_COLUMNS[col] === "adjudicated_supports" && x.supports ? x.supportsA.toLowerCase().replace("_", " ") : ADJUDICATION_COLUMNS[col] === "notes" ? "synthetic" : cell));
    });
    const sheet = write("synthetic-adjudication.csv", toCsv(ADJUDICATION_COLUMNS, filled, true));
    const study = analyse(key, a, b, readAdjudication(sheet, first.disagreements), 200, "t");
    expect(study.adjudicated).toBe(true);
    const all = study.comparison.find((c) => c.set === "all")!;
    expect(all.judged + all.cannotJudge).toBe(120);
    expect(all.accuracy!).toBeGreaterThan(0.6);
    expect(all.accuracy!).toBeLessThan(1);
    expect(all.accuracyCi!.lo).toBeLessThanOrEqual(all.accuracy!);
    expect(all.accuracyCi!.hi).toBeGreaterThanOrEqual(all.accuracy!);
    expect(all.matrix.flat().reduce((s, x) => s + x, 0)).toBe(all.judged);
    const judged = (set: string) => study.comparison.find((c) => c.set === set)!.judged;
    expect(judged("bulk") + judged("curated")).toBe(all.judged);
    expect(judged(BULK_NOT_ENRICHED) + judged(BULK_ENRICHED)).toBe(judged("bulk"));
    expect(analyse(key, a, b, readAdjudication(sheet, first.disagreements), 200, "t")).toEqual(study); // reproducible
    const text = render(study, ["> **SYNTHETIC TEST DATA. These are not study results.**"]);
    expect(text).toContain("SYNTHETIC TEST DATA");
    expect(text).toContain("### Curated trajectories");
    expect(text).toContain("Counts, dataset label (rows) by human label (columns):");
    const source = study.support.rates.find((r) => r.set === "all")!;
    expect(source.answered).toBe(linked);
    expect(source.opened + source.cannotOpen).toBe(linked);
    expect(source.rate!).toBeGreaterThan(0.6);
    expect(source.rate!).toBeLessThan(1);
    expect(source.rateCi!.lo).toBeLessThanOrEqual(source.rate!);
    expect(source.rateCi!.hi).toBeGreaterThanOrEqual(source.rate!);
    expect(source.cannotOpenShare!).toBeGreaterThan(0);
    expect(study.support.rates.filter((r) => r.set === "bulk" || r.set === "curated").reduce((n, r) => n + r.answered, 0)).toBe(linked);
    expect(text).toContain("Share supported, of the opened, % (95 % interval)");
  });

  it("runs from the sample to a report with one made-up annotator", async () => {
    const d = await drawSample(dir, base);
    const key = readKey(write("e2e-single-key.csv", toCsv(KEY_COLUMNS, d.key.map(keyRecord))));
    const linked = key.filter((k) => k.sourcesTotal > 0).length;
    // An annotator who gives the dataset's label everywhere: precision and recall are 1 wherever they are defined.
    const copy = readAnnotations(annotatorFile("synthetic-single0.csv", key.map((k): [string, string, string] => [k.claimId, k.modelLabel, k.sourcesTotal ? "yes" : ""])), key);
    const same = analyseSingle(key, copy, 100, "t");
    expect(same).toMatchObject({ design: "one annotator, one pass", keyItems: 120, items: 120 });
    for (const c of same.comparison) { expect(c.accuracy).toBeCloseTo(1, 12); for (const x of c.axes) if (x.modelItems) { expect(x.precision).toBeCloseTo(1, 12); expect(x.recall).toBeCloseTo(1, 12); } }
    expect(same.support.rates[0]).toMatchObject({ set: "all", answered: linked, cannotOpen: 0, opened: linked, supported: linked, rate: 1, cannotOpenShare: 0 });

    // A made-up annotator who departs from the dataset's label at random.
    const next = rng("one made-up annotator");
    const answer = () => { const x = next(); return x < 0.8 ? "yes" : x < 0.92 ? "no" : "cannot open"; };
    const noisy = readAnnotations(annotatorFile("synthetic-single1.csv", key.map((k): [string, string, string] => [
      k.claimId, next() < 0.15 ? (next() < 0.1 ? CANNOT_JUDGE : AXES[Math.floor(next() * AXES.length)]) : k.modelLabel, k.sourcesTotal ? answer() : "",
    ])), key);
    const study = analyseSingle(key, noisy, 200, "t");
    expect(study.comparison.map((c) => c.set)).toEqual(["all", "bulk", BULK_NOT_ENRICHED, BULK_ENRICHED, "curated"]);
    const all = study.comparison[0];
    expect(all.judged + all.cannotJudge).toBe(120);
    expect(all.cannotJudge).toBe(study.answers.find((x) => x.label === CANNOT_JUDGE)!.items);
    expect(study.answers.reduce((n, x) => n + x.items, 0)).toBe(120);
    expect(all.accuracy!).toBeGreaterThan(0.6);
    expect(all.accuracy!).toBeLessThan(1);
    expect(all.accuracyCi!.lo).toBeLessThanOrEqual(all.accuracy!);
    expect(all.accuracyCi!.hi).toBeGreaterThanOrEqual(all.accuracy!);
    expect(all.matrix.flat().reduce((sum, x) => sum + x, 0)).toBe(all.judged);
    for (const x of all.axes) for (const v of [x.precision, x.recall]) if (v !== null) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    const judged = (set: string) => study.comparison.find((c) => c.set === set)!.judged;
    expect(judged("bulk") + judged("curated")).toBe(all.judged);
    expect(judged(BULK_NOT_ENRICHED) + judged(BULK_ENRICHED)).toBe(judged("bulk"));
    const source = study.support.rates[0];
    expect(source.answered).toBe(linked);
    expect(source.opened + source.cannotOpen).toBe(linked);
    expect(source.rate!).toBeGreaterThan(0.6);
    expect(source.rate!).toBeLessThan(1);
    expect(source.rateCi!.lo).toBeLessThanOrEqual(source.rate!);
    expect(source.rateCi!.hi).toBeGreaterThanOrEqual(source.rate!);
    expect(study.sourceAnswers.reduce((n, x) => n + x.items, 0)).toBe(linked);
    expect(analyseSingle(key, noisy, 200, "t")).toEqual(study); // reproducible
    // The same labels handed in twice under the two-annotator design give the same comparison and the same shares.
    const twin = analyse(key, noisy, noisy, null, 200, "t");
    expect(study.comparison).toEqual(twin.comparison);
    expect(study.support.rates).toEqual(twin.support.rates);
    const text = renderSingle(study, ["> **SYNTHETIC TEST DATA. These are not study results.**"]);
    expect(text).toContain("SYNTHETIC TEST DATA");
    expect(text).toContain("### Curated trajectories");
    expect(text).toContain("### Bulk records without the enriched claims");
    expect(text).not.toMatch(/κ|kappa|Cohen/i);
  });
});
