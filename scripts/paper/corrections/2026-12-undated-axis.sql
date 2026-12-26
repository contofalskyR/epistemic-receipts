-- 2026-12-undated-axis.sql: correction batch "undated-axis-2026-12" (owner decision 2026-12-23).
--
-- What is wrong
--   Importers write no label. A dated claim gets its first ClaimStatusHistory row from its
--   pipeline's template (scripts/ingest-auto-trajectories.ts, AUTO_TEMPLATES) and its label from
--   that row (scripts/backfill-terminal-axis-batch.ts). An undated claim gets no row (the
--   date-refusal rule), so it kept the label of the 2026-06-08 legacy mapping
--   currentStatus HARD_FACT -> SETTLED (scripts/backfill-epistemic-axis.ts), whatever its
--   pipeline's convention is. In pipelines whose dated claims start RECORDED, the undated
--   claims therefore read SETTLED.
--
-- The rule (owner, 2026-12-23)
--   An undated record-layer claim takes its pipeline's dated convention: the label that the
--   pipeline's dated claims carry on their first history row.
--
-- What this script changes, and nothing else
--   Claim."epistemicAxis", one entry appended to Claim.metadata.corrections, Claim."updatedAt".
--   No ClaimStatusHistory row is created, changed or deleted (corrections policy "Option A":
--   the status of these records never changed, only the label was wrong).
--
-- Scope
--   Claim rows with deleted = false, verificationStatus not DEPRECATED, not a curated
--   trajectory, "claimEmergedAt" IS NULL and no ClaimStatusHistory row.
--
-- Three parts. Part A is the decided rule. Parts B and C are off unless switched on.
--   A  label SETTLED; the pipeline's dated claims start RECORDED               always
--   B  label SETTLED; the pipeline has no dated claim, its template says RECORDED  -v template_only=1
--   C  no label; the pipeline's dated claims start RECORDED                    -v unlabelled=1
--
-- Dry run (role app_ro, read-only session; cannot write):
--   scripts/paper/corrections/dry-run.sh 2026-12-undated-axis [-v template_only=1] [-v unlabelled=1]
--
-- The write (owner only, by hand, role app; see README.md in this folder):
--   psql "<app URL>" -X -v ON_ERROR_STOP=1 -v apply=1 [-v template_only=1] [-v unlabelled=1] \
--        -f scripts/paper/corrections/2026-12-undated-axis.sql
--   One transaction. It rolls back if the number of claims differs from the dry run recorded
--   below, if the ClaimStatusHistory row count changes, or if a check fails. Running it again
--   changes nothing: every update is conditional on the claim still holding the old label.

\set ON_ERROR_STOP on
\pset pager off
\if :{?apply}
\else
  \set apply 0
\endif
\if :{?template_only}
\else
  \set template_only 0
\endif
\if :{?unlabelled}
\else
  \set unlabelled 0
\endif

\set batch 'undated-axis-2026-12'
\set by 'scripts/paper/corrections/2026-12-undated-axis.sql'
-- Claims per part in the dry run committed under out/ (app_ro). The write stops if the database differs.
\set expected_a 137706
\set expected_b 1867
\set expected_c 23055

-- ── The decision table ─────────────────────────────────────────────────────────
-- Every pipeline that has an undated claim in scope, with the label its dated claims start
-- with. basis = dated_siblings: read from the pipeline's dated claims (section 1 checks it
-- against the database on every run). basis = template_only: the pipeline has no dated claim;
-- the label is the one its template in scripts/ingest-auto-trajectories.ts would write.
SELECT $q$
  (VALUES
    ('nara_catalog_v1',         'RECORDED', 'dated_siblings'),
    ('chebi_v1',                'RECORDED', 'dated_siblings'),
    ('jacar_v1',                'RECORDED', 'dated_siblings'),
    ('ofac_sdn_v1',             'RECORDED', 'dated_siblings'),
    ('wikidata_chips_v1',       'RECORDED', 'dated_siblings'),
    ('taiwan_archives_v1',      'RECORDED', 'dated_siblings'),
    ('loc_collections_v1',      'RECORDED', 'dated_siblings'),
    ('uk_national_archives_v1', 'RECORDED', 'dated_siblings'),
    ('europeana_wwi_v1',        'RECORDED', 'dated_siblings'),
    ('openalex_v1',             'RECORDED', 'dated_siblings'),
    ('romania_cnsas_v1',        'RECORDED', 'dated_siblings'),
    ('africanlii_v1',           'SETTLED',  'dated_siblings'),
    ('paclii_legislation_v1',   'SETTLED',  'dated_siblings'),
    ('wikidata_elements_v1',    'SETTLED',  'dated_siblings'),
    ('solar_system_v1',         'SETTLED',  'dated_siblings'),
    ('slovenia_legislation_v1', 'SETTLED',  'dated_siblings'),
    ('uae_legislation_v1',      'SETTLED',  'dated_siblings'),
    ('wikidata_nobel_v1',       'SETTLED',  'dated_siblings'),
    ('pubchem_v1',              'RECORDED', 'template_only'),
    ('omim_v1',                 'RECORDED', 'template_only'),
    ('rxnorm_v1',               'SETTLED',  'template_only'),
    ('impact_craters_v1',       'SETTLED',  'template_only'),
    ('periodic_table_v1',       'SETTLED',  'template_only'),
    ('nist_webbook_v1',         'SETTLED',  'template_only')
  ) AS m(pipeline, axis, basis)
$q$ AS map \gset

-- ── The claims in scope ────────────────────────────────────────────────────────
-- Undated record-layer claims without a history row, with their pipeline's row of the table.
SELECT $q$
  SELECT c.id, c."ingestedBy" AS pipeline, c."epistemicAxis" AS label, m.axis AS convention, m.basis
  FROM "Claim" c
  LEFT JOIN :map ON m.pipeline = c."ingestedBy"
  WHERE NOT c.deleted
    AND c."verificationStatus" IS DISTINCT FROM 'DEPRECATED'
    AND coalesce(c."externalId", '') NOT LIKE 'trajectory:%'
    AND c."claimEmergedAt" IS NULL
    AND NOT EXISTS (SELECT 1 FROM "ClaimStatusHistory" h WHERE h."claimId" = c.id)
$q$ AS scope \gset

-- ── The claims to change ───────────────────────────────────────────────────────
-- part A, B or C as defined in the header; "before" is the label now, "after" the convention.
SELECT $q$
  SELECT s.id, s.pipeline, s.label AS before, s.convention AS after, s.basis,
         CASE WHEN s.label IS NULL THEN 'C' WHEN s.basis = 'template_only' THEN 'B' ELSE 'A' END AS part
  FROM (:scope) s
  WHERE s.convention IS NOT NULL
    AND s.label IS DISTINCT FROM s.convention
    AND (s.label = 'SETTLED' OR (s.label IS NULL AND s.basis = 'dated_siblings'))
$q$ AS target \gset

-- ── What the dated claims of each pipeline start with ──────────────────────────
SELECT $q$
  SELECT c."ingestedBy" AS pipeline, count(*) AS dated_claims, count(f.axis) AS dated_with_row,
         mode() WITHIN GROUP (ORDER BY f.axis) AS dated_start,
         count(*) FILTER (WHERE f.axis = 'RECORDED') AS start_recorded,
         count(*) FILTER (WHERE f.axis = 'SETTLED') AS start_settled,
         count(*) FILTER (WHERE f.axis IS NOT NULL AND f.axis NOT IN ('RECORDED', 'SETTLED')) AS start_other
  FROM "Claim" c
  LEFT JOIN LATERAL (SELECT h."toAxis" AS axis FROM "ClaimStatusHistory" h WHERE h."claimId" = c.id
                     ORDER BY h.seq ASC NULLS LAST, h."occurredAt", h."createdAt" LIMIT 1) f ON true
  WHERE NOT c.deleted
    AND c."verificationStatus" IS DISTINCT FROM 'DEPRECATED'
    AND coalesce(c."externalId", '') NOT LIKE 'trajectory:%'
    AND c."claimEmergedAt" IS NOT NULL
    AND c."ingestedBy" IN (SELECT DISTINCT pipeline FROM (:scope) s)
  GROUP BY 1
$q$ AS dated \gset

\echo '== 0. run'
SELECT current_user AS role, current_setting('transaction_read_only') AS read_only_session,
       to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc,
       :apply AS apply, :template_only AS template_only, :unlabelled AS unlabelled, :'batch' AS batch;

\echo
\echo '== 1. the decision table against the database'
\echo '   one row per pipeline with an undated claim in scope. share = dated claims whose first row is the table''s label'
WITH s AS (:scope), d AS (:dated),
u AS (SELECT pipeline, max(convention) AS convention, max(basis) AS basis, count(*) AS undated,
             count(*) FILTER (WHERE label = 'SETTLED') AS u_settled, count(*) FILTER (WHERE label = 'RECORDED') AS u_recorded,
             count(*) FILTER (WHERE label IS NULL) AS u_no_label,
             count(*) FILTER (WHERE label IS NOT NULL AND label NOT IN ('SETTLED', 'RECORDED')) AS u_other
      FROM s GROUP BY 1)
SELECT u.pipeline, u.undated, u.u_settled, u.u_recorded, u.u_no_label, u.u_other,
       coalesce(d.dated_with_row, 0) AS dated_with_row, d.start_recorded, d.start_settled, d.start_other,
       u.convention AS table_label, u.basis,
       CASE WHEN u.basis = 'dated_siblings' AND d.dated_with_row > 0
            THEN round(100.0 * (CASE u.convention WHEN 'RECORDED' THEN d.start_recorded WHEN 'SETTLED' THEN d.start_settled END) / d.dated_with_row, 2)::text || ' %'
            ELSE 'no dated claim' END AS share,
       CASE WHEN u.convention IS NULL THEN 'NOT IN THE TABLE'
            WHEN u.u_other > 0 THEN 'CHECK: other labels'
            WHEN u.u_settled > 0 AND u.convention <> 'SETTLED' AND u.basis = 'dated_siblings' THEN 'A: SETTLED -> ' || u.convention
            WHEN u.u_settled > 0 AND u.convention <> 'SETTLED' THEN 'B: SETTLED -> ' || u.convention
            ELSE 'no change' END
         || CASE WHEN u.u_no_label > 0 AND u.basis = 'dated_siblings' THEN '; C: no label -> ' || u.convention ELSE '' END AS what_happens
FROM u LEFT JOIN d ON d.pipeline = u.pipeline
ORDER BY u.undated DESC;

-- The table must cover every pipeline in scope and agree with the dated claims.
WITH s AS (:scope), d AS (:dated),
u AS (SELECT pipeline, max(convention) AS convention, max(basis) AS basis,
             count(*) FILTER (WHERE label IS NOT NULL AND label NOT IN ('SETTLED', 'RECORDED')) AS u_other
      FROM s GROUP BY 1)
SELECT coalesce(bool_and(
         u.convention IS NOT NULL AND u.u_other = 0
         AND CASE u.basis
               WHEN 'dated_siblings' THEN coalesce(d.dated_with_row, 0) > 0 AND d.dated_start = u.convention
                    AND (CASE u.convention WHEN 'RECORDED' THEN d.start_recorded WHEN 'SETTLED' THEN d.start_settled END) >= 0.99 * d.dated_with_row
               WHEN 'template_only' THEN coalesce(d.dated_with_row, 0) = 0
               ELSE false END), true) AS table_ok
FROM u LEFT JOIN d ON d.pipeline = u.pipeline \gset
\echo
\echo '   the table covers every pipeline in scope and agrees with the dated claims (at least 99 % start with its label):' :table_ok

\echo
\echo '== 2. claims to change, by part and pipeline'
\echo '   on = this run would change them (A always; B with -v template_only=1; C with -v unlabelled=1)'
WITH t AS (:target)
SELECT part, CASE WHEN part = 'A' OR (part = 'B' AND :template_only = 1) OR (part = 'C' AND :unlabelled = 1) THEN 'yes' ELSE 'no' END AS "on",
       CASE WHEN grouping(pipeline) = 1 THEN '(all of part ' || part || ')' ELSE pipeline END AS pipeline,
       CASE WHEN grouping(before) = 1 THEN '' ELSE coalesce(before, '(none)') END AS label_now,
       coalesce(after, '') AS label_after, coalesce(basis, '') AS basis, count(*) AS claims
FROM t
GROUP BY GROUPING SETS ((part, pipeline, before, after, basis), (part))
ORDER BY part, grouping(pipeline) DESC, count(*) DESC;

WITH t AS (:target)
SELECT count(*) FILTER (WHERE part = 'A') AS n_a, count(*) FILTER (WHERE part = 'B') AS n_b, count(*) FILTER (WHERE part = 'C') AS n_c,
       count(*) FILTER (WHERE part = 'A' OR (part = 'B' AND :template_only = 1) OR (part = 'C' AND :unlabelled = 1)) AS n_target,
       :expected_a + :template_only * :expected_b + :unlabelled * :expected_c AS expected_total
FROM t \gset
\echo
\echo '   this run: ' :n_target ' claims (A ' :n_a ', B ' :n_b ', C ' :n_c '); recorded dry run for these options: ' :expected_total

\echo
\echo '== 3. sample (deterministic: the first rows of each pipeline in md5(id) order)'
\echo '   part A: 50 rows. Parts B and C: 6 rows each, shown whether or not they are switched on'
WITH t AS (:target), d AS (:dated),
n AS (SELECT part, pipeline, count(*) AS n FROM t GROUP BY 1, 2),
r AS (SELECT t.*, n.n, row_number() OVER (PARTITION BY t.part, t.pipeline ORDER BY md5(t.id)) AS rn FROM t JOIN n USING (part, pipeline))
SELECT r.part, r.id, r.pipeline,
       -- omim_v1 is left out of the data release on licence grounds, and this output is committed to a public
       -- repository: its text is not printed (look the id up in the database)
       left(regexp_replace(regexp_replace(CASE WHEN r.pipeline = 'omim_v1' THEN '(omim_v1 text not printed: upstream terms)' ELSE c.text END, '\s+', ' ', 'g'),
                           '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email removed]', 'g'), 110) AS claim_text,
       coalesce(r.before, '(none)') AS label_now, r.after AS label_after,
       CASE WHEN r.basis = 'dated_siblings'
            THEN (CASE r.after WHEN 'RECORDED' THEN d.start_recorded ELSE d.start_settled END)::text || ' of ' || d.dated_with_row::text || ' dated ' || r.pipeline || ' claims start ' || r.after
            ELSE 'no dated ' || r.pipeline || ' claim; template: ' || r.after END AS convention_it_follows,
       (SELECT x.id FROM "Claim" x WHERE x."ingestedBy" = r.pipeline AND x."claimEmergedAt" IS NOT NULL AND NOT x.deleted ORDER BY x.id LIMIT 1) AS a_dated_sibling
FROM r JOIN "Claim" c ON c.id = r.id LEFT JOIN d ON d.pipeline = r.pipeline
WHERE r.rn <= CASE WHEN r.part = 'A' THEN (CASE WHEN r.n >= 60000 THEN 12 WHEN r.n >= 30000 THEN 10 WHEN r.n >= 1000 THEN 5 WHEN r.n >= 2 THEN 2 ELSE 1 END)
                   WHEN r.part = 'B' THEN 3 ELSE 6 END
ORDER BY r.part, r.n DESC, r.pipeline, r.rn;

\if :apply
  \echo
  \echo '== 4. APPLY (role app; one transaction)'
  \if :table_ok
  \else
    \echo 'STOP: the decision table no longer agrees with the database (section 1). Nothing written.'
    DO $$ BEGIN RAISE EXCEPTION 'undated-axis-2026-12: decision table check failed; nothing written'; END $$;
  \endif
  SELECT (:n_target = :expected_total) AS count_ok, (:n_target = 0) AS nothing_to_do \gset
  \if :nothing_to_do
    \echo 'Nothing to do: no claim matches (already applied?). Nothing written.'
  \else
    \if :count_ok
    \else
      \echo 'STOP: ' :n_target ' claims match, the recorded dry run has ' :expected_total '. Run the dry run again. Nothing written.'
      DO $$ BEGIN RAISE EXCEPTION 'undated-axis-2026-12: claim count differs from the dry run; nothing written'; END $$;
    \endif

    BEGIN;
    SELECT count(*) AS history_before FROM "ClaimStatusHistory" \gset
    SELECT count(*) AS batch_before FROM "Claim" WHERE metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', :'batch')) \gset

    WITH t AS (:target),
    u AS (
      UPDATE "Claim" c
      SET "epistemicAxis" = t.after,
          metadata = coalesce(c.metadata, '{}'::jsonb) || jsonb_build_object('corrections',
            (CASE WHEN jsonb_typeof(c.metadata->'corrections') = 'array' THEN c.metadata->'corrections' ELSE '[]'::jsonb END)
            || jsonb_build_array(jsonb_build_object(
                 'batch', :'batch',
                 'date', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
                 'field', 'epistemicAxis',
                 'before', jsonb_build_object('epistemicAxis', t.before),
                 'after', jsonb_build_object('epistemicAxis', t.after),
                 'rule', 'an undated claim takes the label its pipeline''s dated claims start with',
                 'basis', t.basis,
                 'by', :'by'))),
          "updatedAt" = now() AT TIME ZONE 'UTC'
      FROM t
      WHERE c.id = t.id
        AND (t.part = 'A' OR (t.part = 'B' AND :template_only = 1) OR (t.part = 'C' AND :unlabelled = 1))
        AND c."epistemicAxis" IS NOT DISTINCT FROM t.before
        AND (c.metadata IS NULL OR jsonb_typeof(c.metadata) = 'object')
      RETURNING c.id)
    SELECT count(*) AS n_updated FROM u \gset

    SELECT count(*) AS history_after FROM "ClaimStatusHistory" \gset
    SELECT count(*) AS batch_after FROM "Claim" WHERE metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', :'batch')) \gset
    WITH t AS (:target)
    SELECT count(*) AS n_left FROM t WHERE part = 'A' OR (part = 'B' AND :template_only = 1) OR (part = 'C' AND :unlabelled = 1) \gset
    SELECT (:n_updated = :expected_total AND :history_after = :history_before
            AND :batch_after - :batch_before = :n_updated AND :n_left = 0) AS all_ok \gset
    \echo '   claims updated: ' :n_updated ' (expected ' :expected_total ')'
    \echo '   ClaimStatusHistory rows before / after: ' :history_before ' / ' :history_after
    \echo '   claims carrying the batch before / after: ' :batch_before ' / ' :batch_after
    \echo '   claims still matching the rule: ' :n_left
    \if :all_ok
      COMMIT;
      \echo 'COMMITTED.'
    \else
      ROLLBACK;
      \echo 'ROLLED BACK: a check failed (numbers above). Nothing written.'
      DO $$ BEGIN RAISE EXCEPTION 'undated-axis-2026-12: post-update check failed; rolled back'; END $$;
    \endif

    \echo
    \echo '== 5. after the write: undated claims in scope, by pipeline and label'
    WITH s AS (:scope)
    SELECT pipeline, coalesce(label, '(none)') AS label, convention AS table_label, count(*) AS claims
    FROM s GROUP BY 1, 2, 3 ORDER BY 4 DESC;
  \endif
\else
  \echo
  \echo 'Dry run: nothing written. The write is -v apply=1, by the owner, with the app role.'
\endif
