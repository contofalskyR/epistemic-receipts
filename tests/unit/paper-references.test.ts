/**
 * The reference check (scripts/paper/references-lib.ts, run by references-check.ts): reading a BibTeX file,
 * reading a registry's record of a DOI, comparing the two, and looking for a title or a name on a page. The last
 * group reads the files as committed: every citation key of the manuscript and of the supplement has an entry in
 * docs/paper/references.bib, and the entries marked "[UNVERIFIED — Robert to check]" are exactly the rows of
 * references-check.csv that the check could not confirm.
 *
 * No test makes a request. The records and pages below are made up. To drop this file together with the check,
 * delete it with scripts/paper/references-lib.ts and scripts/paper/references-check.ts.
 */
import * as fs from "fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UA, follow } from "../../scripts/paper/fetch-lib";
import { blocks, checkManuscript, readFigures } from "../../scripts/paper/manuscript-lib";
import {
  UNVERIFIED, bibNames, charsetOf, compareWithRecord, crossrefRecord, dataciteRecord, decodeRefs, firstAuthorOnly,
  namesMissing, normText, pageCarries, pageTitles, parseBib, plain, sameTitle, toBib, type BibEntry, type RegistryRecord,
} from "../../scripts/paper/references-lib";

const BIB = `% a comment with an @ sign in it (name@host)
@article{smith2020,
  title = {A {Nested} title: with a subtitle},
  author = {Smith, Jane and {The Example Consortium} and von Müller, Karl},
  year = 2020,
  journal = "Journal of Examples",
  doi = {10.1234/abc.5}
}

@misc{page_only,
  title = {An agency's page},
  url = {https://example.org/a?b=1@2},
  urldate = {2026-12-24},
  note = {${UNVERIFIED} The address answered 403 to the check.}
}
`;

const record = (over: Partial<RegistryRecord> = {}): RegistryRecord => ({
  registry: "crossref", doi: "10.1234/ABC.5", title: "A nested title: with a subtitle",
  authors: [{ family: "Smith", given: "Jane" }, { family: "The Example Consortium", given: "" }, { family: "von Müller", given: "Karl" }],
  years: [2020, 2019], container: "Journal of Examples", publisher: "Example Press", type: "journal-article", volume: "4", issue: "2", pages: "10-19", ...over,
});
const entry = (fields: Record<string, string>): BibEntry => ({ key: "k", type: "article", fields });
const smith = () => parseBib(BIB)[0];

describe("parseBib", () => {
  it("reads the entries that open a line, with braced, quoted and bare values", () => {
    const [a, b] = parseBib(BIB);
    expect(parseBib(BIB)).toHaveLength(2);
    expect(a).toMatchObject({ key: "smith2020", type: "article" });
    expect(a.fields).toMatchObject({ title: "A {Nested} title: with a subtitle", year: "2020", journal: "Journal of Examples", doi: "10.1234/abc.5" });
    expect(b.fields.url).toBe("https://example.org/a?b=1@2");
    expect(b.fields.note.startsWith(UNVERIFIED)).toBe(true);
  });
  it("does not take an @ inside a comment or a value for an entry", () => {
    expect(parseBib(BIB).map((e) => e.key)).toEqual(["smith2020", "page_only"]);
  });
  it("puts field names in lower case and folds line breaks in a value", () => {
    expect(parseBib("@Misc{k,\n  Title = {Two\n    lines}\n}\n")[0].fields).toEqual({ title: "Two lines" });
  });
});

describe("plain, bibNames, decodeRefs, normText", () => {
  it("takes protecting braces and the common escapes out of a value", () => {
    expect(plain("{OFAC} \\& the {S}anctions  list")).toBe("OFAC & the Sanctions list");
  });
  it("reads a person either way round and an organisation in braces as one name", () => {
    expect(bibNames(smith().fields.author)).toEqual([
      { family: "Smith", given: "Jane" }, { family: "The Example Consortium", given: "" }, { family: "von Müller", given: "Karl" },
    ]);
    expect(bibNames("Jane Q. Smith")).toEqual([{ family: "Smith", given: "Jane Q." }]);
  });
  it("takes the last word for the family name of 'Given Family', so a name with a particle is written 'Family, Given'", () => {
    expect(bibNames("Karl von Müller")).toEqual([{ family: "Müller", given: "Karl von" }]);
    expect(compareWithRecord(entry({ ...smith().fields, author: "Smith, Jane and {The Example Consortium} and Karl von Müller" }), record())).toEqual(['authors: number 3 is "Müller" in the entry and "von Müller" in the record']);
  });
  it("does not split an organisation at an 'and' inside its braces", () => {
    expect(bibNames("{Library and Archives of Somewhere} and Doe, John")).toEqual([{ family: "Library and Archives of Somewhere", given: "" }, { family: "Doe", given: "John" }]);
  });
  it("turns character references into characters", () => {
    expect(decodeRefs("A &amp; B &#233; &#xE9; &rang; &unknown;")).toBe("A & B é é ⟩ &unknown;");
  });
  it("compares without case, accents, mark-up or punctuation, in any script", () => {
    expect(normText("Parlament <i>České</i> republiky — Poslanecká sněmovna")).toBe("parlament ceske republiky poslanecka snemovna");
    expect(normText("R&D")).toBe("r and d");
    expect(normText("国立公文書館")).toBe("国立公文書館");
  });
});

describe("sameTitle", () => {
  it("takes two spellings of one title for the same", () => {
    expect(sameTitle("ChEBI in 2016: Improved services", "CHEBI IN 2016 – IMPROVED SERVICES")).toBe(true);
  });
  it("takes a title for the same as itself with a subtitle after it, if it has four words or more", () => {
    expect(sameTitle("The sustainable source of metadata", "The sustainable source of metadata: a second look")).toBe(true);
    expect(sameTitle("Crossref", "Crossref: the sustainable source of community-owned scholarly metadata")).toBe(false);
  });
  it("does not take different or empty titles for the same", () => {
    expect(sameTitle("A dataset of claims", "A dataset of sources")).toBe(false);
    expect(sameTitle("", "")).toBe(false);
  });
});

describe("compareWithRecord", () => {
  it("finds nothing when title, every family name in order, year and DOI agree", () => {
    expect(compareWithRecord(smith(), record())).toEqual([]);
  });
  it("takes any of the record's years", () => {
    expect(compareWithRecord(entry({ ...smith().fields, year: "2019" }), record())).toEqual([]);
    expect(compareWithRecord(entry({ ...smith().fields, year: "2021" }), record()).join()).toMatch(/^year:/);
  });
  it("reports another title, another DOI, a missing author and authors out of order", () => {
    expect(compareWithRecord(entry({ ...smith().fields, title: "Another title altogether" }), record())[0]).toMatch(/^title:/);
    expect(compareWithRecord(entry({ ...smith().fields, doi: "10.1234/abc.6" }), record())[0]).toMatch(/^doi:/);
    expect(compareWithRecord(entry({ ...smith().fields, author: "Smith, Jane" }), record())[0]).toBe("authors: the entry has 1, the record 3");
    expect(compareWithRecord(entry({ ...smith().fields, author: "{The Example Consortium} and Smith, Jane and von Müller, Karl" }), record())[0]).toMatch(/^authors: number 1/);
  });
  it("refuses 'and others' and a record without authors", () => {
    expect(compareWithRecord(entry({ ...smith().fields, author: "Smith, Jane and others" }), record())[0]).toMatch(/and others/);
    expect(compareWithRecord(smith(), record({ authors: [] }))[0]).toBe("authors: the record names none");
  });
  it("compares the first author where the record names one creator and 'et al.', and wants to know where the list was read", () => {
    const r = record({ authors: [{ family: "Jane Smith et al.", given: "" }] });
    expect(firstAuthorOnly(r)).toBe(true);
    expect(firstAuthorOnly(record())).toBe(false);
    expect(compareWithRecord(smith(), r)).toEqual(["authors: the record names only the first; the entry must say in authorsfrom where the list was read"]);
    expect(compareWithRecord(entry({ ...smith().fields, authorsfrom: "https://example.org/team" }), r)).toEqual([]);
    expect(compareWithRecord(entry({ ...smith().fields, author: "Doe, John", authorsfrom: "https://example.org/team" }), r)[0]).toMatch(/first author is "Doe"/);
  });
});

describe("crossrefRecord, dataciteRecord, toBib", () => {
  const message = {
    DOI: "10.1234/abc.5", title: ["A <i>nested</i> title"], subtitle: ["with a subtitle"], "container-title": ["Journal of Examples"], publisher: "Example Press", type: "journal-article",
    author: [{ family: "Smith", given: "Jane" }, { name: "The Example Consortium" }], issued: { "date-parts": [[2020, 3, 1]] }, created: { "date-parts": [[2019, 12, 30]] }, volume: "4", issue: "2", page: "10-19",
  };
  it("reads a Crossref work: title with subtitle, authors, every year it gives, volume and pages", () => {
    expect(crossrefRecord(message)).toEqual({
      registry: "crossref", doi: "10.1234/abc.5", title: "A nested title: with a subtitle", authors: [{ family: "Smith", given: "Jane" }, { family: "The Example Consortium", given: "" }],
      years: [2020, 2019], container: "Journal of Examples", publisher: "Example Press", type: "journal-article", volume: "4", issue: "2", pages: "10-19",
    });
  });
  it("reads a DataCite DOI: creators by family name, by 'Family, Given' or as one name", () => {
    const r = dataciteRecord({
      doi: "10.5555/x", titles: [{ title: "A  dataset" }], publicationYear: 2026, dates: [{ date: "2025-11-02", dateType: "Created" }], publisher: { name: "An Institute" }, types: { resourceTypeGeneral: "Dataset" },
      creators: [{ name: "Doe, John", familyName: "Doe", givenName: "John" }, { name: "Roe, Mary" }, { name: "A Group" }],
    });
    expect(r).toMatchObject({ registry: "datacite", doi: "10.5555/x", title: "A dataset", years: [2026, 2025], publisher: "An Institute", type: "Dataset" });
    expect(r.authors).toEqual([{ family: "Doe", given: "John" }, { family: "Roe", given: "Mary" }, { family: "A Group", given: "" }]);
  });
  it("writes a record as a BibTeX entry that the comparison then accepts", () => {
    const bib = toBib("smith2020", crossrefRecord(message));
    expect(bib).toContain("@article{smith2020,");
    expect(bib).toContain("pages = {10--19}");
    expect(bib).toContain("author = {Smith, Jane and {The Example Consortium}}");
    expect(compareWithRecord(parseBib(`${bib}\n`)[0], crossrefRecord(message))).toEqual([]);
  });
});

describe("pageTitles, pageCarries, namesMissing, charsetOf", () => {
  const html = `<html><head><title> Data &rang; Voteview </title><meta property="og:site_name" content="Voteview: Congressional Roll-Call Votes Database"></head><body>Please cite: Lewis, Jeffrey B. and Poole, Keith.</body></html>`;
  it("reads the titles a page gives itself", () => {
    expect(pageTitles(html)).toEqual(["Data ⟩ Voteview", "Voteview: Congressional Roll-Call Votes Database"]);
  });
  it("says where a page carries a phrase: in a title, in its text, in its source, or nowhere", () => {
    const titles = pageTitles(html);
    expect(pageCarries("Congressional Roll-Call Votes Database", titles, "")).toBe("title");
    expect(pageCarries("please cite", titles, "Please cite: Lewis")).toBe("text");
    expect(pageCarries("RePORTER", titles, "", "<script>document.title = 'RePORTER'</script>")).toBe("source");
    expect(pageCarries("Senate", titles, "the text", "the source")).toBe("");
    expect(pageCarries("vote", titles, "roll-call votes")).toBe("");
  });
  it("lists the names of an entry that the page does not carry", () => {
    expect(namesMissing("Lewis, Jeffrey B. and Poole, Keith and Rosenthal, Howard", [], "Lewis, Jeffrey B. and Poole, Keith")).toEqual(["Rosenthal"]);
    expect(namesMissing("{Library of Congress}", ["Congress.gov API | Library of Congress"], "")).toEqual([]);
  });
  it("reads the declared character set from the header, then from the page, and falls back to UTF-8", () => {
    expect(charsetOf("text/html; charset=windows-1250", "")).toBe("windows-1250");
    expect(charsetOf("text/html", `<meta http-equiv="Content-Type" content="text/html; charset=ISO-8859-2">`)).toBe("iso-8859-2");
    expect(charsetOf("text/html", "<html>")).toBe("utf-8");
  });
});

describe("requests of the paper's scripts", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("send a client name that says what the client is and names no person and no project", () => {
    expect(UA).toMatch(/^link-check\/\d/);
    expect(UA).not.toMatch(/@|mailto|epistemic|receipts|contofalsky|robert/i);
  });
  it("never go to Zenodo: the request is refused before anything is sent", async () => {
    const sent = vi.fn(() => Promise.reject(new Error("a request was sent")));
    vi.stubGlobal("fetch", sent);
    await expect(follow("https://zenodo.org/records/1")).rejects.toThrow(/Zenodo/);
    await expect(follow("https://sandbox.zenodo.org/api/records")).rejects.toThrow(/Zenodo/);
    expect(sent).not.toHaveBeenCalled();
  });
  it("the reference check refuses a DOI of Zenodo and reads the dataset's own record from the committed copy", () => {
    const code = fs.readFileSync("scripts/paper/references-check.ts", "utf8");
    expect(code).toMatch(/if \(\/zenodo\/i\.test\(e\.fields\.doi\)\) return \{[^\n]*verified: "no"/);
    expect(code).toContain(`const ZENODO_COPY = "docs/paper/zenodo/record-23049992-2026-10-24.json";`);
    expect(code).not.toMatch(/mailto|@gmail|@rutgers/i);
  });
});

describe("the reference list as committed", () => {
  const bibFile = "docs/paper/references.bib", csvFile = "docs/paper/references-check.csv";
  const texts = ["docs/paper/manuscript.md", "docs/paper/supplement.md"];
  const here = [bibFile, csvFile, ...texts, "docs/paper/figures-for-paper.md"].every((f) => fs.existsSync(f));
  const entries = here ? parseBib(fs.readFileSync(bibFile, "utf8")) : [];
  const marked = entries.filter((e) => (e.fields.note ?? "").startsWith(UNVERIFIED)).map((e) => e.key).sort();
  const rows = here ? fs.readFileSync(csvFile, "utf8").trim().split("\n").slice(1).map((l) => ({ key: l.split(",")[0], verified: l.trim().endsWith(",yes") })) : [];
  const figures = here ? readFigures(fs.readFileSync("docs/paper/figures-for-paper.md", "utf8")) : new Map<string, string>();
  const cited = (file: string) => checkManuscript(fs.readFileSync(file, "utf8"), figures).citationKeys;

  it.runIf(here)("has one entry per key, each with a title and a year", () => {
    expect(new Set(entries.map((e) => e.key)).size).toBe(entries.length);
    expect(entries.filter((e) => !e.fields.title || !/^\d{4}$/.test(e.fields.year ?? "")).map((e) => e.key)).toEqual([]);
  });
  it.runIf(here)("has an entry for every citation key of the manuscript and of the supplement", () => {
    const keys = new Set(entries.map((e) => e.key));
    for (const file of texts) expect(cited(file).filter((k) => !keys.has(k)), file).toEqual([]);
  });
  it.runIf(here)("was checked entry by entry: the check's table has one row per entry", () => {
    expect(rows.map((r) => r.key).sort()).toEqual(entries.map((e) => e.key).sort());
  });
  it.runIf(here)("marks an entry as unverified exactly where the check could not confirm it", () => {
    expect(marked).toEqual(rows.filter((r) => !r.verified).map((r) => r.key).sort());
    expect(marked.length).toBeGreaterThan(0); // nine sites refused or did not answer on 2026-12-24; drop this line when all are confirmed
  });
  it.runIf(here)("names the unverified entries in the manuscript, under References", () => {
    const md = fs.readFileSync(texts[0], "utf8");
    const named = md.match(/\[UNVERIFIED — Robert to check: ([^\]]*)\]/)?.[1].split(",").map((s) => s.trim()).sort() ?? [];
    expect(named).toEqual(marked);
  });
  it.runIf(here)("gives a DOI entry its authors and an address entry the day it was read", () => {
    const noAuthor = entries.filter((e) => e.fields.doi && !e.fields.author).map((e) => e.key);
    const noDay = entries.filter((e) => !e.fields.doi && !/^\d{4}-\d{2}-\d{2}$/.test(e.fields.urldate ?? "")).map((e) => e.key);
    expect({ noAuthor, noDay }).toEqual({ noAuthor: [], noDay: [] });
  });
  it.runIf(here)("ends no author list in 'and others'", () => {
    expect(entries.filter((e) => /\band others\s*$/.test(e.fields.author ?? "")).map((e) => e.key)).toEqual([]);
  });
  it.runIf(here)("has no entry of the kind @misc: every entry says what kind of work it is", () => {
    expect(entries.filter((e) => !["article", "inproceedings", "unpublished", "dataset", "report", "online"].includes(e.type)).map((e) => `${e.key} @${e.type}`)).toEqual([]);
  });
  it.runIf(here && fs.existsSync("CITATION.cff"))("CITATION.cff cites the dataset as the reference list does, and the author as the manuscript does", () => {
    // The file was validated once against the schema of the Citation File Format 1.2.0 (decisions.md). Here: the
    // facts it shares with the reference `er_zenodo` and with the manuscript, so that the three change together.
    const cff = fs.readFileSync("CITATION.cff", "utf8");
    const preferred = cff.slice(cff.indexOf("\npreferred-citation:"));
    const value = (text: string, key: string) => text.match(new RegExp(`^\\s*${key}: "?([^"\\n]*)"?$`, "m"))?.[1];
    const er = entries.find((e) => e.key === "er_zenodo")!;
    expect(cff).toMatch(/^cff-version: 1\.2\.0$/m);
    expect(value(preferred, "type")).toBe("data");
    expect(value(preferred, "title")).toBe(plain(er.fields.title));
    expect(value(preferred, "doi")).toBe(er.fields.doi);
    expect(value(preferred, "url")).toBe(`https://doi.org/${er.fields.doi}`);
    expect(value(preferred, "version")).toBe(er.fields.version);
    expect(value(preferred, "year")).toBe(er.fields.year);
    expect(value(preferred, "name")).toBe(er.fields.publisher);
    const orcid = fs.readFileSync(texts[0], "utf8").match(/ORCID (\d{4}-\d{4}-\d{4}-\d{3}[\dX])/)?.[1];
    expect(orcid).toBeTruthy();
    expect(cff.match(/orcid: "https:\/\/orcid\.org\/([^"]+)"/g)?.every((l) => l.includes(orcid!))).toBe(true);
    expect(value(cff.slice(0, cff.indexOf("\npreferred-citation:")), "license")).toBe("MIT");
    expect(value(preferred, "license")).toBe("CC-BY-4.0");
  });
});

describe("the supplement as committed", () => {
  const supplement = "docs/paper/supplement.md", figs = "docs/paper/figures-for-paper.md";
  const here = fs.existsSync(supplement) && fs.existsSync(figs);
  it.runIf(here)("passes the checker against the figures table", () => {
    const r = checkManuscript(fs.readFileSync(supplement, "utf8"), readFigures(fs.readFileSync(figs, "utf8")));
    expect(r.errors).toEqual([]);
    expect(r.blocks.stub).toBe(0);
  });
  it.runIf(here)("carries the table of importers exactly as the figures file has it", () => {
    const table = (md: string, after: string) => {
      const from = md.indexOf(after);
      if (from < 0) return [];
      return blocks(md.slice(from)).find((b) => b.kind === "table")?.text.split("\n") ?? [];
    };
    const inFigures = table(fs.readFileSync(figs, "utf8"), "### R1. The importers of the release (IMP)");
    const inSupplement = table(fs.readFileSync(supplement, "utf8"), "<!-- BEGIN GENERATED: importers");
    expect(inFigures.length).toBeGreaterThan(170);
    expect(inSupplement).toEqual(inFigures);
  });
});
