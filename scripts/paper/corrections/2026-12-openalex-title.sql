-- 2026-12-openalex-title.sql: correction batch "openalex-title-2026-12" (owner decision 2026-12-25).
--
-- What is wrong
--   For 218,771 claims of the two OpenAlex importers the text is not the work's title. It is
--   the opening of the work's abstract as OpenAlex's record gave it when the claim was
--   imported (May and June 2026), cut at 500 characters; on 32 of them it is the opening of
--   the title itself. An abstract is the work's own text. OpenAlex's documentation says that
--   it "does not ship plaintext abstracts for legal reasons". Whether the terms under which
--   OpenAlex gives its records extend to the abstracts was not settled, and the licence of
--   each work was not looked up.
--   The importer's script was not read for this batch (a privacy guard of the coding tool
--   refuses it, docs/paper/decisions.md 2.21). What the texts are was checked against
--   OpenAlex's own records on two samples (README.md, "What the texts are").
--
-- The rule (owner, 2026-12-25)
--   A claim of openalex_v1 or openalex_journals_v1 whose text is not its stored title
--   (metadata.title) takes that title as its text, character for character: nothing is
--   trimmed, cut or cleaned, and markup that a title carries is kept.
--
-- What this script changes, and nothing else
--   Claim.text, one entry appended to Claim.metadata.corrections, Claim."updatedAt".
--   Claim."searchVector" is computed by the database from text and follows by itself.
--   THE FORMER TEXT IS NOT KEPT. The entry records the batch, the date, the rule and the
--   length of the former text, never the text, and the script copies the text nowhere: no
--   table, no file, no line of its output (the dry run prints titles and lengths only).
--   No ClaimStatusHistory row is created, changed or deleted (corrections policy "Option A").
--   Source, Edge and ClaimEmbedding rows are not touched (README.md, "What the write leaves").
--
-- Scope: every Claim row of the two importers, deleted or not, whatever its verificationStatus.
--
-- Dry run (role app_ro, read-only session; cannot write):
--   scripts/paper/corrections/dry-run.sh 2026-12-openalex-title
--
-- The write (owner only, by hand, role app; see README.md in this folder):
--   psql "<app URL>" -X -v ON_ERROR_STOP=1 -v apply=1 -f scripts/paper/corrections/2026-12-openalex-title.sql
--   One transaction. It stops before writing if a claim of the two importers has no usable
--   title, if a claim to change holds a "corrections" value that is not a list or already
--   carries the batch, or if the number of claims differs from the dry run recorded below.
--   It rolls back if a check after the update fails. Running it again changes nothing: a
--   claim whose text is its title is not a claim to change.

\set ON_ERROR_STOP on
\pset pager off
\if :{?apply}
\else
  \set apply 0
\endif

\set batch 'openalex-title-2026-12'
\set by 'scripts/paper/corrections/2026-12-openalex-title.sql'
-- Claims to change in the dry run committed under out/ (app_ro, 2026-12-25). The write stops if the database differs.
\set expected 218771

-- ── The claims of the two importers, with what the script needs to know of each ──
-- has_title: metadata is an object whose "title" is a string with a character that is not white space.
SELECT format($q$
  SELECT c.id, c."ingestedBy" AS importer, c.deleted, (c."verificationStatus" = 'DEPRECATED') IS TRUE AS deprecated,
         c.text, c.metadata->>'title' AS title,
         (jsonb_typeof(c.metadata) = 'object' AND jsonb_typeof(c.metadata->'title') = 'string' AND (c.metadata->>'title') ~ '\S') IS TRUE AS has_title,
         (c.metadata ? 'corrections' AND jsonb_typeof(c.metadata->'corrections') <> 'array') IS TRUE AS corrections_not_a_list,
         (jsonb_typeof(c.metadata->'corrections') = 'array'
            AND c.metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', %L::text))) IS TRUE AS carries_batch,
         (c.text IS DISTINCT FROM (c.metadata->>'title')) AS text_not_title
  FROM "Claim" c
  WHERE c."ingestedBy" IN ('openalex_v1', 'openalex_journals_v1')
$q$, :'batch') AS oa \gset

\echo '== 0. run'
SELECT current_user AS role, current_setting('transaction_read_only') AS read_only_session,
       to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc, :apply AS apply, :'batch' AS batch;

\echo
\echo '== 1. the claims of the two importers'
\echo '   to_change = the text is not the stored title, and the claim stores a usable title'
WITH oa AS (:oa)
SELECT importer, deleted, deprecated, count(*) AS claims,
       count(*) FILTER (WHERE has_title AND NOT text_not_title) AS text_is_the_title,
       count(*) FILTER (WHERE has_title AND text_not_title) AS to_change,
       count(*) FILTER (WHERE NOT has_title) AS no_usable_title,
       count(*) FILTER (WHERE carries_batch) AS carrying_the_batch
FROM oa GROUP BY 1, 2, 3 ORDER BY 1, 2, 3;

WITH oa AS (:oa)
SELECT count(*) AS n_all,
       count(*) FILTER (WHERE has_title AND text_not_title) AS n_target,
       count(*) FILTER (WHERE NOT has_title) AS n_no_title,
       count(*) FILTER (WHERE has_title AND text_not_title AND corrections_not_a_list) AS n_bad_corrections,
       count(*) FILTER (WHERE has_title AND text_not_title AND carries_batch) AS n_batch_again,
       count(*) FILTER (WHERE carries_batch) AS n_batch
FROM oa \gset
\echo
\echo '   this run: ' :n_target ' claims to change; recorded dry run: ' :expected
\echo '   in the way of the write (each must be 0): no usable title ' :n_no_title ' · corrections not a list ' :n_bad_corrections ' · to change and already carrying the batch ' :n_batch_again
\echo '   claims carrying the batch now: ' :n_batch

\echo
\echo '== 2. the claims to change, by what their text is now (lengths in characters; no text is printed)'
\echo '   the opening of the title = the text is the first part of the stored title; other text = anything else'
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
SELECT importer, CASE WHEN starts_with(title, text) THEN 'the opening of the title' ELSE 'other text' END AS text_now,
       count(*) AS claims,
       count(*) FILTER (WHERE length(text) = 500) AS exactly_500, count(*) FILTER (WHERE length(text) < 500) AS fewer, count(*) FILTER (WHERE length(text) > 500) AS more,
       min(length(text)) AS shortest, max(length(text)) AS longest,
       count(*) FILTER (WHERE length(text) < 20) AS under_20,
       count(*) FILTER (WHERE strpos(text, title) > 0) AS holds_the_title
FROM t GROUP BY 1, 2 ORDER BY 1, 2;
\echo '   email addresses in the texts to change and in their titles (counted, none printed)'
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
SELECT count(*) FILTER (WHERE text ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') AS texts_with_an_address,
       coalesce(sum((SELECT count(*) FROM regexp_matches(text, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', 'g'))), 0) AS addresses_in_them,
       count(*) FILTER (WHERE title ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}') AS titles_with_an_address
FROM t;

\echo
\echo '== 3. the titles that become the text'
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
SELECT count(*) AS titles, min(length(title)) AS shortest, percentile_disc(0.5) WITHIN GROUP (ORDER BY length(title)) AS median, max(length(title)) AS longest,
       count(*) FILTER (WHERE length(title) > 500) AS over_500, count(*) FILTER (WHERE length(title) <= 8) AS "8_or_fewer",
       count(*) FILTER (WHERE title ~ '<[a-zA-Z/][^>]*>') AS with_markup, count(*) FILTER (WHERE title ~ '&[a-zA-Z#0-9]+;') AS with_entity,
       count(*) FILTER (WHERE title ~ '[\n\r\t]') AS with_line_break_or_tab, count(*) FILTER (WHERE title <> btrim(title)) AS with_outer_space
FROM t;
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
SELECT count(*) AS titles_on_more_than_one_claim_to_change, coalesce(sum(n), 0) AS claims_with_such_a_title
FROM (SELECT title, count(*) AS n FROM t GROUP BY 1 HAVING count(*) > 1) d;
\echo '   the twelve most frequent titles among the claims to change'
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
SELECT left(regexp_replace(title, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email removed]', 'g'), 80) AS title, count(*) AS claims
FROM t GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 12;

\if :apply
  \echo
  \echo '== 4. what the write leaves: not repeated in the write (it needs the present texts and several minutes); see the dry run'
\else
  \echo
  \echo '== 4. what the write leaves: rows that were computed from the present text, or that quote it'
  \echo '   None of them is changed by this script. After the write these lists cannot be made again: they compare with the text that goes.'
  \echo '   4a. embeddings of the claims to change (ClaimEmbedding; each was computed from the claim text of its day)'
  WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
  SELECT e.model, count(*) AS embeddings, min(e."updatedAt")::date AS computed_from, max(e."updatedAt")::date AS computed_to
  FROM t JOIN "ClaimEmbedding" e ON e."claimId" = t.id GROUP BY 1 ORDER BY 1;
  \echo '   4b. tags and search documents made from the text'
  WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title)
  SELECT (SELECT count(*) FROM t JOIN "Claim" c ON c.id = t.id
          WHERE jsonb_typeof(c.metadata->'statMethods') = 'array' AND jsonb_array_length(c.metadata->'statMethods') > 0) AS claims_with_method_tags,
         (SELECT count(*) FROM t JOIN "TrajectorySearchDoc" d ON d."claimId" = t.id) AS trajectory_search_documents;
  \echo '   4c. status-history rows whose reason repeats a piece of the text (40 characters, taken every 20) that the title does not hold'
  \echo '       pieces = how many of those pieces the reason holds; from/to = where in the text the first and the last begin'
  WITH oa AS (:oa), t AS MATERIALIZED (SELECT id, text, title FROM oa WHERE has_title AND text_not_title AND length(text) >= 40),
  h AS MATERIALIZED (SELECT h.id, h."claimId", h.reason, h."createdAt", h."fromAxis", h."toAxis"
                     FROM "ClaimStatusHistory" h JOIN t ON t.id = h."claimId" WHERE length(coalesce(h.reason, '')) >= 40)
  SELECT h.id AS history_row, count(*) AS pieces, min(o) AS "from", max(o) AS "to", length(h.reason) AS reason_chars,
         h."createdAt"::date AS row_written, coalesce(h."fromAxis"::text, '-') || '>' || h."toAxis"::text AS change
  FROM h JOIN t ON t.id = h."claimId", generate_series(1, 461, 20) AS o
  WHERE length(t.text) >= o + 39 AND strpos(h.reason, substr(t.text, o, 40)) > 0 AND strpos(t.title, substr(t.text, o, 40)) = 0
  GROUP BY h.id, h.reason, h."createdAt", h."fromAxis", h."toAxis" ORDER BY 2 DESC, 1;
  \echo '   4d. book-match reasons that do the same (BookClaimMatch)'
  WITH oa AS (:oa), t AS MATERIALIZED (SELECT id, text, title FROM oa WHERE has_title AND text_not_title AND length(text) >= 40)
  SELECT m.id AS book_match, count(*) AS pieces, min(o) AS "from", max(o) AS "to", length(m.reason) AS reason_chars
  FROM "BookClaimMatch" m JOIN t ON t.id = m."claimId", generate_series(1, 461, 20) AS o
  WHERE length(t.text) >= o + 39 AND strpos(coalesce(m.reason, ''), substr(t.text, o, 40)) > 0 AND strpos(t.title, substr(t.text, o, 40)) = 0
  GROUP BY m.id, m.reason ORDER BY 2 DESC, 1;
\endif

\echo
\echo '== 5. sample of 50 claims to change (deterministic: the first rows of each group in md5(id) order)'
\echo '   groups, a claim in the first that fits: 1 the text is the opening of the title (3 rows) · 2 a title of more than 500 characters (3) ·'
\echo '   3 a title with markup (4) · 4 a text of fewer than 20 characters (3) · 5 openalex_journals_v1 (4) · 6 openalex_v1 (33)'
\echo '   The present text is not printed here. The same 50 rows with their present text are made for the owner outside the repository (README.md).'
WITH oa AS (:oa), t AS (SELECT * FROM oa WHERE has_title AND text_not_title),
s AS (SELECT t.*, CASE WHEN starts_with(title, text) THEN 1 WHEN length(title) > 500 THEN 2 WHEN title ~ '<[a-zA-Z/][^>]*>' THEN 3
                       WHEN length(text) < 20 THEN 4 WHEN importer = 'openalex_journals_v1' THEN 5 ELSE 6 END AS grp FROM t),
r AS (SELECT s.*, row_number() OVER (PARTITION BY grp ORDER BY md5(id)) AS rn FROM s)
SELECT grp, id, importer, length(text) AS text_chars_now, length(title) AS title_chars,
       left(regexp_replace(regexp_replace(title, '\s+', ' ', 'g'), '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email removed]', 'g'), 150) AS title_that_becomes_the_text
FROM r WHERE rn <= CASE grp WHEN 1 THEN 3 WHEN 2 THEN 3 WHEN 3 THEN 4 WHEN 4 THEN 3 WHEN 5 THEN 4 ELSE 33 END
ORDER BY grp, rn;

\if :apply
  \echo
  \echo '== 6. APPLY (role app; one transaction)'
  SELECT (:n_target = :expected) AS count_ok, (:n_target = 0) AS nothing_to_do,
         (:n_no_title = 0 AND :n_bad_corrections = 0 AND :n_batch_again = 0) AS state_ok \gset
  \if :state_ok
  \else
    \echo 'STOP: a claim stands in the way of the write (the three counts under section 1). Nothing written.'
    DO $$ BEGIN RAISE EXCEPTION 'openalex-title-2026-12: a claim has no usable title, or a corrections value that is not a list, or carries the batch with another text; nothing written'; END $$;
  \endif
  \if :nothing_to_do
    \echo 'Nothing to do: no claim of the two importers has a text other than its title (already applied?). Nothing written.'
  \else
    \if :count_ok
    \else
      \echo 'STOP: ' :n_target ' claims to change, the recorded dry run has ' :expected '. Run the dry run again. Nothing written.'
      DO $$ BEGIN RAISE EXCEPTION 'openalex-title-2026-12: claim count differs from the dry run; nothing written'; END $$;
    \endif

    BEGIN;
    -- The session's own limits for this one transaction: no statement limit (the update and the checks read
    -- 344,462 claims), and give up after 30 s if another session holds a lock on a claim.
    SET LOCAL statement_timeout = 0;
    SET LOCAL lock_timeout = '30s';
    SELECT count(*) AS history_before FROM "ClaimStatusHistory" \gset
    SELECT count(*) AS batch_before FROM "Claim" WHERE metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', :'batch')) \gset
    -- Everything of the two importers' claims that must come out of the write as it went in: every column but
    -- text, updatedAt and searchVector, the metadata without its corrections list, and the corrections list
    -- without the entry of this batch.
    SELECT count(*) AS oa_before,
           md5(string_agg(md5(((to_jsonb(c) - 'text' - 'updatedAt' - 'searchVector' - 'metadata')
               || jsonb_build_object('metadata_without_corrections', c.metadata - 'corrections',
                                     'earlier_corrections', CASE WHEN jsonb_typeof(c.metadata->'corrections') = 'array'
                                        THEN CASE WHEN (c.metadata->'corrections'-> -1->>'batch') = :'batch' THEN (c.metadata->'corrections') - (-1) ELSE c.metadata->'corrections' END
                                        ELSE '[]'::jsonb END))::text), '' ORDER BY c.id)) AS kept_before
    FROM "Claim" c WHERE c."ingestedBy" IN ('openalex_v1', 'openalex_journals_v1') \gset

    WITH u AS (
      UPDATE "Claim" c
      SET text = c.metadata->>'title',
          metadata = c.metadata || jsonb_build_object('corrections',
            coalesce(c.metadata->'corrections', '[]'::jsonb)
            || jsonb_build_array(jsonb_build_object(
                 'batch', :'batch',
                 'date', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
                 'field', 'text',
                 'before', jsonb_build_object('text', NULL::text, 'kept', false, 'characters', length(c.text),
                                              'form', CASE WHEN starts_with(c.metadata->>'title', c.text) THEN 'title_opening' ELSE 'other_text' END),
                 'after', jsonb_build_object('textFrom', 'metadata.title'),
                 'rule', 'the text of a claim of the two OpenAlex importers is the work''s title as stored in metadata.title',
                 'by', :'by'))),
          "updatedAt" = now() AT TIME ZONE 'UTC'
      WHERE c."ingestedBy" IN ('openalex_v1', 'openalex_journals_v1')
        AND jsonb_typeof(c.metadata) = 'object' AND jsonb_typeof(c.metadata->'title') = 'string' AND (c.metadata->>'title') ~ '\S'
        AND c.text IS DISTINCT FROM (c.metadata->>'title')
        AND (NOT (c.metadata ? 'corrections') OR jsonb_typeof(c.metadata->'corrections') = 'array')
        AND NOT (coalesce(c.metadata->'corrections', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('batch', :'batch')))
      RETURNING 1)
    SELECT count(*) AS n_updated FROM u \gset

    SELECT count(*) AS history_after FROM "ClaimStatusHistory" \gset
    SELECT count(*) AS batch_after FROM "Claim" WHERE metadata->'corrections' @> jsonb_build_array(jsonb_build_object('batch', :'batch')) \gset
    SELECT count(*) AS oa_after,
           md5(string_agg(md5(((to_jsonb(c) - 'text' - 'updatedAt' - 'searchVector' - 'metadata')
               || jsonb_build_object('metadata_without_corrections', c.metadata - 'corrections',
                                     'earlier_corrections', CASE WHEN jsonb_typeof(c.metadata->'corrections') = 'array'
                                        THEN CASE WHEN (c.metadata->'corrections'-> -1->>'batch') = :'batch' THEN (c.metadata->'corrections') - (-1) ELSE c.metadata->'corrections' END
                                        ELSE '[]'::jsonb END))::text), '' ORDER BY c.id)) AS kept_after
    FROM "Claim" c WHERE c."ingestedBy" IN ('openalex_v1', 'openalex_journals_v1') \gset
    WITH oa AS (:oa)
    SELECT count(*) FILTER (WHERE text_not_title) AS n_left FROM oa \gset
    -- The entry of this batch on each claim: it is the last of the list, it has the seven keys and no other,
    -- it holds no text (before.text is null, before.kept is false), and the claim's text is its title.
    SELECT count(*) AS n_entries,
           count(*) FILTER (WHERE (
             (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(e) AS k) = ARRAY['after', 'batch', 'before', 'by', 'date', 'field', 'rule']
             AND (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(e->'before') AS k) = ARRAY['characters', 'form', 'kept', 'text']
             AND (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(e->'after') AS k) = ARRAY['textFrom']
             AND e->'before'->'text' = 'null'::jsonb AND e->'before'->'kept' = 'false'::jsonb
             AND jsonb_typeof(e->'before'->'characters') = 'number' AND e->'before'->>'form' IN ('title_opening', 'other_text')
             AND e->>'field' = 'text' AND e->'after'->>'textFrom' = 'metadata.title' AND e->>'by' = :'by'
             AND c.text = c.metadata->>'title') IS NOT TRUE) AS n_entries_wrong
    FROM "Claim" c CROSS JOIN LATERAL (SELECT c.metadata->'corrections'-> -1 AS e) x
    WHERE c."ingestedBy" IN ('openalex_v1', 'openalex_journals_v1') AND (c.metadata->'corrections'-> -1->>'batch') = :'batch' \gset

    SELECT (:n_updated = :expected AND :history_after = :history_before
            AND :batch_after - :batch_before = :n_updated AND :n_left = 0
            AND :oa_after = :oa_before AND :'kept_after' = :'kept_before'
            AND :n_entries = :n_updated AND :n_entries_wrong = 0) AS all_ok \gset
    \echo '   claims updated: ' :n_updated ' (expected ' :expected ')'
    \echo '   ClaimStatusHistory rows before / after: ' :history_before ' / ' :history_after
    \echo '   claims carrying the batch before / after: ' :batch_before ' / ' :batch_after
    \echo '   claims of the two importers whose text is not their title: ' :n_left
    \echo '   claims of the two importers before / after: ' :oa_before ' / ' :oa_after
    \echo '   every other column, the rest of the metadata and the earlier corrections, as a checksum before / after: ' :kept_before ' / ' :kept_after
    \echo '   entries of this batch: ' :n_entries ', of which not as specified (a key too many or too few, a text kept, text not the title): ' :n_entries_wrong
    \if :all_ok
      COMMIT;
      \echo 'COMMITTED.'
    \else
      ROLLBACK;
      \echo 'ROLLED BACK: a check failed (numbers above). Nothing written.'
      DO $$ BEGIN RAISE EXCEPTION 'openalex-title-2026-12: post-update check failed; rolled back'; END $$;
    \endif

    \echo
    \echo '== 7. after the write: the claims of the two importers'
    WITH oa AS (:oa)
    SELECT importer, deleted, deprecated, count(*) AS claims,
           count(*) FILTER (WHERE has_title AND NOT text_not_title) AS text_is_the_title,
           count(*) FILTER (WHERE has_title AND text_not_title) AS to_change,
           count(*) FILTER (WHERE carries_batch) AS carrying_the_batch
    FROM oa GROUP BY 1, 2, 3 ORDER BY 1, 2, 3;
  \endif
\else
  \echo
  \echo 'Dry run: nothing written. The write is -v apply=1, by the owner, with the app role.'
\endif
