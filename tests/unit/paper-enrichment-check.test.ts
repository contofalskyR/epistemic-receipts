/**
 * The check of the enrichment rows drafted without web access (scripts/paper/enrichment-check.ts, its pure parts
 * in enrichment-lib.ts and fetch-lib.ts; protocol and results in docs/paper/enrichment-check/README.md).
 *
 * What the code of that check is trusted for: that a quoted span stands in the text that was fetched, that a
 * stated date agreement follows from the row's date and precision, and that a date is found again in a record
 * or a text. These tests pin those three, and then read the committed verdicts, results and summary: the
 * figures the paper cites (CHK rows of docs/paper/figures-for-paper.md) are counts of those files.
 *
 * The pages themselves are not in the repository, so the last tests cannot repeat the span check; `verify`
 * does, against the cache. No network, no database.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import { csvCell, decodeEntities, hostOf, key, metaOf, spanInText, squash, textOf } from "../../scripts/paper/fetch-lib";
import {
  OUTCOMES, REGISTERED, crossrefText, dateAgreement, dateForms, dateFoundIn, dateInText, dateParts, recordDate, recordDates, verdictProblems,
  type Row, type Verdict,
} from "../../scripts/paper/enrichment-lib";

const DIR = "docs/paper/enrichment-check";

/** A CSV file with quoted cells, as csvCell writes them. */
function readCsv(file: string): Record<string, string>[] {
  const text = fs.readFileSync(file, "utf8");
  const rows: string[][] = [];
  let cell = "", row: string[] = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows[0];
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const row = (over: Partial<Row> = {}): Row => ({
  row: 1, historyId: "h1", claimId: "c1", importer: "openfda_labels_v1", script: "enrich-corpus-x.ts", fromAxis: "RECORDED", toAxis: "CONTESTED",
  occurredAt: "2012-11-26", datePrecision: "DAY", counted: "t1", sourceId: "s1", url: "https://doi.org/10.1000/x", claimText: "", reason: "", sourceName: "", sourcePublishedAt: "", ...over,
});

describe("the text of a page", () => {
  it("drops scripts, styles, comments and tags, and decodes entities", () => {
    expect(textOf('<p>Risk&nbsp;of <b>NAION</b> &amp; more</p><script>var x = "hidden";</script><!-- note --><style>p{}</style>')).toBe("Risk of NAION & more");
    expect(decodeEntities("&#946;-blocker &#x3b1; &ge; 5 &unknown;")).toBe("β-blocker α ≥ 5 &unknown;");
  });
  it("reads the title and the bibliographic tags, and nothing else", () => {
    const m = metaOf('<title>A &amp; B</title><meta name="citation_publication_date" content="2017/04/04"><meta name="viewport" content="width=1"><meta property="og:title" content="A and B">');
    expect(m).toEqual({ title: "A & B", citation_publication_date: "2017/04/04", "og:title": "A and B" });
  });
  it("names a host without www and gives an address a stable key", () => {
    expect(hostOf("https://www.fda.gov/drugs/x")).toBe("fda.gov");
    expect(hostOf("not an address")).toBe("");
    expect(key("https://doi.org/10.1000/x")).toMatch(/^[0-9a-f]{16}$/);
    expect(key("https://doi.org/10.1000/x")).toBe(key("https://doi.org/10.1000/x"));
    expect(key("https://doi.org/10.1000/y")).not.toBe(key("https://doi.org/10.1000/x"));
  });
  it("quotes a CSV cell only when it must", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell(null)).toBe("");
  });
});

describe("a quoted span", () => {
  const text = "CONCLUSIONS: Daily acyclovir therapy did not reduce the risk of transmission of HIV-1, despite a reduction in plasma HIV-1 RNA. (ClinicalTrials.gov number, NCT00194519.)";
  it("stands in the text whatever the case, the accents, the punctuation and the spaces", () => {
    expect(squash("Naïve  “Risk” — of H 2 RAs")).toBe("naiveriskofh2ras");
    expect(spanInText("daily acyclovir therapy did NOT reduce the risk of transmission of HIV‑1", text)).toBe(true);
  });
  it("does not stand in the text when a word is changed", () => {
    expect(spanInText("Daily acyclovir therapy did reduce the risk of transmission", text)).toBe(false);
  });
  it("may be given in parts, which must stand in that order", () => {
    expect(spanInText("Daily acyclovir therapy […] plasma HIV-1 RNA", text)).toBe(true);
    expect(spanInText("plasma HIV-1 RNA […] Daily acyclovir therapy", text)).toBe(false);
    expect(spanInText(" […] ", text)).toBe(false);
  });
});

describe("the dates of a record", () => {
  it("reads PubMed's dates", () => {
    expect(recordDate("2018 Mar 01")).toBe("2018-03-01");
    expect(recordDate("2011 Jul")).toBe("2011-07");
    expect(recordDate("2011 06 28")).toBe("2011-06-28");
    expect(recordDate("1997")).toBe("1997");
    expect(recordDate("2004 Jan-Feb")).toBe("");
    expect(recordDate("2010 Spring")).toBe("");
    expect(recordDate("")).toBe("");
  });
  it("reads Crossref's dates at the precision they have", () => {
    expect(dateParts({ "date-parts": [[2015, 1, 26]] })).toBe("2015-01-26");
    expect(dateParts({ "date-parts": [[2018, 3]] })).toBe("2018-03");
    expect(dateParts({ "date-parts": [[null]] })).toBe("");
    expect(dateParts(undefined)).toBe("");
  });
  const crossref = {
    title: ["Use of a drug and <i>risk</i>"], abstract: "<jats:p>Higher use is associated with risk.</jats:p>",
    "published-print": { "date-parts": [[2015, 3, 1]] }, issued: { "date-parts": [[2015, 3, 1]] }, created: { "date-parts": [[2015, 1, 26]] },
    "updated-by": [{ label: "Retraction", type: "retraction", DOI: "10.1000/notice", updated: { "date-parts": [[2025, 6, 30]] }, source: "publisher" }],
  };
  it("lists every date, the day of registration last and under its own name", () => {
    const dates = recordDates(crossref, { pubDate: "2015 Mar", articleDate: "" });
    expect(dates).toEqual([
      { from: "pubmed: issue", date: "2015-03" }, { from: "crossref: print", date: "2015-03-01" }, { from: "crossref: issued", date: "2015-03-01" },
      { from: "crossref: update notice", date: "2025-06-30" }, { from: REGISTERED, date: "2015-01-26" },
    ]);
    expect(recordDates(null, null)).toEqual([]);
  });
  it("renders a notice that updates the work as one line a verdict can quote", () => {
    expect(crossrefText(crossref)).toBe("Use of a drug and <i>risk</i>\nHigher use is associated with risk.\nupdate notice: Retraction (retraction), notice DOI 10.1000/notice, dated 2025-06-30, asserted by publisher");
    expect(crossrefText({})).toBe("");
  });
});

describe("a date in a text", () => {
  it("is found in the forms pages use", () => {
    for (const text of ["Published November 26, 2012", "published 26 November 2012.", "Epub 2012 Nov 26", "(11/26/2012)", "datePublished: 2012-11-26T00:00", "26th Nov 2012", "20121126"]) expect(dateInText("2012-11-26", text), text).toBe(true);
    for (const text of ["April 2005", "2005 Apr;31(4)", "04/2005", "2005-04"]) expect(dateInText("2005-04", text), text).toBe(true);
    expect(dateInText("2006", "In 2006, an FDA alert warned")).toBe(true);
    expect(dateInText("2013-09", "Sept. 2013")).toBe(true);
    expect(dateInText("2024-07-03", "Published Online: July 3, 2024")).toBe(true);
  });
  it("is not found as part of another number or another date", () => {
    expect(dateInText("2006", "PMID 20061234")).toBe(false);
    expect(dateInText("2012-11-26", "November 2, 2012 and 26 patients")).toBe(false);
    expect(dateInText("2012-11-26", "November 27, 2012")).toBe(false);
    expect(dateInText("2005-04", "April 2015")).toBe(false);
  });
  it("is not looked for in the day-first numeric form, which reads as another date in the United States", () => {
    expect(dateInText("2012-11-05", "05/11/2012")).toBe(false);
    expect(dateForms("2012-13-01")).toEqual([]);
    expect(dateForms("soon")).toEqual([]);
  });
});

describe("how a date on the page stands to the row's date", () => {
  it("agrees at the row's precision", () => {
    expect(dateAgreement("2012-11-26", row())).toBe("agrees");
    expect(dateAgreement("2012-11-30", row({ datePrecision: "MONTH" }))).toBe("agrees");
    expect(dateAgreement("2012-01-01", row({ datePrecision: "YEAR" }))).toBe("agrees");
  });
  it("is coarser when the page gives less than the row and contains it", () => {
    expect(dateAgreement("2012-11", row())).toBe("coarser");
    expect(dateAgreement("2012", row({ datePrecision: "MONTH" }))).toBe("coarser");
  });
  it("differs otherwise, by a day as by a year", () => {
    expect(dateAgreement("2012-11-19", row())).toBe("differs");
    expect(dateAgreement("2012-12", row())).toBe("differs");
    expect(dateAgreement("2011", row({ datePrecision: "YEAR" }))).toBe("differs");
  });
});

describe("where the code finds a verdict's date", () => {
  const records = [{ from: "pubmed: issue", date: "2015-03" }, { from: REGISTERED, date: "2015-01-26" }, { from: "crossref: online", date: "2015-01-26" }];
  it("prefers a date of publication to the day of registration", () => {
    expect(dateFoundIn("2015-01-26", records, [])).toBe("crossref: online");
    expect(dateFoundIn("2015-01-26", records.slice(0, 2), [])).toBe(REGISTERED);
    expect(dateFoundIn("2015-03", records, [])).toBe("pubmed: issue");
  });
  it("then looks in the texts, in the order given, and says so when it finds nothing", () => {
    const texts = [{ from: "text read", text: "no date here" }, { from: "tags of the row's page", text: "citation_date 2015/02/14" }, { from: "source", text: null }];
    expect(dateFoundIn("2015-02-14", records, texts)).toBe("tags of the row's page");
    expect(dateFoundIn("2015-02-15", records, texts)).toBe("");
  });
  it("does not take a record's month for a day", () => {
    expect(dateFoundIn("2015-03-01", [{ from: "pubmed: issue", date: "2015-03" }], [])).toBe("");
  });
});

describe("what a verdict must hold", () => {
  const text = "Conclusion: the syndrome appeared to be caused by tamsulosin. Published November 26, 2012.";
  const ok: Verdict = { row: 1, outcome: "supported", readFrom: "page", dateOnPage: "2012-11-26", date: "agrees", quote: "the syndrome appeared to be caused by tamsulosin" };
  it("passes a supported verdict whose span is in the text and whose date agrees", () => {
    expect(verdictProblems(ok, row(), text)).toEqual([]);
  });
  it("rejects a span that is not in the text, is too short, or was read from nothing", () => {
    expect(verdictProblems({ ...ok, quote: "the syndrome was certainly caused by tamsulosin" }, row(), text)).toEqual(["the quoted span is not in the text that was fetched"]);
    expect(verdictProblems({ ...ok, quote: "tamsulosin" }, row(), text)[0]).toMatch(/at least 20/);
    expect(verdictProblems(ok, row(), null)[0]).toMatch(/no fetched text/);
    expect(verdictProblems({ ...ok, readFrom: undefined }, row(), text)[0]).toMatch(/needs readFrom/);
  });
  it("rejects a stated agreement that the dates do not bear out", () => {
    expect(verdictProblems({ ...ok, dateOnPage: "2012-11-19" }, row(), text)[0]).toMatch(/date "agrees" but/);
    expect(verdictProblems({ ...ok, date: "coarser" }, row(), text)[0]).toMatch(/not a coarser date/);
    expect(verdictProblems({ ...ok, dateOnPage: "2012-11", date: "coarser" }, row(), text)).toEqual([]);
    expect(verdictProblems({ ...ok, dateOnPage: "26 Nov 2012" }, row(), text)[0]).toMatch(/is not YYYY/);
    expect(verdictProblems({ ...ok, date: "differs" }, row(), text).join(" ")).toMatch(/supported needs date/);
  });
  it("takes date_differs in its two forms only", () => {
    const base: Verdict = { row: 1, outcome: "date_differs", readFrom: "page" };
    expect(verdictProblems({ ...base, date: "differs", dateOnPage: "2012-11-19" }, row(), text)).toEqual([]);
    expect(verdictProblems({ ...base, date: "none" }, row(), text)).toEqual([]);
    expect(verdictProblems({ ...base, date: "differs" }, row(), text)[0]).toMatch(/date_differs needs/);
    expect(verdictProblems({ ...base, date: "differs", dateOnPage: "2012-11-26" }, row(), text)[0]).toMatch(/agrees with/);
    expect(verdictProblems({ ...base, date: "none", quote: "words that are not on the page at all" }, row(), text)[0]).toMatch(/not in the text/);
  });
  it("keeps fullText for a record that was read and is silent", () => {
    const base: Verdict = { row: 1, outcome: "event_not_on_page", readFrom: "pubmed", fullText: "unread" };
    expect(verdictProblems(base, row(), text)).toEqual([]);
    expect(verdictProblems({ ...base, readFrom: "page" }, row(), text)[0]).toMatch(/fullText/);
    expect(verdictProblems({ ...ok, fullText: "unread" }, row(), text)[0]).toMatch(/fullText/);
  });
  it("lets a dead verdict name the error page it read, and nothing else that read nothing", () => {
    expect(verdictProblems({ row: 1, outcome: "dead", readFrom: "page" }, row(), text)).toEqual([]);
    expect(verdictProblems({ row: 1, outcome: "refused_unread", readFrom: "page" }, row(), text)[0]).toMatch(/nothing was read/);
    expect(verdictProblems({ row: 1, outcome: "unreachable" }, row(), null)).toEqual([]);
    expect(verdictProblems({ row: 9, outcome: "dead" }, undefined, null)).toEqual(["row 9 is not in the list"]);
    expect(verdictProblems({ row: 1, outcome: "fine" as Verdict["outcome"] }, row(), null)[0]).toMatch(/is not one of/);
  });
});

describe("the committed check", () => {
  const rows = readCsv(`${DIR}/rows.csv`);
  const results = readCsv(`${DIR}/results.csv`);
  const verdicts: Verdict[] = fs.readFileSync(`${DIR}/verdicts.jsonl`, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
  const summary = JSON.parse(fs.readFileSync(`${DIR}/summary.json`, "utf8"));
  const count = (f: (r: Record<string, string>) => boolean) => results.filter(f).length;

  it("has one verdict for every row, and no verdict without a row", () => {
    expect(rows.length).toBe(summary.rows);
    expect(verdicts.map((v) => v.row).sort((a, b) => a - b)).toEqual(rows.map((r) => Number(r.row)));
    expect(summary.complete).toBe(true);
  });
  it("holds verdicts that are well formed against the rows' dates", () => {
    const problems: string[] = [];
    for (const v of verdicts) {
      const r = rows.find((x) => Number(x.row) === v.row)!;
      // The fetched text is not in the repository: the span is tested against itself, which leaves every other rule in force.
      for (const p of verdictProblems(v, { ...row(), ...r, row: v.row } as Row, v.quote ?? "")) problems.push(`row ${v.row}: ${p}`);
    }
    expect(problems).toEqual([]);
  });
  it("gives every supported row a span, a date that agrees, and a place where the code found that date", () => {
    const supported = results.filter((r) => r.outcome === "supported");
    expect(supported.length).toBe(summary.outcomes.supported);
    for (const r of supported) {
      expect(squash(r.quote).length, `row ${r.row}`).toBeGreaterThanOrEqual(20);
      expect(["agrees", "coarser"], `row ${r.row}`).toContain(r.dateAgreement);
      expect(r.dateFoundIn, `row ${r.row}`).not.toBe("");
    }
    expect(summary.supportedDateByReadingOnly).toEqual([]);
    expect(supported.filter((r) => r.dateFoundIn === REGISTERED).map((r) => Number(r.row))).toEqual(summary.supportedOnRegistrationDateOnly);
  });
  it("matches the verdicts, row for row", () => {
    for (const v of verdicts) {
      const r = results.find((x) => Number(x.row) === v.row)!;
      expect([r.outcome, r.readFrom, r.fullText, r.dateOnPage, r.dateAgreement, r.quote], `row ${v.row}`).toEqual([v.outcome, v.readFrom ?? "", v.fullText ?? "", v.dateOnPage ?? "", v.date ?? "", v.quote ?? ""]);
    }
  });
  it("is summed as the summary says", () => {
    for (const o of OUTCOMES) {
      expect(count((r) => r.outcome === o), o).toBe(summary.outcomes[o] ?? 0);
      expect(count((r) => r.outcome === o && r.counted === "t1"), `${o}, counted`).toBe(summary.outcomesOfCountedChanges[o] ?? 0);
    }
    expect(count((r) => r.outcome !== "supported")).toBe(summary.failedRows);
    expect(count((r) => r.outcome !== "supported" && r.counted === "t1")).toBe(summary.failedCountedChanges);
    expect(count((r) => r.counted === "t1")).toBe(summary.countedChanges);
    expect(count((r) => r.fullText === "unread")).toBe(summary.eventNotInTextRead.fullTextUnread);
    expect(count((r) => r.outcome === "event_not_on_page" && r.fullText !== "unread")).toBe(summary.eventNotInTextRead.wholeTextRead);
    const counted = new Set(results.filter((r) => r.counted === "t1").map((r) => r.claimId));
    const keep = new Set(results.filter((r) => r.counted === "t1" && r.outcome === "supported").map((r) => r.claimId));
    expect(counted.size).toBe(summary.claimsWithCountedChange);
    expect(keep.size).toBe(summary.claimsKeepingACheckedChange);
    expect(counted.size - keep.size).toBe(summary.claimsLosingEveryCheckedChange);
    expect(new Set(results.map((r) => r.claimId)).size).toBe(summary.claims);
    expect(new Set(results.map((r) => r.url)).size).toBe(summary.addresses);
  });
  it("loses from T1 and T2 exactly the claims that lose every checked change", () => {
    expect(summary.recount.t1Before - summary.recount.t1After).toBe(summary.claimsLosingEveryCheckedChange);
    expect(summary.recount.t2Before - summary.recount.t2After).toBeLessThanOrEqual(summary.claimsLosingEveryCheckedChange);
    expect(summary.recount.changesBefore - summary.recount.changesAfter).toBe(summary.failedCountedChanges);
    expect(summary.recount.otherChangesNoLongerCounted).toBe(0);
    expect(summary.recount.rowsNewlyCounted).toBe(0);
  });
  it("sent no project's name and asked Zenodo for nothing", () => {
    expect(summary.userAgent).toBe("link-check/1.0 (research link-rot audit; one request per host at a time)");
    expect(results.filter((r) => /zenodo\.org/.test(r.url))).toEqual([]);
  });
});
