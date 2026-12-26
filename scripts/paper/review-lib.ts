/**
 * review-lib.ts — the parts of the owner's review packet that are text or cells (docs/paper/decisions.md §1f):
 * the annotation workbook, the list of references to check, and the page of candidates for Figure 2.
 * scripts/paper/review-packet.ts writes the files; scripts/paper/review-packet.sh calls pandoc and the PDF engine.
 * No network, no database. Tested in tests/unit/paper-review.test.ts.
 */
import { LABELS, SUPPORT } from "./annotation-lib";
import { cells } from "./manuscript-lib";
import { type BibEntry, plain } from "./references-lib";
import type { Cell, Sheet } from "./xlsx-lib";

// ── annotation.xlsx ───────────────────────────────────────────────────────────────────────────────────────────

/** The columns of sample.csv in the order the workbook shows them: what the annotator reads first, then what he fills in. */
export const ITEM_COLUMNS = ["item", "claim_text", "claim_date", "source_1", "annotator_label", "source_supports", "notes", "source_2", "source_3", "source_4", "source_5", "source_6", "sources_total", "claim_id"] as const;
const WIDTHS: Record<(typeof ITEM_COLUMNS)[number], number> = { item: 7, claim_text: 70, claim_date: 12, source_1: 44, annotator_label: 17, source_supports: 17, notes: 40, source_2: 30, source_3: 30, source_4: 30, source_5: 30, source_6: 30, sources_total: 9, claim_id: 28 };
const isAddress = (s: string) => /^https?:\/\/\S+$/.test(s.trim());

/** The guidelines as lines of a sheet: no comment, a heading in bold, a table row as one line, the signs of Markdown taken off. */
export function guidelineRows(md: string): Cell[][] {
  const text = md.replace(/<!--[\s\S]*?-->/g, "");
  const out: Cell[][] = [];
  for (const line of text.split("\n")) {
    if (/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line)) continue;
    const heading = line.match(/^(#{1,6}) (.*)$/);
    // A table row is one line, its cells apart; a pipe that the row escapes stays in its cell.
    const row = /^\s*\|.*\|\s*$/.test(line) ? cells(line).join("   |   ") : null;
    const shown = (heading ? heading[2] : row ?? line).replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\x60([^\x60]*)\x60/g, "$1").replace(/\\([|*_\[\]])/g, "$1");
    out.push(shown.trim() === "" ? [] : [{ text: shown.replace(/\s+$/, ""), look: heading ? "bold" : "wrap" }]);
  }
  while (out.length && !out[0].length) out.shift();
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}

/**
 * The two sheets of annotation.xlsx: the items in their nested order, one row each, with a drop-down list in the two
 * columns the annotator fills and each source as a link; and the guidelines. The column names are those of
 * sample.csv, so that annotation-score.ts reads the filled workbook as it reads a filled copy of that file.
 */
export function annotationSheets(sample: readonly Record<string, string>[], guidelinesMd: string): Sheet[] {
  const missing = ITEM_COLUMNS.filter((c) => sample.length && !(c in sample[0]));
  if (missing.length) throw new Error("sample.csv lacks the column(s) " + missing.join(", "));
  sample.forEach((r, i) => { if (Number(r.item) !== i + 1) throw new Error("sample.csv: row " + String(i + 2) + " is item " + r.item + ", not " + String(i + 1) + " (the items go in their nested order)"); });
  const rows: Cell[][] = [ITEM_COLUMNS.map((c) => ({ text: c, look: "header" as const }))];
  for (const r of sample) {
    const linked = Number(r.sources_total) > 0;
    rows.push(ITEM_COLUMNS.map((c): Cell => {
      const v = r[c] ?? "";
      if (c === "item" || c === "sources_total") return Number(v);
      if (c === "claim_text") return { text: v, look: "wrap" };
      if (c === "annotator_label" || c === "notes") return { text: v, look: "entry" };
      if (c === "source_supports") return linked ? { text: v, look: "entry" } : v;
      if (c.startsWith("source_")) return isAddress(v) ? { text: v.trim(), link: v.trim() } : v;
      return v;
    }));
  }
  const last = sample.length + 1, col = (c: (typeof ITEM_COLUMNS)[number]) => ITEM_COLUMNS.indexOf(c);
  return [
    {
      name: "Items", rows, widths: ITEM_COLUMNS.map((c) => WIDTHS[c]), freeze: { rows: 1, columns: 1 }, filter: true,
      choices: [
        { column: col("annotator_label"), fromRow: 2, toRow: last, values: LABELS, title: "Not a label", message: "Choose one of the labels of the list (guidelines, section 3)." },
        { column: col("source_supports"), fromRow: 2, toRow: last, values: SUPPORT, title: "Not an answer", message: "Choose YES, NO or CANNOT_OPEN, and leave the cell empty where the item lists no source." },
      ],
    },
    { name: "Guidelines", rows: guidelineRows(guidelinesMd), widths: [140] },
  ];
}

// ── references-to-check.pdf ───────────────────────────────────────────────────────────────────────────────────

export type CheckRow = { key: string; reason: string; fetchedOn: string; identifier: string; answer: string; verified: string };

/** The keys in the order in which the manuscript first cites them: the numbers of the printed list. */
export function citationOrder(manuscriptMd: string): string[] {
  const text = manuscriptMd.replace(/<!--[\s\S]*?-->/g, " ").replace(/\x60[^\x60\n]*\x60/g, " ");
  const order: string[] = [];
  for (const group of text.matchAll(/\[([^\]]*@[^\]]*)\]/g)) for (const m of group[1].matchAll(/@([A-Za-z][\w:.-]*)/g)) {
    const key = m[1].replace(/[.:]$/, "");
    if (!order.includes(key)) order.push(key);
  }
  return order;
}

/** The references that the check could not confirm, as a page for the owner: what the entry says, the link, what the check met. */
export function referencesToCheck(entries: readonly BibEntry[], check: readonly CheckRow[], manuscriptMd: string): string {
  const open = check.filter((c) => c.verified.trim() !== "yes"), order = citationOrder(manuscriptMd);
  const out = [
    "# References to check", "",
    String(open.length) + " of the " + String(check.length) + " references could not be confirmed when the list was checked: the address refused the check's client, did not answer, or sent it to a page for blocked clients. They may open in a browser.", "",
    "**How to answer.** Open each link. If the page is the source that the entry names, the entry is good. Answer in the chat with \"all good\", or with the numbers of the ones that are wrong and what is wrong.", "",
  ];
  open.forEach((c, i) => {
    const e = entries.find((x) => x.key === c.key);
    if (!e) throw new Error("references-check.csv names " + c.key + ", which references.bib does not have");
    const f = e.fields, number = order.indexOf(c.key) + 1;
    // The entry's own note says in words what the check met; the check's table has the code of the answer.
    const met = plain(f.note ?? "").replace(/^\[UNVERIFIED[^\]]*\]\s*/, "").trim() || c.reason + ".";
    const url = f.url ?? (f.doi ? "https://doi.org/" + f.doi : c.identifier);
    out.push("## " + String(i + 1) + ". " + plain(f.title ?? c.key), "",
      "- As the entry has it: " + [plain(f.author ?? ""), plain(f.title ?? ""), plain(f.year ?? "")].filter(Boolean).join(". ") + ".",
      "- Link: <" + url + ">",
      "- What the check met on " + c.fetchedOn + ": " + met,
      "- In the manuscript: " + (number ? "reference " + String(number) + " of the list" : "not cited") + " (key \x60" + c.key + "\x60).", "");
  });
  return out.join("\n");
}

// ── figure2-candidates.pdf ────────────────────────────────────────────────────────────────────────────────────

/**
 * figure2-candidates.md for the owner's reading: a line at its head says how to answer, and the two places that
 * speak of files go (the generator's own line, and the sentence that tells him to write the pick file himself:
 * he answers with three numbers, decisions.md §1f). Nothing else is changed.
 */
export function figure2ForReview(source: string): string {
  const cut = (text: string, re: RegExp, what: string) => {
    if ((text.match(new RegExp(re.source, "gm")) ?? []).length !== 1) throw new Error("figure2-candidates.md: " + what + " is not there exactly once");
    return text.replace(re, "");
  };
  const md = cut(cut(source, /^Written by [^\n]*\n\n/m, "the generator's line (\"Written by …\")"), / To pick, put three claim ids into [^\n]*$/m, "the sentence \"To pick, put three claim ids into …\"");
  const lines = md.split("\n");
  if (!/^# /.test(lines[0] ?? "")) throw new Error("figure2-candidates.md does not start with its title");
  const candidates = (md.match(/^### Candidate \d+\s*$/gm) ?? []).length;
  if (candidates < 3) throw new Error("figure2-candidates.md lists fewer than three candidates");
  return [lines[0], "",
    "**How to answer.** Answer in the chat with the numbers of three of the " + String(candidates) + " candidates below, for example \"1, 4, 6\". The assistant writes them into the pick file and draws Figure 2 again. Every address below is a link to the page that was read.", "",
    ...lines.slice(1)].join("\n");
}
