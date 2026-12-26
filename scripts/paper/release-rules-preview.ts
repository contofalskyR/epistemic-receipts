/**
 * release-rules-preview.ts: what T1 and T2 would be under the rules of Build 7a (release-rules.ts), counted
 * on an existing release without exporting anything. Reads the release's parquet files; writes nothing
 * to the database and nothing into the release folder.
 *
 *   npx tsx scripts/paper/release-rules-preview.ts --release ~/er-export/release-2026-12-25b \
 *     [--check docs/paper/retraction-check/results.csv.gz] [--web docs/paper/enrichment-check/results-web.csv] \
 *     [--plan-dates <file>] [--plan-papers <file>] [--json <file>]
 *
 * --check        the groups of the retraction check (claims in no group are left out)
 * --web          the verdicts of the second scope of the enrichment check: a row the check did not support is set aside
 * --plan-dates   what retraction-dates-2026-12 would write, from its dry run (--plan-out): rows re-dated, sources set
 * --plan-papers  what retracted-papers-2026-12 would add, from its dry run (--plan-out)
 * The plans are applied to a copy in memory, so the count is the one a release would give after the
 * owner has run both batches. Without them it is the count for the database as the release found it.
 */
import * as fs from "fs";
import * as path from "path";
import { gunzipSync } from "zlib";
import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { isUnverified, sourceChecks } from "./release-inputs";
import { RETRACTION_GROUPS, RETRACTION_RECORD_IMPORTER, applyReleaseRules, trajectoryCounts, type CheckedRetraction, type ImporterNote, type TrajectoryCount } from "./release-rules";
import { importerNotes, retractionGroups } from "./release-rule-inputs";

const argv = process.argv.slice(2);
const opt = (k: string) => (argv.includes("--" + k) ? argv[argv.indexOf("--" + k) + 1] : undefined);
const q = (s: string) => "'" + s.replace(/'/g, "''") + "'";
const n = (v: number) => v.toLocaleString("en-US");

function show(title: string, rows: TrajectoryCount[]): void {
  console.log("\n" + title);
  console.log("  kind          T2 claims  T1 claims  T2 events  T1 events    changes  of them t1");
  for (const r of rows) console.log("  " + r.kind.padEnd(12) + [r.t2Claims, r.t1Claims, r.t2Events, r.t1Events, r.changes, r.t1Changes].map((v) => n(v).padStart(11)).join(""));
}

async function main() {
  const dirArg = opt("release");
  if (!dirArg) throw new Error("--release <folder> is required");
  const dir = path.resolve(dirArg.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  const pq = (t: string) => "read_parquet(" + q(path.join(dir, t + ".parquet")) + ")";
  const duck: DuckDBConnection = await (await DuckDBInstance.create(":memory:")).connect();
  const rows = async (sql: string) => (await duck.runAndReadAll(sql)).getRows();
  const notes: ImporterNote[] = fs.existsSync("docs/paper/importer-notes.csv") ? importerNotes(fs.readFileSync("docs/paper/importer-notes.csv", "utf8")) : [];
  const result: Record<string, unknown> = { release: path.basename(dir), at: new Date().toISOString() };

  // 0. the release as it is
  await duck.run("CREATE VIEW rel_claims AS SELECT *, NULL::VARCHAR AS eventGroup FROM " + pq("claims"));
  const asIs = await trajectoryCounts(duck, "rel_claims", pq("status_history"));
  show("0. The release as it is (events: a paper and its retraction record are one)", asIs);
  result.asReleased = asIs;

  // 1. the new rules alone
  const base = (t: string) => (t === "status_history" ? "sim_status_history" : t === "sources" ? "sim_sources" : pq(t));
  await duck.run("CREATE TABLE sim_status_history AS SELECT * FROM " + pq("status_history"));
  await duck.run("CREATE TABLE sim_sources AS SELECT * FROM " + pq("sources"));
  await applyReleaseRules(duck, { rel: base, retractionCheck: [], importerNotes: notes });
  const rulesOnly = await trajectoryCounts(duck, "rules_claims", "rules_status_history");
  show("1. The new rules, without the retraction check and without the batches", rulesOnly);
  result.rulesOnly = rulesOnly;
  const lost = await rows(
    "SELECT CASE WHEN n.placeholderReason IS NOT NULL THEN 'placeholder: ' || n.placeholderReason WHEN n.trajectoryChange IS NULL THEN 'not later at the coarser precision' " +
    "  WHEN o.trajectoryChange = 't1' AND n.trajectoryChange = 't2_only' THEN 't1 to t2_only: no page the claim does not already use' WHEN o.trajectoryChange = n.trajectoryChange THEN 'unchanged' ELSE o.trajectoryChange || ' to ' || n.trajectoryChange END, count(*) " +
    "FROM " + pq("status_history") + " o JOIN rules_status_history n ON n.id = o.id WHERE o.trajectoryChange IS NOT NULL GROUP BY 1 ORDER BY 2 DESC");
  console.log("\n   what becomes of the " + n(asIs[4].changes) + " changes the release counts:");
  for (const r of lost) console.log("   " + n(Number(r[1])).padStart(9) + "  " + r[0]);
  const gained = Number((await rows("SELECT count(*) FROM " + pq("status_history") + " o JOIN rules_status_history n ON n.id = o.id WHERE o.trajectoryChange IS NULL AND n.trajectoryChange IS NOT NULL"))[0][0]);
  console.log("   " + n(gained).padStart(9) + "  rows that were no change and now are one");
  const firstYear = Number((await rows("SELECT count(*) FROM rules_rows WHERE reason0 = 'year_not_stated?' AND rn = 1"))[0][0]);
  console.log("   first rows of curated or enriched claims with a year in neither reason nor source name (not made placeholders): " + n(firstYear));
  result.whatBecomesOfTheChanges = lost.map((r) => [String(r[0]), Number(r[1])]);
  result.columns = {
    inForce: Object.fromEntries((await rows("SELECT ingestedBy || ' ' || inForce, count(*) FROM rules_claims WHERE inForce IS NOT NULL GROUP BY 1 ORDER BY 1")).map((r) => [String(r[0]), Number(r[1])])),
    eventGroups: Number((await rows("SELECT count(DISTINCT eventGroup) FROM rules_claims"))[0][0]),
    claimsInAnEventGroup: Number((await rows("SELECT count(*) FROM rules_claims WHERE eventGroup IS NOT NULL"))[0][0]),
    draftedBeforeSourceCheck: Number((await rows("SELECT count(*) FROM rules_claims WHERE draftedBeforeSourceCheck"))[0][0]),
    opensWikipedia: Number((await rows("SELECT count(*) FROM rules_sources WHERE opensWikipedia"))[0][0]),
    siteReadNotRecorded: Number((await rows("SELECT count(*) FROM rules_pipelines WHERE siteRead = 'not recorded'"))[0][0]),
    dateMeansRecorded: Number((await rows("SELECT count(*) FROM rules_pipelines WHERE dateMeans <> 'not recorded'"))[0][0]),
    selectionRecorded: Number((await rows("SELECT count(*) FROM rules_pipelines WHERE selection <> 'not recorded'"))[0][0]),
    pipelines: Number((await rows("SELECT count(*) FROM rules_pipelines"))[0][0]),
  };
  console.log("\n   new columns: " + JSON.stringify(result.columns));

  // 2. with the check, the second scope of the enrichment check, and the two batches
  const checkFile = opt("check");
  if (!checkFile) { if (opt("json")) fs.writeFileSync(opt("json")!, JSON.stringify(result, null, 1)); return; }
  const raw = fs.readFileSync(checkFile);
  const check: CheckedRetraction[] = retractionGroups(checkFile.endsWith(".gz") ? gunzipSync(raw).toString("utf8") : raw.toString("utf8"));
  result.retractionCheck = Object.fromEntries(RETRACTION_GROUPS.map((g) => [g, check.filter((r) => r.group === g).length]));
  const web = opt("web");
  if (web) {
    const verdicts = sourceChecks(fs.readFileSync(web, "utf8"));
    await duck.run("CREATE TEMP TABLE web (id VARCHAR, value VARCHAR, unverified BOOLEAN)");
    for (let i = 0; i < verdicts.length; i += 500) await duck.run("INSERT INTO web VALUES " + verdicts.slice(i, i + 500).map((v) => "(" + q(v.historyId) + ", " + q(v.value) + ", " + isUnverified(v.value) + ")").join(", "));
    const missing = Number((await rows("SELECT count(*) FROM web w ANTI JOIN sim_status_history h ON h.id = w.id"))[0][0]);
    if (missing) throw new Error(web + ": " + missing + " verdict(s) name a history row that is not in the release");
    await duck.run("UPDATE sim_status_history h SET sourceCheck = w.value, unverifiedEnrichment = w.unverified FROM web w WHERE h.id = w.id");
    result.webVerdicts = { rows: verdicts.length, notSupported: verdicts.filter((v) => isUnverified(v.value)).length };
  }
  const planCols = "{claimId: 'VARCHAR', rowId: 'VARCHAR', date: 'TIMESTAMP', precision: 'VARCHAR', srcExt: 'VARCHAR', srcUrl: 'VARCHAR', srcName: 'VARCHAR', reason: 'VARCHAR'}";
  for (const [k, table] of [["plan-dates", "plan_dates"], ["plan-papers", "plan_papers"]] as const) {
    const f = opt(k);
    await duck.run("CREATE TEMP TABLE " + table + " AS SELECT * FROM " + (f ? "read_json(" + q(f) + ", format = 'newline_delimited', columns = " + planCols + ")" : "(SELECT NULL::VARCHAR AS claimId, NULL::VARCHAR AS rowId, NULL::TIMESTAMP AS date, NULL::VARCHAR AS \"precision\", NULL::VARCHAR AS srcExt, NULL::VARCHAR AS srcUrl, NULL::VARCHAR AS srcName, NULL::VARCHAR AS reason WHERE false)"));
  }
  await duck.run(
    "INSERT INTO sim_sources BY NAME SELECT 'plan:' || srcExt AS id, any_value(srcName) AS name, any_value(srcUrl) AS url, srcExt AS externalId FROM (SELECT * FROM plan_dates UNION ALL SELECT * FROM plan_papers) p " +
    "WHERE srcExt IS NOT NULL AND srcExt NOT IN (SELECT externalId FROM sim_sources WHERE externalId IS NOT NULL) GROUP BY srcExt");
  const off = Number((await rows("SELECT count(*) FROM plan_dates p ANTI JOIN sim_status_history h ON h.id = p.rowId WHERE p.rowId IS NOT NULL"))[0][0]);
  if (off) console.log("   note: " + n(off) + " planned row(s) are not in the release (written after its snapshot); they are not counted");
  await duck.run(
    "UPDATE sim_status_history h SET occurredAt = p.date, datePrecision = p.precision, sourceId = coalesce(p.sid, h.sourceId) " +
    "FROM (SELECT p.*, s.id AS sid FROM plan_dates p LEFT JOIN sim_sources s ON s.externalId = p.srcExt WHERE p.rowId IS NOT NULL) p WHERE h.id = p.rowId");
  await duck.run(
    "INSERT INTO sim_status_history BY NAME SELECT p.claimId || '-REVERSED-' || strftime(p.date, '%Y-%m-%d') AS id, p.claimId, " +
    "  (SELECT coalesce(max(seq), 0) + 1 FROM sim_status_history h WHERE h.claimId = p.claimId) AS seq, 'RECORDED' AS fromAxis, 'REVERSED' AS toAxis, p.date AS occurredAt, p.precision AS datePrecision, " +
    "  'EXPERT_LITERATURE' AS community, p.reason, s.id AS sourceId, now()::TIMESTAMP AS createdAt, 'row_sourced' AS rowKind, false AS placeholderDate, false AS unverifiedEnrichment " +
    "FROM plan_papers p JOIN sim_sources s ON s.externalId = p.srcExt WHERE p.claimId IN (SELECT id FROM " + pq("claims") + ")");
  result.plans = {
    datesRows: Number((await rows("SELECT count(*) FROM plan_dates WHERE rowId IS NOT NULL"))[0][0]),
    datesClaims: Number((await rows("SELECT count(*) FROM plan_dates"))[0][0]),
    papersRows: Number((await rows("SELECT count(*) FROM plan_papers"))[0][0]),
  };
  // A retraction record stores the date a second time, as the claim's own date: the batch corrects that too.
  await duck.run(
    "CREATE VIEW sim_claims AS SELECT c.* REPLACE (coalesce(p.date, c.claimEmergedAt) AS claimEmergedAt, coalesce(p.precision, c.claimEmergedPrecision) AS claimEmergedPrecision) " +
    "FROM " + pq("claims") + " c LEFT JOIN (SELECT claimId, any_value(date) AS date, any_value(precision) AS precision FROM plan_dates WHERE date IS NOT NULL GROUP BY claimId) p " +
    "  ON p.claimId = c.id AND c.ingestedBy = " + q(RETRACTION_RECORD_IMPORTER));
  await applyReleaseRules(duck, { rel: (t) => (t === "claims" ? "sim_claims" : base(t)), retractionCheck: check, importerNotes: notes });
  const final = await trajectoryCounts(duck, "rules_claims", "rules_status_history");
  show("2. The new rules with the retraction check" + (web ? ", the second scope of the enrichment check" : "") + (opt("plan-dates") || opt("plan-papers") ? " and the batches as planned" : " (no batch applied)"), final);
  result.final = final;
  const reasons = await rows("SELECT coalesce(placeholderReason, '(none)'), count(*) FROM rules_status_history GROUP BY 1 ORDER BY 2 DESC");
  console.log("\n   rows by placeholderReason: " + reasons.map((r) => r[0] + " " + n(Number(r[1]))).join(" · "));
  result.placeholderReasons = Object.fromEntries(reasons.map((r) => [String(r[0]), Number(r[1])]));
  const byGroup = await rows(
    "SELECT c.ingestedBy, coalesce(c.retractionCheck, 'none'), count(*), count(*) FILTER (WHERE c.trajectoryT2), count(*) FILTER (WHERE c.trajectoryT1), count(*) FILTER (WHERE c.claimEmergedPlaceholder) FROM rules_claims c " +
    "WHERE c.ingestedBy IN ('crossref_retractions_v1', 'openalex_v1', 'openalex_journals_v1') AND (c.retractionCheck IS NOT NULL OR c.epistemicAxis = 'REVERSED') GROUP BY 1, 2 ORDER BY 1, 2");
  console.log("\n   importer, group: claims, in T2, in T1, claimEmergedAt a placeholder");
  for (const r of byGroup) console.log("   " + String(r[0]).padEnd(26) + String(r[1]).padEnd(6) + [r[2], r[3], r[4], r[5]].map((v) => n(Number(v)).padStart(9)).join(""));
  result.byGroup = byGroup.map((r) => r.map((v) => (typeof v === "bigint" ? Number(v) : v)));
  if (opt("json")) fs.writeFileSync(opt("json")!, JSON.stringify(result, null, 1));
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
