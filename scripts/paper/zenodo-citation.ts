/**
 * zenodo-citation.ts — the citation line of the release README and the DOI Zenodo
 * reserves for a new-version draft. No network; fillCitation is the only function
 * that touches files (the export's README_DATA.md and MANIFEST.json). Used by
 * zenodo-version.ts and tested in tests/unit/paper-export.test.ts.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";

export const README = "README_DATA.md";
// "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>", or the same line already filled.
const CITATION = /\(version [^)\n]*\)\. Zenodo\. https:\/\/doi\.org\/(?:<VERSION DOI>|\S+)/g;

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
 * Write the citation into the export's README and bring MANIFEST.json up to date: the README's
 * size and checksum, and a "zenodo" block naming the version, its DOI and the draft.
 */
export function fillCitation(dir: string, version: string, doi: string, conceptDoi: string, draftUrl: string) {
  const readmePath = path.join(dir, README), manifestPath = path.join(dir, "MANIFEST.json");
  const text = withCitation(fs.readFileSync(readmePath, "utf8"), version, doi);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    files: { path: string; bytes: number; sha256: string }[];
    zenodo?: { version: string; doi: string; conceptDoi: string; draft: string };
  };
  const entry = manifest.files.find((f) => f.path === README);
  if (!entry) throw new Error(`${README} is not listed in MANIFEST.json`);
  fs.writeFileSync(readmePath, text);
  entry.bytes = Buffer.byteLength(text);
  entry.sha256 = createHash("sha256").update(text).digest("hex");
  manifest.zenodo = { version, doi, conceptDoi, draft: draftUrl };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
