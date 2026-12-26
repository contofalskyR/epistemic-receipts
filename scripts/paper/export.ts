/**
 * export.ts — the open-format release of the corpus for the Scientific Data
 * Data Descriptor (docs/handoffs/scientific-data-writing.md, Phase 1).
 *
 *   npx tsx scripts/paper/export.ts --out ~/er-export/2026-10-28          # full export
 *   npx tsx scripts/paper/export.ts --out /tmp/er-sample --sample 2000      # a quick format check
 *
 * Reads through app_ro only (DATABASE_URL_RO). One psql session runs every
 * \copy inside a single REPEATABLE READ READ ONLY transaction, so all files come
 * from one snapshot (recorded in MANIFEST.json). Nothing is written to the DB.
 *
 * Files (each as .csv.gz and .parquet, zstd):
 *   claims                     Claim: deleted = false, verificationStatus not DEPRECATED, pipeline not
 *                              excluded (the release rule; MANIFEST.rules, .census, .excludedPipelines),
 *                              + curatedTrajectory, enrichedTrajectory, trajectoryT1, trajectoryT2,
 *                              listCheck, listCheckOtherPage, listCheckParticulars, and (release-rules.ts)
 *                              retractionCheck, inForce, eventGroup, draftedBeforeSourceCheck
 *   status_history             ClaimStatusHistory rows of exported claims, + rowKind, placeholderDate, placeholderReason,
 *                              trajectoryChange, unverifiedEnrichment, sourceCheck
 *   sources                    Sources referenced by an exported edge or history row, + opensWikipedia
 *   edges                      Edge, not deleted, both ends exported
 *   claim_relations            ClaimRelation, both ends exported, linkKind upstream_record | identifier_match
 *   claim_relations_context    ClaimRelation, both ends exported, linkKind name_or_text_match (machine-derived
 *                              context links, not part of the core graph). The time_window links are left out
 *                              of the release and counted in the snapshot (MANIFEST.census.timeWindowLinksLeftOut)
 *   pipelines                  one row per ingestedBy: domain, claim count, the form of the claim text
 *                              (docs/paper/claim-text-forms.csv), upstream (lib/pipelines/registry.ts),
 *                              upstream licence status (docs/paper/upstream-licences.csv, when present),
 *                              + siteRead, dateMeans, selection (docs/paper/importer-notes.csv; "not recorded"
 *                              where nothing is recorded)
 * plus MANIFEST.json, DATA_DICTIONARY.md (docs/paper/data-dictionary.md) and
 * README_DATA.md (docs/paper/README_DATA.md). The two documents are templates: every
 * {{figure}} in them is filled from the exported files (scripts/paper/export-profile.ts;
 * the same counts are stored in MANIFEST.profile), so they describe the release, not a census.
 *
 * Personal data: only the seven files above are exported; every other table is
 * listed in MANIFEST.excludedTables with the columns that look personal (email,
 * name, ip, token, password, session, key, hash, address, phone). Email addresses
 * inside exported text (claim text, metadata, history reasons, source names,
 * relation context) are replaced by "[email removed]"; MANIFEST.redactions counts the
 * exported rows that carry the replacement (docs/paper/sql/15_pii_scan.sql lists them).
 *
 * Left out of the release, and counted in the same snapshot (MANIFEST.census): the
 * pipelines excluded on licence grounds (docs/paper/upstream-licences.csv, decision =
 * exclude), the pipelines excluded because their entries failed a check against their
 * own sources (docs/paper/release-exclusions.csv, ground = verification; nothing in the
 * database is changed for them), and claims with verificationStatus = 'DEPRECATED'
 * (records retired after a failed audit; they stay in the database for the audit trail).
 *
 * What counts as a change is decided after the copy, in DuckDB over the copied tables, by
 * scripts/paper/release-rules.ts (Build 7a, docs/paper/decisions.md 2i); the psql copy computes
 * rowKind, the two enrichment columns and the date placeholders of 1970 and of after the snapshot,
 * and nothing else. The rules: a row is a placeholder (placeholderReason) if its date is 1970-01-01
 * or after the snapshot, if it is a retraction that the retraction check puts in group C or D or
 * whose stored date is not the one the check found, or if it is a year-only row after the first on
 * a curated or enriched claim whose year is in neither its reason nor its source name. Placeholder
 * rows and rows with unverifiedEnrichment are set aside. A kept row is a change if its status differs
 * from that of the kept row before and its date is later with both dates cut to the coarser of the
 * two precisions. t1 = the row names a source with a page that the claim does not already use, in
 * its own links or in an earlier row; a sourced change that fails this is t2_only, and so is a
 * retraction or repeal documented by the claim's own URL-bearing Edge. Claims carry trajectoryT1 /
 * trajectoryT2; MANIFEST.trajectories counts them in claims and in events (a paper and its
 * retraction record are one event, and so is an eventGroup).
 *
 * Three checks made for the paper are carried in the files (scripts/paper/release-inputs.ts and
 * release-rule-inputs.ts read their committed results; the export stops if a result is missing or
 * names a row that is not there):
 *   - every retracted paper of the three importers that carry retractions was looked up at Crossref
 *     and in Retraction Watch's file and put in one of four groups (docs/paper/retraction-check/,
 *     results.csv.gz). claims.retractionCheck is the group.
 *   - the history rows with a source of their own on an enriched claim were each compared with the
 *     page their source names, in two scopes (docs/paper/enrichment-check/, results.csv and
 *     results-web.csv). status_history.sourceCheck
 *     is the outcome for a checked row (the check's seven outcomes, and full_text_unread for a row
 *     whose document could be read only as a title and an abstract); unverifiedEnrichment is true
 *     on the rows the check did not support. Such a row stays in the file and is set aside, with the placeholder-dated
 *     rows, before changes are counted: it is no trajectoryChange and puts no claim in T1 or T2.
 *   - the entries of the importers that hold their records as a list in the script were compared
 *     with the pages they cite (docs/paper/list-check/). claims.listCheck is the result for the
 *     entry, listCheckParticulars the outcome for each particular, listCheckOtherPage the result
 *     of the second comparison, with a page the claim does not cite, where one was made.
 *
 * enrichedTrajectory is derived here as well, not read from the database (which has no such
 * column): true for a claim of a bulk importer that a per-claim script under scripts/enrichments/
 * names, or that carries a history row with an enrichment source tag (enrichment-claims.ts). A
 * language model drafted those scripts, so the claim's rows after the first are its work.
 * MANIFEST.enrichment counts both routes.
 *
 * Options: --out <dir> (required), --sample <n> (LIMIT n per file, for testing;
 * flags a sample in the manifest), --exclude-pipelines a,b (drop those pipelines'
 * claims and everything attached to them), --keep-csv (keep uncompressed CSV),
 * --resume (reuse the snapshot already copied into --out: skip psql, convert the
 * CSVs still there, keep the tables already converted).
 */
import { config as loadEnv } from "dotenv";
import { execSync, spawnSync } from "child_process";
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import { pipeline } from "stream/promises";
import { createGzip } from "zlib";
import { DuckDBInstance } from "@duckdb/node-api";
import { PIPELINES } from "../../lib/pipelines/registry";
import { ENRICHMENT_DIR, enrichmentSourceTag, scanEnrichmentScripts } from "./enrichment-claims";
import { profileExport, renderTemplate } from "./export-profile";
import { gunzipSync } from "zlib";
import { RETRACTION_REPEAL_IMPORTERS, isUnverified, listChecks, readExclusions, sourceChecks, tally, textForms } from "./release-inputs";
import { importerNotes, retractionGroups } from "./release-rule-inputs";
import { PLACEHOLDER_REASONS, applyReleaseRules, trajectoryCounts } from "./release-rules";

loadEnv({ path: ".env.local", quiet: true });

const argv = process.argv.slice(2);
const opt = (k: string) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : undefined);
const OUT = opt("out");
const SAMPLE = opt("sample") ? Number(opt("sample")) : null;
const EXTRA_EXCLUDE = (opt("exclude-pipelines") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const KEEP_CSV = argv.includes("--keep-csv");
const RESUME = argv.includes("--resume");
if (!OUT) throw new Error("--out <dir> is required");

const EMAIL_RE = "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}";
const REDACTED = "[email removed]";
const LIMIT = SAMPLE ? ` LIMIT ${SAMPLE}` : "";
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

// ── Pipeline → domain (docs/paper/domain-map.csv) as a VALUES list ─────────────
const domainRows = fs.readFileSync("docs/paper/domain-map.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
const DOMAIN_VALUES = `(VALUES ${domainRows.map(([p, d]) => `(${q(p)},${q(d)})`).join(",")})`;

// ── Optional per-pipeline upstream licence table ───────────────────────────────
const LICENCE_CSV = "docs/paper/upstream-licences.csv";
type Licence = { pipeline: string; licence: string; status: string; licence_url: string; decision: string };
const licences: Licence[] = fs.existsSync(LICENCE_CSV) ? parseCsv(fs.readFileSync(LICENCE_CSV, "utf8")) as unknown as Licence[] : [];
// Pipelines excluded by the owner's licence decisions (upstream-licences.csv decision = exclude),
// plus any given with --exclude-pipelines. Excluding a pipeline drops its claims and everything
// attached to them (history, edges, sources only they reference, relations touching them).
const LICENCE_EXCLUDED = licences.filter((l) => l.decision === "exclude");
// Pipelines excluded because their entries failed a check against their own sources (owner, 2026-12-24).
// The rule works as the licence rule does: the claims stay in the database and are not exported.
const EXCLUSIONS_CSV = "docs/paper/release-exclusions.csv";
const VERIFICATION_EXCLUDED = fs.existsSync(EXCLUSIONS_CSV) ? readExclusions(fs.readFileSync(EXCLUSIONS_CSV, "utf8")) : [];
const bothGrounds = VERIFICATION_EXCLUDED.filter((v) => LICENCE_EXCLUDED.some((l) => l.pipeline === v.pipeline));
if (bothGrounds.length) throw new Error(`${EXCLUSIONS_CSV}: ${bothGrounds.map((v) => v.pipeline).join(", ")} is already excluded on licence grounds`);
const EXCLUDE = [...new Set([...LICENCE_EXCLUDED.map((l) => l.pipeline), ...VERIFICATION_EXCLUDED.map((v) => v.pipeline), ...EXTRA_EXCLUDE])];
const groundOf = (p: string): "licence" | "verification" | "option" =>
  LICENCE_EXCLUDED.some((l) => l.pipeline === p) ? "licence" : VERIFICATION_EXCLUDED.some((v) => v.pipeline === p) ? "verification" : "option";
const exclList = EXCLUDE.length ? EXCLUDE.map(q).join(",") : "''";
const LICENCE_VALUES = `(VALUES ${licences.length ? licences.map((l) => `(${q(l.pipeline)},${q(l.licence)},${q(l.status)})`).join(",") : "('', '', '')"})`;

// ── Claims of bulk importers whose history a per-claim script extended (enrichment-claims.ts) ──
// One script, one claim; the scan has checked the ids (letters, digits and hyphens only).
const ENRICHMENT = scanEnrichmentScripts();
const ENRICHMENT_VALUES = `(VALUES ${ENRICHMENT.length ? ENRICHMENT.map((e) => `(${q(e.claimId)})`).join(",") : "(NULL::text)"})`;

// ── The two checks made for the paper, read from their committed results (release-inputs.ts) ──
// The enrichment check: one verdict per history row. The rows the check did not support are set aside
// before changes are counted.
// Two scopes, checked at two times with the same four steps: the rows of the scripts drafted without web tools
// (results.csv, 2026-12-24) and every other row with a source of its own on an enriched claim (results-web.csv, 2026-12-25).
const CHECK_RESULTS = "docs/paper/enrichment-check/results.csv";
const CHECK_RESULTS_WEB = "docs/paper/enrichment-check/results-web.csv";
const SOURCE_CHECKS = [CHECK_RESULTS, CHECK_RESULTS_WEB].flatMap((f) => sourceChecks(fs.readFileSync(f, "utf8")));
if (new Set(SOURCE_CHECKS.map((v) => v.historyId)).size !== SOURCE_CHECKS.length) throw new Error(`${CHECK_RESULTS} and ${CHECK_RESULTS_WEB} give a verdict for the same history row`);
// The retraction check (docs/paper/retraction-check/): the group of each retracted paper, and in A and B its date.
const RETRACTION_RESULTS = "docs/paper/retraction-check/results.csv.gz";
const RETRACTION_CHECK = retractionGroups(gunzipSync(fs.readFileSync(RETRACTION_RESULTS)).toString("utf8"));
// What each importer's date means and how its records were selected, where that is recorded.
const NOTES_CSV = "docs/paper/importer-notes.csv";
const IMPORTER_NOTES = importerNotes(fs.readFileSync(NOTES_CSV, "utf8"));
// Sources a retraction row carries: the retraction importer's own, and the two tags of the correction batches of 2026-12.
// Such a row is judged by the retraction check, not by the enrichment check.
const RETRACTION_SOURCE_TAGS = ["crossref_retractions_v1", "crossref_retraction_notices_v1", "retraction_watch_records_v1"];
const CHECK_VALUES = `(VALUES ${SOURCE_CHECKS.length ? SOURCE_CHECKS.map((v) => `(${q(v.historyId)},${q(v.value)},${isUnverified(v.value)})`).join(",") : "(NULL::text, NULL::text, NULL::boolean)"})`;
// The list check: one result per entry. Entries of an importer the release excludes have no row to carry it.
const LIST_RESULTS = "docs/paper/list-check/results.csv";
const LIST_CHECKS = listChecks(fs.readFileSync(LIST_RESULTS, "utf8"));
const LIST_VALUES = `(VALUES ${LIST_CHECKS.length ? LIST_CHECKS.map((e) => `(${q(e.claimId)},${q(e.own)},${e.other ? q(e.other) : "NULL"},${q(JSON.stringify(e.particulars))})`).join(",") : "(NULL::text, NULL::text, NULL::text, NULL::text)"})`;
// The form of the claim text, per importer.
const FORMS_CSV = "docs/paper/claim-text-forms.csv";
const TEXT_FORMS = textForms(fs.readFileSync(FORMS_CSV, "utf8"));
const FORM_VALUES = `(VALUES ${[...TEXT_FORMS].map(([p, f]) => `(${q(p)},${q(f)})`).join(",")})`;

// ── Shared SQL fragments ───────────────────────────────────────────────────────
// The release rule. Records retired after a failed audit keep their rows in the database
// (verificationStatus = 'DEPRECATED', hidden from the site's default views) and are left out
// of the release (owner, 2026-12-23). The column is nullable: IS DISTINCT FROM keeps the nulls.
const RELEASED = (alias = "") =>
  `NOT ${alias}deleted AND ${alias}"verificationStatus" IS DISTINCT FROM 'DEPRECATED' AND ${alias}"ingestedBy" NOT IN (${exclList})`;
const LIVE_CLAIMS = `SELECT id FROM "Claim" WHERE ${RELEASED()}`;
const PLACEHOLDER = (a: string) => `(${a}."occurredAt"::date = DATE '1970-01-01' OR ${a}."occurredAt" > snap.t)`;
const RETRACTION_REPEAL = `(${RETRACTION_REPEAL_IMPORTERS.map((p) => `'${p}'`).join(",")})`;
const WAVE1 = `('voteview_v1','congress_votes_v1','uk_commons_v1','openparliament_ca_v1','howtheyvote_eu_v1','eu_parliament_v1','tweedekamer_v1','openfda_labels_v1','canada_bills_v1')`;
const iso = (col: string) => `to_char(${col}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const redact = (expr: string) => `regexp_replace(${expr}, '${EMAIL_RE}', '${REDACTED}', 'g')`;

// History rows of exported claims with the columns that are read from the database or from the
// enrichment check: rowKind, the two date placeholders (1970-01-01, after the snapshot), sourceCheck and
// unverifiedEnrichment. What counts as a change is decided after the copy, over the copied tables, by
// release-rules.ts: placeholderDate (with placeholderReason), trajectoryChange, and the claims' trajectoryT1 and
// trajectoryT2 leave here as the date test and as blanks and are filled there.
const HISTORY_CTE = `
  snap AS (SELECT now() AS t),
  live AS (${LIVE_CLAIMS}),
  chk(id, outcome, unverified) AS ${CHECK_VALUES},
  raw AS (
    SELECT h.*, c."ingestedBy",
           row_number() OVER w AS rn, lag(h."toAxis") OVER w AS prev_to, lag(h."occurredAt") OVER w AS prev_at,
           (s.id IS NOT NULL AND NOT s.deleted) AS sourced, ${PLACEHOLDER("h")} AS placeholder,
           chk.outcome AS source_check, coalesce(chk.unverified, false) AS unverified
    FROM "ClaimStatusHistory" h JOIN "Claim" c ON c.id = h."claimId" JOIN live ON live.id = h."claimId"
    LEFT JOIN "Source" s ON s.id = h."sourceId" LEFT JOIN chk ON chk.id = h.id, snap
    WINDOW w AS (PARTITION BY h."claimId" ORDER BY h.seq ASC NULLS LAST, h."occurredAt", h."createdAt")),
  hist AS (
    SELECT raw.*,
      CASE WHEN raw.rn = 1 THEN 'first'
           WHEN raw.sourced THEN 'row_sourced'
           WHEN raw."ingestedBy" IN ${WAVE1} AND raw.prev_to = 'RECORDED' AND raw."toAxis" = 'SETTLED' THEN 'same_day_relabel'
           WHEN raw."ingestedBy" IN ${RETRACTION_REPEAL} THEN 'retraction_repeal_entry'
           ELSE 'other' END AS row_kind,
      NULL::text AS trajectory_change
    FROM raw)`;

// Relation kind from followUpContext (docs/paper/sql/14_relation_heuristics.sql).
const LINK_KIND = `CASE
    WHEN r."relationType" IN ('CITES','RELATED') AND r."followUpContext" IS NULL THEN 'upstream_record'
    WHEN r."followUpContext"->>'method' LIKE 'exact %' THEN 'identifier_match'
    WHEN r."followUpContext"->>'heuristic' IN ('doi_match','doi_exact_match','nct_id_match','nih_reporter_publications+pubmed_doi','openalex_awards_funder_award_id') THEN 'identifier_match'
    WHEN r."followUpContext"->>'heuristic' ~ '(year|window|in_force)' THEN 'time_window'
    ELSE 'name_or_text_match' END`;

const RELATIONS = (core: boolean) => `
  WITH live AS (${LIVE_CLAIMS}), k AS (
    SELECT r.*, ${LINK_KIND} AS link_kind FROM "ClaimRelation" r
    JOIN live a ON a.id = r."fromClaimId" JOIN live b ON b.id = r."toClaimId")
  SELECT id, "fromClaimId", "toClaimId", "relationType", link_kind AS "linkKind",
         "followUpContext"->>'heuristic' AS heuristic, year,
         ${redact(`"followUpContext"::text`)} AS "followUpContext", ${iso(`"createdAt"`)} AS "createdAt"
  FROM k WHERE link_kind ${core ? "IN ('upstream_record','identifier_match')" : "= 'name_or_text_match'"}
  ORDER BY id${LIMIT}`;

type FileSpec = { name: string; sql: string; types: Record<string, string> };

const FILES: FileSpec[] = [
  {
    name: "claims",
    sql: `
      WITH snap AS (SELECT now() AS t), live AS (${LIVE_CLAIMS}),
      dm(pipeline, domain) AS ${DOMAIN_VALUES},
      lic(pipeline, licence, status) AS ${LICENCE_VALUES},
      enr_script(id) AS ${ENRICHMENT_VALUES},
      lst(id, own, other, particulars) AS ${LIST_VALUES},
      enr_tag AS (
        SELECT DISTINCT h."claimId" AS id FROM "ClaimStatusHistory" h JOIN "Source" s ON s.id = h."sourceId"
        WHERE NOT s.deleted AND ${enrichmentSourceTag(`s."ingestedBy"`)})
      SELECT c.id, ${redact("c.text")} AS text, c."epistemicAxis", ${iso(`c."claimEmergedAt"`)} AS "claimEmergedAt",
             c."claimEmergedPrecision", (c."claimEmergedAt"::date = DATE '1970-01-01' OR c."claimEmergedAt" > snap.t) AS "claimEmergedPlaceholder",
             c."ingestedBy", coalesce(dm.domain, 'UNMAPPED') AS domain, c."externalId",
             coalesce(c."externalId" LIKE 'trajectory:%', false) AS "curatedTrajectory",
             (NOT coalesce(c."externalId" LIKE 'trajectory:%', false) AND (es.id IS NOT NULL OR et.id IS NOT NULL)) AS "enrichedTrajectory",
             false AS "trajectoryT1", false AS "trajectoryT2",
             lst.own AS "listCheck", lst.other AS "listCheckOtherPage", lst.particulars AS "listCheckParticulars",
             lic.licence AS "upstreamLicence", lic.status AS "upstreamLicenceStatus",
             c."verificationStatus", c."claimType", ${redact("c.metadata::text")} AS metadata,
             c."parentClaimId", c."openAlexId", c."autoApproved", c."humanReviewed", c."reviewedBy",
             ${iso(`c."reviewedAt"`)} AS "reviewedAt", c."reviewConfidence"::text AS "reviewConfidence",
             c."currentStatus" AS "legacy_currentStatus", c."epistemicStatus" AS "legacy_epistemicStatus",
             ${iso(`c."createdAt"`)} AS "createdAt", ${iso(`c."updatedAt"`)} AS "updatedAt"
      FROM "Claim" c JOIN live ON live.id = c.id CROSS JOIN snap
      LEFT JOIN dm ON dm.pipeline = c."ingestedBy"
      LEFT JOIN lic ON lic.pipeline = c."ingestedBy"
      LEFT JOIN enr_script es ON es.id = c.id LEFT JOIN enr_tag et ON et.id = c.id
      LEFT JOIN lst ON lst.id = c.id
      ORDER BY c.id${LIMIT}`,
    types: {
      id: "VARCHAR", text: "VARCHAR", epistemicAxis: "VARCHAR", claimEmergedAt: "TIMESTAMP", claimEmergedPrecision: "VARCHAR",
      claimEmergedPlaceholder: "BOOLEAN", ingestedBy: "VARCHAR", domain: "VARCHAR", externalId: "VARCHAR",
      curatedTrajectory: "BOOLEAN", enrichedTrajectory: "BOOLEAN", trajectoryT1: "BOOLEAN", trajectoryT2: "BOOLEAN",
      listCheck: "VARCHAR", listCheckOtherPage: "VARCHAR", listCheckParticulars: "VARCHAR",
      upstreamLicence: "VARCHAR", upstreamLicenceStatus: "VARCHAR", verificationStatus: "VARCHAR",
      claimType: "VARCHAR", metadata: "VARCHAR", parentClaimId: "VARCHAR", openAlexId: "VARCHAR", autoApproved: "BOOLEAN",
      humanReviewed: "BOOLEAN", reviewedBy: "VARCHAR", reviewedAt: "TIMESTAMP", reviewConfidence: "VARCHAR",
      legacy_currentStatus: "VARCHAR", legacy_epistemicStatus: "VARCHAR", createdAt: "TIMESTAMP", updatedAt: "TIMESTAMP",
    },
  },
  {
    name: "status_history",
    sql: `
      WITH ${HISTORY_CTE}
      SELECT id, "claimId", seq, "fromAxis", "toAxis", ${iso(`"occurredAt"`)} AS "occurredAt", "datePrecision",
             community::text AS community, ${redact("reason")} AS reason, "sourceId", ${iso(`"createdAt"`)} AS "createdAt",
             row_kind AS "rowKind", placeholder AS "placeholderDate", trajectory_change AS "trajectoryChange",
             unverified AS "unverifiedEnrichment", source_check AS "sourceCheck"
      FROM hist ORDER BY "claimId", rn${LIMIT}`,
    types: {
      id: "VARCHAR", claimId: "VARCHAR", seq: "INTEGER", fromAxis: "VARCHAR", toAxis: "VARCHAR", occurredAt: "TIMESTAMP",
      datePrecision: "VARCHAR", community: "VARCHAR", reason: "VARCHAR", sourceId: "VARCHAR", createdAt: "TIMESTAMP",
      rowKind: "VARCHAR", placeholderDate: "BOOLEAN", trajectoryChange: "VARCHAR",
      unverifiedEnrichment: "BOOLEAN", sourceCheck: "VARCHAR",
    },
  },
  {
    name: "sources",
    sql: `
      WITH live AS (${LIVE_CLAIMS}), used AS (
        SELECT e."sourceId" AS id FROM "Edge" e JOIN live ON live.id = e."claimId" WHERE NOT e.deleted
        UNION
        SELECT h."sourceId" FROM "ClaimStatusHistory" h JOIN live ON live.id = h."claimId" WHERE h."sourceId" IS NOT NULL)
      SELECT s.id, ${redact("s.name")} AS name, s.url, ${iso(`s."publishedAt"`)} AS "publishedAt", s."methodologyType",
             s."ingestedBy", s."externalId", s."autoApproved", s."humanReviewed", s."reviewedBy",
             ${iso(`s."reviewedAt"`)} AS "reviewedAt", s."reviewConfidence"::text AS "reviewConfidence", ${iso(`s."createdAt"`)} AS "createdAt"
      FROM "Source" s JOIN used USING (id) WHERE NOT s.deleted
      ORDER BY s.id${LIMIT}`,
    types: {
      id: "VARCHAR", name: "VARCHAR", url: "VARCHAR", publishedAt: "TIMESTAMP", methodologyType: "VARCHAR", ingestedBy: "VARCHAR",
      externalId: "VARCHAR", autoApproved: "BOOLEAN", humanReviewed: "BOOLEAN", reviewedBy: "VARCHAR", reviewedAt: "TIMESTAMP",
      reviewConfidence: "VARCHAR", createdAt: "TIMESTAMP",
    },
  },
  {
    name: "edges",
    sql: `
      WITH live AS (${LIVE_CLAIMS})
      SELECT e.id, e."claimId", e."sourceId", e.type, e."evidenceType", e."ingestedBy", e."autoApproved", e."humanReviewed",
             e."reviewedBy", ${iso(`e."reviewedAt"`)} AS "reviewedAt", e."reviewConfidence"::text AS "reviewConfidence",
             ${iso(`e."createdAt"`)} AS "createdAt"
      FROM "Edge" e JOIN live ON live.id = e."claimId" JOIN "Source" s ON s.id = e."sourceId"
      WHERE NOT e.deleted AND NOT s.deleted
      ORDER BY e.id${LIMIT}`,
    types: {
      id: "VARCHAR", claimId: "VARCHAR", sourceId: "VARCHAR", type: "VARCHAR", evidenceType: "VARCHAR", ingestedBy: "VARCHAR",
      autoApproved: "BOOLEAN", humanReviewed: "BOOLEAN", reviewedBy: "VARCHAR", reviewedAt: "TIMESTAMP", reviewConfidence: "VARCHAR",
      createdAt: "TIMESTAMP",
    },
  },
  ...[true, false].map((core) => ({
    name: core ? "claim_relations" : "claim_relations_context",
    sql: RELATIONS(core),
    types: {
      id: "VARCHAR", fromClaimId: "VARCHAR", toClaimId: "VARCHAR", relationType: "VARCHAR", linkKind: "VARCHAR",
      heuristic: "VARCHAR", year: "INTEGER", followUpContext: "VARCHAR", createdAt: "TIMESTAMP",
    },
  })),
  {
    name: "pipelines",
    sql: `
      WITH dm(pipeline, domain) AS ${DOMAIN_VALUES},
      reg(pipeline, upstream_name, upstream_url) AS (VALUES ${PIPELINES.map((p) => `(${q(p.tag)},${q(p.upstreamName)},${q(p.upstreamUrl ?? "")})`).join(",")}),
      lic(pipeline, licence, status, licence_url) AS (VALUES ${licences.length ? licences.map((l) => `(${q(l.pipeline)},${q(l.licence)},${q(l.status)},${q(l.licence_url)})`).join(",") : "('', '', '', '')"}),
      tf(pipeline, form) AS ${FORM_VALUES}
      SELECT c."ingestedBy" AS pipeline, coalesce(dm.domain, 'UNMAPPED') AS domain, count(*) AS claims, tf.form AS "textForm",
             reg.upstream_name AS "upstreamName", nullif(reg.upstream_url, '') AS "upstreamUrl",
             lic.licence AS "upstreamLicence", lic.status AS "upstreamLicenceStatus", nullif(lic.licence_url, '') AS "upstreamLicenceUrl"
      FROM "Claim" c LEFT JOIN dm ON dm.pipeline = c."ingestedBy" LEFT JOIN reg ON reg.pipeline = c."ingestedBy"
      LEFT JOIN lic ON lic.pipeline = c."ingestedBy" LEFT JOIN tf ON tf.pipeline = c."ingestedBy"
      WHERE ${RELEASED("c.")}
      GROUP BY 1, 2, 4, 5, 6, 7, 8, 9 ORDER BY 3 DESC, 1`,
    types: {
      pipeline: "VARCHAR", domain: "VARCHAR", claims: "BIGINT", textForm: "VARCHAR", upstreamName: "VARCHAR", upstreamUrl: "VARCHAR",
      upstreamLicence: "VARCHAR", upstreamLicenceStatus: "VARCHAR", upstreamLicenceUrl: "VARCHAR",
    },
  },
];

// Tables dropped by the front-door Phase 3 migration on 2026-09-30 (STATUS.md "Current state").
// Not in the live DB, so not in this export; listed because the Zenodo v1.0.0 dump predates the drop.
const DROPPED_2026_09_30 = [
  "User", "ApiKey", "ApiUsage", "Session", "Account", "VerificationToken", "Follow",
  "Collection*", "*Subscription", "Org*", "Litigation*",
];
const PERSONAL_COL = /(email|name|^ip|ipaddress|token|password|session|key|hash|address|phone|body)/i;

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
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function dbUrl(): string {
  const url = process.env.DATABASE_URL_RO;
  if (!url) throw new Error("DATABASE_URL_RO missing from .env.local");
  return `${url.split("?")[0]}?sslmode=require`;
}

function psql(script: string): string {
  const res = spawnSync("psql", [dbUrl(), "-X", "-q", "-v", "ON_ERROR_STOP=1", "-P", "pager=off", "-A", "-t", "-f", "-"], {
    input: script,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    env: { ...process.env, PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=0" },
  });
  if (res.status !== 0) throw new Error(`psql failed: ${(res.stderr || "").split("\n").slice(0, 5).join(" | ")}`);
  return res.stdout;
}

const oneLine = (sql: string) => sql.replace(/\s+/g, " ").trim();

async function sha256(file: string): Promise<string> {
  const h = createHash("sha256");
  await pipeline(fs.createReadStream(file), h);
  return h.digest("hex");
}

async function main() {
  const out = path.resolve(OUT!.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  fs.mkdirSync(out, { recursive: true });
  // The tables as psql copies them, before the rules: kept apart from the release's own files.
  const copied = path.join(out, ".copied");
  fs.mkdirSync(copied, { recursive: true });
  const csvPath = (n: string) => path.join(copied, `${n}.csv`);
  const gitSha = execSync("git rev-parse HEAD").toString().trim();
  // The export's own inputs: scripts/paper, docs/paper (domain map, licences, dictionary, README), the registry,
  // and the per-claim enrichment scripts that enrichedTrajectory is read from.
  const gitDirty = execSync(`git status --porcelain -- scripts/paper docs/paper lib/pipelines/registry.ts ${ENRICHMENT_DIR}`).toString().trim() !== "";

  // 1. One read-only snapshot: metadata, scans, then every \copy.
  console.error(`exporting to ${out}${SAMPLE ? ` (sample ${SAMPLE})` : ""}${EXCLUDE.length ? `, excluding ${EXCLUDE.join(", ")}` : ""}`);
  const marker = "@@";
  const script = [
    "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;",
    `SELECT '${marker}snapshot|' || ${iso("now()")} || '|' || pg_current_snapshot()::text || '|' || current_setting('server_version');`,
    `SELECT '${marker}tables|' || string_agg(t.table_name || ':' || coalesce(cols.c, ''), ';' ORDER BY t.table_name) FROM information_schema.tables t
       LEFT JOIN (SELECT table_name, string_agg(column_name, ',' ORDER BY ordinal_position) AS c FROM information_schema.columns WHERE table_schema = 'public' GROUP BY 1) cols USING (table_name)
       WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE';`.replace(/\n\s*/g, " "),
    // What the release leaves out, counted in the same snapshot as the files.
    oneLine(`SELECT '${marker}census|' || json_build_object(
       'claimRows', (SELECT count(*) FROM "Claim"),
       'corpusClaims', (SELECT count(*) FROM "Claim" WHERE NOT deleted),
       'excludedPipelineClaims', (SELECT coalesce(json_object_agg(p, n), '{}'::json) FROM (
          SELECT "ingestedBy" AS p, count(*) AS n FROM "Claim" WHERE NOT deleted AND "ingestedBy" IN (${exclList}) GROUP BY 1) x),
       'deprecatedClaims', (SELECT coalesce(json_object_agg(p, n), '{}'::json) FROM (
          SELECT "ingestedBy" AS p, count(*) AS n FROM "Claim"
          WHERE NOT deleted AND "verificationStatus" = 'DEPRECATED' AND "ingestedBy" NOT IN (${exclList}) GROUP BY 1) x),
       'releasedClaims', (SELECT count(*) FROM "Claim" WHERE ${RELEASED()}),
       'timeWindowLinks', (WITH live AS (${LIVE_CLAIMS}) SELECT count(*) FROM "ClaimRelation" r JOIN live a ON a.id = r."fromClaimId" JOIN live b ON b.id = r."toClaimId" WHERE ${LINK_KIND} = 'time_window'))::text;`),
    ...FILES.map((f) => `\\copy (${oneLine(f.sql)}) TO ${q(csvPath(f.name))} WITH (FORMAT csv, HEADER true)\n\\echo ${marker}copied|${f.name}`),
    "COMMIT;",
  ].join("\n");
  // The snapshot's own facts are kept beside the CSVs so --resume can finish a
  // conversion without taking a new snapshot.
  const snapFile = path.join(out, ".snapshot.json");
  let lines: string[][];
  if (RESUME) {
    if (!fs.existsSync(snapFile)) throw new Error(`--resume: ${snapFile} not found`);
    lines = JSON.parse(fs.readFileSync(snapFile, "utf8"));
    console.error(`resuming the snapshot in ${snapFile}`);
  } else {
    const t0 = Date.now();
    const log = psql(script);
    console.error(`snapshot copied in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    lines = log.split("\n").filter((l) => l.startsWith(marker)).map((l) => l.slice(marker.length).split("|"));
    fs.writeFileSync(snapFile, JSON.stringify(lines));
  }
  const [, snapAt, snapId, pgVersion] = lines.find((l) => l[0] === "snapshot")!;
  const tableCols = new Map(
    lines.find((l) => l[0] === "tables")![1].split(";").map((x) => { const [t, c] = x.split(":"); return [t, (c ?? "").split(",").filter(Boolean)]; }),
  );
  const censusLine = lines.find((l) => l[0] === "census");
  if (!censusLine) throw new Error(`${snapFile} predates the census block (2026-12-23); rerun without --resume`);
  const census: {
    claimRows: number; corpusClaims: number; releasedClaims: number; timeWindowLinks?: number;
    excludedPipelineClaims: Record<string, number>; deprecatedClaims: Record<string, number>;
  } = JSON.parse(censusLine.slice(1).join("|"));
  if (census.timeWindowLinks === undefined) throw new Error(`${snapFile} predates the count of the time-window links (2026-12-25); rerun without --resume`);
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  // 2. The rules that decide what counts as a change (release-rules.ts), applied in DuckDB to the copied tables;
  //    then Parquet and csv.gz of each table, and a hash of everything.
  const duck = await (await DuckDBInstance.create(":memory:")).connect();
  const files: { path: string; table: string; format: string; rows: number; bytes: number; sha256: string }[] = [];
  const RULED: Record<string, string> = { claims: "rules_claims", status_history: "rules_status_history", sources: "rules_sources", pipelines: "rules_pipelines" };
  const parquetOf = (n: string) => path.join(out, `${n}.parquet`);
  const gzOf = (n: string) => path.join(out, `${n}.csv.gz`);
  const written = (n: string) => [parquetOf(n), gzOf(n)].every((p) => fs.existsSync(p) && fs.statSync(p).size > 0);
  const done = RESUME && !fs.existsSync(copied) && FILES.every((f) => written(f.name));
  if (!done) {
    // The rules read claims, history, sources and edges together, so a part of the copy cannot be finished alone.
    const gone = FILES.filter((f) => !fs.existsSync(csvPath(f.name))).map((f) => f.name);
    if (gone.length) throw new Error(`the copied table(s) ${gone.join(", ")} are not in ${copied}; run again without --resume`);
    for (const f of FILES) {
      const cols = Object.entries(f.types).map(([k, v]) => `'${k}': '${v}'`).join(", ");
      // psql writes RFC 4180 CSV (quotes doubled inside quoted fields); state the
      // dialect instead of letting the sniffer guess it (it guessed "no escape"
      // on status_history in the 2026-10-24 rehearsal and failed).
      await duck.run(
        `CREATE TABLE copied_${f.name} AS SELECT * FROM read_csv(${q(csvPath(f.name))}, auto_detect = false, header = true, delim = ',', quote = '"', escape = '"',
           columns = {${cols}}, timestampformat = '%Y-%m-%dT%H:%M:%S.%gZ', allow_quoted_nulls = false, max_line_size = 100000000)`,
      );
    }
    await applyReleaseRules(duck, { rel: (t) => `copied_${t}`, retractionCheck: RETRACTION_CHECK, importerNotes: IMPORTER_NOTES });
    for (const f of FILES) {
      const table = RULED[f.name] ?? `copied_${f.name}`;
      await duck.run(`COPY ${table} TO ${q(parquetOf(f.name))} (FORMAT parquet, COMPRESSION zstd)`);
      // The CSV as psql wrote it before the rules ran in DuckDB: t and f for a boolean, a timestamp with milliseconds and Z.
      const described = (await duck.runAndReadAll(`DESCRIBE ${table}`)).getRows().map((r) => [String(r[0]), String(r[1])]);
      const projection = described.map(([c, t]) =>
        t === "BOOLEAN" ? `CASE WHEN "${c}" THEN 't' WHEN NOT "${c}" THEN 'f' END AS "${c}"`
        : t.startsWith("TIMESTAMP") ? `strftime("${c}", '%Y-%m-%dT%H:%M:%S.%gZ') AS "${c}"` : `"${c}"`).join(", ");
      await duck.run(`COPY (SELECT ${projection} FROM ${table}) TO ${q(gzOf(f.name))} (FORMAT csv, HEADER true, COMPRESSION gzip)`);
    }
    if (!KEEP_CSV) fs.rmSync(copied, { recursive: true });
  }
  for (const f of FILES) {
    const rows = Number((await duck.runAndReadAll(`SELECT count(*) FROM read_parquet(${q(parquetOf(f.name))})`)).getRows()[0][0]);
    for (const [p, format] of [[gzOf(f.name), "csv.gz"], [parquetOf(f.name), "parquet"]] as const) {
      files.push({ path: path.basename(p), table: f.name, format, rows, bytes: fs.statSync(p).size, sha256: await sha256(p) });
    }
    console.error(`  ${f.name}: ${rows.toLocaleString("en-US")} rows`);
  }

  // 3. Count the files, check them against the snapshot's census, and render the two documents.
  const profile = await profileExport(duck, out);
  const exportedClaims = profile.tables.claims.rows;
  if (!SAMPLE) {
    const expected = census.corpusClaims - sum(census.excludedPipelineClaims) - sum(census.deprecatedClaims);
    if (census.releasedClaims !== expected || exportedClaims !== census.releasedClaims) {
      throw new Error(`claims.parquet holds ${exportedClaims} claims; the snapshot counted ${census.releasedClaims} released (corpus ${census.corpusClaims} − excluded importers ${sum(census.excludedPipelineClaims)} − deprecated ${sum(census.deprecatedClaims)} = ${expected})`);
    }
  }
  // enrichedTrajectory against the scripts it is read from. A script must name a claim of the importer in
  // its file name, never a curated trajectory, and every claim it names that is in the release must be marked.
  await duck.run(`CREATE OR REPLACE TEMP TABLE enrichment_scripts (id VARCHAR, filePipeline VARCHAR, script VARCHAR)`);
  for (let i = 0; i < ENRICHMENT.length; i += 500) {
    await duck.run(`INSERT INTO enrichment_scripts VALUES ${ENRICHMENT.slice(i, i + 500).map((e) => `(${q(e.claimId)}, ${q(e.pipeline)}, ${q(e.script)})`).join(", ")}`);
  }
  const column = async (sql: string) => (await duck.runAndReadAll(sql)).getRows().map((r) => String(r[0]));
  const enrichment = {
    rule: `not a curated trajectory, and either named by a script under ${ENRICHMENT_DIR}/ of the code repository (one script, one claim) or carrying a status_history row whose source has an ingestedBy that begins "enrich" or ends "enrichment"`,
    scriptsInRepository: ENRICHMENT.length,
    claimsNamedByAScript: (await column(`SELECT c.id FROM claims c JOIN enrichment_scripts e ON e.id = c.id WHERE c.enrichedTrajectory`)).length,
    claimsBySourceTagOnly: await column(`SELECT c.id FROM claims c ANTI JOIN enrichment_scripts e ON e.id = c.id WHERE c.enrichedTrajectory ORDER BY 1`),
    scriptClaimsNotInRelease: await column(`SELECT e.id FROM enrichment_scripts e ANTI JOIN claims c ON c.id = e.id ORDER BY 1`),
    enrichedTrajectory: profile.tables.claims.true.enrichedTrajectory,
  };
  const curatedNamed = await column(`SELECT e.script FROM enrichment_scripts e JOIN claims c ON c.id = e.id WHERE c.curatedTrajectory ORDER BY 1`);
  const otherImporter = await column(`SELECT e.script FROM enrichment_scripts e JOIN claims c ON c.id = e.id WHERE c.ingestedBy <> e.filePipeline ORDER BY 1`);
  const unmarked = await column(`SELECT e.id FROM enrichment_scripts e JOIN claims c ON c.id = e.id WHERE NOT c.enrichedTrajectory AND NOT c.curatedTrajectory ORDER BY 1`);
  if (curatedNamed.length) throw new Error(`${ENRICHMENT_DIR}: ${curatedNamed.length} script(s) name a curated trajectory (${curatedNamed.slice(0, 3).join(", ")})`);
  if (otherImporter.length) throw new Error(`${ENRICHMENT_DIR}: ${otherImporter.length} script(s) name a claim of another importer than their file name says (${otherImporter.slice(0, 3).join(", ")})`);
  if (unmarked.length) throw new Error(`claims.enrichedTrajectory is false on ${unmarked.length} claim(s) that a script names (${unmarked.slice(0, 3).join(", ")})`);
  if (enrichment.claimsNamedByAScript + enrichment.claimsBySourceTagOnly.length !== enrichment.enrichedTrajectory) throw new Error("claims.enrichedTrajectory does not add up to its two routes");

  // The two checks against the files. A sample holds a part of the rows and is not held to them.
  const count = async (sql: string) => Number((await duck.runAndReadAll(sql)).getRows()[0][0]);
  const pairs = async (sql: string) => Object.fromEntries((await duck.runAndReadAll(sql)).getRows().map((r) => [String(r[0]), Number(r[1])]));
  await duck.run(`CREATE OR REPLACE TEMP TABLE check_verdicts (id VARCHAR, claimId VARCHAR, outcome VARCHAR)`);
  for (let i = 0; i < SOURCE_CHECKS.length; i += 500) await duck.run(`INSERT INTO check_verdicts VALUES ${SOURCE_CHECKS.slice(i, i + 500).map((v) => `(${q(v.historyId)}, ${q(v.claimId)}, ${q(v.value)})`).join(", ")}`);
  await duck.run(`CREATE OR REPLACE TEMP TABLE list_entries (claimId VARCHAR, importer VARCHAR, own VARCHAR, other VARCHAR)`);
  for (let i = 0; i < LIST_CHECKS.length; i += 500) await duck.run(`INSERT INTO list_entries VALUES ${LIST_CHECKS.slice(i, i + 500).map((e) => `(${q(e.claimId)}, ${q(e.importer)}, ${q(e.own)}, ${e.other ? q(e.other) : "NULL"})`).join(", ")}`);
  const releasedImporters = new Set(await column(`SELECT pipeline FROM pipelines`));
  const listImporters = [...new Set(LIST_CHECKS.map((e) => e.importer))];
  if (!SAMPLE) {
    // 1. The enrichment check: every row in its scope has a verdict, and every verdict has its row.
    //    Its scope is every row with a source of its own on an enriched claim; a retraction row written by a correction
    //    batch is judged by the retraction check instead.
    const retractionTags = RETRACTION_SOURCE_TAGS.map(q).join(", ");
    const noVerdict = await column(`SELECT h.id FROM status_history h JOIN claims c ON c.id = h.claimId JOIN sources s ON s.id = h.sourceId WHERE c.enrichedTrajectory AND h.rowKind = 'row_sourced' AND h.sourceCheck IS NULL AND coalesce(s.ingestedBy, '') NOT IN (${retractionTags}) ORDER BY 1`);
    const noRow = await column(`SELECT v.id FROM check_verdicts v ANTI JOIN status_history h ON h.id = v.id AND h.claimId = v.claimId AND h.sourceCheck = v.outcome ORDER BY 1`);
    const outOfScope = await column(`SELECT h.id FROM status_history h JOIN claims c ON c.id = h.claimId WHERE h.sourceCheck IS NOT NULL AND (h.rowKind <> 'row_sourced' OR NOT c.enrichedTrajectory) ORDER BY 1`);
    const counted = await column(`SELECT id FROM status_history WHERE unverifiedEnrichment AND (trajectoryChange IS NOT NULL OR sourceCheck IS NULL OR sourceCheck = 'supported') ORDER BY 1`);
    if (noVerdict.length) throw new Error(`${CHECK_RESULTS}: ${noVerdict.length} history row(s) in the scope of the enrichment check have no verdict (${noVerdict.slice(0, 3).join(", ")}); the check has to be run on them before a release`);
    if (noRow.length) throw new Error(`${CHECK_RESULTS}: ${noRow.length} verdict(s) name a history row that is not in status_history with that claim and outcome (${noRow.slice(0, 3).join(", ")})`);
    if (outOfScope.length) throw new Error(`status_history.sourceCheck is set on ${outOfScope.length} row(s) outside the scope of the enrichment check (${outOfScope.slice(0, 3).join(", ")})`);
    if (counted.length) throw new Error(`status_history: ${counted.length} row(s) marked unverifiedEnrichment are counted as a change or carry no failing verdict (${counted.slice(0, 3).join(", ")})`);
    // 2. The list check: every claim of a list importer in the release has a result, and every result of such an importer its claim.
    for (const imp of listImporters.filter((i) => releasedImporters.has(i))) {
      const without = await column(`SELECT c.id FROM claims c WHERE c.ingestedBy = ${q(imp)} AND c.listCheck IS NULL ORDER BY 1`);
      const noClaim = await column(`SELECT e.claimId FROM list_entries e ANTI JOIN claims c ON c.id = e.claimId AND c.ingestedBy = e.importer AND c.listCheck = e.own WHERE e.importer = ${q(imp)} ORDER BY 1`);
      if (without.length) throw new Error(`${LIST_RESULTS}: ${without.length} claim(s) of ${imp} have no result of the list check (${without.slice(0, 3).join(", ")})`);
      if (noClaim.length) throw new Error(`${LIST_RESULTS}: ${noClaim.length} result(s) of ${imp} name a claim that is not in the release under that importer (${noClaim.slice(0, 3).join(", ")})`);
    }
    const strayList = await column(`SELECT c.id FROM claims c WHERE (c.listCheck IS NOT NULL OR c.listCheckOtherPage IS NOT NULL OR c.listCheckParticulars IS NOT NULL) AND c.id NOT IN (SELECT claimId FROM list_entries) ORDER BY 1`);
    if (strayList.length) throw new Error(`claims.listCheck is set on ${strayList.length} claim(s) the list check did not cover (${strayList.slice(0, 3).join(", ")})`);
    // 3. The form of the claim text: one for every importer in the release; a form for an importer that is
    //    neither released nor excluded is a mistyped tag.
    const noForm = await column(`SELECT pipeline FROM pipelines WHERE textForm IS NULL ORDER BY 1`);
    const strayForm = [...TEXT_FORMS.keys()].filter((p) => !releasedImporters.has(p) && !EXCLUDE.includes(p));
    if (noForm.length) throw new Error(`${FORMS_CSV}: no form of the claim text for ${noForm.join(", ")}`);
    if (strayForm.length) throw new Error(`${FORMS_CSV}: ${strayForm.join(", ")} is neither an importer of the release nor an excluded one`);
    // An importer excluded on verification grounds: the check named for it covers each of its claims.
    for (const v of VERIFICATION_EXCLUDED) {
      const entries = LIST_CHECKS.filter((e) => e.importer === v.pipeline).length;
      const claims = census.excludedPipelineClaims[v.pipeline] ?? 0;
      if (v.check === "list-check" && entries !== claims) throw new Error(`${EXCLUSIONS_CSV}: ${v.pipeline} has ${claims} claims in the snapshot and ${entries} entries in ${LIST_RESULTS}`);
    }
  }
  const checkSummary = (file: string) => { const s = JSON.parse(fs.readFileSync(file, "utf8")) as { fetchedFrom?: string; fetchedTo?: string; complete?: boolean }; return { complete: s.complete === true, pagesFetchedFrom: s.fetchedFrom ?? null, pagesFetchedTo: s.fetchedTo ?? null }; };
  const enrichmentParts = [checkSummary("docs/paper/enrichment-check/summary.json"), checkSummary("docs/paper/enrichment-check/summary-web.json")];
  const enrichmentCheck = { complete: enrichmentParts.every((p) => p.complete), pagesFetchedFrom: enrichmentParts[0].pagesFetchedFrom, pagesFetchedTo: enrichmentParts[1].pagesFetchedTo };
  const listCheck = checkSummary("docs/paper/list-check/summary.json");
  if (!SAMPLE && (!enrichmentCheck.complete || !listCheck.complete)) throw new Error("a check whose results the release carries is not complete (summary.json → complete)");
  const checks = {
    // status_history.sourceCheck and .unverifiedEnrichment
    enrichmentSources: {
      scope: `status_history rows with rowKind = 'row_sourced' on a claim with enrichedTrajectory: the rows that the per-claim scripts under ${ENRICHMENT_DIR}/ wrote with a source of their own. Checked in two parts with the same four steps: the rows of the scripts committed while the enrichment loop gave the language model no web tools (2026-12-24), and every other such row (2026-12-25)`,
      rule: "four steps in this order, the first that fails deciding the outcome: the address of the row's source resolves; the page is the document the source names; the text read states the event that the row's reason gives as the cause of the change; a date of the document or of the event agrees with the row's date. 'supported' if all four pass; every other outcome sets unverifiedEnrichment. A row with unverifiedEnrichment stays in the file and is set aside before changes are counted, so it is no trajectoryChange and puts no claim in trajectoryT1 or trajectoryT2. The check does not test whether the event justifies the new status",
      outcomes: {
        supported: "all four steps pass; the date agrees at the row's own precision, or the page gives a coarser date that contains it",
        dead: "the address answers 404 or 410, names no host, or serves a page that says the document is not there",
        unreachable: "a timeout or a 5xx answer, twice",
        refused_unread: "the host refused the check's client and the record could be read nowhere else; nothing was verified",
        other_document: "the page is not the document that the row's source names",
        event_not_on_page: "the whole text was read and does not state the event",
        full_text_unread: "the publisher refused the check's client, and the title and abstract that could be read elsewhere do not state the event: the row is not verified and not refuted (in the check's own files this is event_not_on_page with fullText = unread)",
        date_differs: "the page states the event with another date, or with none",
      },
      ...enrichmentCheck,
      rowsChecked: await count(`SELECT count(*) FROM status_history WHERE sourceCheck IS NOT NULL`),
      rowsByOutcome: await pairs(`SELECT sourceCheck, count(*) FROM status_history WHERE sourceCheck IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`),
      unverifiedRows: await count(`SELECT count(*) FROM status_history WHERE unverifiedEnrichment`),
      claimsWithACheckedRow: await count(`SELECT count(DISTINCT claimId) FROM status_history WHERE sourceCheck IS NOT NULL`),
      claimsWithAnUnverifiedRow: await count(`SELECT count(DISTINCT claimId) FROM status_history WHERE unverifiedEnrichment`),
      see: ["docs/paper/enrichment-check/README.md (code repository)", "docs/paper/enrichment-check/results.csv and results-web.csv (code repository): one line per row, with the span of the page each verdict rests on"],
    },
    // claims.retractionCheck, and the retraction rows that are placeholders (status_history.placeholderReason)
    retractions: {
      scope: "every claim of crossref_retractions_v1, openalex_v1 and openalex_journals_v1 with a DOI: the DOI was looked up at Crossref (created, published, updated-by, update-to), in the Retraction Watch data that Crossref publishes, and in OpenAlex's list of works flagged as retracted",
      groups: {
        A: "a separate notice: Crossref lists a retraction, withdrawal or removal with a DOI of its own, dated after the paper. The date is Retraction Watch's date for that notice, or else the notice's own publication date",
        B: "no separate notice, and a Retraction Watch record of nature Retraction dated after publication and after the registration of the paper's DOI, not marked as of unknown date. The date is that record's",
        C: "retracted according to Crossref, Retraction Watch or OpenAlex, with no date that A or B accepts: the REVERSED row is a placeholder (retraction_date_unknown) and is not counted",
        D: "the record is itself a notice (its update-to names another paper): the REVERSED row is a placeholder (record_is_a_notice) and is not counted",
      },
      resultsSha256: createHash("sha256").update(fs.readFileSync(RETRACTION_RESULTS)).digest("hex"),
      claimsInAGroup: RETRACTION_CHECK.length,
      claimsInAGroupInRelease: await pairs(`SELECT retractionCheck, count(*) FROM claims WHERE retractionCheck IS NOT NULL GROUP BY 1 ORDER BY 1`),
      byImporterAndGroup: await pairs(`SELECT ingestedBy || ' ' || retractionCheck, count(*) FROM claims WHERE retractionCheck IS NOT NULL GROUP BY 1 ORDER BY 1`),
      labelledReversedInNoGroup: await count(`SELECT count(*) FROM claims WHERE ingestedBy IN ('crossref_retractions_v1', 'openalex_v1', 'openalex_journals_v1') AND epistemicAxis = 'REVERSED' AND retractionCheck IS NULL AND NOT enrichedTrajectory`),
      placeholderRows: await pairs(`SELECT placeholderReason, count(*) FROM status_history WHERE placeholderReason LIKE 'retraction%' OR placeholderReason = 'record_is_a_notice' GROUP BY 1 ORDER BY 1`),
      see: ["docs/paper/retraction-check/README.md (code repository)", "docs/paper/retraction-check/results.csv.gz (code repository): one line per claim in a group, and per claim labelled REVERSED"],
    },
    // claims.listCheck, .listCheckOtherPage and .listCheckParticulars
    lists: {
      scope: `the claims of the importers that hold their records as a list written into the script (${listImporters.join(", ")}); the lists were written by a language model`,
      rule: "each entry was compared, particular by particular, with the page the claim cites (listCheck: the worst of its particulars, in the order differs, not_given, agrees_when_rounded, agrees; no_page where the address answers 404 or is a disambiguation page; no_address where the claim names none). Where an entry has no page and a list on another page should hold it, the entry was also compared with that list (listCheckOtherPage); that second comparison does not say whether the claim is supported by its own source. Only outcomes are released: the text of the pages is not reproduced",
      ...listCheck,
      entriesChecked: LIST_CHECKS.length,
      entriesInRelease: await count(`SELECT count(*) FROM claims WHERE listCheck IS NOT NULL`),
      entriesInReleaseByImporter: await pairs(`SELECT ingestedBy, count(*) FROM claims WHERE listCheck IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`),
      entriesInReleaseByResult: await pairs(`SELECT listCheck, count(*) FROM claims WHERE listCheck IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`),
      entriesInReleaseByOtherPageResult: await pairs(`SELECT listCheckOtherPage, count(*) FROM claims WHERE listCheckOtherPage IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`),
      entriesOfExcludedImporters: Object.fromEntries(listImporters.filter((i) => !releasedImporters.has(i)).map((i) => [i, LIST_CHECKS.filter((e) => e.importer === i).length])),
      see: ["docs/paper/list-check/README.md (code repository)", "docs/paper/list-check/results.csv (code repository): one line per particular"],
    },
  };

  // Rows of each exported text column that carry the email replacement.
  const redactions: Record<string, number> = {};
  for (const [t, col] of [["claims", "text"], ["claims", "metadata"], ["status_history", "reason"], ["sources", "name"], ["claim_relations", "followUpContext"], ["claim_relations_context", "followUpContext"]]) {
    redactions[`${t}.${col}`] = Number((await duck.runAndReadAll(`SELECT count(*) FROM ${t} WHERE contains(${col}, ${q(REDACTED)})`)).getRows()[0][0]);
  }
  for (const [src, dst] of [["docs/paper/data-dictionary.md", "DATA_DICTIONARY.md"], ["docs/paper/README_DATA.md", "README_DATA.md"]]) {
    const p = path.join(out, dst);
    fs.writeFileSync(p, renderTemplate(fs.readFileSync(src, "utf8"), profile, src, SAMPLE ? "(not in this sample)" : undefined));
    files.push({ path: dst, table: "", format: "md", rows: 0, bytes: fs.statSync(p).size, sha256: await sha256(p) });
  }

  // 4. Manifest.
  const exported = new Set(["Claim", "ClaimStatusHistory", "Source", "Edge", "ClaimRelation"]);
  const manifest = {
    dataset: "Epistemic Receipts",
    exportedAt: new Date().toISOString(),
    snapshot: { at: snapAt, postgresSnapshot: snapId, postgresVersion: pgVersion, isolation: "REPEATABLE READ READ ONLY", role: "app_ro" },
    git: { commit: gitSha, uncommittedExportInputs: gitDirty },
    sample: SAMPLE,
    // Counted in the snapshot the files come from: corpus = Claim.deleted = false;
    // released = corpus − excludedPipelines − excludedClaims.
    census: {
      claimRows: census.claimRows,
      corpusClaims: census.corpusClaims,
      excludedPipelineClaims: sum(census.excludedPipelineClaims),
      // the same claims by the ground of the exclusion (excludedPipelines[].ground)
      excludedPipelineClaimsByGround: Object.fromEntries((["licence", "verification", "option"] as const)
        .map((g) => [g, sum(Object.fromEntries(Object.entries(census.excludedPipelineClaims).filter(([p]) => groundOf(p) === g)))] as const)
        .filter(([g, n]) => g !== "option" || n > 0)),
      excludedDeprecatedClaims: sum(census.deprecatedClaims),
      releasedClaims: census.releasedClaims,
      // links between claims that only share a country and a period: in the database, left out of the release (owner, 2026-12-25)
      timeWindowLinksLeftOut: census.timeWindowLinks,
    },
    excludedPipelines: EXCLUDE.map((p) => {
      const claims = census.excludedPipelineClaims[p] ?? 0;
      const l = LICENCE_EXCLUDED.find((x) => x.pipeline === p);
      if (l) return { pipeline: p, ground: "licence", claims, reason: `upstream licence ${l.status}: ${l.licence}`, licenceUrl: l.licence_url };
      const v = VERIFICATION_EXCLUDED.find((x) => x.pipeline === p);
      if (!v) return { pipeline: p, ground: "option", claims, reason: "--exclude-pipelines", licenceUrl: null };
      // The results of the check that the exclusion rests on, entry by entry: these claims are not in the files,
      // so their results cannot stand in a column.
      const entries = LIST_CHECKS.filter((e) => e.importer === p);
      const second = entries.filter((e) => e.other !== null);
      return {
        pipeline: p, ground: "verification", claims, reason: v.reason, licenceUrl: null, decidedOn: v.decidedOn,
        databaseState: "unchanged: the claims are in the project's database and on its site as they were; no deprecation was written. They are withdrawn from this release by the export rule and can return in a later version once the list has been drawn again from a source that can be checked",
        check: v.check === "list-check" ? {
          name: v.check,
          what: "each entry of the importer's list compared, particular by particular, with the page the claim cites (result) and, where an entry has no page that can be read, with a list on a page the claim does not cite (otherPage); see checks.lists for the outcomes",
          entries: entries.length,
          entriesByResult: tally(entries.map((e) => e.own)),
          entriesComparedWithAnotherPage: second.length,
          entriesByOtherPageResult: tally(second.map((e) => e.other!)),
          results: entries.map((e) => ({ claimId: e.claimId, result: e.own, otherPage: e.other, particulars: e.particulars })),
        } : { name: v.check },
        see: v.see.map((s) => `${s} (code repository)`),
      };
    }),
    excludedClaims: [{
      rule: "verificationStatus = 'DEPRECATED'",
      claims: sum(census.deprecatedClaims),
      byPipeline: census.deprecatedClaims,
      reason: "records retired after a failed audit: kept in the database for the audit trail, hidden from the site's default views, not released",
      see: ["https://epistemic-receipts.vercel.app/corrections", "scripts/retired/ (code repository)"],
    }],
    rules: {
      claims: "Claim.deleted = false AND verificationStatus IS DISTINCT FROM 'DEPRECATED' AND ingestedBy not in excludedPipelines",
      "claims.enrichedTrajectory": "derived at export time, see enrichment.rule; the database has no such column",
      "claims.listCheck": "derived at export time from the committed results of the list check, see checks.lists; the database has no such column",
      status_history: "rows of exported claims",
      "status_history.placeholderDate": `true where placeholderReason is set (${PLACEHOLDER_REASONS.join(", ")}): occurredAt on 1970-01-01 or after snapshot.at; the REVERSED row of a retraction whose date is unknown (group C), whose record is itself a notice (D), or whose stored date is not the one the retraction check found (A, B); a year-only date on a curated or enriched claim, after its first row, whose year is in neither the row's reason nor the name of its source`,
      "status_history.trajectoryChange": "decided over the rows that are kept: a row with placeholderDate or unverifiedEnrichment is set aside first, and the row before a kept row is the kept row before it. A change is a kept row whose status differs from that row's and whose date is later, both dates cut to the coarser of the two precisions. t1 = the row of the change names a source whose page the claim does not already use, in another source it links or in an earlier row (addresses compared without letter case, scheme, www., fragment and closing slash); t2_only = any other sourced change, and an unsourced change on a claim of a retraction or repeal importer whose own source link carries an address",
      "claims.claimEmergedPlaceholder": "claimEmergedAt on 1970-01-01 or after snapshot.at; and on a retraction record (crossref_retractions_v1) in group C, or in A or B where the stored date is not the one the retraction check found",
      "claims.retractionCheck": "derived at export time from the committed results of the retraction check, see checks.retractions; the database has no such column",
      "claims.inForce": "hungary_legislation_v1, israel_knesset_v1, latvia_legislation_v1, malaysia_legislation_v1, malta_legislation_v1: in_force, not_in_force or not_yet_in_force as the act's own metadata says; null elsewhere. The status label of these claims does not follow it",
      "claims.eventGroup": "curated claims that record the same event: the first history row has the same date and the texts share at least 60 % of the words (three letters or more) of the shorter text; the value is the smallest claim id of the group. No claim is removed",
      "claims.draftedBeforeSourceCheck": "true on a curated claim created before 2026-06-17 07:23 UTC, when the curation prompt first told the language model to check its sources",
      "sources.opensWikipedia": "the address is on a host of wikipedia.org",
      "pipelines.siteRead": "the hosts that at least a tenth of the importer's linked claims name in a source address, the most common first, three at most; 'not recorded' where its claims link no address",
      "pipelines.dateMeans, pipelines.selection": "docs/paper/importer-notes.csv of the code repository; 'not recorded' where it has no entry",
      "status_history.unverifiedEnrichment": "derived at export time from the committed results of the enrichment check, see checks.enrichmentSources; the database has no such column",
      "pipelines.textForm": "docs/paper/claim-text-forms.csv of the code repository: the form of claims.text for the importer",
      sources: "referenced by an exported edge or by a history row of an exported claim",
      edges: "Edge.deleted = false, claim exported, source not deleted",
      claim_relations: "both claims exported; linkKind upstream_record | identifier_match",
      claim_relations_context: "both claims exported; linkKind name_or_text_match: machine-derived context, not core graph. The links of kind time_window (two claims that share a country and a period) are not released; census.timeWindowLinksLeftOut counts them",
    },
    files,
    // claims.enrichedTrajectory, by route: named by a committed per-claim script, or by a source tag alone.
    enrichment,
    // The checks whose results the files carry, counted from the files.
    checks,
    // T2 and T1 by kind of claim, in claims and in events (a paper and its retraction record are one event, and so is an eventGroup).
    trajectories: await trajectoryCounts(duck, "claims", "status_history"),
    // Counted from the files above (scripts/paper/export-profile.ts): rows, nulls per column,
    // true counts of boolean columns, value counts of categorical columns, named figures.
    profile,
    redactions: { replacement: REDACTED, pattern: EMAIL_RE, rowsWithReplacement: redactions },
    excludedTables: [...tableCols.keys()].filter((t) => !exported.has(t)).sort().map((t) => ({
      table: t,
      personalLookingColumns: tableCols.get(t)!.filter((c) => PERSONAL_COL.test(c)),
    })),
    droppedBeforeExport: { date: "2026-09-30", tables: DROPPED_2026_09_30, note: "dropped from the live database; never in this export" },
    excludedColumns: { Claim: ["searchVector (generated)", "deleted (always false)"], Edge: ["deleted (always false)"], Source: ["deleted (always false)"] },
  };
  fs.writeFileSync(path.join(out, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");

  // 5. Sizes.
  const total = files.reduce((s, f) => s + f.bytes, 0);
  console.log(`\n${out}`);
  for (const f of files) console.log(`${f.path.padEnd(34)} ${(f.bytes / 1e6).toFixed(1).padStart(10)} MB  ${f.rows ? f.rows.toLocaleString("en-US").padStart(11) + " rows" : ""}`);
  console.log(`${"MANIFEST.json".padEnd(34)} ${(fs.statSync(path.join(out, "MANIFEST.json")).size / 1e6).toFixed(3).padStart(10)} MB`);
  console.log(`total ${(total / 1e9).toFixed(2)} GB`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
