/**
 * release-rule-inputs.ts: the two committed inputs of release-rules.ts, read and checked.
 *   docs/paper/retraction-check/results.csv.gz   the retraction check: the group (A to D) of each retracted paper
 *   docs/paper/importer-notes.csv                per importer: what its date means and how its records were selected
 * No database, no network.
 */
import { RETRACTION_GROUPS, type CheckedRetraction, type ImporterNote, type RetractionGroup } from "./release-rules";

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') inQ = false; else cell += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n") { cur.push(cell); rows.push(cur); cur = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur); }
  const [head, ...body] = rows;
  if (!head) return [];
  const bad = body.findIndex((r) => r.length !== head.length);
  if (bad >= 0) throw new Error("line " + (bad + 2) + " has " + body[bad].length + " cells, the header has " + head.length);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const ID = /^[A-Za-z0-9:_.-]+$/;

/** The claims the retraction check put in a group. A claim listed without a group (labelled REVERSED, called retracted by nobody) is left out. */
export function retractionGroups(text: string): CheckedRetraction[] {
  const out: CheckedRetraction[] = [];
  const seen = new Set<string>();
  for (const r of parseCsv(text)) {
    if (!ID.test(r.claimId ?? "")) throw new Error('retraction-check: "' + r.claimId + '" is not a claim id');
    if (seen.has(r.claimId)) throw new Error("retraction-check: the claim " + r.claimId + " is listed twice");
    seen.add(r.claimId);
    const g = r.group ?? "";
    if (g === "") continue;
    if (!(RETRACTION_GROUPS as readonly string[]).includes(g)) throw new Error("retraction-check: the claim " + r.claimId + ' has the group "' + g + '"');
    out.push({ claimId: r.claimId, group: g as RetractionGroup, date: r.date ?? "", precision: r.datePrecision ?? "" });
  }
  return out;
}

/** docs/paper/importer-notes.csv: pipeline, dateMeans, selection, basis. An empty cell means "not recorded"; a filled one names its basis. */
export function importerNotes(text: string): ImporterNote[] {
  const out: ImporterNote[] = [];
  for (const r of parseCsv(text)) {
    if (!ID.test(r.pipeline ?? "")) throw new Error('importer-notes.csv: "' + r.pipeline + '" is not an importer tag');
    if (out.some((x) => x.pipeline === r.pipeline)) throw new Error("importer-notes.csv: " + r.pipeline + " is listed twice");
    const dateMeans = (r.dateMeans ?? "").trim(), selection = (r.selection ?? "").trim();
    if ((dateMeans || selection) && !(r.basis ?? "").trim()) throw new Error("importer-notes.csv: " + r.pipeline + " has an entry and no basis for it");
    out.push({ pipeline: r.pipeline, dateMeans, selection });
  }
  return out;
}
