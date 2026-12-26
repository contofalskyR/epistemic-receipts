-- 2026-12-axis-restamp.sql: correction batch "axis-restamp-2026-12" (owner decision 2026-12-23).
--
-- What is wrong
--   Claim."epistemicAxis" is a copy of the claim's current status: the toAxis of its latest
--   ClaimStatusHistory row (lib/transition-contract.ts, stampClaimAxis). For some openalex_v1
--   claims the copy is stale. Their later rows were written between 2026-07-15 and 2026-09-03
--   by per-claim scripts (scripts/enrichments/enrich-corpus-openalex_v1-*.ts) that upsert
--   history rows directly instead of through the contract: the rows have no sequence number
--   (seq IS NULL) and the label was not stamped. scripts/backfill-terminal-axis-batch.ts had
--   already run on 2026-07-10. The claims read RECORDED while their history ends at SETTLED,
--   CONTESTED or REVERSED.
--   The scripts, and so the later rows and the labels this batch stamps, were drafted by a
--   language model with web search, one claim at a time (scripts/loop-corpus-promoter.sh).
--
-- The rule
--   The label takes the toAxis of the claim's latest history row. Latest = latest occurredAt,
--   placeholder dates (1970-01-01, or after now) left out; on the same date the row that
--   continues the chain (fromAxis not null) is the later one. A claim is changed only if the
--   order the contract itself uses to stamp (seq DESC NULLS FIRST, occurredAt DESC,
--   createdAt DESC) picks a row with the same toAxis.
--
-- What this script changes, and nothing else
--   Claim."epistemicAxis", one entry appended to Claim.metadata.corrections, Claim."updatedAt".
--   No ClaimStatusHistory row is created, changed or deleted (corrections policy "Option A").
--   In particular the rows keep seq = NULL (LATER.md: renumbering them is a separate decision).
--
-- Scope: Claim rows with deleted = false, verificationStatus not DEPRECATED, not a curated
--   trajectory, in the pipelines named below. The curated trajectories whose label differs
--   from their latest row are NOT touched (owner, 2026-12-23; they are listed in LATER.md).
--
-- Two parts. Part A is the decided batch. Part B is off unless switched on.
--   A  openalex_v1: label differs from the latest row                              always
--   B  courtlistener_scotus_v1: no label, and a history row                 -v scotus_unlabelled=1
--
-- Dry run (role app_ro, read-only session; cannot write):
--   scripts/paper/corrections/dry-run.sh 2026-12-axis-restamp [-v scotus_unlabelled=1]
--
-- The write (owner only, by hand, role app; see README.md in this folder):
--   psql "<app URL>" -X -v ON_ERROR_STOP=1 -v apply=1 [-v scotus_unlabelled=1] \
--        -f scripts/paper/corrections/2026-12-axis-restamp.sql
--   One transaction. It rolls back if the number of claims differs from the dry run recorded
--   below, if the ClaimStatusHistory row count changes, or if a check fails. Running it again
--   changes nothing: every update is conditional on the claim still holding the old label.

\set ON_ERROR_STOP on
\pset pager off
\if :{?apply}
\else
  \set apply 0
\endif
\if :{?scotus_unlabelled}
\else
  \set scotus_unlabelled 0
\endif

\set batch 'axis-restamp-2026-12'
\set by 'scripts/paper/corrections/2026-12-axis-restamp.sql'
-- Claims per part in the dry run committed under out/ (app_ro). The write stops if the database differs.
-- Part A: 271 claims in the dry run of 2026-12-24 00:13 UTC (out/2026-12-axis-restamp.dryrun.out), applied by
-- the owner on 2026-12-24 at 01:37 UTC: 271 updated. Part B was not switched on in that run, so the count
-- recorded for part A is now 0 and a run with -v scotus_unlabelled=1 changes part B alone
-- (out/2026-12-axis-restamp.scotus_unlabelled.dryrun.out).
\set expected_a 0
\set expected_b 60

-- ── The claims whose label differs from their latest history row ───────────────
SELECT $q$
  WITH c AS (
    SELECT id, "ingestedBy" AS pipeline, "epistemicAxis" AS label
    FROM "Claim"
    WHERE NOT deleted
      AND "verificationStatus" IS DISTINCT FROM 'DEPRECATED'
      AND coalesce("externalId", '') NOT LIKE 'trajectory:%'
      AND "ingestedBy" IN ('openalex_v1', 'courtlistener_scotus_v1')),
  h AS (
    SELECT h.id, h."claimId", h."fromAxis", h."toAxis", h.seq, h."occurredAt", h."createdAt",
           (h."occurredAt"::date = DATE '1970-01-01' OR h."occurredAt" > now()) AS placeholder
    FROM "ClaimStatusHistory" h JOIN c ON c.id = h."claimId"),
  by_date AS (
    SELECT DISTINCT ON ("claimId") "claimId", id AS row_id, "toAxis", "occurredAt", seq
    FROM h WHERE NOT placeholder
    ORDER BY "claimId", "occurredAt" DESC, ("fromAxis" IS NOT NULL) DESC, seq DESC NULLS FIRST, "createdAt" DESC),
  by_stamp AS (
    SELECT DISTINCT ON ("claimId") "claimId", "toAxis"
    FROM h
    ORDER BY "claimId", seq DESC NULLS FIRST, "occurredAt" DESC, "createdAt" DESC)
  SELECT c.id, c.pipeline, c.label AS before, d."toAxis" AS after, d.row_id, d."occurredAt" AS row_date, (d.seq IS NULL) AS row_without_seq,
         (d."toAxis" = s."toAxis") AS orders_agree,
         CASE WHEN c.pipeline = 'openalex_v1' AND c.label IS NOT NULL THEN 'A'
              WHEN c.pipeline = 'courtlistener_scotus_v1' AND c.label IS NULL THEN 'B'
              ELSE '-' END AS part
  FROM c JOIN by_date d ON d."claimId" = c.id JOIN by_stamp s ON s."claimId" = c.id
  WHERE c.label IS DISTINCT FROM d."toAxis"
$q$ AS mismatch \gset

-- The claims to change: a part of this script, and both orders agree.
SELECT $q$
  SELECT * FROM (:mismatch) m WHERE m.part IN ('A', 'B') AND m.orders_agree
$q$ AS target \gset

\echo '== 0. run'
SELECT current_user AS role, current_setting('transaction_read_only') AS read_only_session,
       to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc,
       :apply AS apply, :scotus_unlabelled AS scotus_unlabelled, :'batch' AS batch;

\echo
\echo '== 1. label against the latest history row, in the two pipelines'
\echo '   changed = part of this script and both orders agree; a row with part - or orders_agree f is left alone'
WITH m AS (:mismatch)
SELECT part, pipeline, coalesce(before, '(none)') AS label_now, after AS latest_row, orders_agree, row_without_seq, count(*) AS claims,
       min(row_date)::date AS row_dated_from, max(row_date)::date AS row_dated_to
FROM m GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 7 DESC;

\echo
\echo '== 2. claims to change, by part'
\echo '   on = this run would change them (A always; B with -v scotus_unlabelled=1)'
WITH t AS (:target)
SELECT part, CASE WHEN part = 'A' OR (part = 'B' AND :scotus_unlabelled = 1) THEN 'yes' ELSE 'no' END AS "on",
       CASE WHEN grouping(before) = 1 THEN '(all of part ' || part || ')' ELSE pipeline END AS pipeline,
       CASE WHEN grouping(before) = 1 THEN '' ELSE coalesce(before, '(none)') END AS label_now, coalesce(after, '') AS label_after, count(*) AS claims
FROM t
GROUP BY GROUPING SETS ((part, pipeline, before, after), (part))
ORDER BY part, grouping(before) DESC, count(*) DESC;

WITH t AS (:target)
SELECT count(*) FILTER (WHERE part = 'A') AS n_a, count(*) FILTER (WHERE part = 'B') AS n_b,
       count(*) FILTER (WHERE part = 'A' OR (part = 'B' AND :scotus_unlabelled = 1)) AS n_target,
       :expected_a + :scotus_unlabelled * :expected_b AS expected_total
FROM t \gset
\echo
\echo '   this run: ' :n_target ' claims (A ' :n_a ', B ' :n_b '); recorded dry run for these options: ' :expected_total

\echo
\echo '== 3. the history of the claims in part A, by shape (rows in date order; seq:from>to, - = no seq or no from)'
WITH t AS (:target)
SELECT t.before AS label_now, t.after AS label_after,
       (SELECT string_agg(coalesce(h.seq::text, '-') || ':' || coalesce(h."fromAxis", '-') || '>' || h."toAxis", '  |  '
                          ORDER BY h."occurredAt", (h."fromAxis" IS NOT NULL), h.seq NULLS LAST, h."createdAt")
        FROM "ClaimStatusHistory" h WHERE h."claimId" = t.id) AS history,
       count(*) AS claims
FROM t WHERE t.part = 'A' GROUP BY 1, 2, 3 ORDER BY 4 DESC;

\echo
\echo '== 4. sample (deterministic: the first rows of each group in md5(id) order)'
\echo '   part A: 50 rows (28 to SETTLED, 14 to CONTESTED, all 8 to REVERSED). Part B: 4 rows, shown whether or not it is switched on'
WITH t AS (:target),
r AS (SELECT t.*, row_number() OVER (PARTITION BY t.part, t.after ORDER BY md5(t.id)) AS rn FROM t)
SELECT r.part, r.id, r.pipeline,
       left(regexp_replace(regexp_replace(c.text, '\s+', ' ', 'g'), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email removed]', 'g'), 90) AS claim_text,
       coalesce(r.before, '(none)') AS label_now, r.after AS label_after,
       (SELECT string_agg(to_char(h."occurredAt", 'YYYY-MM-DD') || ' ' || coalesce(h."fromAxis", '-') || '>' || h."toAxis" || CASE WHEN h.seq IS NULL THEN '' ELSE ' [seq ' || h.seq || ']' END, '  |  '
                          ORDER BY h."occurredAt", (h."fromAxis" IS NOT NULL), h.seq NULLS LAST, h."createdAt")
        FROM "ClaimStatusHistory" h WHERE h."claimId" = r.id) AS history_it_follows,
       coalesce((SELECT s.url FROM "ClaimStatusHistory" h JOIN "Source" s ON s.id = h."sourceId" WHERE h.id = r.row_id), '(no marker source)') AS latest_row_source
FROM r JOIN "Claim" c ON c.id = r.id
WHERE r.rn <= CASE WHEN r.part = 'B' THEN 4 WHEN r.after = 'SETTLED' THEN 28 WHEN r.after = 'CONTESTED' THEN 14 ELSE 8 END
ORDER BY r.part, CASE r.after WHEN 'SETTLED' THEN 1 WHEN 'CONTESTED' THEN 2 ELSE 3 END, r.rn;

\if :apply
  \echo
  \echo '== 5. APPLY (role app; one transaction)'
  SELECT (:n_target = :expected_total) AS count_ok, (:n_target = 0) AS nothing_to_do \gset
  \if :nothing_to_do
    \echo 'Nothing to do: no claim matches (already applied?). Nothing written.'
  \else
    \if :count_ok
    \else
      \echo 'STOP: ' :n_target ' claims match, the recorded dry run has ' :expected_total '. Run the dry run again. Nothing written.'
      DO $$ BEGIN RAISE EXCEPTION 'axis-restamp-2026-12: claim count differs from the dry run; nothing written'; END $$;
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
                 'rule', 'the label takes the toAxis of the claim''s latest history row',
                 'evidence', jsonb_build_object('historyRowId', t.row_id, 'occurredAt', to_char(t.row_date, 'YYYY-MM-DD')),
                 'by', :'by'))),
          "updatedAt" = now() AT TIME ZONE 'UTC'
      FROM t
      WHERE c.id = t.id
        AND (t.part = 'A' OR (t.part = 'B' AND :scotus_unlabelled = 1))
        AND c."epistemicAxis" IS NOT DISTINCT FROM t.before
        AND (c.metadata IS NULL OR jsonb_typeof(c.metadata) = 'object')
      RETURNING c.id)
    SELECT count(*) AS n_updated FROM u \gset

    SELECT count(*) AS history_after FROM "ClaimStatusHistory" \gset
    SELECT count(*) AS batch_after FROM "Claim" WHERE metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', :'batch')) \gset
    WITH t AS (:target)
    SELECT count(*) AS n_left FROM t WHERE part = 'A' OR (part = 'B' AND :scotus_unlabelled = 1) \gset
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
      DO $$ BEGIN RAISE EXCEPTION 'axis-restamp-2026-12: post-update check failed; rolled back'; END $$;
    \endif

    \echo
    \echo '== 6. after the write: label against the latest history row, in the two pipelines'
    WITH m AS (:mismatch)
    SELECT part, pipeline, coalesce(before, '(none)') AS label_now, after AS latest_row, orders_agree, count(*) AS claims
    FROM m GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 6 DESC;
  \endif
\else
  \echo
  \echo 'Dry run: nothing written. The write is -v apply=1, by the owner, with the app role.'
\endif
