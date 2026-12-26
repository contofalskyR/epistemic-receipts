/**
 * The release documents are templates filled from the exported files, and the citation
 * line is filled from the DOI Zenodo reserves. These tests pin both: a figure can only
 * reach a shipped document from a count of the files, and a wrong or missing DOI stops
 * the upload script before it changes anything. No database, no network.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { placeholders, profileExport, renderTemplate, stable, type Profile } from "../../scripts/paper/export-profile";
import { createHash } from "crypto";
import { TEMPLATES, citationLine, documentOf, fillCitation, lineDiff, recordDescription, renderedDocuments, reservedDoi, withCitation } from "../../scripts/paper/zenodo-citation";

const duckdb = await import("@duckdb/node-api").catch(() => null);

const profile: Profile = {
  tables: {
    claims: {
      rows: 1234567,
      nulls: { epistemicAxis: 23, reviewedBy: 1234000 },
      true: { humanReviewed: 833 },
      values: { epistemicAxis: { RECORDED: 1000000, SETTLED: 234544 }, reviewedBy: { nobel_v1_auto: 524, robert: 43 } },
    },
  },
  figures: { "claims.withoutHistory": 17, "relations.types": 18 },
  metadataKeys: [{ key: "dataset", claims: 1200000, pipelines: 150 }, { key: "doi", claims: 300, pipelines: 2 }],
};

describe("renderTemplate", () => {
  it("fills every placeholder form from the profile, with thousands separators", () => {
    const text = [
      "{{rows.claims}} rows", "{{nulls.claims.epistemicAxis}} null", "{{nonnull.claims.reviewedBy}} reviewed",
      "{{true.claims.humanReviewed}} true", "{{count.claims.reviewedBy.robert}} by robert",
      "{{values.claims.epistemicAxis}}", "{{figure.claims.withoutHistory}} without history", "{{ figure.relations.types }} types",
      "{{metadataKeys}}",
    ].join(" | ");
    expect(renderTemplate(text, profile, "t")).toBe(
      "1,234,567 rows | 23 null | 567 reviewed | 833 true | 43 by robert | RECORDED, SETTLED | 17 without history | 18 types | " +
        "`dataset` 1,200,000 / 150 · `doi` 300 / 2",
    );
  });

  it("stops, naming them, when a placeholder has no value in the export", () => {
    expect(() => renderTemplate("{{rows.claims}} {{rows.nope}} {{count.claims.reviewedBy.nobody}} {{figure.missing}}", profile, "README_DATA.md"))
      .toThrow("README_DATA.md: no value in the export for {{rows.nope}}, {{count.claims.reviewedBy.nobody}}, {{figure.missing}}");
    // a zero is a value; an absent count is not
    expect(() => renderTemplate("{{true.claims.autoApproved}}", profile, "t")).toThrow(/no value/);
    expect(renderTemplate("{{figure.zero}}", { ...profile, figures: { zero: 0 } }, "t")).toBe("0");
  });

  it("a sample export may write a stand-in for a value its rows do not hold", () => {
    const text = renderTemplate("{{rows.claims}} / {{count.claims.reviewedBy.nobody}}", profile, "t", "(not in this sample)");
    expect(text).toBe("1,234,567 / (not in this sample)");
    expect(placeholders(text)).toEqual([]);
  });

  it("removes the template note and leaves other comments and braces alone", () => {
    const text = "A\n\n<!-- template-note: holds {{rows.nope}} style\n     placeholders -->\n\nB <!-- keep --> `{\"a\": {\"b\": 1}}` {{rows.claims}}\n";
    expect(renderTemplate(text, profile, "t")).toBe("A\n\nB <!-- keep --> `{\"a\": {\"b\": 1}}` 1,234,567\n");
  });

  it("reports the placeholders a document still carries", () => {
    expect(placeholders("x {{rows.claims}} y {{ nulls.claims.url }} {{rows.claims}}")).toEqual(["rows.claims", "nulls.claims.url"]);
    expect(placeholders(renderTemplate("{{rows.claims}}", profile, "t"))).toEqual([]);
  });

  it("the two shipped templates use only placeholder forms the renderer knows", () => {
    const known = /^(rows\.\w+|(nulls|nonnull|true|values)\.\w+\.\w+|count\.\w+\.\w+\..+|figure\.[\w.]+|metadataKeys)$/;
    for (const file of ["docs/paper/data-dictionary.md", "docs/paper/README_DATA.md"]) {
      const used = placeholders(fs.readFileSync(file, "utf8"));
      expect(used.length, file).toBeGreaterThan(0);
      expect(used.filter((p) => !known.test(p)), file).toEqual([]);
    }
  });

  it("the two shipped templates describe the release as it is now built", () => {
    const readme = fs.readFileSync("docs/paper/README_DATA.md", "utf8");
    const dictionary = fs.readFileSync("docs/paper/data-dictionary.md", "utf8");
    for (const text of [readme, dictionary]) {
      // the source of a T1 change is "a dated source of its own"; the word "independent" is never used for it
      expect(text.match(/\bindependen\w*/gi) ?? []).toEqual([]);
      expect(text).toContain("dated source of its own");
    }
    // every derived column of the two checks and the form of the text has its row in the dictionary
    for (const column of ["unverifiedEnrichment", "sourceCheck", "listCheck", "listCheckOtherPage", "listCheckParticulars", "textForm"]) {
      expect(dictionary, column).toMatch(new RegExp(`^\\| \`${column}\` \\|`, "m"));
    }
    // the README names the withdrawn importer and where its results are
    expect(readme).toContain("nuclear_tests_v1");
    expect(readme).toMatch(/`ground` =\s+`verification`/);
    // and types no count: every digit run of four or more outside a URL, a DOI or an example id comes from a placeholder
    const prose = readme.replace(/https?:\/\/\S+/g, "").replace(/`[^`]*`/g, "").replace(/```[\s\S]*?```/g, "");
    expect(prose.match(/\b\d{1,3}(,\d{3})+\b/g) ?? []).toEqual([]);
  });

  it("the README prints no load statement in R, and the description of the record names none (owner, 2026-12-25: no statement that was not run)", () => {
    const readme = fs.readFileSync("docs/paper/README_DATA.md", "utf8");
    expect(readme).not.toMatch(/```r\b|\(arrow\)|library\(/);
    expect(readme).toMatch(/\*\*DuckDB\*\*[\s\S]*\*\*Python \(pandas \/ pyarrow\)\*\*/);
    expect(fs.readFileSync("docs/paper/zenodo/description.html", "utf8")).not.toMatch(/\bR\b/);
  });

  it("the description of the record gives counts for the claims that are linked and labelled, and never says each", () => {
    const template = fs.readFileSync("docs/paper/zenodo/description.html", "utf8");
    // the release has claims without a source and claims without a label, so the description counts them
    for (const placeholder of ["{{claims}}", "{{linked}}", "{{linkedShare}}", "{{unlabelled}}", "{{t2}}", "{{t1}}"]) expect(template, placeholder).toContain(placeholder);
    expect(template).not.toMatch(/\beach (claim )?(is )?linked\b|\bevery claim (is|has)\b/i);
    const text = recordDescription(template, { total: 1_690_270, t1: 15_723, t2: 34_434, linked: 1_643_751, unlabelled: 17 });
    expect(text).not.toMatch(/\{\{|\n/);
    expect(text).toContain("a corpus of 1,690,270 claims");
    expect(text).toContain("1,643,751 of the claims (97.25 %) are linked to a source document, and all but 17 carry an epistemic status label");
    expect(text).toContain("the 34,434 claims with a documented status change; for 15,723 of them the history row of a change names a dated source of its own");
    // the wording of T1 holds here as in the paper
    expect(text).not.toMatch(/\bindependen\w*/i);
    // a placeholder that is not known, or counts that cannot be those of one release, stop the function
    expect(() => recordDescription("{{claims}} and {{sources}}", { total: 10, t1: 1, t2: 2, linked: 9, unlabelled: 0 })).toThrow(/placeholder that is not known, \{\{sources\}\}/);
    expect(() => recordDescription("{{claims}}", { total: 10, t1: 3, t2: 2, linked: 9, unlabelled: 0 })).toThrow(/do not fit/);
    expect(() => recordDescription("{{claims}}", { total: 10, t1: 1, t2: 2, linked: 11, unlabelled: 0 })).toThrow(/do not fit/);
    expect(() => recordDescription("{{claims}}", { total: 10, t1: 1, t2: 2, linked: 9.5, unlabelled: 0 })).toThrow(/not a count/);
  });
});

describe("the documents of an export, rendered again from their templates", () => {
  const cite = "Contofalsky, R. *Epistemic Receipts* (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>";
  /** A repository with the two templates and an export whose documents were rendered from them, plus what `readme` says. */
  function fixture(readme: string, dictionary = "rows 1,234,567\n") {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "er-templates-"));
    const dir = path.join(root, "export");
    fs.mkdirSync(path.join(root, "docs/paper"), { recursive: true });
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(root, "docs/paper/data-dictionary.md"), "rows {{rows.claims}}\n");
    fs.writeFileSync(path.join(root, "docs/paper/README_DATA.md"), `# Data\n\n{{rows.claims}} claims\n\n${cite}\n`);
    fs.writeFileSync(path.join(dir, "DATA_DICTIONARY.md"), dictionary);
    fs.writeFileSync(path.join(dir, "README_DATA.md"), readme);
    fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify({
      files: [{ path: "claims.parquet", bytes: 5, sha256: "aa" }, { path: "DATA_DICTIONARY.md", bytes: 1, sha256: "stale" }, { path: "README_DATA.md", bytes: 1, sha256: "stale" }],
      profile,
    }));
    return { root, dir };
  }
  const sha = (t: string) => createHash("sha256").update(t).digest("hex");

  it("names the same templates and files as the export script", () => {
    expect(fs.readFileSync("scripts/paper/export.ts", "utf8")).toContain(JSON.stringify(TEMPLATES).replace(/","/g, '", "').replace(/\],\[/g, "], ["));
    for (const [template] of TEMPLATES) expect(fs.existsSync(template), template).toBe(true);
  });

  it("lineDiff gives the lines that go and the lines that come, in order", () => {
    expect(lineDiff("a\nb\nc\n", "a\nb\nc\n")).toEqual({ removed: [], added: [] });
    expect(lineDiff("a\nb\nc\nd", "a\nc\nx\nd")).toEqual({ removed: ["b"], added: ["x"] });
    expect(lineDiff("a\nb", "")).toEqual({ removed: ["a", "b"], added: [""] });
    expect(lineDiff("same\nold 1\nold 2\nsame", "same\nsame")).toEqual({ removed: ["old 1", "old 2"], added: [] });
  });

  it("says that nothing changes when the export holds what the templates render", () => {
    const { root, dir } = fixture(`# Data\n\n1,234,567 claims\n\n${cite}\n`);
    try {
      expect(renderedDocuments(dir, root).map((r) => [r.name, r.template, r.changes, r.removed, r.added])).toEqual([
        ["DATA_DICTIONARY.md", "docs/paper/data-dictionary.md", false, [], []],
        ["README_DATA.md", "docs/paper/README_DATA.md", false, [], []],
      ]);
      // a citation line that was filled before is not a change: the step fills it again
      fs.writeFileSync(path.join(dir, "README_DATA.md"), withCitation(`# Data\n\n1,234,567 claims\n\n${cite}\n`, "2.0.0", "10.5281/zenodo.24000001"));
      expect(renderedDocuments(dir, root).map((r) => r.changes)).toEqual([false, false]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("shows the lines a template no longer has, and the step writes the rendering with the citation and keeps the manifest true", () => {
    const { root, dir } = fixture(`# Data\n\n1,234,567 claims\n\n**R (arrow)**\n\n${cite}\n`, "rows 1,234,567\n");
    try {
      const rendered = renderedDocuments(dir, root);
      expect(rendered[0].changes).toBe(false);
      expect(rendered[1]).toMatchObject({ name: "README_DATA.md", changes: true, removed: ["**R (arrow)**", ""], added: [], text: `# Data\n\n1,234,567 claims\n\n${cite}\n` });
      expect(rendered[1].bytesNow).toBe(Buffer.byteLength(fs.readFileSync(path.join(dir, "README_DATA.md"))));
      // nothing is written without the commit the templates were read at
      const before = fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8");
      expect(() => fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "10.5281/zenodo.23049991", "u", [], rendered)).toThrow(/commit/);
      expect(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8")).toBe(before);
      expect(fs.readFileSync(path.join(dir, "README_DATA.md"), "utf8")).toContain("**R (arrow)**");

      fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "10.5281/zenodo.23049991", "u", [], rendered, "0123abc");
      const readme = fs.readFileSync(path.join(dir, "README_DATA.md"), "utf8");
      expect(readme).toBe("# Data\n\n1,234,567 claims\n\nContofalsky, R. *Epistemic Receipts* (version 2.0.0). Zenodo. https://doi.org/10.5281/zenodo.24000001\n");
      const m = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
      expect(m.files).toEqual([
        { path: "claims.parquet", bytes: 5, sha256: "aa" },
        { path: "DATA_DICTIONARY.md", bytes: 15, sha256: sha("rows 1,234,567\n") },
        { path: "README_DATA.md", bytes: Buffer.byteLength(readme), sha256: sha(readme) },
      ]);
      expect(m.zenodo.renderedDocuments).toEqual({ commit: "0123abc", documents: [{ name: "DATA_DICTIONARY.md", template: "docs/paper/data-dictionary.md" }, { name: "README_DATA.md", template: "docs/paper/README_DATA.md" }] });
      expect(m.profile).toEqual(profile);
      // run again on the same draft: nothing changes
      expect(renderedDocuments(dir, root).map((r) => r.changes)).toEqual([false, false]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("stops, naming the placeholder, when a template asks for a count the export did not record", () => {
    const { root, dir } = fixture("x\n");
    try {
      fs.writeFileSync(path.join(root, "docs/paper/data-dictionary.md"), "{{rows.nope}}\n");
      expect(() => renderedDocuments(dir, root)).toThrow("docs/paper/data-dictionary.md: no value in the export for {{rows.nope}}");
      fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify({ files: [] }));
      expect(() => renderedDocuments(dir, root)).toThrow(/no profile/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("stable", () => {
  it("is independent of key order and sensitive to values", () => {
    expect(stable({ a: 1, b: { c: [1, 2], d: null } })).toBe(stable({ b: { d: null, c: [1, 2] }, a: 1 }));
    expect(stable({ a: 1 })).not.toBe(stable({ a: 2 }));
    expect(stable([1, 2])).not.toBe(stable([2, 1]));
  });
});

describe("citation line", () => {
  const readme = "## Citation\n\nContofalsky, R. *Epistemic Receipts* (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>\n— all versions: https://doi.org/10.5281/zenodo.23049991\n";

  it("fills the version and the version DOI, and leaves the concept DOI alone", () => {
    const filled = withCitation(readme, "2.0.0", "10.5281/zenodo.24000001");
    expect(citationLine(filled)).toBe("(version 2.0.0). Zenodo. https://doi.org/10.5281/zenodo.24000001");
    expect(filled).toContain("— all versions: https://doi.org/10.5281/zenodo.23049991");
    expect(filled).not.toContain("<VERSION");
  });

  it("refills a line that was filled before (a second draft)", () => {
    const again = withCitation(withCitation(readme, "2.0.0", "10.5281/zenodo.24000001"), "2.0.1", "10.5281/zenodo.24000002");
    expect(citationLine(again)).toBe("(version 2.0.1). Zenodo. https://doi.org/10.5281/zenodo.24000002");
  });

  it("refuses a README without exactly one citation line, a bad version or a DOI that is not Zenodo's", () => {
    expect(() => withCitation("no citation here", "2.0.0", "10.5281/zenodo.24000001")).toThrow(/found 0/);
    expect(() => withCitation(readme + readme, "2.0.0", "10.5281/zenodo.24000001")).toThrow(/found 2/);
    expect(() => withCitation(readme, "v2", "10.5281/zenodo.24000001")).toThrow(/version/);
    expect(() => withCitation(readme, "2.0.0", "10.1234/abc")).toThrow(/not a Zenodo DOI/);
    expect(() => withCitation(readme, "2.0.0", "")).toThrow(/not a Zenodo DOI/);
  });
});

describe("fillCitation", () => {
  it("rewrites the README and keeps its size and checksum in MANIFEST.json true", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-citation-"));
    try {
      const readme = "# Data\n\nContofalsky, R. *Epistemic Receipts* (version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>\n";
      fs.writeFileSync(path.join(dir, "README_DATA.md"), readme);
      const before = { files: [{ path: "claims.parquet", bytes: 5, sha256: "aa" }, { path: "README_DATA.md", bytes: 1, sha256: "stale" }], profile: { kept: true } };
      fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify(before));
      fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "10.5281/zenodo.23049991", "https://zenodo.org/uploads/24000001");
      const text = fs.readFileSync(path.join(dir, "README_DATA.md"));
      const m = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
      expect(text.toString()).toContain("(version 2.0.0). Zenodo. https://doi.org/10.5281/zenodo.24000001");
      expect(m.files[1]).toEqual({ path: "README_DATA.md", bytes: text.length, sha256: createHash("sha256").update(text).digest("hex") });
      expect(m.files[0]).toEqual(before.files[0]);
      expect(m.profile).toEqual({ kept: true });
      expect(m.zenodo).toEqual({ version: "2.0.0", doi: "10.5281/zenodo.24000001", conceptDoi: "10.5281/zenodo.23049991", draft: "https://zenodo.org/uploads/24000001" });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lists a document of the record, such as the supplement, in the zenodo block and not among the files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-citation-"));
    try {
      fs.writeFileSync(path.join(dir, "README_DATA.md"), "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>\n");
      fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify({ files: [{ path: "claims.parquet", bytes: 5, sha256: "aa" }, { path: "README_DATA.md", bytes: 1, sha256: "stale" }] }));
      const pdf = path.join(dir, "Supplement.pdf");
      fs.writeFileSync(pdf, "%PDF-1.7 test");
      const doc = documentOf(pdf, "the supplement");
      expect(doc).toEqual({ name: "Supplement.pdf", bytes: 13, sha256: createHash("sha256").update("%PDF-1.7 test").digest("hex"), what: "the supplement" });
      fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "10.5281/zenodo.23049991", "https://zenodo.org/uploads/24000001", [doc]);
      const m = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
      expect(m.zenodo.documents).toEqual([doc]);
      expect(m.files.map((f: { path: string }) => f.path)).toEqual(["claims.parquet", "README_DATA.md"]);
      // A document may not take the name of a file of the export; nothing is written when it does.
      const before = fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8");
      expect(() => fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "c", "u", [{ ...doc, name: "claims.parquet" }])).toThrow(/name of a file of the export/);
      expect(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8")).toBe(before);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("changes nothing when the README has no citation line or the manifest does not list it", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-citation-"));
    try {
      fs.writeFileSync(path.join(dir, "README_DATA.md"), "no citation\n");
      fs.writeFileSync(path.join(dir, "MANIFEST.json"), JSON.stringify({ files: [] }));
      expect(() => fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "c", "u")).toThrow(/found 0/);
      fs.writeFileSync(path.join(dir, "README_DATA.md"), "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>\n");
      expect(() => fillCitation(dir, "2.0.0", "10.5281/zenodo.24000001", "c", "u")).toThrow(/not listed/);
      expect(fs.readFileSync(path.join(dir, "README_DATA.md"), "utf8")).toContain("<VERSION DOI>");
      expect(JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"))).toEqual({ files: [] });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("reservedDoi", () => {
  const taken = ["10.5281/zenodo.23049992", "10.5281/zenodo.23049991"];

  it("takes the DOI Zenodo reserved for the draft", () => {
    expect(reservedDoi({ id: 24000001, metadata: { prereserve_doi: { doi: "10.5281/zenodo.24000001" } } }, taken)).toBe("10.5281/zenodo.24000001");
    expect(reservedDoi({ id: "24000001", doi: "10.5281/zenodo.24000001", metadata: {} }, taken)).toBe("10.5281/zenodo.24000001");
  });

  it("stops when the draft reports no DOI, another record's DOI, or a DOI that is already published", () => {
    expect(() => reservedDoi({ id: 24000001, metadata: {} }, taken)).toThrow(/no reserved DOI/);
    expect(() => reservedDoi({ id: 24000001, doi: "", metadata: { prereserve_doi: {} } }, taken)).toThrow(/no reserved DOI/);
    // a new-version draft that still carries the previous version's DOI
    expect(() => reservedDoi({ id: 24000001, doi: "10.5281/zenodo.23049992", metadata: {} }, taken)).toThrow(/expected 10\.5281\/zenodo\.24000001/);
    expect(() => reservedDoi({ id: 23049992, metadata: { prereserve_doi: { doi: "10.5281/zenodo.23049992" } } }, taken)).toThrow(/existing record/);
    expect(() => reservedDoi({ metadata: { prereserve_doi: { doi: "10.5281/zenodo.24000001" } } }, taken)).toThrow(/no numeric id/);
  });
});

describe.skipIf(!duckdb)("profileExport", () => {
  let dir = "";
  let counted: Profile;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-profile-"));
    const c = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    const write = (name: string, cols: string, rows: string[]) =>
      c.run(`COPY (SELECT * FROM (VALUES ${rows.join(", ")}) AS t(${cols})) TO '${path.join(dir, `${name}.parquet`)}' (FORMAT parquet)`);
    await write(
      "claims",
      "id, text, epistemicAxis, claimEmergedAt, claimEmergedPrecision, domain, upstreamLicenceStatus, verificationStatus, claimType, reviewedBy, reviewConfidence, legacy_currentStatus, legacy_epistemicStatus, humanReviewed, metadata, ingestedBy, curatedTrajectory, enrichedTrajectory, trajectoryT1, trajectoryT2, listCheck, listCheckOtherPage",
      [
        `('c1', 'A 1998 vote on a bust of Caesar, who died in 44 BCE.', 'SETTLED', TIMESTAMP '1998-09-09', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', 'robert', 'HIGH', 'HARD_FACT', NULL, true, '{"dataset": "a", "doi": "10.1/x"}', 'p1', false, true, true, true, NULL, NULL)`,
        `('c2', 'Jupiter and Saturn met three times during 7 BCE.', 'SETTLED', TIMESTAMP '0007-05-27', 'YEAR', 'courts', 'open', NULL, 'EMPIRICAL', 'p1_auto', NULL, 'HARD_FACT', 'approved', true, '{"dataset": "a"}', 'p1', true, false, false, false, NULL, NULL)`,
        `('c3', 'An undated record.', 'RECORDED', NULL, NULL, 'medicine_health', 'nc', 'VERIFIED', 'INSTITUTIONAL', NULL, NULL, 'HARD_FACT', NULL, false, '{"corrections": [{"batch": "b", "field": "epistemicAxis"}, {"batch": "openalex-title-2026-12", "field": "text"}]}', 'p2', false, false, false, false, 'no_page', 'agrees')`,
        `('c4', 'A ruling of 2026.', NULL, TIMESTAMP '2026-11-17', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, '[1, 2]', 'p2', false, false, false, false, 'agrees', NULL)`,
        // c5 to c7: the label against the latest row of the claim's own history
        `('c5', 'A curated claim labelled SETTLED whose history ends REVERSED.', 'SETTLED', TIMESTAMP '2001-01-01', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, NULL, 'p1', true, false, false, false, NULL, NULL)`,
        `('c6', 'A paper labelled RECORDED with a later row on the same date.', 'RECORDED', TIMESTAMP '2002-01-01', 'YEAR', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, NULL, 'p1', false, true, false, false, NULL, NULL)`,
        `('c8', 'Our website uses cookies to enhance your experience.', 'RECORDED', TIMESTAMP '2001-05-16', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, '{"corrections": "not a list"}', 'p1', false, false, false, false, NULL, NULL)`,
        `('c7', 'A claim whose only later row has a placeholder date.', 'SETTLED', TIMESTAMP '1990-01-01', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, NULL, 'p1', false, false, false, false, NULL, NULL)`,
        // c9: an enriched claim labelled with the status of a row that the enrichment check did not support
        `('c9', 'A medicine whose later status rests on a page that could not be read.', 'CONTESTED', TIMESTAMP '2001-05-16', 'DAY', 'courts', 'open', 'VERIFIED', 'EMPIRICAL', NULL, NULL, 'HARD_FACT', NULL, false, NULL, 'p1', false, true, false, false, NULL, NULL)`,
      ],
    );
    await write("status_history", "claimId, fromAxis, toAxis, datePrecision, community, rowKind, trajectoryChange, placeholderDate, seq, occurredAt, createdAt, unverifiedEnrichment, sourceCheck", [
      `('c1', NULL, 'RECORDED', 'DAY', 'INSTITUTIONAL', 'first', NULL, false, 1, TIMESTAMP '1998-09-09', TIMESTAMP '2026-06-01', false, NULL)`,
      `('c1', 'RECORDED', 'CONTESTED', 'DAY', 'INSTITUTIONAL', 'row_sourced', NULL, false, 2, TIMESTAMP '1998-12-01', TIMESTAMP '2026-06-01', true, 'dead')`, // the check did not support it
      `('c1', 'CONTESTED', 'SETTLED', 'DAY', 'INSTITUTIONAL', 'row_sourced', 't1', false, 3, TIMESTAMP '1999-03-01', TIMESTAMP '2026-06-01', false, 'supported')`, // counted, and its fromAxis is the unsupported row's status
      `('c2', NULL, 'SETTLED', 'YEAR', 'JUDICIAL', 'first', NULL, true, 1, TIMESTAMP '1970-01-01', TIMESTAMP '2026-06-01', false, NULL)`, // a placeholder row only: no latest dated row
      `('c5', NULL, 'RECORDED', 'DAY', 'INSTITUTIONAL', 'first', NULL, false, 1, TIMESTAMP '2001-01-01', TIMESTAMP '2026-06-01', false, NULL)`,
      `('c5', 'RECORDED', 'REVERSED', 'DAY', 'INSTITUTIONAL', 'row_sourced', NULL, false, 2, TIMESTAMP '2005-01-01', TIMESTAMP '2026-06-01', false, NULL)`, // label SETTLED
      `('c6', NULL, 'RECORDED', 'YEAR', 'INSTITUTIONAL', 'first', NULL, false, 1, TIMESTAMP '2002-01-01', TIMESTAMP '2026-06-01', false, NULL)`,
      `('c6', 'RECORDED', 'SETTLED', 'YEAR', 'INSTITUTIONAL', 'row_sourced', NULL, false, NULL, TIMESTAMP '2002-01-01', TIMESTAMP '2026-08-01', false, NULL)`, // same date, no seq: the row with a fromAxis is the later one
      `('c7', NULL, 'SETTLED', 'DAY', 'INSTITUTIONAL', 'first', NULL, false, 1, TIMESTAMP '1990-01-01', TIMESTAMP '2026-06-01', false, NULL)`,
      `('c7', 'SETTLED', 'REVERSED', 'DAY', 'INSTITUTIONAL', 'other', NULL, true, 2, TIMESTAMP '2999-01-01', TIMESTAMP '2026-06-01', false, NULL)`, // placeholder date: left out
      // c9: the label is the status of a row the check did not support, and no change is counted
      `('c9', NULL, 'RECORDED', 'DAY', 'INSTITUTIONAL', 'first', NULL, false, 1, TIMESTAMP '2001-05-16', TIMESTAMP '2026-06-01', false, NULL)`,
      `('c9', 'RECORDED', 'CONTESTED', 'DAY', 'INSTITUTIONAL', 'row_sourced', NULL, false, 2, TIMESTAMP '2003-01-01', TIMESTAMP '2026-06-01', true, 'full_text_unread')`,
    ]);
    await write("sources", "id, methodologyType", [`('s1', 'primary')`, `('s2', 'primary')`, `('s3', 'guideline')`, `('s4', 'secondary')`]);
    await write("edges", "id, type, evidenceType", [`('e1', 'FOR', 'EVIDENTIARY')`, `('e2', 'CITES', 'PROCEDURAL')`]);
    await write("claim_relations", "relationType, linkKind, heuristic, followUpContext", [
      `('CITES', 'upstream_record', NULL, NULL)`, `('REVERSED', 'identifier_match', 'doi_exact_match', '{"heuristic": "doi_exact_match"}')`,
    ]);
    await write("claim_relations_context", "relationType, linkKind, heuristic, followUpContext", [
      `('ECONOMIC_CONTEXT', 'time_window', 'country_year', '{"heuristic": "country_year"}')`,
      `('ECONOMIC_CONTEXT', 'time_window', 'country_year', '{"heuristic": "country_year"}')`,
      `('REVERSED', 'name_or_text_match', 'title_match', '{"heuristic": "title_match"}')`,
    ]);
    await write("pipelines", "pipeline, domain, textForm, upstreamLicenceStatus", [`('p1', 'courts', 'sentence', 'open')`, `('p2', 'medicine_health', 'title', 'nc')`]);
    counted = await profileExport(c, dir);
  });

  afterAll(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

  it("counts rows, nulls, true booleans and the values of categorical columns", () => {
    const t = counted.tables;
    expect(t.claims.rows).toBe(9);
    expect(t.claims.nulls).toMatchObject({ id: 0, epistemicAxis: 1, claimEmergedAt: 1, verificationStatus: 1, reviewedBy: 7, metadata: 4, listCheck: 7, listCheckOtherPage: 8 });
    expect(t.claims.true).toEqual({ humanReviewed: 2, curatedTrajectory: 2, enrichedTrajectory: 3, trajectoryT1: 1, trajectoryT2: 1 });
    expect(Object.entries(t.claims.values.epistemicAxis)).toEqual([["SETTLED", 4], ["RECORDED", 3], ["CONTESTED", 1]]); // most frequent first, nulls not a value
    expect(t.claims.values.reviewedBy).toEqual({ p1_auto: 1, robert: 1 });
    expect(t.claims.values.listCheck).toEqual({ agrees: 1, no_page: 1 });
    expect(t.claims.values.listCheckOtherPage).toEqual({ agrees: 1 });
    expect(t.status_history.rows).toBe(12);
    expect(t.status_history.nulls.seq).toBe(1);
    expect(t.status_history.nulls.sourceCheck).toBe(9);
    expect(t.status_history.true).toEqual({ placeholderDate: 2, unverifiedEnrichment: 2 });
    expect(t.status_history.values.trajectoryChange).toEqual({ t1: 1 });
    expect(t.status_history.values.sourceCheck).toEqual({ dead: 1, full_text_unread: 1, supported: 1 });
    expect(t.pipelines.rows).toBe(2);
    expect(t.pipelines.values.textForm).toEqual({ sentence: 1, title: 1 });
  });

  it("counts the named figures across columns and files", () => {
    expect(counted.figures).toEqual({
      "claims.withoutHistory": 3, // c3, c4, c8
      "claims.withoutHistory.undated": 1,
      "claims.withoutHistory.dated": 2,
      "claims.bceYearStoredAsCe": 1, // c2: "7 BCE" dated 0007; c1 names 44 BCE but is dated 1998
      "claims.labelDiffersFromLatestRow": 2, // c5 and c6; not c1 (label = last row), c2 and c7 (placeholder rows left out), c4 (no label)
      "claims.labelDiffersFromLatestRow.curated": 1, // c5
      "claims.enriched.t1": 1, // c1, c6 and c9 are enriched; c1 has a counted change
      "claims.enriched.t2": 1,
      "claims.withUnverifiedEnrichmentRow": 2, // c1 and c9
      "claims.withUnverifiedEnrichmentRow.t1": 1, // c1 keeps a change on a row the check supported
      "claims.labelFromUnverifiedRow": 1, // c9: labelled CONTESTED by its unsupported row; c1's label is its last, supported row
      "history.countedAfterUnverifiedRow": 1, // c1's third row: its fromAxis is the unsupported row's status
      "claims.withCorrectionRecord": 1, // c3; c8 has a "corrections" key that is not a list
      "claims.textReplacedByTitle": 1, // c3: its second entry is of the batch that replaced a text with the title
      "claims.cookieNoticeText": 1, // c8
      "history.claimsWithUnnumberedRows": 1, // c6
      "claims.humanReviewed.scriptTag": 1,
      "relations.rows": 5,
      "relations.types": 3,
      "relations.withHeuristic": 4,
      "relations.followUpContext.nulls": 1,
      "sources.methodologyType.otherValues": 2,
    });
  });

  it("lists metadata keys of JSON objects only, with the claims and pipelines that carry them", () => {
    expect(counted.metadataKeys).toEqual([{ key: "corrections", claims: 2, pipelines: 2 }, { key: "dataset", claims: 2, pipelines: 1 }, { key: "doi", claims: 1, pipelines: 1 }]);
  });

  it("renders a document from the count and gives the same count twice", async () => {
    expect(renderTemplate("{{rows.claims}} claims from {{rows.pipelines}} pipelines; {{nulls.claims.epistemicAxis}} unlabelled; {{values.claims.domain}}", counted, "t"))
      .toBe("9 claims from 2 pipelines; 1 unlabelled; courts, medicine_health");
    const c = await (await duckdb!.DuckDBInstance.create(":memory:")).connect();
    expect(stable(await profileExport(c, dir))).toBe(stable(counted));
  });
});
