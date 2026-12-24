/**
 * validate-export.ts — check a finished export (scripts/paper/export.ts) against
 * itself and against the release-basis census (docs/paper/sql/16_release_basis.sql).
 * No database access.
 *
 *   npx tsx scripts/paper/validate-export.ts ~/er-export/2026-10-28
 *   npx tsx scripts/paper/validate-export.ts <dir> --census docs/paper/sql/out/16_release_basis.out
 *
 * Hard checks (exit 1 if one fails):
 *   - MANIFEST checksums; CSV and Parquet hold the same row count per table;
 *   - referential integrity (history → claims, edges → claims/sources, relations →
 *     claims, history.sourceId → sources) and no unreferenced source;
 *   - the release rule: no DEPRECATED claim, no claim of an excluded pipeline, the
 *     pipelines file agrees with the claims file, and MANIFEST.census adds up
 *     (released = corpus − licence-excluded − deprecated = rows of claims);
 *   - claims.enrichedTrajectory: never on a curated trajectory, true on every released claim that a
 *     script under scripts/enrichments/ names, explained by a tagged source row where no script
 *     names the claim, and counted the same way in MANIFEST.enrichment;
 *   - no email-like string left in exported text;
 *   - the two documents carry no unfilled {{placeholder}}, and the counts they were
 *     filled from (MANIFEST.profile) equal a recount of the files;
 *   - the example claim the README queries is in the release.
 * Informational: the export's figures beside the census run on the release basis
 * (16_release_basis.out, written by scripts/paper/run-sql.sh). The two are separate
 * computations of the same definitions (one in the export's SQL and DuckDB, one in
 * plain SQL), so a difference means data written between the two runs or a bug.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { pipeline } from "stream/promises";
import { DuckDBInstance } from "@duckdb/node-api";
import { ENRICHMENT_DIR, enrichmentSourceTag, scanEnrichmentScripts } from "./enrichment-claims";
import { placeholders, profileExport, stable } from "./export-profile";

const argv = process.argv.slice(2);
const opt = (k: string) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : undefined);
const dirArg = argv.find((a, i) => !a.startsWith("--") && argv[i - 1] !== "--census");
const dir = path.resolve((dirArg ?? "").replace(/^~(?=\/)/, process.env.HOME ?? "~"));
if (!dirArg || !fs.existsSync(path.join(dir, "MANIFEST.json"))) throw new Error("usage: validate-export.ts <export dir> [--census <16_release_basis.out>]");
const CENSUS_OUT = opt("census") ?? "docs/paper/sql/out/16_release_basis.out";

const EMAIL = "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}";
const EXAMPLE_CLAIM = "cmq5l0zit5oyfsal83wd26glu"; // the claim README_DATA.md and DATA_DICTIONARY.md use as their example
const DOCS = ["DATA_DICTIONARY.md", "README_DATA.md"];

/** "figure | value" rows of the release-basis census output; null if the file is not there. */
function censusFigures(file: string): { figures: Map<string, number>; run: string } | null {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const figures = new Map<string, number>();
  for (const m of text.matchAll(/^\s*([a-z][a-z0-9_.]*)\s*\|\s*(-?\d+)\s*$/gm)) figures.set(m[1], Number(m[2]));
  return { figures, run: text.match(/^-- run:\s*(.*)$/m)?.[1] ?? "run time not recorded" };
}

async function main() {
  const m = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  const one = async (sql: string) => Number((await c.runAndReadAll(sql)).getRows()[0][0]);
  const pq = (t: string) => `read_parquet('${path.join(dir, `${t}.parquet`).replace(/'/g, "''")}')`;
  const failures: string[] = [];
  const check = (ok: boolean, msg: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures.push(msg); };
  const n = (v: number) => v.toLocaleString("en-US");

  console.log(`# Export validation: ${dir}\nsnapshot ${m.snapshot.at} · git ${m.git.commit.slice(0, 7)}${m.git.uncommittedExportInputs ? " (uncommitted export inputs)" : ""} · sample ${m.sample ?? "none"}\n`);

  console.log("## Checksums and row counts");
  for (const f of m.files as { path: string; sha256: string; rows: number; table: string; format: string }[]) {
    const h = createHash("sha256");
    await pipeline(fs.createReadStream(path.join(dir, f.path)), h);
    check(h.digest("hex") === f.sha256, `sha256 ${f.path}`);
  }
  for (const t of [...new Set((m.files as { table: string }[]).map((f) => f.table).filter(Boolean))]) {
    const p = await one(`SELECT count(*) FROM ${pq(t)}`);
    const csv = await one(`SELECT count(*) FROM read_csv('${path.join(dir, `${t}.csv.gz`)}', header = true, delim = ',', quote = '"', escape = '"', all_varchar = true, max_line_size = 100000000)`);
    check(p === csv, `${t}: parquet ${n(p)} rows = csv.gz ${n(csv)} rows`);
  }

  console.log("\n## Referential integrity");
  const orphans = async (label: string, sql: string) => { const k = await one(sql); check(k === 0, `${label}: ${k} orphans`); };
  await orphans("status_history.claimId → claims", `SELECT count(*) FROM ${pq("status_history")} h ANTI JOIN ${pq("claims")} c ON c.id = h.claimId`);
  await orphans("status_history.sourceId → sources", `SELECT count(*) FROM ${pq("status_history")} h ANTI JOIN ${pq("sources")} s ON s.id = h.sourceId WHERE h.sourceId IS NOT NULL`);
  await orphans("edges.claimId → claims", `SELECT count(*) FROM ${pq("edges")} e ANTI JOIN ${pq("claims")} c ON c.id = e.claimId`);
  await orphans("edges.sourceId → sources", `SELECT count(*) FROM ${pq("edges")} e ANTI JOIN ${pq("sources")} s ON s.id = e.sourceId`);
  for (const t of ["claim_relations", "claim_relations_context"]) {
    await orphans(`${t} ends → claims`, `SELECT count(*) FROM ${pq(t)} r WHERE r.fromClaimId NOT IN (SELECT id FROM ${pq("claims")}) OR r.toClaimId NOT IN (SELECT id FROM ${pq("claims")})`);
  }
  const unused = await one(`SELECT count(*) FROM ${pq("sources")} s WHERE s.id NOT IN (SELECT sourceId FROM ${pq("edges")}) AND s.id NOT IN (SELECT sourceId FROM ${pq("status_history")} WHERE sourceId IS NOT NULL)`);
  check(unused === 0, `sources not referenced by an edge or history row: ${unused}`);

  console.log("\n## Release rule");
  const claims = await one(`SELECT count(*) FROM ${pq("claims")}`);
  const deprecated = await one(`SELECT count(*) FROM ${pq("claims")} WHERE verificationStatus = 'DEPRECATED'`);
  check(deprecated === 0, `claims with verificationStatus = DEPRECATED: ${deprecated}`);
  const excluded: { pipeline: string; claims?: number }[] = m.excludedPipelines ?? [];
  const exclList = excluded.length ? excluded.map((e) => `'${e.pipeline.replace(/'/g, "''")}'`).join(",") : "''";
  const fromExcluded = await one(`SELECT count(*) FROM ${pq("claims")} WHERE ingestedBy IN (${exclList})`);
  check(fromExcluded === 0, `claims from the ${excluded.length} excluded pipelines: ${fromExcluded}`);
  if (m.sample) {
    console.log("skip pipelines file vs claims file, and the census identity (sample export)");
  } else {
    const pipelineMismatch = await one(
      `SELECT count(*) FROM (SELECT ingestedBy AS pipeline, count(*) AS k FROM ${pq("claims")} GROUP BY 1) a
       FULL JOIN ${pq("pipelines")} p USING (pipeline) WHERE a.k IS DISTINCT FROM p.claims`,
    );
    check(pipelineMismatch === 0, `pipelines file agrees with the claims file (${pipelineMismatch} pipelines differ)`);
    if (!m.census) {
      check(false, "MANIFEST.census is missing (export predates the 2026-12-23 release rule)");
    } else {
      const k = m.census as { corpusClaims: number; excludedPipelineClaims: number; excludedDeprecatedClaims: number; releasedClaims: number };
      const listed = excluded.reduce((s, e) => s + (e.claims ?? 0), 0);
      check(k.corpusClaims - k.excludedPipelineClaims - k.excludedDeprecatedClaims === k.releasedClaims,
        `census adds up: corpus ${n(k.corpusClaims)} − licence-excluded ${n(k.excludedPipelineClaims)} − deprecated ${n(k.excludedDeprecatedClaims)} = released ${n(k.releasedClaims)}`);
      check(k.releasedClaims === claims, `claims file holds the released claims: ${n(claims)} rows, snapshot counted ${n(k.releasedClaims)}`);
      check(listed === k.excludedPipelineClaims, `excludedPipelines lists ${n(listed)} claims; census.excludedPipelineClaims is ${n(k.excludedPipelineClaims)}`);
    }
  }

  console.log("\n## Enriched trajectories");
  const hasColumn = (await c.runAndReadAll(`DESCRIBE SELECT * FROM ${pq("claims")}`)).getRows().some((r) => String(r[0]) === "enrichedTrajectory");
  if (!hasColumn) {
    check(false, "claims.enrichedTrajectory is in the file (export predates the column)");
  } else {
    const scripts = scanEnrichmentScripts();
    await c.run(`CREATE OR REPLACE TEMP TABLE enrichment_scripts (id VARCHAR)`);
    for (let i = 0; i < scripts.length; i += 500) await c.run(`INSERT INTO enrichment_scripts VALUES ${scripts.slice(i, i + 500).map((e) => `('${e.claimId}')`).join(", ")}`);
    const marked = await one(`SELECT count(*) FROM ${pq("claims")} WHERE enrichedTrajectory`);
    const both = await one(`SELECT count(*) FROM ${pq("claims")} WHERE enrichedTrajectory AND curatedTrajectory`);
    check(both === 0, `claims marked both curatedTrajectory and enrichedTrajectory: ${both}`);
    const unmarked = await one(`SELECT count(*) FROM ${pq("claims")} c JOIN enrichment_scripts e ON e.id = c.id WHERE NOT c.enrichedTrajectory`);
    check(unmarked === 0, `released claims named by one of the ${n(scripts.length)} scripts under ${ENRICHMENT_DIR}/ and not marked: ${unmarked}`);
    const byScript = await one(`SELECT count(*) FROM ${pq("claims")} c JOIN enrichment_scripts e ON e.id = c.id WHERE c.enrichedTrajectory`);
    if (m.sample) {
      console.log("skip the source-tag route and MANIFEST.enrichment (sample export: the files are cut independently)");
    } else {
      const TAGGED = `EXISTS (SELECT 1 FROM ${pq("status_history")} h JOIN ${pq("sources")} s ON s.id = h.sourceId WHERE h.claimId = c.id AND ${enrichmentSourceTag("s.ingestedBy")})`;
      const unexplained = await one(`SELECT count(*) FROM ${pq("claims")} c WHERE c.enrichedTrajectory AND c.id NOT IN (SELECT id FROM enrichment_scripts) AND NOT ${TAGGED}`);
      check(unexplained === 0, `claims marked with neither a script nor a row with an enrichment source tag: ${unexplained}`);
      const missed = await one(`SELECT count(*) FROM ${pq("claims")} c WHERE NOT c.enrichedTrajectory AND NOT c.curatedTrajectory AND ${TAGGED}`);
      check(missed === 0, `claims of bulk importers with an enrichment-tagged row and not marked: ${missed}`);
      const e = m.enrichment as { enrichedTrajectory: number; claimsNamedByAScript: number; claimsBySourceTagOnly: string[]; scriptsInRepository: number; scriptClaimsNotInRelease: string[] } | undefined;
      check(e !== undefined && e.enrichedTrajectory === marked && e.claimsNamedByAScript === byScript && e.claimsBySourceTagOnly.length === marked - byScript && e.scriptsInRepository === scripts.length,
        `MANIFEST.enrichment agrees with the files and the folder: ${n(marked)} marked = ${n(byScript)} named by a script + ${n(marked - byScript)} by source tag alone; ${n(scripts.length)} scripts`);
      if (e?.scriptClaimsNotInRelease.length) console.log(`note ${e.scriptClaimsNotInRelease.length} claim(s) named by a script are not in the release: ${e.scriptClaimsNotInRelease.slice(0, 5).join(", ")}`);
    }
  }

  console.log("\n## Personal data");
  for (const [t, col] of [["claims", "text"], ["claims", "metadata"], ["status_history", "reason"], ["sources", "name"], ["claim_relations", "followUpContext"], ["claim_relations_context", "followUpContext"]]) {
    const k = await one(`SELECT count(*) FROM ${pq(t)} WHERE regexp_matches(${col}, '${EMAIL}')`);
    check(k === 0, `${t}.${col}: ${k} email-like strings`);
  }

  console.log("\n## Documents");
  for (const d of DOCS) {
    const file = path.join(dir, d);
    if (!fs.existsSync(file)) { check(false, `${d} is in the export`); continue; }
    const text = fs.readFileSync(file, "utf8");
    const left = placeholders(text);
    check(left.length === 0, `${d}: ${left.length} unfilled placeholders${left.length ? ` ({{${left.slice(0, 5).join("}}, {{")}}})` : ""}`);
    check(!/template-note:/.test(text), `${d}: template note removed`);
  }
  const profile = await profileExport(c, dir);
  check(m.profile !== undefined && stable(m.profile) === stable(profile), "MANIFEST.profile equals a recount of the files");
  // README_DATA.md says the dated claims without a history row were ingested after history rows were last written.
  const datedEarlier = await one(
    `SELECT count(*) FROM ${pq("claims")} c ANTI JOIN ${pq("status_history")} h ON h.claimId = c.id
     WHERE c.claimEmergedAt IS NOT NULL AND c.createdAt <= (SELECT max(createdAt) FROM ${pq("status_history")})`,
  );
  check(datedEarlier === 0, `dated claims without a history row that predate the last history row: ${datedEarlier} (README_DATA.md says there are none)`);
  // README_DATA.md says no date before the common era is stored, and that the claims carrying a BCE year as a CE year are curated trajectories.
  const beforeCommonEra = await one(`SELECT count(*) FROM ${pq("claims")} WHERE year(claimEmergedAt) < 1`) + await one(`SELECT count(*) FROM ${pq("status_history")} WHERE year(occurredAt) < 1`);
  check(beforeCommonEra === 0, `claim dates or history dates before 1 CE: ${beforeCommonEra} (README_DATA.md says there are none)`);
  const bceElsewhere = await one(
    `SELECT count(*) FROM ${pq("claims")} WHERE NOT curatedTrajectory
       AND list_contains(regexp_extract_all(text, '(\\d{1,4})\\s*(?:BCE|BC)\\b', 1), CAST(year(claimEmergedAt) AS VARCHAR))`,
  );
  check(bceElsewhere === 0, `claims outside the curated trajectories that carry a BCE year as a CE year: ${bceElsewhere} (README_DATA.md says there are none)`);
  const example = await one(`SELECT count(*) FROM ${pq("status_history")} WHERE claimId = '${EXAMPLE_CLAIM}'`);
  check(example > 0, `example claim ${EXAMPLE_CLAIM} is in the release with ${example} history rows`);
  const readme = fs.existsSync(path.join(dir, "README_DATA.md")) ? fs.readFileSync(path.join(dir, "README_DATA.md"), "utf8") : "";
  const cite = readme.match(/\(version ([^)]*)\)\. Zenodo\. https:\/\/doi\.org\/(<VERSION DOI>|\S+)/);
  console.log(`note citation in README_DATA.md: ${!cite ? "not found" : cite[2] === "<VERSION DOI>" ? "version DOI not filled yet (scripts/paper/zenodo-version.ts --execute fills it)" : `version ${cite[1]}, https://doi.org/${cite[2]}`}`);

  console.log("\n## Figures: export beside the release-basis census");
  const census = censusFigures(CENSUS_OUT);
  console.log(census ? `census: ${CENSUS_OUT} (${census.run})` : `census: ${CENSUS_OUT} not found; run scripts/paper/run-sql.sh 16_release_basis for the side-by-side`);
  let differ = 0;
  const row = (label: string, key: string, v: number) => {
    const k = census?.figures.get(key);
    if (k !== undefined && k !== v) differ++;
    console.log(`- ${label}: ${n(v)}${k === undefined ? "" : v === k ? ` (census ${n(k)})` : ` (census ${n(k)}, Δ ${n(v - k)})`}`);
  };
  row("claims", "claims", claims);
  row("T2 claims (documented change)", "t2", await one(`SELECT count(*) FROM ${pq("claims")} WHERE trajectoryT2`));
  row("T1 claims (independent dated source)", "t1", await one(`SELECT count(*) FROM ${pq("claims")} WHERE trajectoryT1`));
  row("curated trajectories", "curated", await one(`SELECT count(*) FROM ${pq("claims")} WHERE curatedTrajectory`));
  row("pipelines", "pipelines", await one(`SELECT count(*) FROM ${pq("pipelines")}`));
  row("status_history rows", "history_rows", await one(`SELECT count(*) FROM ${pq("status_history")}`));
  for (const k of ["first", "same_day_relabel", "retraction_repeal_entry", "row_sourced", "other"]) {
    row(`rowKind ${k}`, `rowkind_${k}`, await one(`SELECT count(*) FROM ${pq("status_history")} WHERE rowKind = '${k}'`));
  }
  row("placeholderDate rows", "placeholder_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE placeholderDate`));
  row("claims without a history row", "claims_without_history", profile.figures["claims.withoutHistory"]);
  row("sources", "sources", await one(`SELECT count(*) FROM ${pq("sources")}`));
  row("edges", "edges", await one(`SELECT count(*) FROM ${pq("edges")}`));
  row("claim_relations (core)", "relations_core", await one(`SELECT count(*) FROM ${pq("claim_relations")}`));
  row("claim_relations_context", "relations_context", await one(`SELECT count(*) FROM ${pq("claim_relations_context")}`));
  if (census) console.log(differ ? `${differ} figure(s) differ from the census` : "every figure equals the census");
  const linkKinds = (await c.runAndReadAll(`SELECT linkKind, count(*) FROM (SELECT linkKind FROM ${pq("claim_relations")} UNION ALL SELECT linkKind FROM ${pq("claim_relations_context")}) GROUP BY 1 ORDER BY 2 DESC`)).getRows();
  console.log(`- linkKind: ${linkKinds.map(([k, v]) => `${k} ${n(Number(v))}`).join(" · ")}`);
  const lic = (await c.runAndReadAll(`SELECT coalesce(upstreamLicenceStatus, '(none)'), count(*) FROM ${pq("claims")} GROUP BY 1 ORDER BY 2 DESC`)).getRows();
  console.log(`- claims by upstreamLicenceStatus: ${lic.map(([k, v]) => `${k} ${n(Number(v))}`).join(" · ")}`);
  if (m.redactions?.rowsWithReplacement) {
    console.log(`- rows carrying "${m.redactions.replacement}": ${Object.entries(m.redactions.rowsWithReplacement as Record<string, number>).map(([k, v]) => `${k} ${n(v)}`).join(" · ")}`);
  }

  console.log(failures.length ? `\n${failures.length} check(s) FAILED` : "\nall hard checks passed");
  if (failures.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
