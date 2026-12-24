-- 16_release_basis.sql — the census on the release basis: the figures of the released
-- dataset, counted in plain SQL on the database. scripts/paper/validate-export.ts prints
-- them beside the same figures counted from the exported files.
--
-- Release rule (scripts/paper/export.ts): deleted = false, verificationStatus is not
-- DEPRECATED, and the pipeline is not excluded. scripts/paper/run-sql.sh builds the lists:
-- :excluded_licence from docs/paper/upstream-licences.csv (decision = exclude),
-- :excluded_verification from docs/paper/release-exclusions.csv (entries that failed a
-- check against their own sources), :excluded the two together.
--
-- Sections 16a and 16c–16g print "figure | value" rows; the validator reads those.
-- Definitions are the census ones: row classes as in 03_status_history.sql 3l, placeholder
-- dates and T1 / T2 as in 3p and 3q, with one addition made for the release: the history
-- rows that the enrichment check did not support (:unverified_rows, from
-- docs/paper/enrichment-check/results.csv) are dropped with the placeholder rows before
-- the ordering that decides what is a change. "After run time" is this query's now(); the
-- export uses its own snapshot time, so run both on the same day.

\set released 'SELECT c.id, c."ingestedBy", c."claimEmergedAt", c."externalId" FROM "Claim" c WHERE NOT c.deleted AND c."verificationStatus" IS DISTINCT FROM ''DEPRECATED'' AND c."ingestedBy" NOT IN ' :excluded

\echo '== 16a. accounting: corpus, exclusions, release'
WITH rel AS (:released)
SELECT t.figure, t.value FROM (VALUES
  ('claim_rows',          (SELECT count(*) FROM "Claim")),
  ('corpus',              (SELECT count(*) FROM "Claim" WHERE NOT deleted)),
  ('licence_excluded',    (SELECT count(*) FROM "Claim" WHERE NOT deleted AND "ingestedBy" IN :excluded_licence)),
  ('verification_excluded', (SELECT count(*) FROM "Claim" WHERE NOT deleted AND "ingestedBy" IN :excluded_verification)),
  ('pipelines_excluded',  (SELECT count(*) FROM "Claim" WHERE NOT deleted AND "ingestedBy" IN :excluded)),
  ('deprecated_excluded', (SELECT count(*) FROM "Claim" WHERE NOT deleted AND "verificationStatus" = 'DEPRECATED' AND "ingestedBy" NOT IN :excluded)),
  ('claims',              (SELECT count(*) FROM rel)),
  ('pipelines',           (SELECT count(DISTINCT "ingestedBy") FROM rel)),
  ('curated',             (SELECT count(*) FROM rel WHERE "externalId" LIKE 'trajectory:%'))
) AS t(figure, value);

\echo '== 16b. corpus claims left out of the release, by rule and pipeline'
SELECT CASE WHEN "ingestedBy" IN :excluded_licence THEN 'pipeline excluded on licence grounds'
            WHEN "ingestedBy" IN :excluded_verification THEN 'pipeline excluded on verification grounds'
            ELSE 'verificationStatus = DEPRECATED' END AS rule,
       "ingestedBy" AS pipeline, count(*) AS claims
FROM "Claim"
WHERE NOT deleted AND ("ingestedBy" IN :excluded OR "verificationStatus" = 'DEPRECATED')
GROUP BY 1, 2 ORDER BY 1, 3 DESC;

\echo '== 16c. status history of released claims: rows, row classes, placeholder dates, rows of the enrichment check'
WITH rel AS (:released), chk(id) AS (VALUES :checked_rows), unv(id) AS (VALUES :unverified_rows), h AS (
  SELECT h.id, h."toAxis", h."occurredAt", rel."ingestedBy",
         row_number() OVER w AS rn, lag(h."toAxis") OVER w AS prev_to,
         (s.id IS NOT NULL AND NOT s.deleted) AS sourced
  FROM "ClaimStatusHistory" h JOIN rel ON rel.id = h."claimId"
  LEFT JOIN "Source" s ON s.id = h."sourceId"
  WINDOW w AS (PARTITION BY h."claimId" ORDER BY h.seq ASC NULLS LAST, h."occurredAt", h."createdAt")
), k AS (
  SELECT CASE
      WHEN rn = 1 THEN 'first'
      WHEN sourced THEN 'row_sourced'
      WHEN "ingestedBy" IN ('voteview_v1','congress_votes_v1','uk_commons_v1','openparliament_ca_v1','howtheyvote_eu_v1',
                            'eu_parliament_v1','tweedekamer_v1','openfda_labels_v1','canada_bills_v1')
           AND prev_to = 'RECORDED' AND "toAxis" = 'SETTLED' THEN 'same_day_relabel'
      WHEN "ingestedBy" IN ('crossref_retractions_v1','nz_repealed_acts_v1','retraction_watch_v1') THEN 'retraction_repeal_entry'
      ELSE 'other' END AS class,
    ("occurredAt"::date = DATE '1970-01-01' OR "occurredAt" > now()) AS placeholder,
    (id IN (SELECT id FROM chk)) AS checked, (id IN (SELECT id FROM unv)) AS unverified
  FROM h
), a AS (
  SELECT count(*) AS n,
         count(*) FILTER (WHERE class = 'first') AS k_first,
         count(*) FILTER (WHERE class = 'row_sourced') AS k_sourced,
         count(*) FILTER (WHERE class = 'same_day_relabel') AS k_relabel,
         count(*) FILTER (WHERE class = 'retraction_repeal_entry') AS k_entry,
         count(*) FILTER (WHERE class = 'other') AS k_other,
         count(*) FILTER (WHERE placeholder) AS k_placeholder,
         count(*) FILTER (WHERE checked) AS k_checked,
         count(*) FILTER (WHERE unverified) AS k_unverified
  FROM k
)
SELECT t.figure, t.value FROM a, LATERAL (VALUES
  ('history_rows', a.n), ('rowkind_first', a.k_first), ('rowkind_row_sourced', a.k_sourced),
  ('rowkind_same_day_relabel', a.k_relabel), ('rowkind_retraction_repeal_entry', a.k_entry),
  ('rowkind_other', a.k_other), ('placeholder_rows', a.k_placeholder),
  ('checked_rows', a.k_checked), ('unverified_rows', a.k_unverified)
) AS t(figure, value);

\echo '== 16d. trajectory layer of the release, placeholder rows and unverified enrichment rows set aside (T1 / T2 as in 3q)'
WITH rel AS (:released), unv(id) AS (VALUES :unverified_rows), h0 AS (
  SELECT h.*, rel."ingestedBy", rel."externalId"
  FROM "ClaimStatusHistory" h JOIN rel ON rel.id = h."claimId"
  WHERE NOT (h."occurredAt"::date = DATE '1970-01-01' OR h."occurredAt" > now())
    AND h.id NOT IN (SELECT id FROM unv)
), h AS (
  SELECT h0."claimId", h0."toAxis", h0."occurredAt", h0."ingestedBy", h0."externalId",
         row_number() OVER w AS rn, lag(h0."toAxis") OVER w AS prev_to, lag(h0."occurredAt") OVER w AS prev_at,
         (s.id IS NOT NULL AND NOT s.deleted) AS sourced
  FROM h0 LEFT JOIN "Source" s ON s.id = h0."sourceId"
  WINDOW w AS (PARTITION BY h0."claimId" ORDER BY h0.seq ASC NULLS LAST, h0."occurredAt", h0."createdAt")
), urlclaims AS (
  SELECT DISTINCT e."claimId" FROM "Edge" e JOIN "Source" s ON s.id = e."sourceId"
  WHERE NOT e.deleted AND NOT s.deleted AND s.url ~* '^https?://[a-z0-9.-]+\.[a-z]{2,}'
), per AS (
  SELECT h."claimId", count(*) AS n_rows,
         bool_or(rn > 1 AND "toAxis" IS DISTINCT FROM prev_to AND sourced AND "occurredAt" > prev_at) AS t1,
         bool_or(rn > 1 AND "toAxis" IS DISTINCT FROM prev_to AND NOT sourced AND "occurredAt" > prev_at
                 AND "ingestedBy" IN ('crossref_retractions_v1','nz_repealed_acts_v1','retraction_watch_v1')) AS w2,
         count(*) FILTER (WHERE rn > 1 AND "toAxis" IS DISTINCT FROM prev_to AND sourced AND "occurredAt" > prev_at) AS t1_rows,
         count(*) FILTER (WHERE rn > 1 AND "toAxis" IS DISTINCT FROM prev_to AND NOT sourced AND "occurredAt" > prev_at
                 AND "ingestedBy" IN ('crossref_retractions_v1','nz_repealed_acts_v1','retraction_watch_v1')) AS w2_rows,
         bool_or(coalesce("externalId" LIKE 'trajectory:%', false)) AS curated
  FROM h GROUP BY h."claimId"
), a AS (
  SELECT count(*) FILTER (WHERE t1) AS t1,
         count(*) FILTER (WHERE t1 OR (w2 AND u."claimId" IS NOT NULL)) AS t2,
         count(*) FILTER (WHERE t1 AND curated) AS t1_curated,
         count(*) FILTER (WHERE (t1 OR (w2 AND u."claimId" IS NOT NULL)) AND curated) AS t2_curated,
         count(*) FILTER (WHERE curated AND n_rows >= 2) AS curated_ge2,
         coalesce(sum(t1_rows), 0) AS t1_rows,
         coalesce(sum(w2_rows) FILTER (WHERE u."claimId" IS NOT NULL), 0) AS t2_only_rows
  FROM per LEFT JOIN urlclaims u ON u."claimId" = per."claimId"
)
SELECT t.figure, t.value FROM a, LATERAL (VALUES
  ('t1', a.t1), ('t2', a.t2), ('t2_minus_t1', a.t2 - a.t1),
  ('t1_curated', a.t1_curated), ('t2_curated', a.t2_curated), ('curated_ge2_rows', a.curated_ge2),
  ('t1_rows', a.t1_rows), ('t2_only_rows', a.t2_only_rows)
) AS t(figure, value);

\echo '== 16e. released claims with no history row'
WITH rel AS (:released), a AS (
  SELECT count(*) AS n, count(*) FILTER (WHERE rel."claimEmergedAt" IS NULL) AS undated
  FROM rel WHERE NOT EXISTS (SELECT 1 FROM "ClaimStatusHistory" h WHERE h."claimId" = rel.id)
)
SELECT t.figure, t.value FROM a, LATERAL (VALUES
  ('claims_without_history', a.n), ('claims_without_history_undated', a.undated), ('claims_without_history_dated', a.n - a.undated)
) AS t(figure, value);

\echo '== 16f. edges and sources of the release'
-- edges: not deleted, claim released, source not deleted. sources: not deleted, referenced
-- by an edge of a released claim or by a history row of a released claim.
WITH rel AS (:released), used AS (
  SELECT e."sourceId" AS id FROM "Edge" e JOIN rel ON rel.id = e."claimId" WHERE NOT e.deleted
  UNION
  SELECT h."sourceId" FROM "ClaimStatusHistory" h JOIN rel ON rel.id = h."claimId" WHERE h."sourceId" IS NOT NULL
)
SELECT t.figure, t.value FROM (VALUES
  ('edges',   (SELECT count(*) FROM "Edge" e JOIN rel ON rel.id = e."claimId" JOIN "Source" s ON s.id = e."sourceId" WHERE NOT e.deleted AND NOT s.deleted)),
  ('sources', (SELECT count(*) FROM "Source" s JOIN used USING (id) WHERE NOT s.deleted))
) AS t(figure, value);

\echo '== 16g. claim relations with both claims released: core graph and machine-derived context'
-- The split restates the export's linkKind rule, so agreement here checks which rows are
-- selected (both ends released), not the rule itself.
WITH rel AS (:released), k AS (
  SELECT CASE
      WHEN r."relationType" IN ('CITES','RELATED') AND r."followUpContext" IS NULL THEN 'core'
      WHEN r."followUpContext"->>'method' LIKE 'exact %' THEN 'core'
      WHEN r."followUpContext"->>'heuristic' IN ('doi_match','doi_exact_match','nct_id_match','nih_reporter_publications+pubmed_doi','openalex_awards_funder_award_id') THEN 'core'
      ELSE 'context' END AS file
  FROM "ClaimRelation" r JOIN rel a ON a.id = r."fromClaimId" JOIN rel b ON b.id = r."toClaimId"
), a AS (
  SELECT count(*) FILTER (WHERE file = 'core') AS core, count(*) FILTER (WHERE file = 'context') AS context FROM k
)
SELECT t.figure, t.value FROM a, LATERAL (VALUES
  ('relations_core', a.core), ('relations_context', a.context), ('relations', a.core + a.context)
) AS t(figure, value);
