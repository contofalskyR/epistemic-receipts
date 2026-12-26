/**
 * The rules of Build 7a that decide what counts as a change (scripts/paper/release-rules.ts), on a small
 * set of tables built in DuckDB. No database, no network.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { importerNotes, retractionGroups } from "../../scripts/paper/release-rule-inputs";
import { applyReleaseRules, eventGroups, pageOfText, trajectoryCounts } from "../../scripts/paper/release-rules";

const duckdb = await import("@duckdb/node-api").catch(() => null);

describe("eventGroups", () => {
  it("joins curated claims with the same first date whose texts share 60 % of the shorter text's words", () => {
    const g = eventGroups([
      { id: "b", text: "The Berlin Wall fell in November 1989", firstAt: "1989-11-09" },
      { id: "a", text: "Fall of the Berlin Wall, November 1989, opened the border", firstAt: "1989-11-09" },
      { id: "c", text: "The Berlin Wall fell in November 1989", firstAt: "1989-11-10" },
      { id: "d", text: "Velvet Revolution began in Prague", firstAt: "1989-11-09" },
      { id: "e", text: "An undated claim about the Berlin Wall November 1989", firstAt: null },
    ]);
    expect([...g].sort()).toEqual([["a", "a"], ["b", "a"]]);
  });
  it("joins pairs into one group and names it after the smallest id", () => {
    const g = eventGroups([
      { id: "z", text: "alpha beta gamma delta", firstAt: "2000-01-01" },
      { id: "y", text: "alpha beta gamma epsilon zeta", firstAt: "2000-01-01" },
      { id: "x", text: "epsilon zeta gamma", firstAt: "2000-01-01" },
    ]);
    expect(new Set(g.values())).toEqual(new Set(["x"]));
    expect(g.size).toBe(3);
  });
  it("words of fewer than three letters do not count", () => {
    expect(eventGroups([{ id: "a", text: "it is an ox", firstAt: "1" }, { id: "b", text: "it is an ox", firstAt: "1" }]).size).toBe(0);
  });
});

describe("the committed inputs", () => {
  it("retractionGroups keeps the claims with a group and refuses a wrong one or a claim listed twice", () => {
    expect(retractionGroups("claimId,group,date,datePrecision\nc1,A,2019-11-20,DAY\nc2,,,\nc3,D,,\n")).toEqual([{ claimId: "c1", group: "A", date: "2019-11-20", precision: "DAY" }, { claimId: "c3", group: "D", date: "", precision: "" }]);
    expect(() => retractionGroups("claimId,group,date,datePrecision\nc1,E,,\n")).toThrow(/group "E"/);
    expect(() => retractionGroups("claimId,group,date,datePrecision\nc1,A,2019,YEAR\nc1,B,2019,YEAR\n")).toThrow(/twice/);
  });
  it("importerNotes wants a basis for every entry", () => {
    expect(importerNotes('pipeline,dateMeans,selection,basis\na_v1,the day of the vote,"all votes, no cap",the importer script\nb_v1,,,\n')).toEqual([
      { pipeline: "a_v1", dateMeans: "the day of the vote", selection: "all votes, no cap" }, { pipeline: "b_v1", dateMeans: "", selection: "" }]);
    expect(() => importerNotes("pipeline,dateMeans,selection,basis\na_v1,x,,\n")).toThrow(/no basis/);
    expect(() => importerNotes("pipeline,dateMeans,selection,basis\na_v1,,,\na_v1,,,\n")).toThrow(/twice/);
  });
  it("pageOfText compares addresses without case, scheme, www., fragment and closing slash", () => {
    expect(pageOfText("HTTPS://www.Example.org/Page/#top")).toBe("example.org/page");
    expect(pageOfText("http://example.org/page")).toBe("example.org/page");
  });
});

describe.skipIf(!duckdb)("applyReleaseRules", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let duck: any;
  const all = async (sql: string) => (await duck.runAndReadAll(sql)).getRows() as unknown[][];
  const row = async (id: string) => { const r = (await all("SELECT trajectoryChange, placeholderDate, placeholderReason FROM rules_status_history WHERE id = '" + id + "'"))[0]; return [r[0], r[1], r[2]]; };
  const claim = async (id: string) => (await all("SELECT trajectoryT1, trajectoryT2, claimEmergedPlaceholder, retractionCheck FROM rules_claims WHERE id = '" + id + "'"))[0];

  beforeAll(async () => {
    duck = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    await duck.run("CREATE TABLE claims (id VARCHAR, text VARCHAR, epistemicAxis VARCHAR, ingestedBy VARCHAR, curatedTrajectory BOOLEAN, enrichedTrajectory BOOLEAN, trajectoryT1 BOOLEAN, trajectoryT2 BOOLEAN, claimEmergedPlaceholder BOOLEAN, metadata VARCHAR, createdAt TIMESTAMP)");
    await duck.run("CREATE TABLE status_history (id VARCHAR, claimId VARCHAR, seq INTEGER, toAxis VARCHAR, occurredAt TIMESTAMP, datePrecision VARCHAR, reason VARCHAR, sourceId VARCHAR, createdAt TIMESTAMP, placeholderDate BOOLEAN, trajectoryChange VARCHAR, unverifiedEnrichment BOOLEAN)");
    await duck.run("CREATE TABLE sources (id VARCHAR, name VARCHAR, url VARCHAR, externalId VARCHAR)");
    await duck.run("CREATE TABLE edges (id VARCHAR, claimId VARCHAR, sourceId VARCHAR)");
    await duck.run("CREATE TABLE pipelines (pipeline VARCHAR, claims BIGINT)");
    const c = (id: string, by: string, o: { curated?: boolean; enriched?: boolean; meta?: string; created?: string; text?: string } = {}) =>
      "('" + id + "', '" + (o.text ?? "Text of " + id) + "', 'X', '" + by + "', " + !!o.curated + ", " + !!o.enriched + ", true, true, false, " + (o.meta ? "'" + o.meta + "'" : "NULL") + ", TIMESTAMP '" + (o.created ?? "2026-07-01 00:00:00") + "')";
    await duck.run("INSERT INTO claims VALUES " + [
      c("recA", "crossref_retractions_v1", { meta: '{"doi": "10.1/a"}' }), c("recB", "crossref_retractions_v1", { meta: '{"doi": "10.1/b"}' }),
      c("recC", "crossref_retractions_v1", { meta: '{"doi": "10.1/c"}' }), c("recD", "crossref_retractions_v1", { meta: '{"doi": "10.1/d"}' }),
      c("oaB", "openalex_v1", { meta: '{"doi": "https://doi.org/10.1/B"}' }), c("oaC", "openalex_v1", { meta: '{"doi": "https://doi.org/10.1/c"}' }),
      c("recOld", "crossref_retractions_v1", { meta: '{"doi": "10.1/old"}' }), c("recMonth", "crossref_retractions_v1", { meta: '{"doi": "10.1/month"}' }),
      c("oaEnr", "openalex_v1", { enriched: true, meta: '{"doi": "https://doi.org/10.1/e"}' }),
      c("cur1", "seed_x", { curated: true, created: "2026-06-17 07:22:59", text: "The treaty of Example was signed" }),
      c("cur2", "seed_x", { curated: true, created: "2026-06-17 07:23:00", text: "Treaty of Example signed by both states" }),
      c("prec", "bulk_v1"), c("unv", "bulk_v1", { enriched: true }),
      c("hu1", "hungary_legislation_v1", { meta: '{"status": "not_in_force"}' }), c("il1", "israel_knesset_v1", { meta: '{"lawValidityId": 6079}' }),
      c("mt1", "malta_legislation_v1", { meta: '{"status": "Unknown"}' }),
    ].join(", "));
    await duck.run("ALTER TABLE claims ADD COLUMN claimEmergedAt TIMESTAMP");
    await duck.run("ALTER TABLE claims ADD COLUMN claimEmergedPrecision VARCHAR");
    await duck.run("UPDATE claims SET claimEmergedPrecision = 'DAY', claimEmergedAt = CASE id WHEN 'recA' THEN TIMESTAMP '2019-11-20' WHEN 'recB' THEN TIMESTAMP '2016-02-03' ELSE TIMESTAMP '2015-03-01' END WHERE ingestedBy = 'crossref_retractions_v1'");
    await duck.run("UPDATE claims SET claimEmergedPrecision = 'MONTH', claimEmergedAt = TIMESTAMP '2018-07-01' WHERE id = 'recMonth'");
    await duck.run("INSERT INTO sources VALUES " + [
      "('sA', 'Retraction: paper a', 'https://doi.org/10.1/a', 'crossref_retraction_source_10_1_a')", "('nA', 'Retraction notice', 'https://doi.org/10.1/n-a', 'crossref_retraction_notice_10_1_n_a')",
      "('sB', 'Retraction: paper b', 'https://doi.org/10.1/b', 'crossref_retraction_source_10_1_b')", "('oB', 'Paper b', 'https://DOI.org/10.1/b/', 'openalex:b')",
      "('sC', 'Retraction: paper c', 'https://doi.org/10.1/c', 'crossref_retraction_source_10_1_c')", "('sD', 'Retraction: d', 'https://doi.org/10.1/d', 'crossref_retraction_source_10_1_d')",
      "('eOwn', 'A study that failed to replicate, 2019', 'https://example.org/replication', 'src:own')",
      "('w1', 'Treaty of Example (1900)', 'https://en.wikipedia.org/wiki/Treaty', 'w1')", "('w2', 'Example Gazette', 'https://www.gazette.example/issue/7/', 'w2')",
      "('w2b', 'Gazette again', 'http://gazette.example/issue/7#p3', 'w2b')", "('w3', 'Archive record', NULL, 'w3')", "('p1', 'A page', 'https://bulk.example/1', 'p1')",
      "('notwiki', 'Not Wikipedia', 'https://wikipedia.org.example.com/x', 'nw')",
    ].join(", "));
    await duck.run("INSERT INTO edges VALUES ('e11', 'recOld', 'sD'), ('e12', 'recMonth', 'sD'), ('e1', 'recA', 'sA'), ('e2', 'recB', 'sB'), ('e3', 'recC', 'sC'), ('e4', 'recD', 'sD'), ('e5', 'oaB', 'oB'), ('e6', 'oaC', 'sC'), ('e7', 'cur1', 'w1'), ('e8', 'cur1', 'w2b'), ('e9', 'prec', 'p1'), ('e10', 'oaEnr', 'oB')");
    const h = (id: string, claimId: string, seq: number, to: string, at: string, prec: string, src: string | null, o: { reason?: string; ph?: boolean; unv?: boolean } = {}) =>
      "('" + id + "', '" + claimId + "', " + seq + ", '" + to + "', TIMESTAMP '" + at + "', '" + prec + "', '" + (o.reason ?? "A reason.") + "', " + (src ? "'" + src + "'" : "NULL") + ", TIMESTAMP '2026-07-01 00:00:00', " + !!o.ph + ", NULL, " + !!o.unv + ")";
    await duck.run("INSERT INTO status_history VALUES " + [
      h("recA-1", "recA", 1, "RECORDED", "2014-01-10", "DAY", null), h("recA-2", "recA", 2, "REVERSED", "2019-11-20", "DAY", "nA"),
      h("recB-1", "recB", 1, "RECORDED", "2014-01-10", "DAY", null), h("recB-2", "recB", 2, "REVERSED", "2016-02-03", "DAY", null),
      h("recC-1", "recC", 1, "RECORDED", "2014-01-10", "DAY", null), h("recC-2", "recC", 2, "REVERSED", "2015-03-01", "DAY", null),
      h("recD-1", "recD", 1, "REVERSED", "2015-03-01", "DAY", null),
      // group A, the row still at the imported date (the batch left the claim out); and one corrected to a month
      h("recOld-1", "recOld", 1, "RECORDED", "2014-01-10", "DAY", null), h("recOld-2", "recOld", 2, "REVERSED", "2015-03-01", "DAY", null),
      h("recMonth-1", "recMonth", 1, "RECORDED", "2014-01-10", "DAY", null), h("recMonth-2", "recMonth", 2, "REVERSED", "2018-07-01", "MONTH", "nA"),
      h("oaB-1", "oaB", 1, "RECORDED", "2010-09-17", "DAY", null), h("oaB-2", "oaB", 2, "REVERSED", "2020-01-15", "DAY", "sB"),
      h("oaC-1", "oaC", 1, "RECORDED", "2010-09-17", "DAY", null), h("oaC-2", "oaC", 2, "REVERSED", "2011-01-01", "DAY", "sC"),
      // an enriched paper in group C whose REVERSED row has a source of its own: judged by the enrichment check, not by the group
      h("oaEnr-1", "oaEnr", 1, "RECORDED", "2010-09-17", "DAY", null), h("oaEnr-2", "oaEnr", 2, "REVERSED", "2019-05-05", "DAY", "eOwn"),
      // curated: the first row is spared by the year rule; then a new page, the same page again, a row's own linked source, another linked source's page, a source with no address
      h("cur1-1", "cur1", 1, "RECORDED", "1900-01-01", "YEAR", null, { reason: "Signed." }),
      h("cur1-2", "cur1", 2, "SETTLED", "1901-06-01", "DAY", "w2", { reason: "Ratified." }),
      h("cur1-3", "cur1", 3, "CONTESTED", "1950-01-01", "DAY", "w2", { reason: "Disputed." }),
      h("cur1-4", "cur1", 4, "SETTLED", "1960-01-01", "DAY", "w1", { reason: "Upheld." }),
      h("cur1-5", "cur1", 5, "REVERSED", "1970-05-05", "DAY", "w3", { reason: "Denounced." }),
      h("cur2-1", "cur2", 1, "RECORDED", "1900-01-01", "YEAR", null), h("cur2-2", "cur2", 2, "SETTLED", "1930-01-01", "YEAR", "w1", { reason: "Later accepted." }),
      h("cur2-3", "cur2", 3, "CONTESTED", "1940-01-01", "YEAR", "p1", { reason: "Questioned in 1940." }),
      h("cur2-4", "cur2", 4, "REVERSED", "1945-01-01", "YEAR", "eOwn", { reason: "Overturned after the war." }),
      // precision
      h("prec-1", "prec", 1, "RECORDED", "2001-05-01", "DAY", null), h("prec-2", "prec", 2, "SETTLED", "2001-01-01", "YEAR", "p1"),
      h("prec-3", "prec", 3, "CONTESTED", "2002-03-01", "MONTH", "nA"), h("prec-4", "prec", 4, "SETTLED", "2002-03-20", "DAY", "sA"),
      h("prec-5", "prec", 5, "REVERSED", "2002-04-01", "DAY", "sB"), h("prec-6", "prec", 6, "SETTLED", "2031-01-01", "DAY", "sC", { ph: true }),
      // a row the enrichment check did not support
      h("unv-1", "unv", 1, "RECORDED", "2000-01-01", "DAY", null), h("unv-2", "unv", 2, "CONTESTED", "2005-01-01", "DAY", "w2", { unv: true }), h("unv-3", "unv", 3, "RECORDED", "2010-01-01", "DAY", "p1"),
    ].join(", "));
    await duck.run("INSERT INTO pipelines VALUES ('crossref_retractions_v1', 6), ('openalex_v1', 3), ('seed_x', 2), ('bulk_v1', 2), ('hungary_legislation_v1', 1)");
    await applyReleaseRules(duck, {
      rel: (t) => t,
      retractionCheck: [
        { claimId: "recA", group: "A", date: "2019-11-20", precision: "DAY" }, { claimId: "recB", group: "B", date: "2016-02-03", precision: "DAY" },
        { claimId: "recC", group: "C", date: "", precision: "" }, { claimId: "recD", group: "D", date: "", precision: "" },
        { claimId: "oaB", group: "B", date: "2020-01-15", precision: "DAY" }, { claimId: "oaC", group: "C", date: "", precision: "" }, { claimId: "oaEnr", group: "C", date: "", precision: "" },
        { claimId: "recOld", group: "A", date: "2019-01-02", precision: "DAY" }, { claimId: "recMonth", group: "A", date: "2018-07", precision: "MONTH" },
      ],
      importerNotes: [{ pipeline: "bulk_v1", dateMeans: "the day of the vote", selection: "" }],
    });
  });

  it("a retraction in A is t1, one in B is t2_only", async () => {
    expect(await row("recA-2")).toEqual(["t1", false, null]);
    expect(await row("recB-2")).toEqual(["t2_only", false, null]);
    expect(await row("oaB-2")).toEqual(["t2_only", false, null]); // the source's page is the paper's own link, in another source
    expect(await claim("recA")).toEqual([true, true, false, "A"]);
    expect(await claim("oaB")).toEqual([false, true, false, "B"]);
  });
  it("a retraction in C or D is a placeholder and puts no claim in T2; in C the record's claimEmergedAt is one too", async () => {
    expect(await row("recC-2")).toEqual([null, true, "retraction_date_unknown"]);
    expect(await row("recD-1")).toEqual([null, true, "record_is_a_notice"]);
    expect(await row("oaC-2")).toEqual([null, true, "retraction_date_unknown"]);
    expect(await claim("recC")).toEqual([false, false, true, "C"]);
    expect(await claim("recD")).toEqual([false, false, false, "D"]);
    expect(await claim("oaC")).toEqual([false, false, false, "C"]);
  });
  it("a retraction in A or B counts only at the date the check found", async () => {
    expect(await row("recOld-2")).toEqual([null, true, "retraction_date_unconfirmed"]);
    expect(await claim("recOld")).toEqual([false, false, true, "A"]); // the record's claimEmergedAt is the imported date too
    expect(await row("recMonth-2")).toEqual(["t1", false, null]);
    await expect(applyReleaseRules(duck, { rel: (t) => t, retractionCheck: [{ claimId: "recA", group: "A", date: "2019-11", precision: "DAY" }], importerNotes: [] })).rejects.toThrow(/no date of the precision/);
  });
  it("an enriched paper's REVERSED row with a source of its own is not judged by the group", async () => {
    expect(await row("oaEnr-2")).toEqual(["t1", false, null]);
  });
  it("t1 needs a page the claim does not already use", async () => {
    expect(await row("cur1-2")).toEqual(["t2_only", false, null]); // w2's page is linked through another source (w2b), written differently
    expect(await row("cur1-3")).toEqual(["t2_only", false, null]); // the page of an earlier row
    expect(await row("cur1-4")).toEqual(["t1", false, null]);      // its own source, also linked by an edge, and in no earlier row
    expect(await row("cur1-5")).toEqual(["t2_only", false, null]); // a source with no address names no page
    expect(await claim("cur1")).toEqual([true, true, false, null]);
  });
  it("a year-only date on a curated claim counts only if the reason or the source name states the year", async () => {
    expect(await row("cur2-1")).toEqual([null, false, null]);                 // a first row is spared
    expect(await row("cur2-2")).toEqual([null, true, "year_not_stated"]);
    expect(await row("cur2-3")).toEqual(["t1", false, null]);                 // the reason states 1940; compared with the row of 1900
    expect(await row("cur2-4")).toEqual([null, true, "year_not_stated"]);     // the source name states 2019, not 1945
  });
  it("later is judged at the coarser of the two precisions", async () => {
    expect(await row("prec-2")).toEqual([null, false, null]);      // the year 2001 is not later than a day in 2001
    expect(await row("prec-3")).toEqual(["t1", false, null]);      // March 2002 is later than the year 2001
    expect(await row("prec-4")).toEqual([null, false, null]);      // a day in March 2002 is not later than March 2002
    expect(await row("prec-5")).toEqual(["t1", false, null]);
    expect(await row("prec-6")).toEqual([null, true, "date_after_snapshot"]);
  });
  it("a row the enrichment check did not support is set aside, and the next row is compared with the one before it", async () => {
    expect(await row("unv-2")).toEqual([null, false, null]);
    expect(await row("unv-3")).toEqual([null, false, null]); // RECORDED after RECORDED: no change
    expect(await claim("unv")).toEqual([false, false, false, null]);
  });
  it("the new columns", async () => {
    expect(await all("SELECT id, inForce FROM rules_claims WHERE inForce IS NOT NULL OR id = 'mt1' ORDER BY 1")).toEqual([["hu1", "not_in_force"], ["il1", "in_force"], ["mt1", null]]);
    expect(await all("SELECT id, eventGroup, draftedBeforeSourceCheck FROM rules_claims WHERE curatedTrajectory ORDER BY 1")).toEqual([["cur1", "cur1", true], ["cur2", "cur1", false]]);
    expect(await all("SELECT id FROM rules_sources WHERE opensWikipedia")).toEqual([["w1"]]);
    expect(await all("SELECT pipeline, siteRead, dateMeans, selection FROM rules_pipelines ORDER BY 1")).toEqual([
      ["bulk_v1", "bulk.example", "the day of the vote", "not recorded"], ["crossref_retractions_v1", "doi.org", "not recorded", "not recorded"],
      ["hungary_legislation_v1", "not recorded", "not recorded", "not recorded"], ["openalex_v1", "doi.org", "not recorded", "not recorded"],
      ["seed_x", "en.wikipedia.org; gazette.example", "not recorded", "not recorded"]]);
    const cols = (await all("SELECT column_name FROM (DESCRIBE rules_status_history)")).map((r) => r[0]);
    expect(cols.slice(-1)).toEqual(["placeholderReason"]);
    expect((await all("SELECT count(*) FROM rules_status_history"))[0][0]).toEqual((await all("SELECT count(*) FROM status_history"))[0][0]);
  });
  it("counts events beside claims: a paper and its retraction record are one, and so is an eventGroup", async () => {
    const counts = await trajectoryCounts(duck, "rules_claims", "rules_status_history");
    const by = Object.fromEntries(counts.map((r) => [r.kind, r]));
    expect(by.retractions).toMatchObject({ t2Claims: 4, t1Claims: 2, t2Events: 3, t1Events: 2 }); // recA, recMonth, and recB with oaB: one paper
    expect(by.curated).toMatchObject({ t2Claims: 2, t1Claims: 2, t2Events: 1, t1Events: 1 });
    expect(by.enriched).toMatchObject({ t2Claims: 1, t1Claims: 1 });
    expect(by.all.t2Claims).toBe(by.retractions.t2Claims + by.curated.t2Claims + by.enriched.t2Claims + by.other.t2Claims);
  });
});
