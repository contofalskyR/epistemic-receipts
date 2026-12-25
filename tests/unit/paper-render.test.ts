/**
 * What pandoc is given when the manuscript and the supplement are rendered (scripts/paper/render-lib.ts, called
 * by scripts/paper/build-manuscript.sh), and the reference list as CSL items (scripts/paper/references-lib.ts,
 * cslItems). The last group reads the files as committed: preparing them for rendering changes no word of the
 * text, every marker for the author is still there, and every reference is printed with something that locates it.
 *
 * No test calls pandoc or makes a request. To drop this file together with the rendering, delete it with
 * scripts/paper/render-lib.ts, render-prep.ts, render-filter.lua, render-header.tex and build-manuscript.sh.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as zlib from "zlib";
import { describe, expect, it } from "vitest";
import { UNVERIFIED, bibKind, cslItems, parseBib } from "../../scripts/paper/references-lib";
import {
  MARKER, MARKDOWN_OF, RENDER_CODE, boldMarkers, columnNeeds, columnWidths, forRendering, layTables, localTraces, parts, picture,
  placeFigures, placeReferences, pngSize, renderedState, sourcesOf, stripComments,
} from "../../scripts/paper/render-lib";

const pic = (stem: string) => ({ file: `figures/${stem}.png`, widthMm: 88 });

describe("stripComments, boldMarkers", () => {
  it("removes every comment, also one of several lines, and leaves the text beside it", () => {
    const md = "<!--\n  a header\n  of three lines\n-->\n\n<!-- DRAFT: agent -->\nA sentence with 12 claims. <!-- fig: X-1 --> And another.\n";
    expect(stripComments(md)).toBe("\n\nA sentence with 12 claims.  And another.\n");
  });
  it("leaves fenced code and code spans alone", () => {
    const md = "Text `<!-- kept -->` here.\n\n```sql\n-- <!-- kept too -->\nSELECT 1;\n```\n\nAfter. <!-- gone -->\n";
    const out = stripComments(md);
    expect(out).toContain("`<!-- kept -->`");
    expect(out).toContain("-- <!-- kept too -->");
    expect(out).not.toContain("gone");
  });
  it("refuses a code block that is not closed", () => {
    expect(() => parts("a\n```\nb\n")).toThrow(/not closed/);
  });
  it("sets the markers for the author in bold, whole, and leaves a marker quoted in code alone", () => {
    const md = "See [ROBERT WRITES: confirm `a_b.csv`] and [PENDING: version DOI]; the form `[PENDING: x]` is quoted.";
    expect(boldMarkers(md)).toBe("See **[ROBERT WRITES: confirm `a_b.csv`]** and **[PENDING: version DOI]**; the form `[PENDING: x]` is quoted.");
  });
});

describe("placeReferences", () => {
  it("puts the list where the note on the check stood and keeps the marker, its keys set as code", () => {
    const md = "## Code Availability\n\nCode. [@a_b]\n\n## References\n\nThe list has 47 entries. [UNVERIFIED — Robert to check: src_a_b, src_c]\n\n## Funding\n\nNone.\n";
    const out = placeReferences(md);
    expect(out).toContain("## References\n\n::: {#refs}\n:::\n\n[UNVERIFIED — Robert to check: `src_a_b`, `src_c`]\n\n## Funding");
    expect(out).not.toContain("47 entries");
  });
  it("adds the section to a file that cites and has none, and to no other", () => {
    expect(placeReferences("# S\n\nText [@k].\n")).toBe("# S\n\nText [@k].\n\n## References\n\n::: {#refs}\n:::\n");
    expect(placeReferences("# S\n\nText, and `[@k]` in code.\n")).toBe("# S\n\nText, and `[@k]` in code.\n");
  });
});

describe("placeFigures", () => {
  const legend = (n: number, script: string) => `**Figure ${n}. A title.** Drawn by \`scripts/paper/figures/${script}.py\`.`;
  it("places each picture above its legend at its width, the section and every later figure on a new page", () => {
    const md = `Text.\n\n## Figure legends\n\n${legend(1, "fig1_structure")}\n\n${legend(2, "fig2_examples")}\n`;
    const out = placeFigures(md, (stem) => ({ file: `figures/${stem}.png`, widthMm: stem.startsWith("fig1") ? 70.44 : 88 }));
    expect(out).toContain("![](figures/fig1-structure.png){width=70.4mm}\n\n**Figure 1. ");
    expect(out).toContain("![](figures/fig2-examples.png){width=88.0mm}\n\n**Figure 2. ");
    expect(out.match(/\\clearpage/g)).toHaveLength(2);
    expect(out.match(/w:br w:type="page"/g)).toHaveLength(2);
    expect(out.indexOf("\\clearpage")).toBeLessThan(out.indexOf("## Figure legends"));
  });
  it("refuses a legend that names no script, or the script of another figure", () => {
    expect(() => placeFigures("## Figure legends\n\n**Figure 1. A title.** No script.\n", pic)).toThrow(/does not name the script/);
    expect(() => placeFigures(`## Figure legends\n\n${legend(1, "fig2_examples")}\n`, pic)).toThrow(/another figure/);
    expect(() => placeFigures("## Figure legends\n\nNothing.\n", pic)).toThrow(/no legend/);
  });
  it("leaves a text without the section as it is", () => {
    expect(placeFigures("# S\n\nText.\n", pic)).toBe("# S\n\nText.\n");
  });
});

describe("columnWidths, layTables", () => {
  const rows = [["Status", "Definition", "Claims"], ["UNRESOLVABLE", "A long definition of several words that wraps over lines in any layout of the page", "1,690,270"]];
  it("gives a column of long text the most room and no column less than its longest piece", () => {
    const w = columnWidths(rows, 110), need = columnNeeds(rows);
    expect(w[1]).toBeGreaterThan(w[0]);
    expect(w[1]).toBeGreaterThan(w[2]);
    w.forEach((x, c) => expect(x + 0.5).toBeGreaterThanOrEqual(need[c]));
    expect(need[0]).toBeGreaterThan("UNRESOLVABLE".length); // capitals are wider than the average letter
  });
  it("lets a name in code break after _ . / - and counts the piece between", () => {
    const need = columnNeeds([["Importer"], ["`international_governance_v1`"]]);
    expect(need[0]).toBeLessThan("international_governance_v1".length);
  });
  it("rewrites the rule under the header and keeps the alignment of each column", () => {
    const md = "| Name | Text | Rows |\n|---|:---|---:|\n| a | some words here | 12 |\n";
    const rule = layTables(md).split("\n")[1];
    expect(rule).toMatch(/^\|-+\|:-+\|-+:\|$/);
    expect(layTables(md).split("\n")[0]).toBe("| Name | Text | Rows |");
  });
  it("refuses a row with another number of cells", () => {
    expect(() => layTables("| a | b |\n|---|---|\n| 1 |\n")).toThrow(/1 cells where the header has 2/);
  });
  it("sets a table too wide for an upright page on landscape pages, with the title that stands before or after it", () => {
    const head = "| " + Array.from({ length: 10 }, (_, i) => `Supercalifragilistic${i}`).join(" | ") + " |";
    const rule = "|" + "---|".repeat(10);
    const row = "| " + Array.from({ length: 10 }, () => "x").join(" | ") + " |";
    const before = layTables(`Text.\n\n**Supplementary Table 1.** The title.\n\n${head}\n${rule}\n${row}\n\nAfter.\n`);
    expect(before).toMatch(/Text\.\n\n```\{=latex\}\n\\begin\{landscape\}[\s\S]*\*\*Supplementary Table 1\.\*\* The title\.[\s\S]*\| x \|[\s\S]*\\end\{landscape\}\n```\n\nAfter\./);
    const after = layTables(`${head}\n${rule}\n${row}\n\n**Table 9.** The title.\n\nAfter.\n`);
    expect(after).toMatch(/\\begin\{landscape\}[\s\S]*\| x \|\n\n\*\*Table 9\.\*\* The title\.\n\n```\{=latex\}\n\\end\{landscape\}\n```\n\nAfter\./);
  });
  it("keeps a table of many short columns upright", () => {
    const md = "| Importer | A | B | C | D | E | F |\n|---|---:|---:|---:|---:|---:|---:|\n| `x_v1` | 1 | 2 | 3 | 4 | 5 | 6 |\n";
    expect(layTables(md)).not.toContain("landscape");
  });
});

describe("pngSize", () => {
  it("reads the size of a PNG file and its resolution where the file states one", () => {
    const chunk = (type: string, data: number[]) => [(data.length >>> 24) & 255, (data.length >>> 16) & 255, (data.length >>> 8) & 255, data.length & 255, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
    const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const ihdr = chunk("IHDR", [...u32(2078), ...u32(1000), 8, 6, 0, 0, 0]);
    expect(pngSize(Uint8Array.from([...sig, ...ihdr, ...chunk("pHYs", [...u32(23622), ...u32(23622), 1]), ...chunk("IDAT", [])]))).toEqual({ width: 2078, height: 1000, dpi: 600 });
    expect(pngSize(Uint8Array.from([...sig, ...ihdr, ...chunk("IDAT", [])]))).toEqual({ width: 2078, height: 1000, dpi: null });
    expect(() => pngSize(Uint8Array.from([1, 2, 3]))).toThrow(/not a PNG/);
  });
});

describe("cslItems, bibKind", () => {
  const bib = (kind: string, more = "") => `@${kind}{k,\n  title = {World Bank Open Data -- A {Title} Kept},\n  author = {{World Bank} and von Müller, Karl},\n  year = {2026}${more}\n}\n`;
  it("passes a title as the entry has it and names as family and given, an organisation whole", () => {
    const [item] = cslItems(parseBib(bib("online", ",\n  url = {https://example.org/x},\n  urldate = {2026-12-24}")));
    expect(item).toEqual({
      id: "k", type: "webpage", title: "World Bank Open Data – A Title Kept", author: [{ literal: "World Bank" }, { family: "von Müller", given: "Karl" }],
      issued: { "date-parts": [[2026]] }, accessed: { "date-parts": [[2026, 12, 24]] }, URL: "https://example.org/x",
    });
  });
  it("gives each kind of entry the type under which the Nature style prints what locates it", () => {
    const type = (kind: string, more: string) => cslItems(parseBib(bib(kind, more)))[0];
    expect(type("article", ",\n  journal = {J},\n  volume = {4},\n  pages = {10--19},\n  doi = {10.1/x}")).toMatchObject({ type: "article-journal", "container-title": "J", page: "10-19", DOI: "10.1/x" });
    expect(type("inproceedings", ",\n  booktitle = {Proc},\n  doi = {10.1/x}")).toMatchObject({ type: "paper-conference", "container-title": "Proc" });
    expect(type("unpublished", ",\n  doi = {10.48550/arxiv.1}")).toMatchObject({ type: "article", DOI: "10.48550/arxiv.1" });
    expect(type("dataset", ",\n  publisher = {Zenodo},\n  doi = {10.5281/zenodo.1},\n  url = {https://doi.org/10.5281/zenodo.1}")).toMatchObject({ type: "dataset", publisher: "Zenodo", DOI: "10.5281/zenodo.1" });
    const report = type("report", ",\n  doi = {10.13003/x},\n  url = {https://doi.org/10.13003/x}");
    expect(report).toMatchObject({ type: "webpage", URL: "https://doi.org/10.13003/x" });
    expect(report.DOI).toBeUndefined(); // the address is the DOI's link: printed once
  });
  it("refuses a kind it has no rule for, and an entry with nothing that locates it", () => {
    expect(() => cslItems(parseBib(bib("misc", ",\n  url = {https://example.org}")))).toThrow(/no rule for an entry of the kind @misc/);
    expect(() => cslItems(parseBib(bib("online")))).toThrow(/needs a url/);
    expect(() => cslItems(parseBib(bib("dataset", ",\n  url = {https://example.org}")))).toThrow(/needs a doi/);
  });
  it("shows the marker of an entry that could not be confirmed after its title", () => {
    const [item] = cslItems(parseBib(bib("online", `,\n  url = {https://example.org},\n  note = {${UNVERIFIED} The address answered 403.}`)));
    expect(item.title).toBe(`World Bank Open Data – A Title Kept <b>${UNVERIFIED}</b>`);
  });
  it("names the kind of entry for the type a registry gives a work", () => {
    expect(["journal-article", "proceedings-article", "book-chapter", "posted-content", "Preprint", "Dataset", "dataset", "report", "other"].map(bibKind))
      .toEqual(["article", "inproceedings", "incollection", "unpublished", "unpublished", "dataset", "dataset", "report", "misc"]);
  });
});

describe("renderedState", () => {
  it("says a rendered file is stale when the file, one of its sources or the rendering code has changed", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-render-"));
    try {
      const file = (name: string, text: string) => { const p = path.join(dir, name); fs.writeFileSync(p, text); return p; };
      const sha = (text: string) => createHash("sha256").update(text).digest("hex");
      const pdf = file("out.pdf", "pdf"), md = file("in.md", "text"), code = file("code.sh", "code");
      const record = file("rendered.json", JSON.stringify({ rendered: [{ file: pdf, sha256: sha("pdf"), bytes: 3, from: [{ file: md, sha256: sha("text") }] }], code: [{ file: code, sha256: sha("code") }] }));
      expect(renderedState(record, [pdf])).toEqual({ lines: [`${pdf}: in step with its sources`], stale: [] });
      fs.writeFileSync(md, "text, edited");
      expect(renderedState(record, [pdf]).stale).toEqual([pdf]);
      expect(renderedState(record, [pdf]).lines[0]).toContain(`${md} changed`);
      fs.writeFileSync(md, "text");
      fs.writeFileSync(code, "code, edited");
      expect(renderedState(record, [pdf]).lines[0]).toContain(`${code} changed`);
      expect(renderedState(record, [pdf, "other.pdf"]).stale).toEqual([pdf, "other.pdf"]);
      expect(renderedState(path.join(dir, "none.json"), [pdf]).stale).toEqual([pdf]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("localTraces", () => {
  const needles = { "the home folder": "/Users/someone", "the user's name": "someone", short: "ab" };
  // A zip member as a Word file holds it: a local file header, the name, the data (stored or deflated).
  const member = (name: string, text: string, deflate: boolean) => {
    const data = deflate ? zlib.deflateRawSync(Buffer.from(text)) : Buffer.from(text);
    const head = Buffer.alloc(30);
    head.write("PK\u0003\u0004", 0, "latin1");
    head.writeUInt16LE(deflate ? 8 : 0, 8);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(text.length, 22);
    head.writeUInt16LE(name.length, 26);
    return Buffer.concat([head, Buffer.from(name), data]);
  };
  it("finds a path in a member of a Word file, stored or deflated, and names the member and not the path", () => {
    const docx = Buffer.concat([member("word/document.xml", "<w:t>text</w:t>", true), member("docProps/custom.xml", "<p>/Users/someone/.cache/x.csl</p>", true)]);
    const found = localTraces(docx, needles);
    expect(found.sort()).toEqual(["the home folder (in docProps/custom.xml)", "the user's name (in docProps/custom.xml)"]);
    expect(found.join(" ")).not.toContain("/Users/someone");
    expect(localTraces(Buffer.concat([member("a.xml", "made by someone", false)]), needles)).toContain("the user's name (as written)");
  });
  it("finds a path inside a compressed stream of a PDF file", () => {
    const pdf = Buffer.concat([Buffer.from("%PDF-1.5\n1 0 obj\n<</Filter/FlateDecode>>\nstream\n"), zlib.deflateSync(Buffer.from("(/Users/someone/figures/fig1.png)")), Buffer.from("\nendstream\nendobj\n")]);
    expect(localTraces(pdf, needles).sort()).toEqual(["the home folder (in a compressed stream)", "the user's name (in a compressed stream)"]);
  });
  it("finds nothing in a clean file, and does not look for a needle of under four characters", () => {
    expect(localTraces(Buffer.concat([member("word/document.xml", "<w:t>about a table</w:t>", true)]), needles)).toEqual([]);
    expect(localTraces(Buffer.from("%PDF-1.5 a table about nothing"), needles)).toEqual([]);
  });
});

describe("the manuscript and the supplement as committed, prepared for rendering", () => {
  const files = ["docs/paper/manuscript.md", "docs/paper/supplement.md"].filter((f) => fs.existsSync(f));
  const figuresHere = fs.existsSync("docs/paper/figures/fig1-structure.png");

  // The words of a text, in order, without what the preparation adds or takes away by rule.
  const words = (md: string, prepared: boolean) => {
    let t = md;
    if (prepared) {
      t = t.replace(/```\{=(?:latex|openxml)\}\n[\s\S]*?\n```/g, " ").replace(/^!\[\]\(figures\/[^)]*\)\{width=[\d.]+mm\}$/gm, " ")
        .replace(/^::: \{#refs\}\n:::$/gm, " ").replace(/\*\*(\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\])\*\*/g, "$1");
    } else t = stripComments(t);
    // The body of "References" is replaced by rule; the rule under a table's header is rewritten.
    t = t.replace(/^## References\n[\s\S]*?(?=^## |(?![\s\S]))/m, " ").replace(/^\|[\s:|-]+\|$/gm, " ");
    return t.split(/\s+/).filter(Boolean);
  };

  it.runIf(files.length === 2 && figuresHere).each(files)("%s: no word is changed, added or lost", (file) => {
    const md = fs.readFileSync(file, "utf8");
    const out = forRendering(md, { picture });
    expect(words(out, true)).toEqual(words(md, false));
    expect(out).not.toMatch(/<!--|-->/);
  });
  it.runIf(files.length === 2 && figuresHere).each(files)("%s: every marker for the author is still there, in bold", (file) => {
    const md = stripComments(fs.readFileSync(file, "utf8"));
    const out = forRendering(fs.readFileSync(file, "utf8"), { picture });
    const outside = (t: string) => t.replace(/^## References\n[\s\S]*?(?=^## |(?![\s\S]))/m, " ");
    const inSource = outside(md).match(MARKER) ?? [];
    const bold = outside(out).match(/\*\*\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\]\*\*/g) ?? [];
    expect(bold.map((m) => m.slice(2, -2))).toEqual(inSource);
    if (/^## References$/m.test(md) && /\[UNVERIFIED/.test(md)) expect(out).toMatch(/:::\n\n\*\*\[UNVERIFIED — Robert to check: `/);
  });
  it.runIf(figuresHere)("the pictures are those of the figure scripts, at 88 mm or less", () => {
    for (const stem of ["fig1-structure", "fig2-examples", "fig3-axis", "fig4-coverage"]) {
      const p = picture(stem);
      expect(p.file).toBe(`figures/${stem}.png`);
      expect(p.widthMm).toBeGreaterThan(60);
      expect(p.widthMm).toBeLessThanOrEqual(88.05);
    }
    expect(sourcesOf("docs/paper/manuscript.md")).toEqual(["docs/paper/manuscript.md", "docs/paper/references.bib", ...["fig1-structure", "fig2-examples", "fig3-axis", "fig4-coverage"].map((s) => `docs/paper/figures/${s}.png`)]);
    expect(sourcesOf("docs/paper/supplement.md")).toEqual(["docs/paper/supplement.md", "docs/paper/references.bib"]);
  });
  it("every file of the rendering exists, and each rendered file has its text", () => {
    for (const f of RENDER_CODE) expect(fs.existsSync(f), f).toBe(true);
    for (const md of Object.values(MARKDOWN_OF)) expect(fs.existsSync(md), md).toBe(true);
  });
  it.runIf(fs.existsSync("docs/paper/references.bib"))("every reference is of a kind the list can print, with a DOI or an address", () => {
    const entries = parseBib(fs.readFileSync("docs/paper/references.bib", "utf8"));
    const items = cslItems(entries);
    expect(items.length).toBe(entries.length);
    for (const i of items) expect(i.DOI ?? i.URL, i.id).toBeTruthy();
    const marked = entries.filter((e) => (e.fields.note ?? "").includes(UNVERIFIED)).map((e) => e.key);
    expect(items.filter((i) => i.title.includes(UNVERIFIED)).map((i) => i.id)).toEqual(marked);
    // The dataset itself is cited as a dataset: authors, title, repository, DOI, year (the journal's data citation).
    expect(items.find((i) => i.id === "er_zenodo")).toMatchObject({ type: "dataset", publisher: "Zenodo", DOI: "10.5281/zenodo.23049991" });
  });
});
