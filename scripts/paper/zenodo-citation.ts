/**
 * zenodo-citation.ts — the citation line of the release README, the DOI Zenodo
 * reserves for a new-version draft, the description of the record, and the two documents of an export as their
 * templates render now. No network; fillCitation is the only function that writes
 * files (the export's README_DATA.md, DATA_DICTIONARY.md and MANIFEST.json). Used by
 * zenodo-version.ts and tested in tests/unit/paper-export.test.ts.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { renderTemplate, type Profile } from "./export-profile";

export const README = "README_DATA.md";
/**
 * The documents of an export that are renderings of a template of this repository: [template, file of the
 * export]. The same pairs as scripts/paper/export.ts writes (a test compares the two).
 */
export const TEMPLATES = [["docs/paper/data-dictionary.md", "DATA_DICTIONARY.md"], ["docs/paper/README_DATA.md", README]] as const;
const UNFILLED = "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>";
// "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>", or the same line already filled.
const CITATION = /\(version [^)\n]*\)\. Zenodo\. https:\/\/doi\.org\/(?:<VERSION DOI>|\S+)/g;

/** The counts that the description of the record states, each counted from the files of the export. */
export type RecordCounts = { total: number; t1: number; t2: number; linked: number; unlabelled: number };

/**
 * The description of the Zenodo record: the template (docs/paper/zenodo/description.html) with its placeholders
 * filled from the files of the export, on one line. The description states how many claims are linked to a
 * source and how many carry no label, and does not say "each": 2.7 % of the claims of the release have no
 * source and 17 have no label. A placeholder the function does not know stops it, so that none ships unfilled.
 */
export function recordDescription(template: string, c: RecordCounts): string {
  for (const [k, v] of Object.entries(c)) if (!Number.isInteger(v) || v < 0) throw new Error(`description of the record: ${k} is not a count (${v})`);
  if (c.total === 0 || c.linked > c.total || c.t1 > c.t2 || c.t2 > c.total || c.unlabelled > c.total) throw new Error("description of the record: the counts do not fit one another");
  const n = (v: number) => v.toLocaleString("en-US");
  const values: Record<string, string> = {
    claims: n(c.total), t1: n(c.t1), t2: n(c.t2), linked: n(c.linked), unlabelled: n(c.unlabelled),
    linkedShare: ((100 * c.linked) / c.total).toFixed(2),
  };
  return template
    .replace(/\{\{(\w+)\}\}/g, (m, k: string) => {
      if (!(k in values)) throw new Error(`description of the record: the template has a placeholder that is not known, ${m}`);
      return values[k];
    })
    .replace(/\n/g, "");
}

/** The citation line as README_DATA.md has it now; throws unless there is exactly one. */
export function citationLine(readme: string): string {
  const found = readme.match(CITATION) ?? [];
  if (found.length !== 1) throw new Error(`${README}: expected one citation line "(version …). Zenodo. https://doi.org/…", found ${found.length}`);
  return found[0];
}

/** README text with the citation line carrying this version and DOI. */
export function withCitation(readme: string, version: string, doi: string): string {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`version "${version}" is not of the form 2.0.0`);
  if (!/^10\.\d{4,9}\/zenodo\.\d+$/.test(doi)) throw new Error(`"${doi}" is not a Zenodo DOI`);
  citationLine(readme);
  return readme.replace(CITATION, `(version ${version}). Zenodo. https://doi.org/${doi}`);
}

/** The lines of `a` that are not in `b` and the lines of `b` that are not in `a`, each in its order (longest common subsequence of lines). */
export function lineDiff(a: string, b: string): { removed: string[]; added: string[] } {
  const x = a.split("\n"), y = b.split("\n");
  // common[i][j] = length of the longest common subsequence of x[i..] and y[j..]
  const common = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) {
    common[i][j] = x[i] === y[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  const removed: string[] = [], added: string[] = [];
  let i = 0, j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { i++; j++; }
    else if (common[i + 1][j] >= common[i][j + 1]) removed.push(x[i++]);
    else added.push(y[j++]);
  }
  removed.push(...x.slice(i));
  added.push(...y.slice(j));
  return { removed, added };
}

/** A document of the export as its template renders now. */
export type Rendered = { name: string; template: string; text: string; bytesNow: number; changes: boolean; removed: string[]; added: string[] };

/**
 * The two documents of the export as their templates render now, filled with the counts the export recorded of its
 * own files (MANIFEST.json → profile): the operation scripts/paper/export.ts performs, on the documents alone. Reads
 * only. `changes` says whether the rendering differs from the file in the export once a citation line that was
 * filled before is set aside; `removed` and `added` are the lines that differ. `root` is the repository.
 */
export function renderedDocuments(dir: string, root = "."): Rendered[] {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8")) as { profile?: Profile };
  if (!manifest.profile) throw new Error("MANIFEST.json has no profile: the documents cannot be rendered from it");
  const unfilled = (t: string) => t.replace(CITATION, UNFILLED);
  return TEMPLATES.map(([template, name]) => {
    const text = renderTemplate(fs.readFileSync(path.join(root, template), "utf8"), manifest.profile!, template);
    const now = fs.readFileSync(path.join(dir, name), "utf8");
    const { removed, added } = lineDiff(unfilled(now), unfilled(text));
    return { name, template, text, bytesNow: Buffer.byteLength(now), changes: removed.length + added.length > 0, removed, added };
  });
}

/**
 * The DOI Zenodo reserved for a draft. Zenodo DOIs are 10.5281/zenodo.<record id>; the draft must
 * report exactly that (metadata.prereserve_doi.doi, or doi), and it must not be the DOI of the
 * version being replaced or of the concept record.
 */
export function reservedDoi(draft: { id?: unknown; doi?: unknown; metadata?: { prereserve_doi?: { doi?: unknown }; doi?: unknown } }, taken: string[]): string {
  if (!/^\d+$/.test(String(draft.id ?? ""))) throw new Error("the draft has no numeric id");
  const expected = `10.5281/zenodo.${draft.id}`;
  const reported = [draft.metadata?.prereserve_doi?.doi, draft.doi, draft.metadata?.doi].find((d): d is string => typeof d === "string" && d !== "");
  if (!reported) throw new Error(`draft ${draft.id} reports no reserved DOI (looked at metadata.prereserve_doi.doi, doi, metadata.doi)`);
  if (reported !== expected) throw new Error(`draft ${draft.id} reports DOI ${reported}; expected ${expected}`);
  if (taken.includes(expected)) throw new Error(`${expected} is the DOI of an existing record, not of a new draft`);
  return expected;
}

/**
 * A file that goes into the Zenodo record beside the files of the export and is not one of them: the supplement
 * to the paper, which is rendered after the export. The manifest lists it in its "zenodo" block, not in "files".
 */
export type RecordDocument = { name: string; bytes: number; sha256: string; what: string };
export function documentOf(file: string, what: string): RecordDocument {
  const body = fs.readFileSync(file);
  return { name: path.basename(file), bytes: body.length, sha256: createHash("sha256").update(body).digest("hex"), what };
}

/**
 * Write the citation into the export's README and bring MANIFEST.json up to date: the README's
 * size and checksum, and a "zenodo" block naming the version, its DOI, the draft, and the documents
 * that are uploaded beside the files of the export (name, size, checksum).
 *
 * `rendered` (from renderedDocuments) are the documents of the export as their templates render now: each is
 * written in place of the file in the export, the README before its citation is filled, and the manifest gets
 * the size and checksum of each. `renderedAt` is the commit the templates were read at, and is required with them.
 * Every check is made before the first write.
 */
export function fillCitation(
  dir: string, version: string, doi: string, conceptDoi: string, draftUrl: string, documents: RecordDocument[] = [],
  rendered: Pick<Rendered, "name" | "template" | "text">[] = [], renderedAt?: string,
) {
  const readmePath = path.join(dir, README), manifestPath = path.join(dir, "MANIFEST.json");
  const texts = new Map(rendered.map((r) => [r.name, r.text]));
  const text = withCitation(texts.get(README) ?? fs.readFileSync(readmePath, "utf8"), version, doi);
  texts.set(README, text);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    files: { path: string; bytes: number; sha256: string }[];
    zenodo?: { version: string; doi: string; conceptDoi: string; draft: string; documents?: RecordDocument[]; renderedDocuments?: { commit: string; documents: { name: string; template: string }[] } };
  };
  const unlisted = [...texts.keys()].find((name) => !manifest.files.some((f) => f.path === name));
  if (unlisted) throw new Error(`${unlisted} is not listed in MANIFEST.json`);
  const clash = documents.find((d) => d.name === "MANIFEST.json" || manifest.files.some((f) => f.path === d.name));
  if (clash) throw new Error(`${clash.name} is the name of a file of the export; a document of the record needs a name of its own`);
  if (rendered.length && !/^[0-9a-f]{7,40}$/.test(renderedAt ?? "")) throw new Error("documents rendered again need the commit their templates were read at");
  for (const [name, body] of texts) {
    fs.writeFileSync(path.join(dir, name), body);
    const entry = manifest.files.find((f) => f.path === name)!;
    entry.bytes = Buffer.byteLength(body);
    entry.sha256 = createHash("sha256").update(body).digest("hex");
  }
  manifest.zenodo = {
    version, doi, conceptDoi, draft: draftUrl,
    ...(documents.length ? { documents } : {}),
    ...(rendered.length ? { renderedDocuments: { commit: renderedAt!, documents: rendered.map((r) => ({ name: r.name, template: r.template })) } } : {}),
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
