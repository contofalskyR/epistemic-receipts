/**
 * enrichment-claims.ts: which claims of bulk importers had their history extended by a per-claim script.
 *
 * The "corpus promoter" loop (scripts/loop-corpus-promoter.sh, prompt scripts/corpus-promoter-prompt.md) gave a
 * language model one claim that had a single status row, asked it to research what happened to the claim
 * afterwards, and had it write a script that adds dated status rows with their sources. Every script it wrote is
 * committed under scripts/enrichments/ and names one claim. The folder is therefore the list: a claim named
 * there can carry status rows that a model drafted, where every other row of a bulk importer was derived by
 * rule from an upstream record.
 *
 * What the list does not prove: that a script's rows are in the database (a run can have failed or added
 * nothing), or that no other claim has such rows (a script that ran and was never committed leaves no file).
 * release-figures.ts counts both sides from the export.
 *
 * The release marks these claims: claims.enrichedTrajectory (export.ts) is true for a claim that is not a
 * curated trajectory and is named by a script here, or carries a history row with an enrichment source tag
 * (enrichmentSourceTag below). The database has no such column (LATER.md).
 *
 * No database access.
 */
import * as fs from "fs";
import * as path from "path";

export const ENRICHMENT_DIR = "scripts/enrichments";

export interface EnrichmentClaim {
  claimId: string;
  /** the importer named in the file name; the export has the claim's own `ingestedBy` */
  pipeline: string;
  script: string;
}

/**
 * The scripts gave the Source of a row they drafted a tag of their own in Source.ingestedBy, most often one that
 * begins "enrich" or ends "enrichment" (some left the default, "manual", so the tag alone is not the list). A
 * claim of a bulk importer with a history row sourced that way is counted with the scripts' claims even when no
 * script in the folder names it. A predicate over the tag column, valid in PostgreSQL and in DuckDB.
 */
export const enrichmentSourceTag = (column: string) => `(${column} LIKE 'enrich%' OR ${column} LIKE '%enrichment')`;

const NAME = /^enrich-corpus-([a-z0-9_]+_v\d+)-.+\.ts$/;
const ID = /\b(?:CLAIM_ID|claimId)\s*=\s*['"]([A-Za-z0-9-]{20,40})['"]/g;

/** One entry per script, in file-name order. Stops on a file it cannot read as "one script, one claim". */
export function scanEnrichmentScripts(dir: string = ENRICHMENT_DIR): EnrichmentClaim[] {
  const out: EnrichmentClaim[] = [];
  const seen = new Map<string, string>();
  for (const script of fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort()) {
    const name = NAME.exec(script);
    if (!name) throw new Error(`${dir}/${script}: file name is not enrich-corpus-<importer>-<slug>.ts`);
    const ids = new Set([...fs.readFileSync(path.join(dir, script), "utf8").matchAll(ID)].map((m) => m[1]));
    if (ids.size !== 1) throw new Error(`${dir}/${script}: expected one claim id (CLAIM_ID = '…' or claimId = '…'), found ${ids.size}`);
    const [claimId] = [...ids];
    const other = seen.get(claimId);
    if (other) throw new Error(`${dir}: claim ${claimId} is named by two scripts, ${other} and ${script}`);
    seen.set(claimId, script);
    out.push({ claimId, pipeline: name[1], script });
  }
  return out;
}
