/**
 * release-rules.ts: the rules of Build 7a that decide which history rows count as a change and
 * what the release says about a claim (owner decision 2026-12-25, docs/paper/decisions.md §1i, step 5).
 *
 * The rules are applied in DuckDB to the tables as export.ts copies them from the database
 * (claims, status_history, sources, edges, pipelines), so the same code serves the export,
 * the tests (tests/unit/paper-release-rules.test.ts) and a preview on an existing release
 * (release-rules-preview.ts). Nothing here reads the database.
 *
 * 1. Placeholder dates, with the reason in status_history.placeholderReason. A placeholder row stays
 *    in the file and is set aside before changes are counted:
 *      date_1970, date_after_snapshot    as before (the export's own test of the date)
 *      retraction_date_unknown           the REVERSED row of a retraction the check puts in group C
 *      record_is_a_notice                the same for group D
 *      retraction_date_unconfirmed       the REVERSED row of a retraction in group A or B whose date is not the one the
 *                                        check found (the correction batch left the claim out, or has not been run)
 *      year_not_stated                   a year-only date on a curated or enriched claim, after its first row,
 *                                        whose year is in neither the row's reason nor the name of its source
 *    The claimEmergedAt of a retraction record is a placeholder too (claimEmergedPlaceholder) in group C, and in
 *    A or B where it is not the date the check found.
 * 2. A change is a kept row whose status differs from the kept row before it and whose date is later,
 *    both dates cut to the coarser of the two precisions (YEAR, QUARTER, MONTH, DAY).
 * 3. t1: the row names a source whose page the claim does not already use, in another source it links
 *    or in an earlier row. A sourced change that names no new page is t2_only, on curated claims too.
 *    An unsourced change is t2_only where the claim is a retraction or repeal with a link of its own,
 *    as before.
 * 4. claims: retractionCheck (A to D), inForce (five importers), eventGroup (curated claims that
 *    record the same event), draftedBeforeSourceCheck (curated claims drafted before the prompt
 *    told the model to check its sources, 2026-06-17 07:23 UTC).
 * 5. sources: opensWikipedia. pipelines: siteRead (from the links), dateMeans and selection
 *    (docs/paper/importer-notes.csv; "not recorded" where it has no entry).
 * 6. Events: a paper and its retraction record are one event, and so is an eventGroup.
 */
import type { DuckDBConnection } from "@duckdb/node-api";
import { RETRACTION_REPEAL_IMPORTERS, URL_PATTERN } from "./release-inputs";

export const RETRACTION_IMPORTERS = ["crossref_retractions_v1", "openalex_v1", "openalex_journals_v1"] as const;
export const RETRACTION_RECORD_IMPORTER = "crossref_retractions_v1";
export const RETRACTION_GROUPS = ["A", "B", "C", "D"] as const;
export type RetractionGroup = (typeof RETRACTION_GROUPS)[number];
export const PLACEHOLDER_REASONS = ["date_1970", "date_after_snapshot", "retraction_date_unknown", "record_is_a_notice", "retraction_date_unconfirmed", "year_not_stated"] as const;
/** When the curation prompt first told the model to check its sources (owner, 2026-12-25). */
export const SOURCE_CHECK_PROMPT_AT = "2026-06-17 07:23:00";
export const NOT_RECORDED = "not recorded";
/** Sources a correction batch of 2026-12 gives a retraction row (retraction-batches-lib.ts) and the importer's own. */
const RETRACTION_SOURCE = (ext: string) => "(" + ext + " LIKE 'crossref\\_retraction\\_%' ESCAPE '\\' OR " + ext + " LIKE 'retraction\\_watch\\_record\\_%' ESCAPE '\\')";

const q = (s: string) => "'" + s.replace(/'/g, "''") + "'";
const list = (xs: readonly string[]) => xs.map(q).join(", ");

/** An address as it is compared: without letter case, scheme, "www.", fragment and closing slash. */
export const pageOf = (url: string) =>
  "nullif(regexp_replace(regexp_replace(regexp_replace(lower(trim(" + url + ")), '#.*$', ''), '^[a-z][a-z0-9+.-]*://(www\\.)?', ''), '/+$', ''), '')";
/** The same in TypeScript, for the tests. */
export const pageOfText = (url: string) => url.trim().toLowerCase().replace(/#.*$/, "").replace(/^[a-z][a-z0-9+.-]*:\/\/(www\.)?/, "").replace(/\/+$/, "");

const rank = (p: string) => "CASE " + p + " WHEN 'YEAR' THEN 3 WHEN 'QUARTER' THEN 2 WHEN 'MONTH' THEN 1 ELSE 0 END";
const cut = (d: string, r: string) =>
  "CASE " + r + " WHEN 3 THEN date_trunc('year', " + d + ") WHEN 2 THEN date_trunc('quarter', " + d + ") WHEN 1 THEN date_trunc('month', " + d + ") ELSE date_trunc('day', " + d + ") END";

/** A stored date is the date the retraction check found: the same precision, and the same day, month or year. k names the check's row. */
const sameDate = (at: string, precision: string, k: string) =>
  "(coalesce(" + precision + ", 'DAY') = " + k + ".checkedPrecision AND left(strftime(" + at + ", '%Y-%m-%d'), CASE " + k + ".checkedPrecision WHEN 'YEAR' THEN 4 WHEN 'MONTH' THEN 7 ELSE 10 END) = " + k + ".checkedDate)";

/** The DOI of a paper or of a retraction record, as its metadata holds it. */
export const doiOf = (metadata: string) =>
  "nullif(lower(regexp_replace(coalesce(json_extract_string(" + metadata + ", '$.doi'), ''), '^https?://(dx\\.)?doi\\.org/', '', 'i')), '')";

/** In force or not, as the act's own metadata says; null where the importer is not one of the five or the metadata is silent. */
export const inForceOf = (importer: string, metadata: string) => {
  const st = "json_extract_string(" + metadata + ", '$.status')", lv = "json_extract_string(" + metadata + ", '$.lawValidityId')";
  return "CASE " + importer +
    " WHEN 'hungary_legislation_v1' THEN CASE " + st + " WHEN 'in_force' THEN 'in_force' WHEN 'not_in_force' THEN 'not_in_force' WHEN 'future' THEN 'not_yet_in_force' END" +
    " WHEN 'israel_knesset_v1' THEN CASE " + lv + " WHEN '6079' THEN 'in_force' WHEN '6080' THEN 'not_in_force' WHEN '6081' THEN 'not_in_force' WHEN '6082' THEN 'not_in_force' WHEN '6083' THEN 'not_yet_in_force' END" +
    " WHEN 'latvia_legislation_v1' THEN CASE " + st + " WHEN 'Spēkā esošs' THEN 'in_force' WHEN 'Zaudējis spēku' THEN 'not_in_force' WHEN 'Spēkā neesošs' THEN 'not_in_force' WHEN 'Vēl nav spēkā' THEN 'not_yet_in_force' END" +
    " WHEN 'malaysia_legislation_v1' THEN CASE " + st + " WHEN 'In Force' THEN 'in_force' WHEN 'Repealed' THEN 'not_in_force' END" +
    " WHEN 'malta_legislation_v1' THEN CASE " + st + " WHEN 'In Force' THEN 'in_force' WHEN 'Repealed' THEN 'not_in_force' END END";
};
export const IN_FORCE_IMPORTERS = ["hungary_legislation_v1", "israel_knesset_v1", "latvia_legislation_v1", "malaysia_legislation_v1", "malta_legislation_v1"] as const;

export const opensWikipedia = (url: string) => "coalesce(regexp_matches(lower(" + url + "), '^https?://([a-z0-9-]+\\.)*wikipedia\\.org([/:?#]|$)'), false)";

// ── curated claims that record the same event ───────────────────────────────────

export interface CuratedClaim { id: string; text: string; firstAt: string | null }
const wordsOf = (t: string) => new Set((t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3));

/**
 * Curated claims whose first history row has the same date and whose texts share at least 60 % of the
 * words (three letters or more) of the shorter text; pairs are joined into groups. The group is named
 * after the smallest claim id in it. A claim in no group is not in the result.
 */
export function eventGroups(claims: CuratedClaim[]): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!; let y = x; while (y !== r) { const n = parent.get(y)!; parent.set(y, r); y = n; } return r; };
  const byDate = new Map<string, { id: string; words: Set<string> }[]>();
  for (const c of claims) {
    if (!c.firstAt) continue;
    const l = byDate.get(c.firstAt) ?? [];
    l.push({ id: c.id, words: wordsOf(c.text) });
    byDate.set(c.firstAt, l);
  }
  for (const l of byDate.values())
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length; j++) {
        const a = l[i].words, b = l[j].words, m = Math.min(a.size, b.size);
        if (!m) continue;
        let shared = 0;
        for (const w of a) if (b.has(w)) shared++;
        if (shared / m >= 0.6) {
          const ra = find(l[i].id), rb = find(l[j].id);
          if (!parent.has(ra)) parent.set(ra, ra);
          if (!parent.has(rb)) parent.set(rb, rb);
          if (ra !== rb) parent.set(ra, rb);
        }
      }
  const members = new Map<string, string[]>();
  for (const id of parent.keys()) { const r = find(id); members.set(r, [...(members.get(r) ?? []), id]); }
  const out = new Map<string, string>();
  for (const ids of members.values()) {
    if (ids.length < 2) continue;
    const name = [...ids].sort()[0];
    for (const id of ids) out.set(id, name);
  }
  return out;
}

// ── the rules ───────────────────────────────────────────────────────────────────

export interface CheckedRetraction { claimId: string; group: RetractionGroup; date: string; precision: string }
export interface ImporterNote { pipeline: string; dateMeans: string; selection: string }
export interface RuleInputs {
  /** The relation holding a copied table: a table name, or a read_parquet(...) call. */
  rel: (table: "claims" | "status_history" | "sources" | "edges" | "pipelines") => string;
  /** The group of every claim the retraction check put in one (docs/paper/retraction-check/), with the date it found in A and B (YYYY-MM-DD, YYYY-MM or YYYY). */
  retractionCheck: CheckedRetraction[];
  importerNotes: ImporterNote[];
}

async function values(duck: DuckDBConnection, table: string, columns: string, rows: string[][]): Promise<void> {
  await duck.run("CREATE OR REPLACE TEMP TABLE " + table + " (" + columns + ")");
  for (let i = 0; i < rows.length; i += 2000)
    await duck.run("INSERT INTO " + table + " VALUES " + rows.slice(i, i + 2000).map((r) => "(" + r.map(q).join(", ") + ")").join(", "));
}

/**
 * Builds rules_status_history, rules_claims, rules_sources and rules_pipelines: the copied tables with
 * the derived columns of this build replaced or added (new columns at the end). Edges are not changed.
 */
export async function applyReleaseRules(duck: DuckDBConnection, input: RuleInputs): Promise<void> {
  const { rel } = input;
  const bad = input.retractionCheck.filter((r) => !RETRACTION_GROUPS.includes(r.group));
  if (bad.length) throw new Error("retraction check: " + bad.length + " row(s) with a group that is not A to D");
  const undated = input.retractionCheck.filter((r) => (r.group === "A" || r.group === "B") && !(r.precision === "DAY" ? /^\d{4}-\d{2}-\d{2}$/ : r.precision === "MONTH" ? /^\d{4}-\d{2}$/ : r.precision === "YEAR" ? /^\d{4}$/ : /^$/).test(r.date));
  if (undated.length) throw new Error("retraction check: " + undated.length + " claim(s) in group A or B have no date of the precision they state (" + undated.slice(0, 3).map((r) => r.claimId).join(", ") + ")");
  await values(duck, "rules_check", "claimId VARCHAR, grp VARCHAR, checkedDate VARCHAR, checkedPrecision VARCHAR", input.retractionCheck.map((r) => [r.claimId, r.group, r.date, r.precision]));
  const twice = (await duck.runAndReadAll("SELECT count(*) FROM (SELECT claimId FROM rules_check GROUP BY 1 HAVING count(*) > 1)")).getRows()[0][0];
  if (Number(twice)) throw new Error("retraction check: " + twice + " claim(s) are listed twice");
  await values(duck, "rules_notes", "pipeline VARCHAR, dateMeans VARCHAR, selection VARCHAR", input.importerNotes.map((n) => [n.pipeline, n.dateMeans, n.selection]));

  // every history row, in the export's order, with what the rules need to know about it
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_rows AS " +
    "SELECT h.id, h.claimId, h.toAxis, h.occurredAt, h.datePrecision, h.sourceId, " +
    "  row_number() OVER (PARTITION BY h.claimId ORDER BY h.seq ASC NULLS LAST, h.occurredAt, h.createdAt, h.id) AS rn, " +
    "  c.ingestedBy, (s.id IS NOT NULL) AS sourced, " + pageOf("s.url") + " AS page, coalesce(h.unverifiedEnrichment, false) AS unverified, " +
    "  CASE WHEN h.occurredAt::date = DATE '1970-01-01' THEN 'date_1970' " +
    "       WHEN h.placeholderDate THEN 'date_after_snapshot' " +
    "       WHEN h.toAxis = 'REVERSED' AND c.ingestedBy IN (" + list(RETRACTION_IMPORTERS) + ") AND k.grp IN ('C', 'D') " +
    "            AND (c.ingestedBy = " + q(RETRACTION_RECORD_IMPORTER) + " OR NOT c.enrichedTrajectory OR " + RETRACTION_SOURCE("coalesce(s.externalId, '')") + ") " +
    "         THEN CASE k.grp WHEN 'C' THEN 'retraction_date_unknown' ELSE 'record_is_a_notice' END " +
    "       WHEN h.toAxis = 'REVERSED' AND c.ingestedBy IN (" + list(RETRACTION_IMPORTERS) + ") AND k.grp IN ('A', 'B') " +
    "            AND (c.ingestedBy = " + q(RETRACTION_RECORD_IMPORTER) + " OR NOT c.enrichedTrajectory OR " + RETRACTION_SOURCE("coalesce(s.externalId, '')") + ") " +
    "            AND NOT " + sameDate("h.occurredAt", "h.datePrecision", "k") + " THEN 'retraction_date_unconfirmed' " +
    "       WHEN (c.curatedTrajectory OR c.enrichedTrajectory) AND h.datePrecision = 'YEAR' " +
    "            AND position(CAST(abs(year(h.occurredAt)) AS VARCHAR) IN coalesce(h.reason, '')) = 0 " +
    "            AND position(CAST(abs(year(h.occurredAt)) AS VARCHAR) IN coalesce(s.name, '')) = 0 THEN 'year_not_stated?' " +
    "  END AS reason0 " +
    "FROM " + rel("status_history") + " h JOIN " + rel("claims") + " c ON c.id = h.claimId " +
    "LEFT JOIN " + rel("sources") + " s ON s.id = h.sourceId LEFT JOIN rules_check k ON k.claimId = h.claimId",
  );
  // the year rule spares a claim's first row: its date is the claim's own, and there is no row before it to be later than
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_flag AS SELECT * EXCLUDE (reason0), " +
    "  CASE WHEN reason0 = 'year_not_stated?' THEN CASE WHEN rn > 1 THEN 'year_not_stated' END ELSE reason0 END AS placeholderReason FROM rules_rows",
  );
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_kept AS " +
    "SELECT id, lag(toAxis) OVER w AS prevTo, lag(occurredAt) OVER w AS prevAt, lag(datePrecision) OVER w AS prevPrecision, row_number() OVER w AS krn " +
    "FROM rules_flag WHERE placeholderReason IS NULL AND NOT unverified WINDOW w AS (PARTITION BY claimId ORDER BY rn)",
  );
  // pages the claim already uses: in another source it links, or in an earlier row
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_linked AS SELECT DISTINCT e.claimId, e.sourceId, " + pageOf("s.url") + " AS page, " +
    "  regexp_matches(s.url, " + q(URL_PATTERN) + ", 'i') AS isUrl " +
    "FROM " + rel("edges") + " e JOIN " + rel("sources") + " s ON s.id = e.sourceId WHERE s.url IS NOT NULL",
  );
  await duck.run("CREATE OR REPLACE TEMP TABLE rules_urlclaims AS SELECT DISTINCT claimId FROM rules_linked WHERE isUrl");
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_used AS " +
    "SELECT DISTINCT r.id FROM rules_flag r JOIN rules_linked l ON l.claimId = r.claimId AND l.page = r.page AND l.sourceId <> r.sourceId WHERE r.page IS NOT NULL " +
    "UNION SELECT r.id FROM rules_flag r JOIN (SELECT claimId, page, min(rn) AS firstRn FROM rules_flag WHERE page IS NOT NULL GROUP BY 1, 2) f " +
    "  ON f.claimId = r.claimId AND f.page = r.page AND f.firstRn < r.rn",
  );
  const r = "greatest(" + rank("f.datePrecision") + ", " + rank("k.prevPrecision") + ")";
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_change AS " +
    "SELECT f.id, f.claimId, f.placeholderReason, (f.sourced AND f.page IS NOT NULL AND u.id IS NULL) AS newPage, " +
    "  CASE WHEN k.id IS NULL OR k.krn = 1 OR f.toAxis IS NOT DISTINCT FROM k.prevTo OR NOT (" + cut("f.occurredAt", r) + " > " + cut("k.prevAt", r) + ") THEN NULL " +
    "       WHEN f.sourced AND f.page IS NOT NULL AND u.id IS NULL THEN 't1' " +
    "       WHEN f.sourced THEN 't2_only' " +
    "       WHEN f.ingestedBy IN (" + list(RETRACTION_REPEAL_IMPORTERS) + ") AND uc.claimId IS NOT NULL THEN 't2_only' END AS trajectoryChange " +
    "FROM rules_flag f LEFT JOIN rules_kept k ON k.id = f.id LEFT JOIN rules_used u ON u.id = f.id LEFT JOIN rules_urlclaims uc ON uc.claimId = f.claimId",
  );
  await duck.run(
    "CREATE OR REPLACE TABLE rules_status_history AS " +
    "SELECT h.* REPLACE ((g.placeholderReason IS NOT NULL) AS placeholderDate, g.trajectoryChange AS trajectoryChange), g.placeholderReason AS placeholderReason " +
    "FROM " + rel("status_history") + " h JOIN rules_change g ON g.id = h.id ORDER BY h.claimId, h.seq ASC NULLS LAST, h.occurredAt, h.createdAt, h.id",
  );

  // the repeated events of the curated claims
  const curated = (await duck.runAndReadAll(
    "SELECT c.id, c.text, CAST((SELECT min(h.occurredAt) FROM " + rel("status_history") + " h WHERE h.claimId = c.id) AS VARCHAR) FROM " + rel("claims") + " c WHERE c.curatedTrajectory",
  )).getRows().map((x) => ({ id: String(x[0]), text: String(x[1] ?? ""), firstAt: x[2] === null ? null : String(x[2]) }));
  await values(duck, "rules_groups", "claimId VARCHAR, eventGroup VARCHAR", [...eventGroups(curated)].map(([id, g]) => [id, g]));

  await duck.run(
    "CREATE OR REPLACE TABLE rules_claims AS " +
    "WITH t AS (SELECT claimId, bool_or(trajectoryChange = 't1') AS t1, bool_or(trajectoryChange IS NOT NULL) AS t2 FROM rules_change GROUP BY 1) " +
    "SELECT c.* REPLACE (coalesce(t.t1, false) AS trajectoryT1, coalesce(t.t2, false) AS trajectoryT2, " +
    "    (c.claimEmergedPlaceholder OR (c.ingestedBy = " + q(RETRACTION_RECORD_IMPORTER) + " AND coalesce(k.grp = 'C' OR (k.grp IN ('A', 'B') AND NOT coalesce(" + sameDate("c.claimEmergedAt", "c.claimEmergedPrecision", "k") + ", false)), false))) AS claimEmergedPlaceholder), " +
    "  k.grp AS retractionCheck, " + inForceOf("c.ingestedBy", "c.metadata") + " AS inForce, g.eventGroup AS eventGroup, " +
    "  (c.curatedTrajectory AND c.createdAt < TIMESTAMP " + q(SOURCE_CHECK_PROMPT_AT) + ") AS draftedBeforeSourceCheck " +
    "FROM " + rel("claims") + " c LEFT JOIN t ON t.claimId = c.id LEFT JOIN rules_check k ON k.claimId = c.id LEFT JOIN rules_groups g ON g.claimId = c.id ORDER BY c.id",
  );
  await duck.run("CREATE OR REPLACE TABLE rules_sources AS SELECT s.*, " + opensWikipedia("s.url") + " AS opensWikipedia FROM " + rel("sources") + " s ORDER BY s.id");

  // the site an importer's claims link to: the hosts that at least a tenth of its linked claims name, the most common first (three at most)
  await duck.run(
    "CREATE OR REPLACE TEMP TABLE rules_sites AS " +
    "WITH h AS (SELECT DISTINCT c.ingestedBy AS pipeline, e.claimId, regexp_extract(lower(s.url), '^https?://(www\\.)?([^/:?#]+)', 2) AS host " +
    "  FROM " + rel("edges") + " e JOIN " + rel("claims") + " c ON c.id = e.claimId JOIN " + rel("sources") + " s ON s.id = e.sourceId WHERE s.url IS NOT NULL), " +
    "n AS (SELECT pipeline, host, count(*) AS claims FROM h WHERE host <> '' GROUP BY 1, 2), " +
    "tot AS (SELECT pipeline, count(DISTINCT claimId) AS linked FROM h WHERE host <> '' GROUP BY 1), " +
    "top AS (SELECT n.pipeline, n.host, n.claims, row_number() OVER (PARTITION BY n.pipeline ORDER BY n.claims DESC, n.host) AS k FROM n JOIN tot USING (pipeline) WHERE n.claims * 10 >= tot.linked) " +
    "SELECT pipeline, string_agg(host, '; ' ORDER BY k) AS siteRead FROM top WHERE k <= 3 GROUP BY 1",
  );
  await duck.run(
    "CREATE OR REPLACE TABLE rules_pipelines AS " +
    "SELECT p.*, coalesce(st.siteRead, " + q(NOT_RECORDED) + ") AS siteRead, coalesce(nullif(n.dateMeans, ''), " + q(NOT_RECORDED) + ") AS dateMeans, " +
    "  coalesce(nullif(n.selection, ''), " + q(NOT_RECORDED) + ") AS selection " +
    "FROM " + rel("pipelines") + " p LEFT JOIN rules_sites st ON st.pipeline = p.pipeline LEFT JOIN rules_notes n ON n.pipeline = p.pipeline ORDER BY p.claims DESC, p.pipeline",
  );
}

// ── counting ────────────────────────────────────────────────────────────────────

export const KINDS = ["retractions", "curated", "enriched", "other"] as const;
/** The kind of a claim for the split of T1 and T2: curated, enriched, a retraction (the three importers), or other. */
export const kindOf = (c: string) =>
  "CASE WHEN " + c + ".curatedTrajectory THEN 'curated' WHEN " + c + ".enrichedTrajectory THEN 'enriched' WHEN " + c + ".ingestedBy IN (" + list(RETRACTION_IMPORTERS) + ") THEN 'retractions' ELSE 'other' END";
/** The event a claim records: its eventGroup; for a paper or a retraction record, the paper's DOI; otherwise the claim itself. */
export const eventOf = (c: string) =>
  "coalesce('group:' || " + c + ".eventGroup, CASE WHEN " + c + ".ingestedBy IN (" + list(RETRACTION_IMPORTERS) + ") THEN 'doi:' || " + doiOf(c + ".metadata") + " END, 'claim:' || " + c + ".id)";

export interface TrajectoryCount { kind: string; t2Claims: number; t1Claims: number; t2Events: number; t1Events: number; changes: number; t1Changes: number }
/** T2 and T1 in claims and in events, by kind, with a row "all". claims and history name ruled relations. */
export async function trajectoryCounts(duck: DuckDBConnection, claims: string, history: string): Promise<TrajectoryCount[]> {
  const rows = (await duck.runAndReadAll(
    "WITH c AS (SELECT c.id, " + kindOf("c") + " AS kind, " + eventOf("c") + " AS event, c.trajectoryT1 AS t1, c.trajectoryT2 AS t2 FROM " + claims + " c), " +
    "ch AS (SELECT c.kind, count(*) AS changes, count(*) FILTER (WHERE h.trajectoryChange = 't1') AS t1Changes FROM " + history + " h JOIN c ON c.id = h.claimId WHERE h.trajectoryChange IS NOT NULL GROUP BY ROLLUP (c.kind)), " +
    "cl AS (SELECT kind, count(*) FILTER (WHERE t2) AS t2Claims, count(*) FILTER (WHERE t1) AS t1Claims, count(DISTINCT event) FILTER (WHERE t2) AS t2Events, count(DISTINCT event) FILTER (WHERE t1) AS t1Events FROM c GROUP BY ROLLUP (kind)) " +
    "SELECT coalesce(cl.kind, 'all'), cl.t2Claims, cl.t1Claims, cl.t2Events, cl.t1Events, coalesce(ch.changes, 0), coalesce(ch.t1Changes, 0) FROM cl LEFT JOIN ch ON ch.kind IS NOT DISTINCT FROM cl.kind",
  )).getRows();
  const by = new Map(rows.map((x) => [String(x[0]), { kind: String(x[0]), t2Claims: Number(x[1]), t1Claims: Number(x[2]), t2Events: Number(x[3]), t1Events: Number(x[4]), changes: Number(x[5]), t1Changes: Number(x[6]) }]));
  return [...KINDS, "all"].map((k) => by.get(k) ?? { kind: k, t2Claims: 0, t1Claims: 0, t2Events: 0, t1Events: 0, changes: 0, t1Changes: 0 });
}
