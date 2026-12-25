/**
 * The owner's review packet (docs/paper/decisions.md §1f and §1g): the zip container and the workbook that are
 * written without a library (scripts/paper/xlsx-lib.ts), the sheets of annotation.xlsx, the page of references to
 * check and the page of candidates for Figure 2 (scripts/paper/review-lib.ts), the Word comments of the review copy
 * (scripts/paper/render-lib.ts, commentMarkers), and the filled workbook as the scoring script reads it
 * (scripts/paper/annotation-lib.ts, readTable and labelsChecksum). The last group reads docs/paper/review as
 * committed: the files are the ones packet.json records, and each is what its source says today.
 *
 * No test calls pandoc, a TeX engine or the network. To drop this file together with the packet, delete it with
 * scripts/paper/review-packet.sh, review-packet.ts, review-lib.ts, xlsx-lib.ts and docs/paper/review/.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { LABELS, SUPPORT, labelsChecksum, readCsv, readTable, sha256 } from "../../scripts/paper/annotation-lib";
import { parseBib } from "../../scripts/paper/references-lib";
import { commentMarkers, forRendering, holdSuggestions, markerNeed, picture } from "../../scripts/paper/render-lib";
import { ITEM_COLUMNS, annotationSheets, citationOrder, figure2ForReview, guidelineRows, referencesToCheck, type CheckRow } from "../../scripts/paper/review-lib";
import { columnName, crc32, linkTarget, readWorkbook, recordsOf, unzip, writeWorkbook, xmlText, zip, type Sheet } from "../../scripts/paper/xlsx-lib";

const TICK = "\x60";

describe("zip and unzip", () => {
  it("computes the checksum that a zip file carries for each entry", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
    expect(crc32(Buffer.alloc(0))).toBe(0);
  });
  it("packs entries that its own reader unpacks, a name outside ASCII among them, and writes the same bytes each time", () => {
    const entries = [{ name: "a.txt", data: Buffer.from("alpha\n".repeat(200)) }, { name: "figures/caf\u{E9}.png", data: Buffer.from([0, 1, 2, 255]) }, { name: "empty", data: Buffer.alloc(0) }];
    const file = zip(entries);
    expect(zip(entries).equals(file)).toBe(true);
    expect(file.readUInt32LE(0)).toBe(0x04034b50);
    expect(file.length).toBeLessThan(1200);
    const back = unzip(file);
    expect([...back.keys()]).toEqual(entries.map((e) => e.name));
    for (const e of entries) expect(back.get(e.name)!.equals(e.data), e.name).toBe(true);
  });
  it("refuses a name given twice, a path that leaves the archive, and a file that is not a zip", () => {
    const one = { name: "a.txt", data: Buffer.from("a") };
    expect(() => zip([one, one])).toThrow(/is given twice/);
    expect(() => zip([{ name: "../a.txt", data: one.data }])).toThrow(/is not a path inside the archive/);
    expect(() => unzip(Buffer.from("not a zip file, only a line of text that is longer than an end record"))).toThrow(/no end record/);
  });
});

describe("the workbook writer", () => {
  it("writes text for XML, an address as a link target, and the names of columns", () => {
    expect(xmlText("a & b < c > \"d\"")).toBe("a &amp; b &lt; c &gt; &quot;d&quot;");
    expect(xmlText("x\x00y\x0Bz")).toBe("xyz");
    expect(xmlText("line\r\nnext")).toBe("line_x000D_\nnext");
    expect(xmlText("_x0041_")).toBe("_x005F_x0041_");
    expect(linkTarget(" https://example.org/a b?q=100%&r=%20 ")).toBe("https://example.org/a%20b?q=100%25&r=%20");
    expect(linkTarget("https://example.org/\u{E9}\"")).toBe("https://example.org/%C3%A9%22");
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });
  const items: Sheet = {
    name: "Items",
    rows: [
      [{ text: "item", look: "header" }, { text: "claim_text", look: "header" }, { text: "source_1", look: "header" }, { text: "annotator_label", look: "header" }],
      [1, { text: "A claim with <signs> & \"quotes\"", look: "wrap" }, { text: "https://example.org/a b", link: "https://example.org/a b" }, { text: "", look: "entry" }],
      [2, "=SUM(A1)", null, { text: "SETTLED", look: "entry" }],
    ],
    widths: [7, 70, 44, 17], freeze: { rows: 1, columns: 1 }, filter: true,
    choices: [{ column: 3, fromRow: 2, toRow: 3, values: ["SETTLED", "OPEN"], title: "Not a label", message: "Choose one." }],
  };
  const guide: Sheet = { name: "Guidelines", rows: [[{ text: "A heading", look: "bold" }], [], ["A line."]] };
  const file = writeWorkbook([items, guide]);
  it("writes the same bytes each time, and the parts of a workbook", () => {
    expect(writeWorkbook([items, guide]).equals(file)).toBe(true);
    expect([...unzip(file).keys()]).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/_rels/sheet1.xml.rels", "xl/worksheets/sheet2.xml"]);
  });
  it("writes the drop-down list, the frozen header, the filter and the link, and a text that starts with = as text", () => {
    const parts = unzip(file), sheet = parts.get("xl/worksheets/sheet1.xml")!.toString("utf8");
    expect(sheet).toContain('<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>');
    expect(sheet).toContain('<autoFilter ref="A1:D3"/>');
    expect(sheet).toContain('<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Not a label" error="Choose one." sqref="D2:D3"><formula1>"SETTLED,OPEN"</formula1></dataValidation></dataValidations>');
    expect(sheet).toContain('<hyperlinks><hyperlink ref="C2" r:id="rId1"/></hyperlinks>');
    expect(sheet).toContain('<c r="B3" t="inlineStr"><is><t xml:space="preserve">=SUM(A1)</t></is></c>');
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain('<c r="A2"><v>1</v></c>');
    expect(parts.get("xl/worksheets/_rels/sheet1.xml.rels")!.toString("utf8")).toContain('Target="https://example.org/a%20b" TargetMode="External"');
  });
  it("is read back by the package the repository has, cell for cell as text", () => {
    expect(readWorkbook(file)).toEqual([
      { name: "Items", rows: [["item", "claim_text", "source_1", "annotator_label"], ["1", "A claim with <signs> & \"quotes\"", "https://example.org/a b", ""], ["2", "=SUM(A1)", "", "SETTLED"]] },
      { name: "Guidelines", rows: [["A heading"], ["A line."]] },
    ]);
  });
  it("gives the first sheet that names the required columns as records, or none", () => {
    expect(recordsOf(file, ["item", "annotator_label"])).toEqual({
      sheet: "Items",
      records: [{ item: "1", claim_text: "A claim with <signs> & \"quotes\"", source_1: "https://example.org/a b", annotator_label: "" }, { item: "2", claim_text: "=SUM(A1)", source_1: "", annotator_label: "SETTLED" }],
    });
    expect(recordsOf(file, ["no_such_column"])).toBeNull();
  });
  it("refuses a workbook it cannot write", () => {
    expect(() => writeWorkbook([])).toThrow(/needs a sheet/);
    expect(() => writeWorkbook([{ name: "a/b", rows: [] }])).toThrow(/cannot be the name of a sheet/);
    expect(() => writeWorkbook([{ name: "Items", rows: [] }, { name: "items", rows: [] }])).toThrow(/same name/);
    expect(() => writeWorkbook([{ ...items, choices: [{ ...items.choices![0], values: ["a,b"] }] }])).toThrow(/no comma or quotation mark/);
    expect(() => writeWorkbook([{ name: "N", rows: [[Number.NaN]] }])).toThrow(/not a finite number/);
  });
});

describe("annotation.xlsx", () => {
  const row = (item: number, over: Record<string, string> = {}): Record<string, string> => ({
    item: String(item), claim_text: "Claim " + String(item), claim_date: "2020-01-0" + String(item), source_1: "https://example.org/s" + String(item), annotator_label: "", source_supports: "", notes: "",
    source_2: "", source_3: "", source_4: "", source_5: "", source_6: "", sources_total: "1", claim_id: "c" + String(item), ...over,
  });
  const sample = [row(1), row(2, { source_1: "", sources_total: "0", claim_text: "=1+1" })];
  const at = (c: (typeof ITEM_COLUMNS)[number]) => ITEM_COLUMNS.indexOf(c);
  it("shows the guidelines as lines: no comment, a heading in bold, a table row as one line with its cells apart", () => {
    const md = "<!-- DRAFT: agent -->\n# Guidelines\n\nRead the **claim** and its " + TICK + "source" + TICK + ".\n\n| Label | Meaning |\n|---|---|\n| SETTLED | no dispute \\| none |\n\n\n";
    expect(guidelineRows(md)).toEqual([
      [{ text: "Guidelines", look: "bold" }], [], [{ text: "Read the claim and its source.", look: "wrap" }], [],
      [{ text: "Label   |   Meaning", look: "wrap" }], [{ text: "SETTLED   |   no dispute | none", look: "wrap" }],
    ]);
  });
  it("lays the items out one row each: the number as a number, each source as a link, the cells to fill in marked", () => {
    const [items, guide] = annotationSheets(sample, "# Guidelines\n\nText.\n");
    expect(items.name).toBe("Items");
    expect(items.rows[0]).toEqual(ITEM_COLUMNS.map((c) => ({ text: c, look: "header" })));
    expect(items.rows[1][at("item")]).toBe(1);
    expect(items.rows[1][at("claim_text")]).toEqual({ text: "Claim 1", look: "wrap" });
    expect(items.rows[1][at("source_1")]).toEqual({ text: "https://example.org/s1", link: "https://example.org/s1" });
    expect(items.rows[1][at("annotator_label")]).toEqual({ text: "", look: "entry" });
    expect(items.rows[1][at("source_supports")]).toEqual({ text: "", look: "entry" });
    // An item that lists no source has no answer to give in that column.
    expect(items.rows[2][at("source_supports")]).toBe("");
    expect(items.rows[2][at("source_1")]).toBe("");
    expect(items.freeze).toEqual({ rows: 1, columns: 1 });
    expect(items.filter).toBe(true);
    expect(items.choices!.map((c) => [c.column, c.fromRow, c.toRow, c.values])).toEqual([[at("annotator_label"), 2, 3, LABELS], [at("source_supports"), 2, 3, SUPPORT]]);
    expect(guide.name).toBe("Guidelines");
    expect(guide.rows[0]).toEqual([{ text: "Guidelines", look: "bold" }]);
  });
  it("stops at a sample that lacks a column, and at items that are not in their order", () => {
    const lacking = Object.fromEntries(Object.entries(sample[0]).filter(([column]) => column !== "claim_date"));
    expect(() => annotationSheets([lacking], "")).toThrow(/lacks the column\(s\) claim_date/);
    expect(() => annotationSheets([row(1), row(5)], "")).toThrow(/row 3 is item 5, not 2/);
  });
  it("reads back as the sample, cell for cell, a text that starts with = among them", () => {
    const back = recordsOf(writeWorkbook(annotationSheets(sample, "# Guidelines\n")), [...ITEM_COLUMNS]);
    expect(back!.sheet).toBe("Items");
    expect(back!.records).toEqual(sample);
  });
  it("is read by the scoring script's reader when filled in, and stands for its labels whatever its bytes", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "er-review-"));
    try {
      const filled = sample.map((r, i) => ({ ...r, annotator_label: i ? "OPEN" : "SETTLED", source_supports: i ? "" : "YES", notes: i ? "" : "a note" }));
      const a = path.join(dir, "a.xlsx"), b = path.join(dir, "b.xlsx"), c = path.join(dir, "c.xlsx"), csv = path.join(dir, "labels.csv");
      fs.writeFileSync(a, writeWorkbook(annotationSheets(filled, "# Guidelines\n")));
      fs.writeFileSync(b, writeWorkbook(annotationSheets(filled, "# Guidelines\n\nAnother line, so that the bytes differ.\n")));
      fs.writeFileSync(c, writeWorkbook(annotationSheets(filled.map((r, i) => (i ? { ...r, annotator_label: "CONTESTED" } : r)), "# Guidelines\n")));
      const required = ["claim_id", "annotator_label", "source_supports"];
      expect(readTable(a, required).map((r) => [r.claim_id, r.annotator_label, r.source_supports, r.notes])).toEqual([["c1", "SETTLED", "YES", "a note"], ["c2", "OPEN", "", ""]]);
      expect(fs.readFileSync(a).equals(fs.readFileSync(b))).toBe(false);
      expect(labelsChecksum(a)).toBe(labelsChecksum(b));
      expect(labelsChecksum(c)).not.toBe(labelsChecksum(a));
      fs.writeFileSync(csv, "claim_id,annotator_label,source_supports\r\nc1,SETTLED,YES\r\n");
      expect(labelsChecksum(csv)).toBe(sha256(csv));
      expect(readTable(csv, required)).toEqual([{ claim_id: "c1", annotator_label: "SETTLED", source_supports: "YES" }]);
      expect(() => readTable(a, ["no_such_column"])).toThrow(/no sheet whose first row names the columns no_such_column/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the page of references to check", () => {
  const entries = parseBib([
    "@online{src_a,", "  author = {{Ministry of Justice}},", "  title = {The Legal Portal},", "  year = {2026},", "  url = {https://example.org/portal},",
    "  note = {[UNVERIFIED \u{2014} Robert to check] The address answered 403 to the check's client.}", "}",
    "@article{b_two,", "  author = {Doe, Jane},", "  title = {A Paper},", "  year = {2024},", "  doi = {10.1234/abc}", "}",
    "@online{c_three,", "  title = {A Page},", "  year = {2025},", "  url = {https://example.org/page}", "}",
    "@online{d_four,", "  title = {A Fourth},", "  year = {2023}", "}", "",
  ].join("\n"));
  const check: CheckRow[] = [
    { key: "src_a", reason: "HTTP 403", fetchedOn: "2026-12-20", identifier: "https://example.org/portal", answer: "403", verified: "no" },
    { key: "b_two", reason: "no answer", fetchedOn: "2026-12-21", identifier: "10.1234/abc", answer: "", verified: "no" },
    { key: "c_three", reason: "", fetchedOn: "2026-12-20", identifier: "https://example.org/page", answer: "200", verified: "yes" },
    { key: "d_four", reason: "HTTP 503", fetchedOn: "2026-12-20", identifier: "https://example.org/four", answer: "503", verified: "no" },
  ];
  const manuscript = "A sentence [@b_two; @src_a] and a key in code " + TICK + "[@code_key]" + TICK + ". <!-- [@in_a_comment] --> Again [@src_a] and [@c_three.]\n";
  it("numbers the references in the order in which the manuscript first cites them", () => {
    expect(citationOrder(manuscript)).toEqual(["b_two", "src_a", "c_three"]);
  });
  it("lists the ones not confirmed: what the entry says, a link, what the check met, and the number in the list", () => {
    const page = referencesToCheck(entries, check, manuscript);
    expect(page).toContain("3 of the 4 references could not be confirmed");
    expect(page).toContain("## 1. The Legal Portal\n\n- As the entry has it: Ministry of Justice. The Legal Portal. 2026.\n- Link: <https://example.org/portal>\n- What the check met on 2026-12-20: The address answered 403 to the check's client.\n- In the manuscript: reference 2 of the list (key " + TICK + "src_a" + TICK + ").");
    expect(page).toContain("## 2. A Paper\n\n- As the entry has it: Doe, Jane. A Paper. 2024.\n- Link: <https://doi.org/10.1234/abc>\n- What the check met on 2026-12-21: no answer.\n- In the manuscript: reference 1 of the list (key " + TICK + "b_two" + TICK + ").");
    expect(page).toContain("## 3. A Fourth\n\n- As the entry has it: A Fourth. 2023.\n- Link: <https://example.org/four>\n- What the check met on 2026-12-20: HTTP 503.\n- In the manuscript: not cited (key " + TICK + "d_four" + TICK + ").");
    expect(page).not.toContain("A Page");
    expect(page).toContain("**How to answer.**");
  });
  it("stops at a row of the check that names no entry", () => {
    expect(() => referencesToCheck(entries, [{ ...check[0], key: "nope" }], manuscript)).toThrow(/names nope, which references.bib does not have/);
  });
});

describe("the page of candidates for Figure 2", () => {
  const source = [
    "# Candidates for Figure 2", "", "Written by " + TICK + "scripts/paper/figures/fig2_candidates.ts" + TICK + " on 2026-12-25.", "",
    "Six candidates passed the tests. To pick, put three claim ids into " + TICK + "docs/paper/figures/fig2-pick.json" + TICK + ".", "",
    "### Candidate 1", "", "A court doctrine.", "", "### Candidate 2", "", "A treaty.", "", "### Candidate 3", "", "A designation.", "",
  ].join("\n");
  it("says at its head how to answer, and drops the two places that speak of files; every other line stays", () => {
    const out = figure2ForReview(source);
    expect(out.startsWith("# Candidates for Figure 2\n\n**How to answer.** Answer in the chat with the numbers of three of the 3 candidates below")).toBe(true);
    expect(out).not.toMatch(/Written by|To pick|fig2-pick\.json/);
    expect(out).toContain("\nSix candidates passed the tests.\n");
    const kept = source.split("\n").filter((l) => l && !/^Written by|To pick/.test(l));
    for (const l of kept) expect(out.split("\n"), l).toContain(l);
  });
  it("stops if a place it drops is not there exactly once, at fewer than three candidates, and at a page without its title", () => {
    expect(() => figure2ForReview(source.replace(/^Written by[^\n]*\n\n/m, ""))).toThrow(/the generator's line .* is not there exactly once/);
    expect(() => figure2ForReview(source + "\nAgain. To pick, put three claim ids into a file.\n")).toThrow(/To pick, put three claim ids into .* is not there exactly once/);
    expect(() => figure2ForReview(source.replace("### Candidate 3", "### Another heading"))).toThrow(/fewer than three candidates/);
    expect(() => figure2ForReview(source.replace("# Candidates for Figure 2\n\n", ""))).toThrow(/does not start with its title/);
  });
});

describe("the Word comments of the review copy", () => {
  const who = { author: "A reviewer", date: "2026-12-25T00:00:00Z" };
  it("keeps a wording that the source suggests after a marker, past the removal of comments", () => {
    expect(holdSuggestions("See [ROBERT WRITES: the closing sentence] <!-- suggested: One that says\n  what is left. --> and more."))
      .toBe("See [ROBERT WRITES: the closing sentence]\x02One that says what is left.\x02 and more.");
    const quoted = "The form " + TICK + "[PENDING: x] <!-- suggested: y -->" + TICK + " is quoted.";
    expect(holdSuggestions(quoted)).toBe(quoted);
  });
  it("says in one line what a marker asks for", () => {
    expect(markerNeed("[ROBERT WRITES: the closing sentence.]")).toBe("For you to write: the closing sentence.");
    expect(markerNeed("[ROBERT WRITES: the closing sentence]", "One that says what is left.")).toBe("For you to write: the closing sentence. Suggested wording: One that says what is left.");
    expect(markerNeed("[ROBERT WRITES]")).toBe("For you to write.");
    expect(markerNeed("[ROBERT WRITES: \u{2026}]")).toBe("For you to write.");
    expect(markerNeed("[PENDING: version DOI]")).toBe("Pending: version DOI. Nothing to write here; the value is filled in when it exists.");
    expect(markerNeed("[UNVERIFIED \u{2014} Robert to check: src_a, src_b]")).toBe("Not yet confirmed against its page (src_a, src_b). See references-to-check.pdf and answer \"all good\" or name the ones that are wrong.");
    expect(() => markerNeed("[SOMETHING ELSE]")).toThrow(/not a marker/);
  });
  it("makes each bold marker the range of a comment, with the suggested wording in the comment and not in the text", () => {
    const md = "Text **[PENDING: version DOI]** more **[ROBERT WRITES: x]**\x02Say " + TICK + "a_b" + TICK + ".\x02 end.";
    expect(commentMarkers(md, who)).toBe(
      "Text [Pending\\: version DOI\\. Nothing to write here\\; the value is filled in when it exists\\.]{.comment-start id=\"1\" author=\"A reviewer\" date=\"2026-12-25T00:00:00Z\"}**[PENDING: version DOI]**[]{.comment-end id=\"1\"}" +
      " more [For you to write\\: x\\. Suggested wording\\: Say a\\_b\\.]{.comment-start id=\"2\" author=\"A reviewer\" date=\"2026-12-25T00:00:00Z\"}**[ROBERT WRITES: x]**[]{.comment-end id=\"2\"} end.");
  });
  it("leaves a marker that is quoted in code alone", () => {
    const md = "The form " + TICK + "**[PENDING: x]**" + TICK + " is quoted.";
    expect(commentMarkers(md, who)).toBe(md);
  });
  it("the manuscript as committed: the review copy is the submission copy with a comment at every marker, and nothing else", () => {
    const md = fs.readFileSync("docs/paper/manuscript.md", "utf8");
    const submission = forRendering(md, { picture }), review = forRendering(md, { picture, comments: who });
    const markers = submission.match(/\*\*\[(?:ROBERT WRITES|PENDING|UNVERIFIED)[^\]]*\]\*\*/g) ?? [];
    expect(markers.length).toBeGreaterThan(0);
    expect((review.match(/\{\.comment-start /g) ?? []).length).toBe(markers.length);
    expect((review.match(/\{\.comment-end /g) ?? []).length).toBe(markers.length);
    expect(review).not.toContain("\x02");
    // Without the spans of the comments the two texts are the same, up to the spaces a removed comment leaves and the rule under a table's header.
    const bare = (t: string) => t.replace(/\[(?:\\.|[^\]\\])*\]\{\.comment-start [^}]*\}/g, "").replace(/\[\]\{\.comment-end [^}]*\}/g, "").replace(/^\|[\s:|-]+\|$/gm, "|-|").replace(/[ \t]+/g, " ");
    expect(bare(review)).toBe(bare(submission));
  });
});

describe("the two drivers", () => {
  const common = (f: string) => fs.readFileSync(f, "utf8").match(/^COMMON=\(([\s\S]*?)\)$/m)?.[1].split(/\s+/).filter(Boolean);
  it("give pandoc the same options for the review copy as for the submission copy", () => {
    const build = common("scripts/paper/build-manuscript.sh");
    expect(build).toBeDefined();
    expect(build!.length).toBeGreaterThan(5);
    expect(common("scripts/paper/review-packet.sh")).toEqual(build);
  });
});

describe("docs/paper/review as committed", () => {
  const dir = "docs/paper/review", read = (f: string) => fs.readFileSync(f, "utf8");
  const packet = JSON.parse(read(dir + "/packet.json")) as { files: { name: string; bytes: number; sha256: string }[] };
  it("holds the seven files the owner opens, each the file that packet.json records", () => {
    expect(packet.files.map((f) => f.name)).toEqual(["manuscript.docx", "supplement.pdf", "figure2-candidates.pdf", "references-to-check.pdf", "annotation.xlsx", "decisions.pdf", "manuscript-latex.zip"]);
    for (const f of packet.files) {
      const bytes = fs.readFileSync(dir + "/" + f.name);
      expect(bytes.length, f.name).toBe(f.bytes);
      expect(createHash("sha256").update(bytes).digest("hex"), f.name).toBe(f.sha256);
    }
  });
  it("supplement.pdf is the supplement as rendered", () => {
    expect(fs.readFileSync(dir + "/supplement.pdf").equals(fs.readFileSync("docs/paper/Supplement.pdf"))).toBe(true);
  });
  it("manuscript.docx carries one Word comment for each marker of the manuscript and shows no DRAFT marker", () => {
    const parts = unzip(fs.readFileSync(dir + "/manuscript.docx"));
    const prepared = forRendering(read("docs/paper/manuscript.md"), { picture, comments: { author: "a test", date: "2026-12-25T00:00:00Z" } });
    const asked = (prepared.match(/\{\.comment-start /g) ?? []).length;
    expect(asked).toBeGreaterThan(0);
    expect((parts.get("word/comments.xml")!.toString("utf8").match(/<w:comment /g) ?? []).length).toBe(asked);
    expect(parts.get("word/document.xml")!.toString("utf8")).not.toMatch(/DRAFT: agent|OK: RC|&lt;!--/);
  });
  it("annotation.xlsx is sample.csv cell for cell, in its order, with nothing filled in, and has the two drop-down lists", () => {
    const sample = readCsv("docs/paper/annotation/sample.csv", [...ITEM_COLUMNS]);
    const rows = readTable(dir + "/annotation.xlsx", [...ITEM_COLUMNS]);
    expect(rows.length).toBe(sample.length);
    expect(sample.flatMap((r, i) => ITEM_COLUMNS.filter((c) => (rows[i][c] ?? "") !== (r[c] ?? "")).map((c) => r.item + "/" + c))).toEqual([]);
    expect(rows.filter((r) => r.annotator_label || r.source_supports || r.notes).length).toBe(0);
    const book = fs.readFileSync(dir + "/annotation.xlsx"), sheet = unzip(book).get("xl/worksheets/sheet1.xml")!.toString("utf8");
    expect(sheet).toContain("<dataValidations count=\"2\">");
    expect(sheet).toContain("<formula1>\"" + LABELS.join(",") + "\"</formula1>");
    expect(sheet).toContain("<formula1>\"" + SUPPORT.join(",") + "\"</formula1>");
    expect(readWorkbook(book).map((s) => s.name)).toEqual(["Items", "Guidelines"]);
  });
  it("manuscript-latex.zip holds docs/paper/latex and the figures its text includes, and no file of a class", () => {
    const z = unzip(fs.readFileSync(dir + "/manuscript-latex.zip"));
    for (const f of ["manuscript.tex", "numbers.tex", "references.bib"]) expect(z.get(f)?.equals(fs.readFileSync("docs/paper/latex/" + f)), f).toBe(true);
    const readme = z.get("README.txt")!.toString("utf8");
    expect(readme.startsWith(read("docs/paper/latex/README.txt"))).toBe(true);
    const figures = [...z.keys()].filter((n) => n.startsWith("figures/"));
    expect(figures.length).toBe(4);
    for (const f of figures) expect(z.get(f)!.equals(fs.readFileSync("docs/paper/" + f)), f).toBe(true);
    // The standard article class needs no file beside the text: the zip is these eight files and nothing else.
    expect([...z.keys()].sort()).toEqual(["README.txt", ...figures, "manuscript.tex", "numbers.tex", "references.bib"].sort());
    expect(readme).toContain("\nFiles of this folder: manuscript.tex, numbers.tex, references.bib, README.txt, " + [...figures].sort().join(", ") + ".\n");
    expect(readme).not.toMatch(/sn-jnl|\.bst/);
  });
  it("the page of decisions is a numbered list in which every choice has a recommendation or says how to answer", () => {
    const items = read(dir + "/choices.md").split("\n").filter((l) => /^\d+\. /.test(l));
    expect(items.length).toBeGreaterThan(0);
    items.forEach((l, i) => {
      expect(l.startsWith(String(i + 1) + ". **"), l.slice(0, 40)).toBe(true);
      expect(/\*(?:Recommend|Answer)[^*]*\*$/.test(l.trim()), l.slice(0, 40)).toBe(true);
    });
  });
});
