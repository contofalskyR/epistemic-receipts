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
 *   - the release rule: no DEPRECATED claim, no claim of an excluded pipeline (on licence
 *     grounds, docs/paper/upstream-licences.csv, or on verification grounds,
 *     docs/paper/release-exclusions.csv), the pipelines file agrees with the claims file, and
 *     MANIFEST.census adds up (released = corpus − excluded importers − deprecated = rows of claims);
 *   - the enrichment check: status_history.sourceCheck and unverifiedEnrichment are the committed
 *     verdicts (docs/paper/enrichment-check/results.csv and results-web.csv), every row in the check's
 *     scope has one, and no unverified row is a counted change;
 *   - the rules of 2026-12-25 (release-rules.ts): placeholderDate follows placeholderReason,
 *     claims.retractionCheck is the committed result (docs/paper/retraction-check/), no retraction of
 *     group C or D is counted, none of A or B at another date than the check's, no time-window link is
 *     in the files, and trajectoryChange, trajectoryT1 and trajectoryT2 equal a recount of the files;
 *   - the list check: claims.listCheck, listCheckOtherPage and listCheckParticulars are the
 *     committed results (docs/paper/list-check/results.csv) for the importers in the release, and
 *     the results of an importer withdrawn on verification grounds stand in its MANIFEST entry;
 *   - pipelines.textForm is docs/paper/claim-text-forms.csv;
 *   - claims.enrichedTrajectory: never on a curated trajectory, true on every released claim that a
 *     script under scripts/enrichments/ names, explained by a tagged source row where no script
 *     names the claim, and counted the same way in MANIFEST.enrichment;
 *   - no email-like string left in exported text;
 *   - the two documents carry no unfilled {{placeholder}}, never call the source of a T1 change
 *     independent, and the counts they were filled from (MANIFEST.profile) equal a recount of the files;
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
import { RETRACTION_REPEAL_IMPORTERS, URL_PATTERN, isUnverified, listChecks, readExclusions, sourceChecks, textForms } from "./release-inputs";
import { gunzipSync } from "zlib";
import { retractionGroups } from "./release-rule-inputs";
import { PLACEHOLDER_REASONS, pageOf } from "./release-rules";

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

  // The folder is printed with the home folder as "~": the log is committed, and names no account of the machine.
  const home = process.env.HOME;
  const shown = home && dir.startsWith(home + path.sep) ? `~${dir.slice(home.length)}` : dir;
  console.log(`# Export validation: ${shown}\nsnapshot ${m.snapshot.at} · git ${m.git.commit.slice(0, 7)}${m.git.uncommittedExportInputs ? " (uncommitted export inputs)" : ""} · sample ${m.sample ?? "none"}\n`);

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
  type Excluded = { pipeline: string; claims?: number; ground?: string; reason?: string; check?: { entries?: number; results?: { claimId: string; result: string; otherPage: string | null; particulars: Record<string, string> }[] } };
  const excluded: Excluded[] = m.excludedPipelines ?? [];
  const exclList = excluded.length ? excluded.map((e) => `'${e.pipeline.replace(/'/g, "''")}'`).join(",") : "''";
  const fromExcluded = await one(`SELECT count(*) FROM ${pq("claims")} WHERE ingestedBy IN (${exclList})`);
  check(fromExcluded === 0, `claims from the ${excluded.length} excluded pipelines: ${fromExcluded}`);
  // The importers withdrawn on verification grounds, as the committed list has them.
  const withdrawn = readExclusions(fs.readFileSync("docs/paper/release-exclusions.csv", "utf8"));
  const byGround = (g: string) => excluded.filter((e) => e.ground === g);
  check(excluded.every((e) => e.ground === "licence" || e.ground === "verification"), `every excluded pipeline states its ground: licence ${byGround("licence").length}, verification ${byGround("verification").length}`);
  check(stable(byGround("verification").map((e) => e.pipeline).sort()) === stable(withdrawn.map((w) => w.pipeline).sort()),
    `pipelines excluded on verification grounds are those of docs/paper/release-exclusions.csv: ${withdrawn.map((w) => w.pipeline).join(", ") || "none"}`);
  for (const w of withdrawn) {
    const e = excluded.find((x) => x.pipeline === w.pipeline);
    check(e?.reason === w.reason, `${w.pipeline}: MANIFEST gives the reason of the committed list ("${w.reason}")`);
  }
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
      const k = m.census as { corpusClaims: number; excludedPipelineClaims: number; excludedPipelineClaimsByGround?: Record<string, number>; excludedDeprecatedClaims: number; releasedClaims: number };
      const listed = excluded.reduce((s, e) => s + (e.claims ?? 0), 0);
      const g = k.excludedPipelineClaimsByGround ?? {};
      check(k.corpusClaims - k.excludedPipelineClaims - k.excludedDeprecatedClaims === k.releasedClaims,
        `census adds up: corpus ${n(k.corpusClaims)} − excluded importers ${n(k.excludedPipelineClaims)} − deprecated ${n(k.excludedDeprecatedClaims)} = released ${n(k.releasedClaims)}`);
      check(k.releasedClaims === claims, `claims file holds the released claims: ${n(claims)} rows, snapshot counted ${n(k.releasedClaims)}`);
      check(listed === k.excludedPipelineClaims, `excludedPipelines lists ${n(listed)} claims; census.excludedPipelineClaims is ${n(k.excludedPipelineClaims)}`);
      const sumOf = (ground: string) => byGround(ground).reduce((s, e) => s + (e.claims ?? 0), 0);
      check(g.licence === sumOf("licence") && (g.verification ?? 0) === sumOf("verification") && (g.licence ?? 0) + (g.verification ?? 0) === k.excludedPipelineClaims,
        `excluded claims by ground: licence ${n(g.licence ?? 0)} + verification ${n(g.verification ?? 0)} = ${n(k.excludedPipelineClaims)}`);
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

  console.log("\n## The enrichment check in the files");
  const historyCols = (await c.runAndReadAll(`DESCRIBE SELECT * FROM ${pq("status_history")}`)).getRows().map((r) => String(r[0]));
  if (!historyCols.includes("unverifiedEnrichment") || !historyCols.includes("sourceCheck") || !historyCols.includes("placeholderReason")) {
    check(false, "status_history.unverifiedEnrichment, sourceCheck and placeholderReason are in the file (export predates the columns)");
  } else if (m.sample) {
    console.log("skip (sample export: the files are cut independently)");
  } else {
    const verdicts = ["docs/paper/enrichment-check/results.csv", "docs/paper/enrichment-check/results-web.csv"].flatMap((f) => sourceChecks(fs.readFileSync(f, "utf8")));
    await c.run(`CREATE OR REPLACE TEMP TABLE verdicts (id VARCHAR, claimId VARCHAR, value VARCHAR, unverified BOOLEAN)`);
    for (let i = 0; i < verdicts.length; i += 500) await c.run(`INSERT INTO verdicts VALUES ${verdicts.slice(i, i + 500).map((v) => `('${v.historyId}', '${v.claimId}', '${v.value}', ${isUnverified(v.value)})`).join(", ")}`);
    const H = pq("status_history");
    const checked = await one(`SELECT count(*) FROM ${H} WHERE sourceCheck IS NOT NULL`);
    const flagged = await one(`SELECT count(*) FROM ${H} WHERE unverifiedEnrichment`);
    const agree = await one(`SELECT count(*) FROM ${H} h JOIN verdicts v ON v.id = h.id AND v.claimId = h.claimId AND v.value = h.sourceCheck AND v.unverified = h.unverifiedEnrichment`);
    check(checked === verdicts.length && agree === verdicts.length, `sourceCheck and unverifiedEnrichment are the committed verdicts: ${n(verdicts.length)} verdicts, ${n(checked)} rows with a sourceCheck, ${n(agree)} agree`);
    check(flagged === verdicts.filter((v) => isUnverified(v.value)).length, `rows marked unverifiedEnrichment: ${n(flagged)} = the ${n(verdicts.filter((v) => isUnverified(v.value)).length)} verdicts other than supported`);
    const unflaggedElsewhere = await one(`SELECT count(*) FROM ${H} WHERE unverifiedEnrichment AND (sourceCheck IS NULL OR sourceCheck = 'supported')`);
    check(unflaggedElsewhere === 0, `rows marked unverifiedEnrichment without a failing sourceCheck: ${unflaggedElsewhere}`);
    // The scope of the check: every row with a source of its own on an enriched claim. A retraction row that a
    // correction batch of 2026-12 wrote is judged by the retraction check instead.
    const scopeRows = `${H} h JOIN ${pq("claims")} c ON c.id = h.claimId JOIN ${pq("sources")} s ON s.id = h.sourceId WHERE c.enrichedTrajectory AND h.rowKind = 'row_sourced' AND coalesce(s.ingestedBy, '') NOT IN ('crossref_retractions_v1', 'crossref_retraction_notices_v1', 'retraction_watch_records_v1')`;
    const inScope = await one(`SELECT count(*) FROM ${scopeRows}`);
    const inScopeUnchecked = await one(`SELECT count(*) FROM ${scopeRows} AND h.sourceCheck IS NULL`);
    const outOfScope = await one(`SELECT count(*) FROM ${H} h JOIN ${pq("claims")} c ON c.id = h.claimId WHERE h.sourceCheck IS NOT NULL AND (h.rowKind <> 'row_sourced' OR NOT c.enrichedTrajectory)`);
    check(inScopeUnchecked === 0 && outOfScope === 0, `scope (rows with a source of their own on an enriched claim): ${n(inScope)} rows, ${inScopeUnchecked} without a verdict, ${outOfScope} verdicts outside it`);
    const countedFlagged = await one(`SELECT count(*) FROM ${H} WHERE unverifiedEnrichment AND trajectoryChange IS NOT NULL`);
    check(countedFlagged === 0, `rows marked unverifiedEnrichment that are counted as a change: ${countedFlagged}`);

    // The rules of 2026-12-25 (scripts/paper/release-rules.ts), recounted here from the files alone and in other words.
    const reasons = (await c.runAndReadAll(`SELECT coalesce(placeholderReason, ''), count(*), count(*) FILTER (WHERE placeholderDate) FROM ${H} GROUP BY 1`)).getRows().map((r) => [String(r[0]), Number(r[1]), Number(r[2])] as const);
    check(reasons.every(([r, rows, marked]) => (r === "" ? marked === 0 : marked === rows && (PLACEHOLDER_REASONS as readonly string[]).includes(r))),
      `placeholderDate is true exactly where placeholderReason is set, and every reason is a known one: ${reasons.filter(([r]) => r).map(([r, k]) => `${r} ${n(k)}`).join(" · ") || "none"}`);
    const groups = retractionGroups(gunzipSync(fs.readFileSync("docs/paper/retraction-check/results.csv.gz")).toString("utf8"));
    await c.run(`CREATE OR REPLACE TEMP TABLE rgroups (claimId VARCHAR, grp VARCHAR, d VARCHAR, p VARCHAR)`);
    for (let i = 0; i < groups.length; i += 2000) await c.run(`INSERT INTO rgroups VALUES ${groups.slice(i, i + 2000).map((g) => `('${g.claimId}', '${g.group}', '${g.date}', '${g.precision}')`).join(", ")}`);
    const groupsDiffer = await one(`SELECT count(*) FROM ${pq("claims")} c LEFT JOIN rgroups g ON g.claimId = c.id WHERE c.retractionCheck IS DISTINCT FROM g.grp`);
    check(groupsDiffer === 0, `claims.retractionCheck is the committed result of the retraction check: ${n(await one(`SELECT count(*) FROM ${pq("claims")} WHERE retractionCheck IS NOT NULL`))} claims in a group, ${groupsDiffer} differ`);
    const retractionRow = `h.toAxis = 'REVERSED' AND c.ingestedBy IN ('crossref_retractions_v1', 'openalex_v1', 'openalex_journals_v1') AND NOT c.enrichedTrajectory`;
    const undatedCounted = await one(`SELECT count(*) FROM ${H} h JOIN ${pq("claims")} c ON c.id = h.claimId WHERE ${retractionRow} AND c.retractionCheck IN ('C', 'D') AND (h.trajectoryChange IS NOT NULL OR NOT h.placeholderDate)`);
    check(undatedCounted === 0, `retractions in group C or D whose REVERSED row is counted or is no placeholder: ${undatedCounted}`);
    const offDate = await one(`SELECT count(*) FROM ${H} h JOIN ${pq("claims")} c ON c.id = h.claimId JOIN rgroups g ON g.claimId = c.id WHERE ${retractionRow} AND g.grp IN ('A', 'B') AND h.trajectoryChange IS NOT NULL
      AND NOT (coalesce(h.datePrecision, 'DAY') = g.p AND left(strftime(h.occurredAt, '%Y-%m-%d'), length(g.d)) = g.d)`);
    check(offDate === 0, `retractions in group A or B counted at a date that is not the one the check found: ${offDate}`);
    const recordDates = await one(`SELECT count(*) FROM ${pq("claims")} c WHERE c.ingestedBy = 'crossref_retractions_v1' AND c.retractionCheck = 'C' AND NOT c.claimEmergedPlaceholder`);
    check(recordDates === 0, `retraction records in group C whose claimEmergedAt is not marked a placeholder: ${recordDates}`);
    const timeWindow = await one(`SELECT count(*) FROM ${pq("claim_relations_context")} WHERE linkKind <> 'name_or_text_match'`);
    check(timeWindow === 0 && typeof m.census?.timeWindowLinksLeftOut === "number", `claim_relations_context holds name and text matches only (${timeWindow} other rows); MANIFEST.census counts the ${n(Number(m.census?.timeWindowLinksLeftOut ?? 0))} time-window links left out`);

    // A recount of trajectoryChange from the files alone: placeholder and unverified rows set aside, each kept row
    // compared with the kept row before it at the coarser of the two precisions; t1 only with a page that is new to the claim.
    const rk = (p: string) => `CASE ${p} WHEN 'YEAR' THEN 3 WHEN 'QUARTER' THEN 2 WHEN 'MONTH' THEN 1 ELSE 0 END`;
    const cutTo = (d: string, r: string) => `CASE ${r} WHEN 3 THEN date_trunc('year', ${d}) WHEN 2 THEN date_trunc('quarter', ${d}) WHEN 1 THEN date_trunc('month', ${d}) ELSE date_trunc('day', ${d}) END`;
    await c.run(`CREATE OR REPLACE TEMP TABLE recount AS
      WITH urlclaims AS (SELECT DISTINCT e.claimId FROM ${pq("edges")} e JOIN ${pq("sources")} s ON s.id = e.sourceId WHERE regexp_matches(s.url, '${URL_PATTERN}', 'i')),
      pages AS (SELECT id, ${pageOf("url")} AS page FROM ${pq("sources")}),
      linked AS (SELECT DISTINCT e.claimId, e.sourceId, p.page FROM ${pq("edges")} e JOIN pages p ON p.id = e.sourceId WHERE p.page IS NOT NULL),
      ordered AS (SELECT h.*, p.page, row_number() OVER (PARTITION BY h.claimId ORDER BY h.seq ASC NULLS LAST, h.occurredAt, h.createdAt, h.id) AS ord FROM ${H} h LEFT JOIN pages p ON p.id = h.sourceId),
      kept AS (SELECT id, lag(toAxis) OVER w AS p_to, lag(occurredAt) OVER w AS p_at, lag(datePrecision) OVER w AS p_prec, row_number() OVER w AS rn
               FROM ordered WHERE NOT placeholderDate AND NOT unverifiedEnrichment WINDOW w AS (PARTITION BY claimId ORDER BY ord)),
      known AS (SELECT o.id FROM ordered o WHERE o.page IS NOT NULL AND (
                  EXISTS (SELECT 1 FROM linked l WHERE l.claimId = o.claimId AND l.page = o.page AND l.sourceId <> o.sourceId)
                  OR EXISTS (SELECT 1 FROM ordered b WHERE b.claimId = o.claimId AND b.page = o.page AND b.ord < o.ord)))
      SELECT h.id, h.claimId, h.trajectoryChange AS stored,
        CASE WHEN h.placeholderDate OR h.unverifiedEnrichment OR k.rn = 1 OR h.toAxis IS NOT DISTINCT FROM k.p_to
               OR NOT (${cutTo("h.occurredAt", `greatest(${rk("h.datePrecision")}, ${rk("k.p_prec")})`)} > ${cutTo("k.p_at", `greatest(${rk("h.datePrecision")}, ${rk("k.p_prec")})`)}) THEN NULL
             WHEN h.sourceId IS NOT NULL AND h.page IS NOT NULL AND kn.id IS NULL THEN 't1'
             WHEN h.sourceId IS NOT NULL THEN 't2_only'
             WHEN cl.ingestedBy IN (${RETRACTION_REPEAL_IMPORTERS.map((p) => `'${p}'`).join(", ")}) AND u.claimId IS NOT NULL THEN 't2_only' ELSE NULL END AS recounted
      FROM ordered h JOIN ${pq("claims")} cl ON cl.id = h.claimId LEFT JOIN kept k ON k.id = h.id LEFT JOIN known kn ON kn.id = h.id LEFT JOIN urlclaims u ON u.claimId = h.claimId`);
    const rowsDiffer = await one(`SELECT count(*) FROM recount WHERE stored IS DISTINCT FROM recounted`);
    check(rowsDiffer === 0, `trajectoryChange equals a recount over the kept rows: ${n(rowsDiffer)} of ${n(await one(`SELECT count(*) FROM recount`))} rows differ`);
    const flagsDiffer = await one(`SELECT count(*) FROM ${pq("claims")} cl LEFT JOIN (SELECT claimId, bool_or(stored = 't1') AS t1, bool_or(stored IS NOT NULL) AS t2 FROM recount GROUP BY 1) r ON r.claimId = cl.id
      WHERE cl.trajectoryT1 IS DISTINCT FROM coalesce(r.t1, false) OR cl.trajectoryT2 IS DISTINCT FROM coalesce(r.t2, false)`);
    check(flagsDiffer === 0, `claims.trajectoryT1 and trajectoryT2 follow from status_history.trajectoryChange: ${flagsDiffer} claims differ`);
    const flaggedClaims = await one(`SELECT count(DISTINCT claimId) FROM ${H} WHERE unverifiedEnrichment`);
    const e = m.checks?.enrichmentSources as { rowsChecked: number; unverifiedRows: number; claimsWithAnUnverifiedRow: number; rowsByOutcome: Record<string, number> } | undefined;
    check(e !== undefined && e.rowsChecked === checked && e.unverifiedRows === flagged && e.claimsWithAnUnverifiedRow === flaggedClaims,
      `MANIFEST.checks.enrichmentSources agrees with the files: ${n(checked)} rows checked, ${n(flagged)} unverified on ${n(flaggedClaims)} claims`);
  }

  console.log("\n## The list check in the files");
  const claimCols = (await c.runAndReadAll(`DESCRIBE SELECT * FROM ${pq("claims")}`)).getRows().map((r) => String(r[0]));
  if (!["listCheck", "listCheckOtherPage", "listCheckParticulars"].every((x) => claimCols.includes(x))) {
    check(false, "claims.listCheck, listCheckOtherPage and listCheckParticulars are in the file (export predates the columns)");
  } else if (m.sample) {
    console.log("skip (sample export)");
  } else {
    const entries = listChecks(fs.readFileSync("docs/paper/list-check/results.csv", "utf8"));
    const released = new Set((await c.runAndReadAll(`SELECT pipeline FROM ${pq("pipelines")}`)).getRows().map((r) => String(r[0])));
    const inRelease = entries.filter((e) => released.has(e.importer));
    const stored = new Map((await c.runAndReadAll(`SELECT id, ingestedBy, listCheck, listCheckOtherPage, listCheckParticulars FROM ${pq("claims")} WHERE listCheck IS NOT NULL OR listCheckOtherPage IS NOT NULL OR listCheckParticulars IS NOT NULL`)).getRows()
      .map((r) => [String(r[0]), { importer: String(r[1]), own: r[2] === null ? null : String(r[2]), other: r[3] === null ? null : String(r[3]), particulars: r[4] === null ? null : String(r[4]) }]));
    const wrong = inRelease.filter((e) => { const s = stored.get(e.claimId); return !s || s.importer !== e.importer || s.own !== e.own || s.other !== e.other || s.particulars === null || stable(JSON.parse(s.particulars)) !== stable(e.particulars); });
    check(wrong.length === 0 && stored.size === inRelease.length, `claims carry the committed results of the list check: ${n(inRelease.length)} entries of importers in the release, ${n(stored.size)} claims with a result, ${wrong.length} differ`);
    const listImporters = [...new Set(inRelease.map((e) => e.importer))];
    const uncovered = listImporters.length ? await one(`SELECT count(*) FROM ${pq("claims")} WHERE ingestedBy IN (${listImporters.map((i) => `'${i}'`).join(", ")}) AND listCheck IS NULL`) : 0;
    check(uncovered === 0, `claims of ${listImporters.join(", ")} without a result: ${uncovered}`);
    for (const imp of [...new Set(entries.filter((e) => !released.has(e.importer)).map((e) => e.importer))]) {
      const mine = entries.filter((e) => e.importer === imp);
      const ex = excluded.find((x) => x.pipeline === imp);
      const results = new Map((ex?.check?.results ?? []).map((r) => [r.claimId, r]));
      const differ = mine.filter((e) => { const r = results.get(e.claimId); return !r || r.result !== e.own || r.otherPage !== e.other || stable(r.particulars) !== stable(e.particulars); });
      check(ex?.ground === "verification" && ex.claims === mine.length && results.size === mine.length && differ.length === 0,
        `${imp} is excluded on verification grounds and its MANIFEST entry carries the committed results: ${n(mine.length)} entries, ${n(results.size)} listed, ${differ.length} differ`);
    }
    const l = m.checks?.lists as { entriesChecked: number; entriesInRelease: number } | undefined;
    check(l !== undefined && l.entriesChecked === entries.length && l.entriesInRelease === inRelease.length, `MANIFEST.checks.lists agrees with the files: ${n(entries.length)} entries checked, ${n(inRelease.length)} in the release`);
  }

  console.log("\n## The form of the claim text");
  const pipelineCols = (await c.runAndReadAll(`DESCRIBE SELECT * FROM ${pq("pipelines")}`)).getRows().map((r) => String(r[0]));
  if (!pipelineCols.includes("textForm")) {
    check(false, "pipelines.textForm is in the file (export predates the column)");
  } else {
    const forms = textForms(fs.readFileSync("docs/paper/claim-text-forms.csv", "utf8"));
    const rows = (await c.runAndReadAll(`SELECT pipeline, textForm FROM ${pq("pipelines")}`)).getRows().map((r) => [String(r[0]), r[1] === null ? null : String(r[1])] as const);
    const wrongForm = rows.filter(([p, f]) => f === null || forms.get(p) !== f);
    check(wrongForm.length === 0, `pipelines.textForm is the form docs/paper/claim-text-forms.csv gives: ${n(rows.length)} importers, ${wrongForm.length} differ or have none`);
    const stray = [...forms.keys()].filter((p) => !rows.some(([r]) => r === p) && !excluded.some((e) => e.pipeline === p));
    check(m.sample ? true : stray.length === 0, `forms listed for an importer that is neither released nor excluded: ${stray.length}${stray.length ? ` (${stray.slice(0, 5).join(", ")})` : ""}`);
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
    // The source of a T1 change is "a dated source of its own": the files do not show that it is independent of the claim's.
    const independent = text.match(/\bindependen\w*/gi) ?? [];
    check(independent.length === 0, `${d}: the word "independent" is not used (${independent.length} uses)`);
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
  row("T1 claims (a source whose page the claim does not already use)", "t1", await one(`SELECT count(*) FROM ${pq("claims")} WHERE trajectoryT1`));
  row("curated trajectories", "curated", await one(`SELECT count(*) FROM ${pq("claims")} WHERE curatedTrajectory`));
  row("pipelines", "pipelines", await one(`SELECT count(*) FROM ${pq("pipelines")}`));
  row("status_history rows", "history_rows", await one(`SELECT count(*) FROM ${pq("status_history")}`));
  for (const k of ["first", "same_day_relabel", "retraction_repeal_entry", "row_sourced", "other"]) {
    row(`rowKind ${k}`, `rowkind_${k}`, await one(`SELECT count(*) FROM ${pq("status_history")} WHERE rowKind = '${k}'`));
  }
  row("placeholderDate rows", "placeholder_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE placeholderDate`));
  if (historyCols.includes("unverifiedEnrichment")) {
    row("rows with a verdict of the enrichment check", "checked_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE sourceCheck IS NOT NULL`));
    row("rows set aside as unverified enrichment", "unverified_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE unverifiedEnrichment`));
    row("counted changes with a source of their own (t1 rows)", "t1_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE trajectoryChange = 't1'`));
    row("counted changes without a page that is new to the claim (t2_only rows)", "t2_only_rows", await one(`SELECT count(*) FROM ${pq("status_history")} WHERE trajectoryChange = 't2_only'`));
  }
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
