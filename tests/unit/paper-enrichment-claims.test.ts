/**
 * scripts/paper/enrichment-claims.ts: the folder of per-claim enrichment scripts read as a list of claims.
 * The paper's split of status changes by origin (figures TRJ-13 to TRJ-16) rests on "one script, one claim".
 */
import { afterEach, describe, expect, it } from "vitest";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { ENRICHMENT_DIR, scanEnrichmentScripts } from "../../scripts/paper/enrichment-claims";

const dirs: string[] = [];
function folder(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "enrichment-claims-"));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const A = "cmply42o60003saihfod8hxdt";
const B = "00023f09-18b9-4575-b655-2e794eb87f5b";

describe("scanEnrichmentScripts", () => {
  it("reads one claim per script, in file-name order, with the importer from the file name", () => {
    const dir = folder({
      "enrich-corpus-openfda_labels_v1-b.ts": `const claimId = "${B}"\nawait f({ where: { id: claimId } })`,
      "enrich-corpus-openalex_v1-a.ts": `const CLAIM_ID = '${A}'\nconst slug = \`\${CLAIM_ID}-SETTLED-2011-10-01\``,
      "notes.md": "not a script",
    });
    expect(scanEnrichmentScripts(dir)).toEqual([
      { claimId: A, pipeline: "openalex_v1", script: "enrich-corpus-openalex_v1-a.ts" },
      { claimId: B, pipeline: "openfda_labels_v1", script: "enrich-corpus-openfda_labels_v1-b.ts" },
    ]);
  });

  it("accepts the same id written twice in one script", () => {
    const dir = folder({ "enrich-corpus-openalex_v1-a.ts": `const CLAIM_ID = '${A}'\n// again\nconst claimId = '${A}'` });
    expect(scanEnrichmentScripts(dir)).toHaveLength(1);
  });

  it("stops on a script that names no claim, two claims, or a claim another script names", () => {
    expect(() => scanEnrichmentScripts(folder({ "enrich-corpus-openalex_v1-a.ts": "const x = 1" }))).toThrow(/expected one claim id .* found 0/);
    expect(() => scanEnrichmentScripts(folder({ "enrich-corpus-openalex_v1-a.ts": `const CLAIM_ID = '${A}'\nconst claimId = '${B}'` }))).toThrow(/found 2/);
    expect(() =>
      scanEnrichmentScripts(folder({ "enrich-corpus-openalex_v1-a.ts": `const CLAIM_ID = '${A}'`, "enrich-corpus-openalex_v1-b.ts": `const CLAIM_ID = '${A}'` })),
    ).toThrow(/named by two scripts/);
  });

  it("stops on a file name that does not say which importer the claim belongs to", () => {
    expect(() => scanEnrichmentScripts(folder({ "enrich-something.ts": `const CLAIM_ID = '${A}'` }))).toThrow(/file name is not/);
  });

  it("reads the repository's folder: every script names one claim, no claim twice", () => {
    const scripts = scanEnrichmentScripts();
    const files = fs.readdirSync(ENRICHMENT_DIR).filter((f) => f.endsWith(".ts"));
    expect(scripts).toHaveLength(files.length);
    expect(new Set(scripts.map((s) => s.claimId)).size).toBe(scripts.length);
    expect(scripts.length).toBeGreaterThan(0);
    // ids go into SQL text in release-figures.ts
    for (const s of scripts) expect(s.claimId).toMatch(/^[A-Za-z0-9-]{20,40}$/);
  });
});
