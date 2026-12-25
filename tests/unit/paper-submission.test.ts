/**
 * The submission folder (docs/paper/submission/) and the final consistency pass (scripts/paper/submission-lib.ts,
 * run by submission-package.ts and submission-check.ts).
 *
 * Three things are held here:
 *   1. the copies in the folder are the rendered manuscript and the figure files as they stand, byte for byte,
 *      and the list in the folder's README is current, so that no older file can be uploaded by mistake;
 *   2. the pass says "fails" for what is wrong and "open" for what waits for the author, on made-up texts, and
 *      no item fails on the manuscript and the supplement as committed;
 *   3. the two documents of the folder that quote numbers (the covering letter, the reviewer questions) pass the
 *      manuscript checker against the figures table, and the letter stays within its 250 words.
 *
 * The texts below are made up for the tests. To drop this file together with the folder's tooling, delete it
 * with scripts/paper/submission-lib.ts, submission-package.ts and submission-check.ts, and take the last step
 * out of scripts/paper/build-manuscript.sh and scripts/paper/figures/make-all.sh.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { checkManuscript, readFigures } from "../../scripts/paper/manuscript-lib";
import {
  COPIES, FOLDER, PRIORITY, SECTION_ORDER, bibKeys, consistencyPass, copiesList, copiesProblems, phraseCounts, renderPass,
  withCopiesList, writeCopies, type Item, type PassInput,
} from "../../scripts/paper/submission-lib";

const BEGIN = "<!-- BEGIN FILES by scripts/paper/submission-package.ts: do not edit between the markers -->";
const END = "<!-- END FILES -->";

// ── 1. The copies ───────────────────────────────────────────────────────────────────────────────────────────

/** A folder with a small file for every source of a copy, and a README with the two markers. */
function madeUpRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "paper-submission-"));
  for (const c of COPIES) {
    fs.mkdirSync(path.dirname(path.join(root, c.from)), { recursive: true });
    fs.writeFileSync(path.join(root, c.from), `content of ${c.from}\n`);
  }
  fs.mkdirSync(path.join(root, FOLDER), { recursive: true });
  fs.writeFileSync(path.join(root, FOLDER, "README.md"), `# Package\n\n${BEGIN}\n${END}\n\nText after the list.\n`);
  return root;
}

describe("the copies of the submission folder", () => {
  it("copies every file, writes the list between the markers, and then finds nothing wrong", () => {
    const root = madeUpRoot();
    try {
      expect(copiesProblems(root).length).toBeGreaterThan(0);
      const written = writeCopies(root);
      expect(written).toEqual([...COPIES.map((c) => c.as), "README.md (the list of files)"]);
      expect(copiesProblems(root)).toEqual([]);
      expect(writeCopies(root)).toEqual([]);
      const readme = fs.readFileSync(path.join(root, FOLDER, "README.md"), "utf8");
      expect(readme).toContain(copiesList(root));
      expect(readme.startsWith("# Package\n\n")).toBe(true);
      expect(readme.endsWith(`${END}\n\nText after the list.\n`)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports a copy that is older than its source, and names the command that puts it right", () => {
    const root = madeUpRoot();
    try {
      writeCopies(root);
      fs.writeFileSync(path.join(root, "docs/paper/manuscript.pdf"), "rendered again\n");
      const problems = copiesProblems(root);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(`${FOLDER}/manuscript.pdf is not docs/paper/manuscript.pdf as it stands`);
      expect(problems[0]).toContain("npx tsx scripts/paper/submission-package.ts");
      expect(writeCopies(root)).toEqual(["manuscript.pdf", "README.md (the list of files)"]);
      expect(copiesProblems(root)).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports a missing copy, a figure file that is not of the package, and a list that was edited", () => {
    const root = madeUpRoot();
    try {
      writeCopies(root);
      fs.rmSync(path.join(root, FOLDER, "manuscript.docx"));
      expect(copiesProblems(root).join("\n")).toContain(`${FOLDER}/manuscript.docx does not exist`);
      writeCopies(root);
      fs.writeFileSync(path.join(root, FOLDER, "figures", "fig9-old.png"), "x");
      expect(copiesProblems(root).join("\n")).toContain(`${FOLDER}/figures/fig9-old.png is not a file of the package`);
      fs.rmSync(path.join(root, FOLDER, "figures", "fig9-old.png"));
      const readme = path.join(root, FOLDER, "README.md");
      fs.writeFileSync(readme, fs.readFileSync(readme, "utf8").replace("Figure 1, vector", "Figure 1"));
      expect(copiesProblems(root).join("\n")).toContain("the list of files");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a README that has no place for the list", () => {
    expect(() => withCopiesList("# Package\n\nNo markers here.\n", "| a |")).toThrow(/no place for the list/);
    expect(withCopiesList(`a\n${BEGIN}\nold list\n${END}\nb\n`, "| new |")).toBe(`a\n${BEGIN}\n\n| new |\n\n${END}\nb\n`);
  });

  it("holds for the folder as committed: every copy is its source, and the list in the README is current", () => {
    expect(copiesProblems()).toEqual([]);
  });

  it("is refreshed by the two scripts that write the sources of the copies, as their last step", () => {
    for (const script of ["scripts/paper/build-manuscript.sh", "scripts/paper/figures/make-all.sh"]) {
      const lines = fs.readFileSync(script, "utf8").split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));
      expect(lines.at(-1), script).toContain("scripts/paper/submission-package.ts");
    }
  });
});

// ── 2. The consistency pass ─────────────────────────────────────────────────────────────────────────────────

const FIGURES_MD = `# Figures

<!-- BEGIN GENERATED by a test: do not edit -->

## A. Accounting

| id | figure | value | basis | source | section |
|---|---|---|---|---|---|
| A-1 | Claims | 1,690,270 | release | manifest | Methods |
| T-1 | T2 | 34,434 | release | x | Methods |
| T-2 | T1 | 15,723 | release | x | Methods |
| MTH-33 | The commit of the code that exported the release | abc1234 · yes | release | manifest | Code Availability |

<!-- END GENERATED -->
`;

const section = (name: string) =>
  name === "Methods" ? `## Methods\n\n<!-- DRAFT: agent -->\nThe corpus holds 1,690,270 rows. <!-- fig: A-1 --> A register is read by an importer [@key_a].`
  : name === "Figure legends" ? `## Figure legends\n\n<!-- DRAFT: agent -->\n**Figure 1. The two layers.** Drawn by a script.`
  : name === "Code Availability" ? `## Code Availability\n\n<!-- DRAFT: agent -->\nThe release was exported by the code at commit \`abc1234\`. <!-- fig: MTH-33 -->`
  : name === "Data Records" ? `## Data Records\n\n<!-- DRAFT: agent -->\nThe files are listed in Table 1 [@key_b].\n\n<!-- DRAFT: agent -->\n**Table 1.** The files.`
  : `## ${name}\n\n<!-- DRAFT: agent -->\nA sentence of the section, with the first row named as an ordinal.`;
const MANUSCRIPT = `# A small corpus of records with dated changes\n\n${SECTION_ORDER.map(section).join("\n\n")}\n`;
const SUPPLEMENT = `# Supplement\n\n## Supplementary Note 1. Sources\n\n<!-- DRAFT: agent -->\nThe sources are listed by importer.\n`;
const BIB = `@article{key_a,\n  title = {A},\n}\n\n@online{key_b,\n  title = {B},\n}\n`;
const CHECK = `key,kind,url,title_found,verified\nkey_a,article,https://example.org/a,A,yes\nkey_b,online,https://example.org/b,B,yes\n`;
const base: PassInput = { manuscript: MANUSCRIPT, supplement: SUPPLEMENT, figures: FIGURES_MD, bib: BIB, referencesCheck: CHECK };
const pass = (change: Partial<PassInput> = {}) => new Map(consistencyPass({ ...base, ...change }).map((i) => [i.id, i]));
const state = (change: Partial<PassInput>, id: string) => pass(change).get(id)!.state;
const inManuscript = (from: string, to: string) => {
  expect(MANUSCRIPT.split(from).length, `"${from}" stands once in the made-up manuscript`).toBe(2);
  return { manuscript: MANUSCRIPT.replace(from, to) };
};

describe("consistencyPass, on made-up texts", () => {
  it("lets every item hold on a text that keeps the rules, and leaves open only what waits for the author", () => {
    const items = pass();
    expect([...items.keys()]).toEqual(["numbers", "export-commit", "title", "abstract", "methods", "phrases-manuscript", "phrases-supplement", "first", "rules",
      "sections", "figures", "citations", "references", "draft", "robert-writes", "pending"]);
    const notHolding = [...items.values()].filter((i) => i.state !== "holds").map((i) => [i.id, i.state]);
    expect(notHolding).toEqual([["draft", "open"]]);
    expect(items.get("draft")!.found).toContain("manuscript: 14 DRAFT");
  });

  it("holds once the author has replaced every DRAFT marker", () => {
    const ok = { manuscript: MANUSCRIPT.replaceAll("<!-- DRAFT: agent -->", "<!-- OK: RC -->"), supplement: SUPPLEMENT.replaceAll("<!-- DRAFT: agent -->", "<!-- OK: RC -->") };
    expect([...pass(ok).values()].every((i) => i.state === "holds")).toBe(true);
  });

  it("fails a number that no cited row carries, in the manuscript or in the supplement", () => {
    expect(state(inManuscript("1,690,270 rows", "1,690,271 rows"), "numbers")).toBe("fails");
    expect(state({ supplement: SUPPLEMENT.replace("listed by importer", "listed by 173 importers") }, "numbers")).toBe("fails");
  });

  it("fails a commit of the export that the row of the manifest does not carry, and a manuscript that names none", () => {
    expect(state({}, "export-commit")).toBe("holds");
    expect(state(inManuscript("commit `abc1234`", "commit `def5678`"), "export-commit")).toBe("fails");
    expect(state(inManuscript("at commit `abc1234`", "as the manifest records"), "export-commit")).toBe("fails");
  });

  it("fails a title with a colon, a parenthesis, a barred word, the dataset's name, or more than 110 characters", () => {
    const title = "# A small corpus of records with dated changes";
    for (const t of ["# A small corpus: records with dated changes", "# A small corpus (records) with dated changes", "# A novel corpus of records with dated changes",
      "# An open corpus of records with dated changes", "# Epistemic Receipts, a corpus of records with dated changes", `# A small corpus of records ${"with dated changes ".repeat(5)}`.trim()]) {
      expect(state(inManuscript(title, t), "title"), t).toBe("fails");
    }
    expect(state({}, "title")).toBe("holds");
  });

  it("fails an abstract over 170 words, one with an address, and one with a marker left in it", () => {
    const sentence = "A sentence of the section, with the first row named as an ordinal.";
    const abstract = `## Abstract\n\n<!-- DRAFT: agent -->\n${sentence}`;
    const withText = (text: string) => inManuscript(abstract, `## Abstract\n\n<!-- DRAFT: agent -->\n${text}`);
    expect(state(withText("word ".repeat(171).trim()), "abstract")).toBe("fails");
    expect(state(withText("word ".repeat(170).trim()), "abstract")).toBe("holds");
    expect(state(withText("The files are at https://example.org/data for download."), "abstract")).toBe("fails");
    expect(state(withText("The files are public. [PENDING: version DOI]"), "abstract")).toBe("fails");
  });

  it("fails Methods at 3,000 words", () => {
    const methods = "A register is read by an importer [@key_a].";
    expect(state(inManuscript(methods, `${methods} ${"word ".repeat(2985).trim()}`), "methods")).toBe("holds");
    expect(state(inManuscript(methods, `${methods} ${"word ".repeat(2995).trim()}`), "methods")).toBe("fails");
  });

  it("fails a phrase the handoff keeps out of the paper when it stands in the running text", () => {
    const legend = "Drawn by a script.";
    for (const phrase of ["a hand-curated set", "the 241,501 curves", "an independent source", "a robust result", "the change names a source of its own", "we read the pages"]) {
      const found = pass(inManuscript(legend, `Drawn by a script, ${phrase}.`));
      // "241,501" is also a number without a row; the item on phrases is what is looked at here.
      expect(found.get("phrases-manuscript")!.state, phrase).toBe("fails");
    }
    expect(state(inManuscript(legend, "Drawn by a script; the change names a dated source of its own."), "phrases-manuscript")).toBe("holds");
    expect(state({ supplement: SUPPLEMENT.replace("listed by importer", "listed by a human-curated table") }, "phrases-supplement")).toBe("fails");
  });

  it("fails \"first\" as a claim of priority and lets the ordinal stand", () => {
    const legend = "Drawn by a script.";
    expect(state(inManuscript(legend, "This is the first dataset of dated changes."), "first")).toBe("fails");
    expect(state(inManuscript(legend, "The corpus is the first to link them."), "first")).toBe("fails");
    expect(state(inManuscript(legend, "The first history row is the status assigned at ingest."), "first")).toBe("holds");
    expect(PRIORITY.test("the first open cross-domain corpus")).toBe(true);
    expect(PRIORITY.test("the first n are a stratified sample")).toBe(false);
  });

  it("fails a block without a status marker, and T2 named without T1", () => {
    expect(state(inManuscript("<!-- DRAFT: agent -->\n**Figure 1.", "**Figure 1."), "rules")).toBe("fails");
    expect(state(inManuscript("Drawn by a script.", "34,434 claims are in T2. <!-- fig: T-1 -->"), "rules")).toBe("fails");
    expect(state(inManuscript("Drawn by a script.", "34,434 claims are in T2 and 15,723 in T1. <!-- fig: T-1, T-2 -->"), "rules")).toBe("holds");
  });

  it("fails a section the journal takes on its form, and sections out of the journal's order", () => {
    expect(state({ manuscript: `${MANUSCRIPT}\n## Acknowledgements\n\n<!-- DRAFT: agent -->\nThanks.\n` }, "sections")).toBe("fails");
    const swapped = MANUSCRIPT.replace(section("Funding"), "§").replace(section("AI Declaration"), section("Funding")).replace("§", section("AI Declaration"));
    expect(state({ manuscript: swapped }, "sections")).toBe("fails");
  });

  it("fails a legend over 350 words and a manuscript without a legend", () => {
    expect(state(inManuscript("Drawn by a script.", `Drawn by a script. ${"word ".repeat(350).trim()}`), "figures")).toBe("fails");
    expect(state(inManuscript("**Figure 1. The two layers.** Drawn by a script.", "No legend yet."), "figures")).toBe("fails");
  });

  it("fails a citation without an entry and an entry that is not cited", () => {
    expect(state(inManuscript("[@key_b]", "[@key_c]"), "citations")).toBe("fails");
    expect(state({ bib: `${BIB}\n@misc{key_z,\n  title = {Z},\n}\n`, referencesCheck: `${CHECK}key_z,misc,https://example.org/z,Z,yes\n` }, "citations")).toBe("fails");
    expect(bibKeys(BIB)).toEqual(["key_a", "key_b"]);
  });

  it("leaves a reference that was not confirmed open, and fails one that the check does not hold at all", () => {
    const open = pass({ referencesCheck: CHECK.replace("B,yes", "B,no") }).get("references")!;
    expect(open.state).toBe("open");
    expect(open.found).toContain("1 of 2 confirmed · not confirmed: key_b");
    expect(state({ referencesCheck: CHECK.replace(/key_b[^\n]*\n/, "") }, "references")).toBe("fails");
  });

  it("leaves the author's markers open and counts them", () => {
    const found = pass(inManuscript("Drawn by a script.", "Drawn by a script. [ROBERT WRITES: one sentence] [PENDING: version DOI]"));
    expect(found.get("robert-writes")!.state).toBe("open");
    expect(found.get("robert-writes")!.found).toContain("manuscript 1 ");
    expect(found.get("pending")!.state).toBe("open");
  });

  it("counts a phrase in the running text, reports one in a table as data, and passes over code and comments", () => {
    const md = `# T\n\n## S\n\n<!-- DRAFT: agent -->\nA novel idea and another novel one. The column \`novelty\` and \`novel\` in code.\n\n<!-- a comment with novel in it -->\n\n<!-- DRAFT: agent -->\n| importer | name |\n|---|---|\n| law | settling curves |\n`;
    const counts = new Map(phraseCounts(md).map((c) => [c.phrase, c]));
    expect(counts.get("novel")).toMatchObject({ prose: 2, tables: 0 });
    expect(counts.get("settling curve")).toMatchObject({ prose: 0, tables: 1 });
    expect(counts.get("hand-curated")).toMatchObject({ prose: 0, tables: 0, lines: [] });
  });

  it("prints the pass as a table with one row for each item and its state", () => {
    const items: Item[] = [{ id: "a", what: "x | y", found: "1", state: "holds" }, { id: "b", what: "z", found: "2", state: "open" }];
    expect(renderPass(items).split("\n")).toEqual(["| Item | What has to hold | Found | State |", "|---|---|---|---|", "| a | x \\| y | 1 | **holds** |", "| b | z | 2 | **open** |"]);
  });
});

// ── 3. The files as committed ───────────────────────────────────────────────────────────────────────────────

const P = "docs/paper";
const read = (f: string) => fs.readFileSync(`${P}/${f}`, "utf8");

describe("the manuscript and the supplement as committed", () => {
  const items = consistencyPass({ manuscript: read("manuscript.md"), supplement: read("supplement.md"), figures: read("figures-for-paper.md"),
    bib: read("references.bib"), referencesCheck: read("references-check.csv") });

  it("have no item of the final consistency pass that fails", () => {
    expect(items.filter((i) => i.state === "fails").map((i) => `${i.id}: ${i.found}`)).toEqual([]);
  });

  it("leave open only what waits for the author: references to confirm, DRAFT markers, his sentences, pending values", () => {
    const open = items.filter((i) => i.state === "open").map((i) => i.id);
    expect(open.filter((id) => !["references", "draft", "robert-writes", "pending"].includes(id))).toEqual([]);
  });
});

describe("the documents of the submission folder", () => {
  const figures = readFigures(read("figures-for-paper.md"));
  const letter = read("submission/cover-letter.md"), questions = read("submission/reviewer-questions.md");

  it("cover-letter.md passes the manuscript checker and stays within 250 words", () => {
    const report = checkManuscript(letter, figures);
    expect(report.errors).toEqual([]);
    expect(report.sections.map((s) => s.name)).toEqual(["Letter"]);
    expect(report.sections[0].words).toBeLessThanOrEqual(250);
    expect(report.blocks.draft + report.blocks.ok).toBeGreaterThan(0);
  });

  it("cover-letter.md names areas of expertise and no person as a reviewer", () => {
    expect(letter).toMatch(/Reviewers could come from/);
    expect(letter).not.toMatch(/\b(?:Dr|Prof|Professor)\b\.?/);
  });

  it("reviewer-questions.md passes the manuscript checker", () => {
    expect(checkManuscript(questions, figures).errors).toEqual([]);
  });

  it("reviewer-questions.md has ten numbered questions, each with the paper's answer, where it stands and what is open", () => {
    const ten = questions.slice(questions.indexOf("\n## The ten questions"), questions.indexOf("\n## Further questions"));
    const parts = ten.split(/^### /m).slice(1);
    expect(parts.map((p) => p.match(/^(\d+)\. /)?.[1])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    for (const p of parts) {
      const head = p.split("\n")[0];
      expect(head, "a heading of the ten asks a question").toContain("?");
      for (const lead of ["**The paper's answer.**", "**Where it stands.**", "**What is open.**"]) expect(p.split(lead).length, `${head}: ${lead}`).toBe(2);
    }
    expect(questions).toContain("\n## Reviewer expertise areas\n");
  });

  it("README.md names every document of the folder", () => {
    const readme = read("submission/README.md");
    const documents = fs.readdirSync(`${P}/submission`).filter((f) => f.endsWith(".md") && f !== "README.md");
    expect(documents.length).toBeGreaterThanOrEqual(5);
    for (const f of documents) expect(readme, f).toContain(`\`${f}\``);
  });
});
