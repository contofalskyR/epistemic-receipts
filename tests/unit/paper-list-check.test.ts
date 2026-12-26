/**
 * The check of the five importers whose lists of entries were typed into the script (scripts/paper/list-check.ts,
 * its pure parts in list-lib.ts; method and results in docs/paper/list-check/README.md).
 *
 * What the code of that check is trusted for: finding a particular in the rows about an entry and not in
 * another entry's, turning a table's universal time into the local date, reading a yield as a figure and saying
 * when two figures are one after rounding, and choosing the row of a table of tests that is about an entry.
 * These tests pin those, and then read the committed entries, readings, results and summary: the figures the
 * paper cites (LST rows of docs/paper/figures-for-paper.md) are counts of those files.
 *
 * The pages themselves are not in the repository, so the last tests cannot repeat the span check; `compare`
 * does, against the cache. No network, no database.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import { dateForms } from "../../scripts/paper/enrichment-lib";
import {
  PLACE_ALSO, adjacentDays, againstTestRows, categoryOf, compareFigures, constellationFacts, findFact, formIn, isLabel, linkedTitles, localDates,
  nameForms, norm, nuclearFacts, parseCsv, placeForms, rowDates, rowsFor, rowsUnderHeading, significant, tableCells, tableRows, testRows, yieldForms, yieldsIn,
  type Fact, type TestRow,
} from "../../scripts/paper/list-lib";

const DIR = "docs/paper/list-check";
const IMPORTERS = ["nuclear_tests_v1", "iau_constellations_v1", "solar_system_v1", "iau_v1", "stasi_v1"];

const test = (name: string, date: string, over: Record<string, unknown> = {}): Fact[] =>
  nuclearFacts({ testName: name, series: "", date, yieldKt: 15, location: "Nevada Test Site", testType: "atmospheric", ...over });
const tr = (name: string, when: string, zone: string, location: string, delivery: string, y: string): TestRow => ({ name, when, zone, location, delivery, yield: y, text: [name, when, zone, location, delivery, y].join(" | ") });

describe("the forms a page may write a particular in", () => {
  it("looks for whole words, whatever the case, the accents and the punctuation", () => {
    expect(norm("Béryl (1962)")).toBe(" beryl 1962 ");
    expect(formIn(norm("the Hydra row"), ["Hydra"])).toBe("Hydra");
    expect(formIn(norm("the Hydrus row"), ["Hydra"])).toBe("");
    expect(formIn(norm("Leo Minor"), ["Leo"])).toBe("Leo");
  });
  it("writes a yield the ways a table does", () => {
    expect(yieldForms(15000)).toEqual(expect.arrayContaining(["15,000 kt", "15000 kilotons", "15 Mt", "15 megatons"]));
    expect(yieldForms(0.2)).toEqual(expect.arrayContaining(["0.2 kt", "200 tons", "200 t"]));
    expect(yieldForms(22)).not.toContain("0.022 Mt");
  });
  it("takes a name apart, and does not let a numeral or a letter stand for a test", () => {
    expect(nameForms("Joe-1 (RDS-1)")).toEqual(expect.arrayContaining(["Joe-1", "RDS-1"]));
    expect(nameForms("Crossroads Able", "Operation Crossroads")).toContain("Able");
    expect(nameForms("Argus I", "Operation Argus")).toEqual(["Argus I", "ArgusI"]);
    expect(nameForms("Grapple Z Pennant", "Operation Grapple")).toEqual(expect.arrayContaining(["Z Pennant", "Pennant"]));
    expect(nameForms("Grapple X", "Operation Grapple")).not.toContain("X");
    expect(nameForms("Frigate Bird")).toContain("FrigateBird");
  });
  it("writes a place by its main part, its first word, its initials, and the second spellings that are listed", () => {
    expect(placeForms("Semipalatinsk Test Site, Kazakhstan")).toEqual(["Semipalatinsk Test Site", "Semipalatinsk", "STS"]);
    expect(placeForms("Nevada Test Site")).toContain("NTS");
    expect(placeForms("Lop Nur, Xinjiang")).toEqual(["Lop Nur"]);
    expect(placeForms("Mururoa Atoll, French Polynesia")).toEqual(expect.arrayContaining(["Mururoa Atoll", "Moruroa", "Muroroa"]));
    expect(placeForms("In Ecker, Algeria")).toContain("In Ekker");
    for (const [k, v] of Object.entries(PLACE_ALSO)) expect(v.every((x) => x && x !== k)).toBe(true);
  });
  it("gives a nuclear entry its particulars and leaves out a yield the entry does not have", () => {
    expect(test("Able", "1951-01-27").map((f) => f.fact)).toEqual(["name", "date", "yield", "location", "type"]);
    expect(test("Able", "1951-01-27", { yieldKt: null }).map((f) => f.fact)).toEqual(["name", "date", "location", "type"]);
  });
  it("gives a constellation entry its five particulars", () => {
    const f = constellationFacts("Andromeda (And) is one of the 88 constellations", { abbr: "And", genitive: "Andromedae", areaSqDeg: 722, hemisphere: "N" });
    expect(f.map((x) => [x.fact, x.value])).toEqual([["name", "Andromeda"], ["abbreviation", "And"], ["genitive", "Andromedae"], ["area", "722 sq. deg."], ["hemisphere", "N"]]);
    expect(f[4].forms).toContain("NQ1");
  });
});

describe("the dates a table row gives", () => {
  it("turns universal time into the local date, by the zone's hours", () => {
    expect(localDates("Romeo March 26, 1954 18:30:00.4 MHT (11 hrs) Yurochi")).toEqual(["1954-03-27"]);
    expect(localDates("Able January 27, 1951 13:44:51.0 PST (–8 hrs) NTS")).toEqual(["1951-01-27"]);
    expect(localDates("G1 16 May 1956 03:50 AWST (+8 hrs) Trimouille Island")).toEqual(["1956-05-16"]);
    expect(localDates("Licorne 3 July 1970 18:30:00.3 TAHT (–10 hr) Dindon")).toEqual(["1970-07-03"]);
  });
  it("reads a zone given in hours and minutes, and a local time written before the zone", () => {
    expect(localDates("6 January 2016 01:30:01 PYT (+8:30 hrs)")).toEqual(["2016-01-06"]);
    expect(localDates("21 October 1956 14:35 00:05 ACST (9.5 hrs)")).toEqual(["1956-10-22"]);
  });
  it("gives no local date where the row names no zone", () => {
    expect(localDates("Able June 30, 1946 21:00:01.0 NE Lagoon, Bikini Atoll")).toEqual([]);
  });
  it("gives a row's dates as written and as local, in three ways of writing", () => {
    expect(rowDates(tr("Romeo", "March 26, 1954 18:30:00.4", "MHT (11 hrs)", "", "", "")).sort()).toEqual(["1954-03-26", "1954-03-27"]);
    expect(rowDates(tr("Agate", "1961-11-07 – 11:29:59.9", "", "", "", ""))).toEqual(["1961-11-07"]);
    expect(rowDates(tr("147", "5 August 1962 09:08:45.8", "MSK (3 hrs)", "", "", ""))).toEqual(["1962-08-05"]);
  });
  it("names the day before and the day after", () => {
    expect(adjacentDays("1954-03-01")).toEqual(["1954-02-28", "1954-03-02"]);
    expect(adjacentDays("1954")).toEqual([]);
  });
});

describe("the rows about an entry, on the page it cites", () => {
  const html = `<table>
    <tr><th>Name</th><th>Date time (UT)</th><th>Location</th><th>Delivery</th><th>Yield</th><th>Notes</th></tr>
    <tr><td>Able</td><td>April 1, 1952 17:00:00.0 PST (-8 hrs)</td><td>NTS Area 5</td><td>free air drop</td><td>1 kt</td><td>similar to Baker</td></tr>
    <tr><td>Baker</td><td>April 15, 1952 17:30:00.0 PST (-8 hrs)</td><td>NTS Area 7</td><td>free air drop</td><td>1 kt</td><td></td></tr>
    <tr><td>Charlie</td><td>April 22, 1952 17:30:00.0 PST (-8 hrs)</td><td>NTS Area 7</td><td>tower</td><td>31 kt</td><td></td></tr>
  </table>`;
  const rows = tableRows(html);
  it("reads rows and cells", () => {
    expect(rows).toHaveLength(4);
    expect(tableCells(html)[1].slice(0, 3)).toEqual(["Able", "April 1, 1952 17:00:00.0 PST (-8 hrs)", "NTS Area 5"]);
  });
  it("takes the row with the name and the date before any other", () => {
    const got = rowsFor(test("Baker", "1952-04-15"), rows);
    expect(got.basis).toBe("name and date");
    expect(got.rows).toHaveLength(1);
    expect(got.split).toBe(false);
  });
  it("takes a row that opens with the name, not one that only mentions it", () => {
    const got = rowsFor(test("Baker", "1960-01-01"), rows);
    expect(got.basis).toBe("name");
    expect(got.rows).toHaveLength(1);
    expect(got.rows[0].startsWith("Baker")).toBe(true);
  });
  it("says so when the name stands in one row and the date in another", () => {
    const got = rowsFor(test("Baker", "1952-04-22"), rows);
    expect(got.split).toBe(true);
    expect(got.basis).toBe("name");
  });
  it("falls back to the date, then to nothing", () => {
    expect(rowsFor(test("Dog", "1952-04-22"), rows).basis).toBe("date");
    expect(rowsFor(test("Dog", "1970-01-01"), rows)).toEqual({ basis: "", rows: [], split: false });
  });
  it("finds a particular in the entry's rows, else on the page, else nowhere", () => {
    const facts = test("Charlie", "1952-04-22", { yieldKt: 31 });
    const own = rowsFor(facts, rows).rows, page = norm(rows.join(" "));
    expect(findFact(facts[2], page, own).found).toBe("row");
    expect(findFact(test("Charlie", "1952-04-22", { yieldKt: 1 })[2], page, own).found).toBe("page");
    expect(findFact(test("Charlie", "1952-04-22", { yieldKt: 77 })[2], page, own).found).toBe("no");
  });
  it("finds a local date in a row that gives universal time", () => {
    const row = ["Romeo March 26, 1954 18:30:00.4 MHT (11 hrs) Bikini Atoll barge 11 Mt"];
    const date: Fact = { fact: "date", kind: "date", value: "1954-03-27", forms: dateForms("1954-03-27") };
    expect(findFact(date, norm(row[0]), row).found).toBe("row");
    expect(rowsFor([{ fact: "name", kind: "name", value: "Castle Romeo", forms: ["Castle Romeo", "Romeo"] }, date], row).basis).toBe("name and date");
  });
});

describe("a list with one row for each item", () => {
  const cells = [["Constellation", "Abbreviations", "Genitive"], ["Leo / ˈliːoʊ / [ 10 ]", "Leo", "Leonis"], ["Leo Minor / ˈmaɪnər /", "LMi", "Leonis Minoris"], ["Coma Berenices", "Com", "Leo"], ["Corona Australis <ref name=x />", "CrA", "Coronae Australis"]];
  it("takes the row whose cell under the heading is the name, alone or before a note", () => {
    expect(rowsUnderHeading(cells, /^Constellation\b/, "Leo")).toEqual(["Leo / ˈliːoʊ / [ 10 ] | Leo | Leonis"]);
    expect(rowsUnderHeading(cells, /^Constellation\b/, "Corona Australis")).toHaveLength(1);
    expect(rowsUnderHeading(cells, /^Constellation\b/, "Coma Berenices")).toHaveLength(1);
  });
  it("takes no row before the heading, and none for a name the list does not have", () => {
    expect(rowsUnderHeading(cells.slice(1), /^Constellation\b/, "Leo")).toEqual([]);
    expect(rowsUnderHeading(cells, /^Constellation\b/, "Argo Navis")).toEqual([]);
  });
});

describe("a yield as a figure", () => {
  it("reads kilotons, megatons and tons, and a range", () => {
    expect(yieldsIn("21.1 Mt")).toEqual([{ lo: 21100, hi: 21100, digits: 3, written: "21.1 Mt" }]);
    expect(yieldsIn("930 t")[0].hi).toBeCloseTo(0.93);
    expect(yieldsIn("24 kilotonnes of TNT (100 TJ)").map((y) => y.hi)).toEqual([24]);
    expect(yieldsIn("7–16.5 kt")[0]).toMatchObject({ lo: 7, hi: 16.5 });
    expect(yieldsIn(">30.0 kt")[0]).toMatchObject({ lo: 30, hi: Infinity });
    expect(yieldsIn("< 20 kt")[0]).toMatchObject({ lo: 0, hi: 20 });
    expect(yieldsIn("unknown yield")).toEqual([]);
    expect(yieldsIn("1,280 m (4,200 ft) + 5,639 m")).toEqual([]);
  });
  it("counts the digits a figure was written to", () => {
    expect([significant("24000"), significant("45.5"), significant("0.5"), significant("1,210"), significant("5")]).toEqual([2, 3, 1, 3, 1]);
  });
  it("says two figures agree when rounded only if they are one figure at the coarser place and within a tenth", () => {
    expect(compareFigures(46, 2, 45.5, 3)).toBe("agrees when rounded");
    expect(compareFigures(1690, 3, 1700, 2)).toBe("agrees when rounded");
    expect(compareFigures(5010, 3, 5000, 1)).toBe("agrees when rounded");
    expect(compareFigures(1850, 3, 1900, 2)).toBe("agrees when rounded");
    expect(compareFigures(1, 1, 0.93, 2)).toBe("agrees when rounded");
    expect(compareFigures(24000, 2, 24200, 3)).toBe("agrees when rounded");
    expect(compareFigures(22, 2, 22, 2)).toBe("agrees");
    expect(compareFigures(1000, 1, 1210, 3)).toBe("differs");
    expect(compareFigures(10000, 1, 21100, 3)).toBe("differs");
    expect(compareFigures(25, 2, 26.6, 3)).toBe("differs");
    expect(compareFigures(0.2, 1, 0.3, 1)).toBe("differs");
  });
});

describe("an entry against the rows of a table of tests", () => {
  const html = `<table>
    <tr><th>Name [ note 1 ]</th><th>Date time ( UT )</th><th>Local time zone</th><th>Location</th><th>Elevation + height</th><th>Delivery, Purpose</th><th>Device</th><th>Yield</th><th>Notes</th></tr>
    <tr><td>Able</td><td>January 27, 1951 13:44:51.0</td><td>PST (–8 hrs)</td><td>NTS Area 5</td><td>1,010 m</td><td>free air drop, weapons development</td><td></td><td>1 kt</td><td>like Fox</td></tr>
    <tr><td>Baker 1</td><td>January 28, 1951 13:52:05.0</td><td>PST (–8 hrs)</td><td>NTS Area 5</td><td>1,010 m</td><td>free air drop</td><td></td><td>8 kt</td><td></td></tr>
    <tr><td>Fox</td><td>February 6, 1951 13:46:55.0</td><td>PST (–8 hrs)</td><td>NTS Area 5</td><td>1,010 m</td><td>free air drop</td><td></td><td>22 kt</td><td></td></tr>
    <tr><td>147</td><td>5 August 1962 09:08:45.8</td><td>MSK (3 hrs)</td><td>NZ Area C, Novaya Zemlya, Russia</td><td>0</td><td>air drop</td><td></td><td>21.1 Mt</td><td></td></tr>
    <tr><td>148</td><td>5 August 1962 11:00:00.0</td><td>ALMT (6 hrs)</td><td>Ground Zero, Semipalatinsk, Kazakhstan</td><td>0</td><td>underground shaft</td><td></td><td>300 t</td><td></td></tr>
    <tr><td colspan="9">a note across the table</td></tr>
  </table>`;
  const rows = testRows(html);
  it("reads the rows by the table's own headings, and keeps a row of another width as text", () => {
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ name: "Able", when: "January 27, 1951 13:44:51.0", zone: "PST (–8 hrs)", location: "NTS Area 5", delivery: "free air drop, weapons development", yield: "1 kt" });
    expect(rows[5]).toMatchObject({ name: "", when: "", text: "a note across the table" });
  });
  it("takes the row with the name and the date, and finds every particular in it", () => {
    const got = againstTestRows(test("Ranger Able", "1951-01-27", { series: "Operation Ranger", yieldKt: 1 }), rows);
    expect(got.basis).toBe("name and date");
    expect(got.findings.map((f) => f.outcome)).toEqual(["agrees", "agrees", "agrees", "agrees", "agrees"]);
  });
  it("takes the row with the name where the date is another, and says the date differs", () => {
    const got = againstTestRows(test("Ranger Fox", "1951-02-22", { series: "Operation Ranger", yieldKt: 22 }), rows);
    expect(got.basis).toBe("name");
    expect(got.findings.find((f) => f.fact === "date")).toMatchObject({ outcome: "differs", said: "February 6, 1951 13:46:55.0" });
  });
  it("takes the row of the date where no row has the name, and says the name differs", () => {
    const got = againstTestRows(test("Ranger Easy", "1951-01-28", { series: "Operation Ranger", yieldKt: 8 }), rows);
    expect(got.basis).toBe("date");
    expect(got.findings.find((f) => f.fact === "name")).toMatchObject({ outcome: "differs", said: "Baker 1" });
    expect(got.findings.find((f) => f.fact === "yield")?.outcome).toBe("agrees");
  });
  it("does not compare a label of the entry's own, and takes of several rows of a date the one that fits best", () => {
    expect(isLabel("Test No. 147")).toBe(true);
    expect(isLabel("DPRK Test 4")).toBe(true);
    expect(isLabel("Tsar Bomba (AN602)")).toBe(false);
    const got = againstTestRows(test("Test No. 150", "1962-08-05", { yieldKt: 21000, location: "Novaya Zemlya, Russia" }), rows);
    expect(got.rowsOfDate).toBe(2);
    expect(got.row?.name).toBe("147");
    expect(got.findings.map((f) => [f.fact, f.outcome])).toEqual([["name", "own label"], ["date", "agrees"], ["yield", "agrees when rounded"], ["location", "agrees"], ["type", "agrees"]]);
  });
  it("says a yield or a category differs, and leaves a place it does not find as not found", () => {
    const got = againstTestRows(test("Test No. 9", "1962-08-05", { yieldKt: 10000, location: "Lop Nur, Xinjiang", testType: "underground" }), [rows[3]]);
    expect(got.findings.map((f) => [f.fact, f.outcome])).toEqual([["name", "own label"], ["date", "agrees"], ["yield", "differs"], ["location", "not found in the row"], ["type", "differs"]]);
  });
  it("finds no row for a date the tables do not have", () => {
    expect(againstTestRows(test("Test No. 1", "1973-08-31"), rows)).toMatchObject({ basis: "", row: null, findings: [] });
  });
  it("puts a delivery under the importer's categories", () => {
    expect([categoryOf("underground shaft, weapons development"), categoryOf("tunnel"), categoryOf("air drop,"), categoryOf("space rocket (> 80 km)"), categoryOf("underwater"), categoryOf("dry surface"), categoryOf("cratering,")])
      .toEqual(["underground", "underground", "atmospheric", "space", "underwater", "surface", ""]);
  });
});

describe("small parts", () => {
  it("finds the articles a Wikipedia page links, written three ways, and not its special pages", () => {
    const html = '<a href="https://en.wikipedia.org/wiki/Operation_Ranger">a</a><a href="/wiki/1973_Soviet_nuclear_tests#x">b</a><a href="./Project_596">c</a><a href="/wiki/Special:Random">d</a><a href="/w/index.php?title=X">e</a>';
    expect(linkedTitles(html)).toEqual(["Operation_Ranger", "1973_Soviet_nuclear_tests", "Project_596"]);
  });
  it("reads a CSV file with quoted cells", () => {
    expect(parseCsv('a,b\n"x, y","say ""z"""\n1,\n')).toEqual([{ a: "x, y", b: 'say "z"' }, { a: "1", b: "" }]);
  });
});

describe("the committed check", () => {
  const entries = parseCsv(fs.readFileSync(`${DIR}/entries.csv`, "utf8"));
  const results = parseCsv(fs.readFileSync(`${DIR}/results.csv`, "utf8"));
  const particulars = parseCsv(fs.readFileSync(`${DIR}/particulars.csv`, "utf8"));
  const alternates = parseCsv(fs.readFileSync(`${DIR}/alternates.csv`, "utf8"));
  const readings = fs.readFileSync(`${DIR}/readings.jsonl`, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as { claimId: string; fact: string; page?: string; outcome: string; quote?: string; note?: string });
  const summary = JSON.parse(fs.readFileSync(`${DIR}/summary.json`, "utf8"));
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  const OWN = ["agrees", "agrees when rounded", "differs", "not given", "no page", "no address"];
  const OTHER = ["", "agrees", "agrees when rounded", "differs", "not found in the row", "own label", "no row"];

  it("is complete, and holds the 325 entries of the five importers", () => {
    expect(summary.complete).toBe(true);
    expect(entries).toHaveLength(325);
    expect(summary.entries).toBe(325);
    expect(new Set(entries.map((e) => e.claimId)).size).toBe(325);
    expect(Object.keys(summary.entriesByImporter).sort()).toEqual([...IMPORTERS].sort());
    expect(summary.entriesByImporter).toEqual({ nuclear_tests_v1: 202, iau_constellations_v1: 88, solar_system_v1: 28, iau_v1: 5, stasi_v1: 2 });
  });
  it("has one line for each particular of each entry, with an outcome from the list", () => {
    expect(results).toHaveLength(summary.particulars);
    for (const e of entries) expect(results.filter((r) => r.claimId === e.claimId).map((r) => `${r.fact}=${r.value}`).join("; ")).toBe(e.particulars);
    for (const r of results) { expect(OWN).toContain(r.outcome); expect(OTHER).toContain(r.otherOutcome); }
  });
  it("lists by hand the particulars of the claims that are sentences, and of no other claim", () => {
    const prose = new Set(entries.filter((e) => ["solar_system_v1", "iau_v1", "stasi_v1"].includes(e.importer)).map((e) => e.claimId));
    expect(new Set(particulars.map((p) => p.claimId))).toEqual(prose);
  });
  it("compares nothing where there is no page, and everything where there is one", () => {
    for (const r of results) {
      const none = r.outcome === "no page" || r.outcome === "no address";
      if (r.httpStatus === "404" || r.httpStatus === "200, a disambiguation page") expect(r.outcome).toBe("no page");
      if (r.httpStatus === "no address") expect(r.outcome).toBe("no address");
      if (none) expect(r.readFrom).toBe(""); else expect(r.readFrom).not.toBe("");
    }
  });
  it("rests every outcome the code did not reach on a reading, and every reading on a quoted span or a stated absence", () => {
    for (const r of results) {
      if (["no page", "no address"].includes(r.outcome)) continue;
      const byCode = r.found === "row" || r.found === "page";
      if (r.outcome !== "agrees") expect(r.reading, `${r.n} ${r.fact}`).not.toBe("");
      if (!byCode) expect(r.reading, `${r.n} ${r.fact}`).not.toBe("");
      if (r.reading) expect(r.outcome).toBe({ same: "agrees", rounded: "agrees when rounded", other_value: "differs", absent: "not given" }[r.reading]);
    }
    for (const r of readings) {
      expect(["same", "rounded", "other_value", "absent"]).toContain(r.outcome);
      if (r.outcome !== "absent") expect((r.quote ?? "").length, `${r.claimId} ${r.fact}`).toBeGreaterThanOrEqual(15);
      if (r.outcome === "absent" || r.outcome === "other_value") expect((r.note ?? "").length, `${r.claimId} ${r.fact}`).toBeGreaterThan(20);
      expect(entries.some((e) => e.claimId === r.claimId)).toBe(true);
      expect(r.page).toBeUndefined();
    }
    expect(summary.readings).toBe(readings.length);
    expect(summary.comparedWithOwnPage.particularsSettledByReading).toBe(results.filter((r) => r.reading).length);
  });
  it("uses another address of the same record only where it says why", () => {
    for (const a of alternates) { expect(a.why.length).toBeGreaterThan(40); expect(entries.some((e) => e.claimId === a.claimId)).toBe(true); }
    expect(new Set(results.filter((r) => r.readFrom.startsWith("alt:")).map((r) => r.claimId))).toEqual(new Set(alternates.map((a) => a.claimId)));
  });
  it("is summed as the summary says", () => {
    const tally = (list: string[]) => { const m: Record<string, number> = {}; for (const x of list) m[x] = (m[x] ?? 0) + 1; return m; };
    expect(tally(results.map((r) => r.outcome))).toEqual(summary.particularsByOutcome);
    expect(sum(summary.entriesByAddressStatus)).toBe(325);
    expect(sum(summary.entriesByResult)).toBe(325);
    expect(sum(summary.addressStatus)).toBe(summary.addresses);
    const perEntry = (col: "outcome" | "otherOutcome") => entries.map((e) => results.filter((r) => r.claimId === e.claimId).map((r) => r[col]));
    const compared = perEntry("outcome").filter((o) => !o.includes("no page") && !o.includes("no address"));
    expect(compared).toHaveLength(summary.comparedWithOwnPage.entries);
    expect(results.filter((r) => !["no page", "no address"].includes(r.outcome))).toHaveLength(summary.comparedWithOwnPage.particulars);
    expect(compared.filter((o) => o.every((x) => x === "agrees"))).toHaveLength(summary.entriesByResult["every particular agrees"]);
    expect(compared.filter((o) => o.includes("differs"))).toHaveLength(summary.entriesByResult["a particular differs"]);
    expect(summary.entriesByResult["no page"]).toBe(summary.entriesByAddressStatus["404"] + summary.entriesByAddressStatus["200, a disambiguation page"]);
    expect(summary.nuclearSourceRowsWithoutAddress).toBe(entries.filter((e) => e.importer === "nuclear_tests_v1" && !e.sourceRowUrl).length);
  });
  it("keeps the second comparison apart: only for entries without a page of their own, and never by a reading", () => {
    const second = results.filter((r) => r.otherOutcome);
    for (const r of second) expect(r.outcome).toBe("no page");
    expect(new Set(second.map((r) => r.claimId)).size).toBe(summary.otherPages.entriesCompared);
    expect(sum(summary.otherPages.entriesByResult)).toBe(summary.otherPages.entriesCompared);
    expect(sum(summary.otherPages.byImporter.nuclear_tests_v1) + sum(summary.otherPages.byImporter.iau_constellations_v1)).toBe(summary.otherPages.entriesCompared);
    expect(readings.filter((r) => r.page === "other")).toHaveLength(0);
    for (const r of second.filter((x) => x.otherOutcome === "own label")) expect(isLabel(r.value)).toBe(true);
    for (const r of second.filter((x) => x.otherOutcome !== "no row")) expect(r.otherContext.length, `${r.n} ${r.fact}`).toBeGreaterThan(10);
  });
  it("sent no project's name and asked Zenodo for nothing", () => {
    expect(summary.userAgent).toBe("link-check/1.0 (research link-rot audit; one request per host at a time)");
    for (const f of ["entries.csv", "results.csv", "alternates.csv", "summary.json", "readings.jsonl"]) expect(fs.readFileSync(`${DIR}/${f}`, "utf8")).not.toMatch(/zenodo\.org/i);
  });
});
