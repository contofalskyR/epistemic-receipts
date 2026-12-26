import { describe, expect, it } from "vitest";
import { amendRetractionRow, type AmendRetractionRowSpec, type Db } from "@/lib/transition-contract";

// amendRetractionRow is the owner's one exception to "a correction never changes a history row"
// (docs/paper/decisions.md §1i). These tests hold it to what he allowed: the date, the precision
// and the source of ONE REVERSED row of a retraction importer, and nothing else.

interface Row { id: string; claimId: string; seq: number; fromAxis: string | null; toAxis: string; occurredAt: Date; datePrecision: string | null; sourceId: string | null; reason: string; community: string }
interface Src { id: string; externalId: string | null; name: string; url: string; publishedAt?: Date | null; methodologyType?: string; ingestedBy?: string }
interface State { claims: { id: string; deleted: boolean; ingestedBy: string }[]; rows: Row[]; sources: Src[]; writes: string[] }

const d = (s: string) => new Date(s + "T00:00:00.000Z");

function state(): State {
  return {
    claims: [
      { id: "paper", deleted: false, ingestedBy: "openalex_v1" },
      { id: "record", deleted: false, ingestedBy: "crossref_retractions_v1" },
      { id: "gone", deleted: true, ingestedBy: "openalex_v1" },
      { id: "law", deleted: false, ingestedBy: "nz_legislation_v1" },
    ],
    rows: [
      { id: "paper-1", claimId: "paper", seq: 1, fromAxis: null, toAxis: "RECORDED", occurredAt: d("2015-03-01"), datePrecision: "DAY", sourceId: null, reason: "Published.", community: "EXPERT_LITERATURE" },
      { id: "paper-REVERSED-2015-03-01", claimId: "paper", seq: 2, fromAxis: "RECORDED", toAxis: "REVERSED", occurredAt: d("2015-03-01"), datePrecision: "DAY", sourceId: "s-own", reason: "Retracted, dated 2015-03-01.", community: "EXPERT_LITERATURE" },
      { id: "record-1", claimId: "record", seq: 1, fromAxis: null, toAxis: "REVERSED", occurredAt: d("2015-03-01"), datePrecision: "DAY", sourceId: null, reason: "Paper formally retracted by journal publisher.", community: "EXPERT_LITERATURE" },
      { id: "gone-1", claimId: "gone", seq: 1, fromAxis: null, toAxis: "REVERSED", occurredAt: d("2015-03-01"), datePrecision: "DAY", sourceId: null, reason: "x", community: "EXPERT_LITERATURE" },
      { id: "law-1", claimId: "law", seq: 1, fromAxis: null, toAxis: "REVERSED", occurredAt: d("2015-03-01"), datePrecision: "DAY", sourceId: null, reason: "x", community: "LEGAL" },
    ],
    sources: [
      { id: "s-own", externalId: "crossref_retraction_source_10_1_x", name: "Retraction", url: "https://doi.org/10.1/x" },
      { id: "s-notice", externalId: "crossref_retraction_notice_10_1_n", name: "Notice", url: "https://doi.org/10.1/n" },
    ],
    writes: [],
  };
}

function fakeDb(s: State): Db {
  const db = {
    claim: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const c = s.claims.find((x) => x.id === where.id);
        if (!c) return null;
        return { ...c, statusHistory: s.rows.filter((r) => r.claimId === c.id).sort((a, b) => a.seq - b.seq).map((r) => ({ ...r })) };
      },
    },
    source: {
      findUnique: async ({ where }: { where: { id?: string; externalId?: string } }) =>
        s.sources.find((x) => (where.id !== undefined ? x.id === where.id : x.externalId === where.externalId)) ?? null,
      upsert: async ({ where, create }: { where: { externalId: string }; create: Omit<Src, "id"> }) => {
        let x = s.sources.find((y) => y.externalId === where.externalId);
        if (!x) { x = { id: "s-new-" + s.sources.length, ...create }; s.sources.push(x); s.writes.push("source.create " + x.id); }
        return { id: x.id };
      },
    },
    claimStatusHistory: {
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const r = s.rows.find((x) => x.id === where.id)!;
        s.writes.push("row.update " + r.id + " " + Object.keys(data).sort().join(","));
        Object.assign(r, data);
        return r;
      },
    },
  };
  return db as unknown as Db;
}

const plan = (over: Partial<AmendRetractionRowSpec> = {}): AmendRetractionRowSpec => ({
  claimId: "paper", rowId: "paper-REVERSED-2015-03-01", expectOccurredAt: d("2015-03-01"), expectSourceId: "s-own",
  redateTo: d("2019-11-20"), redatePrecision: "DAY", ...over,
});
const YES = { execute: true, allowRetractionAmend: true };

describe("amendRetractionRow", () => {
  it("refuses without the consent flag, and writes nothing", async () => {
    const s = state();
    const r = await amendRetractionRow(fakeDb(s), plan(), { execute: true });
    expect(r.amended).toBe(0);
    expect(r.violations[0]).toMatch(/allowRetractionAmend/);
    expect(s.writes).toEqual([]);
  });

  it("is a dry run unless execute is set", async () => {
    const s = state();
    const r = await amendRetractionRow(fakeDb(s), plan(), { allowRetractionAmend: true });
    expect(r).toMatchObject({ amended: 1, already: false, violations: [] });
    expect(r.after).toEqual({ occurredAt: d("2019-11-20"), datePrecision: "DAY", sourceId: "s-own" });
    expect(s.writes).toEqual([]);
  });

  it("changes the date, the precision and the source of the one row, and no other field or row", async () => {
    const s = state();
    const before = JSON.parse(JSON.stringify(s.rows));
    const r = await amendRetractionRow(fakeDb(s), plan({
      redatePrecision: "MONTH", redateTo: d("2019-11-01"),
      setSource: { externalId: "crossref_retraction_notice_10_1_n", name: "Notice", url: "https://doi.org/10.1/n", publishedAt: "2019-11", methodologyType: "primary" },
    }), YES);
    expect(r.amended).toBe(1);
    expect(s.writes).toEqual(["row.update paper-REVERSED-2015-03-01 datePrecision,occurredAt,sourceId"]);
    const row = s.rows.find((x) => x.id === "paper-REVERSED-2015-03-01")!;
    expect(row).toMatchObject({ occurredAt: d("2019-11-01"), datePrecision: "MONTH", sourceId: "s-notice", seq: 2, fromAxis: "RECORDED", toAxis: "REVERSED", reason: "Retracted, dated 2015-03-01.", community: "EXPERT_LITERATURE" });
    const after = JSON.parse(JSON.stringify(s.rows));
    for (let i = 0; i < before.length; i++) if (before[i].id !== row.id) expect(after[i]).toEqual(before[i]);
    expect(s.rows.length).toBe(before.length);
  });

  it("creates the notice as a Source when there is none, and never changes one that exists", async () => {
    const s = state();
    const r = await amendRetractionRow(fakeDb(s), plan({
      setSource: { externalId: "crossref_retraction_notice_10_1_new", name: "New notice", url: "https://doi.org/10.1/new", publishedAt: "2019-11-20", methodologyType: "primary", ingestedBy: "crossref_retraction_notices_v1" },
    }), YES);
    expect(r.amended).toBe(1);
    const made = s.sources.find((x) => x.externalId === "crossref_retraction_notice_10_1_new")!;
    expect(made).toMatchObject({ name: "New notice", url: "https://doi.org/10.1/new", publishedAt: d("2019-11-20"), ingestedBy: "crossref_retraction_notices_v1" });
    expect(s.rows.find((x) => x.id === "paper-REVERSED-2015-03-01")!.sourceId).toBe(made.id);
    expect(s.sources.find((x) => x.id === "s-notice")!.name).toBe("Notice");
  });

  it("says already, and writes nothing, when the row holds the date and the source asked for", async () => {
    const s = state();
    await amendRetractionRow(fakeDb(s), plan(), YES);
    s.writes.length = 0;
    const again = await amendRetractionRow(fakeDb(s), plan(), YES);
    expect(again).toEqual({ amended: 0, already: true, violations: [] });
    expect(s.writes).toEqual([]);
  });

  it("refuses a row that changed since the plan was made", async () => {
    const s = state();
    const r1 = await amendRetractionRow(fakeDb(s), plan({ expectOccurredAt: d("2015-03-02") }), YES);
    expect(r1.violations.join(" ")).toMatch(/the plan expected 2015-03-02/);
    const r2 = await amendRetractionRow(fakeDb(s), plan({ expectSourceId: null }), YES);
    expect(r2.violations.join(" ")).toMatch(/the plan expected none/);
    expect(s.writes).toEqual([]);
  });

  it("refuses a row that is not REVERSED, a row of another claim, a deleted claim and a claim of another importer", async () => {
    const s = state();
    const db = fakeDb(s);
    expect((await amendRetractionRow(db, plan({ rowId: "paper-1", expectSourceId: null }), YES)).violations[0]).toMatch(/is RECORDED, not REVERSED/);
    expect((await amendRetractionRow(db, plan({ rowId: "record-1" }), YES)).violations[0]).toMatch(/is not a row of claim paper/);
    expect((await amendRetractionRow(db, plan({ claimId: "gone", rowId: "gone-1", expectSourceId: null }), YES)).violations[0]).toMatch(/is deleted/);
    expect((await amendRetractionRow(db, plan({ claimId: "law", rowId: "law-1", expectSourceId: null }), YES)).violations[0]).toMatch(/not a retraction importer/);
    expect((await amendRetractionRow(db, plan({ claimId: "nobody" }), YES)).violations[0]).toMatch(/not found/);
    expect(s.writes).toEqual([]);
  });

  it("refuses a date before the row ahead of it, or after the row behind it", async () => {
    const s = state();
    const early = await amendRetractionRow(fakeDb(s), plan({ redateTo: d("2015-02-28") }), YES);
    expect(early.violations.join(" ")).toMatch(/precedes the row ahead of it/);
    s.rows.push({ id: "paper-3", claimId: "paper", seq: 3, fromAxis: "REVERSED", toAxis: "CONTESTED", occurredAt: d("2018-01-01"), datePrecision: "DAY", sourceId: null, reason: "x", community: "EXPERT_LITERATURE" });
    const late = await amendRetractionRow(fakeDb(s), plan(), YES);
    expect(late.violations.join(" ")).toMatch(/is later than the row behind it/);
    expect(s.writes).toEqual([]);
  });

  it("refuses a date on which the claim has another REVERSED row", async () => {
    const s = state();
    s.rows.push({ id: "paper-3", claimId: "paper", seq: 3, fromAxis: "REVERSED", toAxis: "REVERSED", occurredAt: d("2019-11-20"), datePrecision: "DAY", sourceId: null, reason: "x", community: "INSTITUTIONAL" });
    const r = await amendRetractionRow(fakeDb(s), plan(), YES);
    expect(r.violations.join(" ")).toMatch(/already has another REVERSED row on 2019-11-20/);
    expect(s.writes).toEqual([]);
  });

  it("refuses an invalid date, an unknown precision and a source that is not an address", async () => {
    const s = state();
    const db = fakeDb(s);
    expect((await amendRetractionRow(db, plan({ redateTo: new Date("nonsense") }), YES)).violations[0]).toMatch(/invalid Date/);
    expect((await amendRetractionRow(db, plan({ redatePrecision: "WEEK" as never }), YES)).violations[0]).toMatch(/not a date precision/);
    expect((await amendRetractionRow(db, plan({ setSource: { externalId: "x", name: "n", url: "doi:10.1/x", publishedAt: null, methodologyType: "primary" } }), YES)).violations[0]).toMatch(/not an address/);
    expect((await amendRetractionRow(db, plan({ setSource: { externalId: "x-new", name: "n", url: "https://doi.org/10.1/x", publishedAt: "sometime", methodologyType: "primary" } }), YES)).violations.join(" ")).toMatch(/unparsable/);
    expect(s.writes).toEqual([]);
  });

  it("undoes an amendment: the former date and the former source come back", async () => {
    const s = state();
    const start = JSON.parse(JSON.stringify(s.rows));
    await amendRetractionRow(fakeDb(s), plan({ setSource: { externalId: "crossref_retraction_notice_10_1_n", name: "Notice", url: "https://doi.org/10.1/n", publishedAt: "2019-11-20", methodologyType: "primary" } }), YES);
    const undo = await amendRetractionRow(fakeDb(s), plan({
      expectOccurredAt: d("2019-11-20"), expectSourceId: "s-notice", redateTo: d("2015-03-01"), redatePrecision: "DAY", restoreSourceId: "s-own",
    }), YES);
    expect(undo.amended).toBe(1);
    expect(JSON.parse(JSON.stringify(s.rows))).toEqual(start);
  });

  it("undoes to no source, and refuses a former source that does not exist or a spec with both", async () => {
    const s = state();
    const none = await amendRetractionRow(fakeDb(s), plan({ redateTo: d("2015-03-01"), restoreSourceId: null }), YES);
    expect(none.amended).toBe(1);
    expect(s.rows.find((x) => x.id === "paper-REVERSED-2015-03-01")!.sourceId).toBeNull();
    const missing = await amendRetractionRow(fakeDb(s), plan({ expectSourceId: null, restoreSourceId: "s-nowhere" }), YES);
    expect(missing.violations[0]).toMatch(/is not a Source/);
    const both = await amendRetractionRow(fakeDb(s), plan({ expectSourceId: null, restoreSourceId: null, setSource: { externalId: "x", name: "n", url: "https://doi.org/10.1/x", publishedAt: null, methodologyType: "primary" } }), YES);
    expect(both.violations[0]).toMatch(/cannot both be given/);
  });
});
