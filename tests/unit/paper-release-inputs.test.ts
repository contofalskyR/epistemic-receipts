/**
 * The committed tables that the export turns into columns of the release and into its rule of exclusion
 * (scripts/paper/release-inputs.ts): the importers withdrawn on verification grounds, the verdicts of the
 * enrichment check, the results of the list check, and the form of the claim text per importer.
 *
 * A value that reaches a released column passes through these functions, so the tests pin two things: that a
 * row the functions do not understand stops the export, and that what they make of the committed files is what
 * the checks' own summaries say (the figures the paper cites are counts of those summaries). No database, no
 * network.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import {
  CHECKED_STATE, LIST_OUTCOMES, OTHER_PAGE_OUTCOMES, SOURCE_CHECK_VALUES, TEXT_FORMS,
  claimsOfState, isUnverified, listChecks, readExclusions, sourceChecks, tally, textForms,
} from "../../scripts/paper/release-inputs";
import { parseCsv } from "../../scripts/paper/list-lib";

const read = (f: string) => fs.readFileSync(f, "utf8");
const json = (f: string) => JSON.parse(read(f));

describe("importers excluded on verification grounds", () => {
  it("the committed list withdraws the nuclear-test importer, with its reason and where the check is", () => {
    const list = readExclusions(read("docs/paper/release-exclusions.csv"));
    expect(list.map((x) => x.pipeline)).toEqual(["nuclear_tests_v1"]);
    expect(list[0]).toMatchObject({ ground: "verification", decidedOn: "2026-12-24", check: "list-check" });
    expect(list[0].reason).toContain("failed verification against its own sources");
    for (const f of list[0].see) expect(fs.existsSync(f), f).toBe(true);
  });

  it("is not also excluded on licence grounds, and is an importer the licence table knows", () => {
    const licences = parseCsv(read("docs/paper/upstream-licences.csv")).filter((l) => l.pipeline === "nuclear_tests_v1");
    expect(licences).toHaveLength(1);
    expect(licences[0].decision).toBe("include_with_licence");
  });

  it("stops on a ground it does not know, a missing reason, a missing day or a repeated importer", () => {
    const head = "pipeline,ground,decided_on,reason,check,see\n";
    expect(() => readExclusions(`${head}a_v1,licence,2026-12-24,why,,\n`)).toThrow(/only ground/);
    expect(() => readExclusions(`${head}a_v1,verification,2026-12-24,,,\n`)).toThrow(/no reason/);
    expect(() => readExclusions(`${head}a_v1,verification,,why,,\n`)).toThrow(/no day/);
    expect(() => readExclusions(`${head}a_v1,verification,2026-12-24,why,,\na_v1,verification,2026-12-24,why,,\n`)).toThrow(/twice/);
    expect(() => readExclusions(`${head}a' OR 1=1,verification,2026-12-24,why,,\n`)).toThrow(/not an importer tag/);
    expect(readExclusions(head)).toEqual([]);
  });
});

describe("the verdicts of the enrichment check", () => {
  const checks = sourceChecks(read("docs/paper/enrichment-check/results.csv"));
  const summary = json("docs/paper/enrichment-check/summary.json");

  it("one verdict per history row, as many as the check's summary counts", () => {
    expect(checks).toHaveLength(summary.rows);
    expect(new Set(checks.map((c) => c.historyId)).size).toBe(checks.length);
    expect(new Set(checks.map((c) => c.claimId)).size).toBe(summary.claims);
    expect(tally(checks.map((c) => c.outcome))).toEqual(summary.outcomes);
  });

  it("gives the rows whose document could be read only as a title and an abstract a value of their own", () => {
    const values = tally(checks.map((c) => c.value));
    expect(values.full_text_unread).toBe(summary.eventNotInTextRead.fullTextUnread);
    expect(values.event_not_on_page).toBe(summary.eventNotInTextRead.wholeTextRead);
    expect(values.full_text_unread + values.event_not_on_page).toBe(summary.outcomes.event_not_on_page);
    for (const v of Object.keys(values)) expect(SOURCE_CHECK_VALUES).toContain(v);
    // every other value is the check's own outcome
    for (const c of checks) if (c.value !== "full_text_unread") expect(c.value).toBe(c.outcome);
  });

  it("a row is unverified unless the check supported it", () => {
    expect(checks.filter((c) => isUnverified(c.value))).toHaveLength(summary.failedRows);
    expect(checks.filter((c) => !isUnverified(c.value))).toHaveLength(summary.outcomes.supported);
    expect(isUnverified("supported")).toBe(false);
    for (const v of SOURCE_CHECK_VALUES) if (v !== "supported") expect(isUnverified(v)).toBe(true);
  });

  it("every verdict is on a claim of the scripts that were checked", () => {
    const scope = new Set(claimsOfState(read("docs/paper/enrichment-states.csv")));
    expect(CHECKED_STATE).toBe(summary.state);
    expect(scope.size).toBe(189);
    for (const c of checks) expect(scope.has(c.claimId), c.historyId).toBe(true);
  });

  it("stops on an outcome it does not know, a repeated row, or an unread text under another outcome", () => {
    const head = "row,historyId,claimId,outcome,fullText\n";
    const id = "cmq8iik1p008dsaezbwswr5u3";
    expect(sourceChecks(`${head}1,${id}-SETTLED-2026-06-18,${id},supported,\n`)).toEqual([{ historyId: `${id}-SETTLED-2026-06-18`, claimId: id, outcome: "supported", value: "supported" }]);
    expect(sourceChecks(`${head}1,${id}-a,${id},event_not_on_page,unread\n`)[0].value).toBe("full_text_unread");
    expect(() => sourceChecks(`${head}1,${id}-a,${id},probably_fine,\n`)).toThrow(/outcome "probably_fine"/);
    expect(() => sourceChecks(`${head}1,${id}-a,${id},supported,\n2,${id}-a,${id},dead,\n`)).toThrow(/two verdicts/);
    expect(() => sourceChecks(`${head}1,${id}-a,${id},supported,unread\n`)).toThrow(/fullText/);
    expect(() => sourceChecks(`${head}1,x'); DROP TABLE,${id},supported,\n`)).toThrow(/no usable history id/);
  });
});

describe("the results of the list check, per entry", () => {
  const entries = listChecks(read("docs/paper/list-check/results.csv"));
  const summary = json("docs/paper/list-check/summary.json");
  // the summary's wording of an entry's result → the value the release carries
  const OWN: Record<string, string> = {
    "no page": "no_page", "every particular agrees": "agrees", "a particular is not given": "not_given", "a particular differs": "differs",
    "every particular agrees, one or more when rounded": "agrees_when_rounded", "no address": "no_address",
  };
  const OTHER: Record<string, string> = {
    "every particular agrees": "agrees", "a particular differs": "differs", "no row": "no_row", "a particular was not found in the row": "not_found",
    "every particular agrees, one or more when rounded": "agrees_when_rounded",
  };
  const renamed = (o: Record<string, number>, names: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, n]) => [names[k], n]));

  it("one result per entry, as many entries and particulars as the check's summary counts", () => {
    expect(entries).toHaveLength(summary.entries);
    expect(entries.reduce((n, e) => n + Object.keys(e.particulars).length, 0)).toBe(summary.particulars);
    expect(tally(entries.map((e) => e.importer))).toEqual(summary.entriesByImporter);
  });

  it("the result of an entry is the worst of its particulars, as the check's summary has it", () => {
    expect(tally(entries.map((e) => e.own))).toEqual(renamed(summary.entriesByResult, OWN));
    for (const [imp, byResult] of Object.entries(summary.entriesByResultAndImporter as Record<string, Record<string, number>>)) {
      expect(tally(entries.filter((e) => e.importer === imp).map((e) => e.own)), imp).toEqual(renamed(byResult, OWN));
    }
    for (const e of entries) expect(LIST_OUTCOMES).toContain(e.own);
  });

  it("the second comparison is kept apart, and only for the entries that were compared with another page", () => {
    const second = entries.filter((e) => e.other !== null);
    expect(second).toHaveLength(summary.otherPages.entriesCompared);
    expect(tally(second.map((e) => e.other!))).toEqual(renamed(summary.otherPages.entriesByResult, OTHER));
    for (const [imp, byResult] of Object.entries(summary.otherPages.byImporter as Record<string, Record<string, number>>)) {
      expect(tally(second.filter((e) => e.importer === imp).map((e) => e.other!)), imp).toEqual(renamed(byResult, OTHER));
    }
    for (const e of second) { expect(OTHER_PAGE_OUTCOMES).toContain(e.other); expect(["no_page", "no_address"]).toContain(e.own); }
  });

  it("carries outcomes only: no text of a page", () => {
    const allowed = new Set<string>(LIST_OUTCOMES);
    for (const e of entries) for (const [fact, outcome] of Object.entries(e.particulars)) {
      expect(allowed.has(outcome), `${e.claimId} ${fact}`).toBe(true);
      expect(fact.length).toBeLessThanOrEqual(40);
    }
  });

  it("a small file, by hand", () => {
    const head = "n,claimId,importer,fact,outcome,otherOutcome\n";
    const a = "cmaaaaaaaaaaaaaaaaaaaaaa1", b = "cmaaaaaaaaaaaaaaaaaaaaaa2", c = "cmaaaaaaaaaaaaaaaaaaaaaa3";
    const got = listChecks(
      head +
        `1,${a},x_v1,name,agrees,\n1,${a},x_v1,yield,agrees when rounded,\n` +
        `2,${b},x_v1,name,no page,own label\n2,${b},x_v1,date,no page,agrees\n2,${b},x_v1,yield,no page,differs\n` +
        `3,${c},x_v1,name,agrees,\n3,${c},x_v1,date,not given,\n3,${c},x_v1,yield,differs,\n`,
    );
    expect(got).toEqual([
      { claimId: a, importer: "x_v1", own: "agrees_when_rounded", other: null, particulars: { name: "agrees", yield: "agrees_when_rounded" } },
      { claimId: b, importer: "x_v1", own: "no_page", other: "differs", particulars: { name: "no_page", date: "no_page", yield: "no_page" } },
      { claimId: c, importer: "x_v1", own: "differs", other: null, particulars: { name: "agrees", date: "not_given", yield: "differs" } },
    ]);
    // a label of the importer's own is not compared: an entry with nothing else compared agrees with the other page
    expect(listChecks(`${head}1,${a},x_v1,name,no page,own label\n`)[0].other).toBe("agrees");
  });

  it("stops on an outcome it does not know, a repeated particular, or a claim under two importers", () => {
    const head = "n,claimId,importer,fact,outcome,otherOutcome\n";
    const a = "cmaaaaaaaaaaaaaaaaaaaaaa1";
    expect(() => listChecks(`${head}1,${a},x_v1,name,unread,\n`)).toThrow(/outcome "unread"/);
    expect(() => listChecks(`${head}1,${a},x_v1,name,agrees,close enough\n`)).toThrow(/second comparison/);
    expect(() => listChecks(`${head}1,${a},x_v1,name,agrees,\n1,${a},x_v1,name,agrees,\n`)).toThrow(/twice/);
    expect(() => listChecks(`${head}1,${a},x_v1,name,agrees,\n1,${a},y_v1,date,agrees,\n`)).toThrow(/two importers/);
    expect(() => listChecks(`${head}1,${a},x_v1,"the page says: ""Flagpole 1,210 kt""",agrees,\n`)).toThrow(/particular/);
  });
});

describe("the form of the claim text", () => {
  const forms = textForms(read("docs/paper/claim-text-forms.csv"));

  it("one form per importer, from the six forms the paper names", () => {
    expect(forms.size).toBe(174);
    for (const f of forms.values()) expect(TEXT_FORMS).toContain(f);
    expect(forms.get("voteview_v1")).toBe("sentence");
  });

  it("names no importer that is excluded on licence grounds, and keeps the form of the withdrawn one", () => {
    const licences = parseCsv(read("docs/paper/upstream-licences.csv"));
    const excludedOnLicence = new Set(licences.filter((l) => l.decision === "exclude").map((l) => l.pipeline));
    expect(excludedOnLicence.size).toBe(12);
    for (const p of forms.keys()) expect(excludedOnLicence.has(p), p).toBe(false);
    // the form describes the importer's text in the database, whether or not this release carries its claims
    expect(forms.get("nuclear_tests_v1")).toBe("sentence");
  });

  it("stops on a form it does not know or a repeated importer", () => {
    expect(() => textForms("pipeline,textForm\na_v1,poem\n")).toThrow(/form "poem"/);
    expect(() => textForms("pipeline,textForm\na_v1,title\na_v1,sentence\n")).toThrow(/twice/);
  });
});

describe("tally", () => {
  it("counts values, the most frequent first, ties by name", () => {
    expect(Object.entries(tally(["b", "a", "c", "c", "a", "b", "c"]))).toEqual([["c", 3], ["a", 2], ["b", 2]]);
    expect(tally([])).toEqual({});
  });
});
