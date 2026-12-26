-- fixture-retraction-batches.sql: synthetic rows for test-retraction-batches.sh. Not data: every id starts with "t-".
-- Loaded into a database built from prisma/schema.prisma.
INSERT INTO "Source" (id, name, url, "methodologyType", "ingestedBy", "externalId", "publishedAt") VALUES
  ('t-s-oa1', 'Retraction: "Paper one" — J', 'https://doi.org/10.2/p1', 'primary', 'crossref_retractions_v1', 'crossref_retraction_source_10_2_p1', '2011-01-01'),
  ('t-s-oa2', 'Retraction: "Paper two" — J', 'https://doi.org/10.2/p2', 'primary', 'crossref_retractions_v1', 'crossref_retraction_source_10_2_p2', '2011-01-01'),
  ('t-s-oa3', 'Retraction: "Paper three" — J', 'https://doi.org/10.2/p3', 'primary', 'crossref_retractions_v1', 'crossref_retraction_source_10_2_p3', '2011-01-01'),
  ('t-s-oa4', 'Retraction: "Paper four" — J', 'https://doi.org/10.2/p4', 'primary', 'crossref_retractions_v1', 'crossref_retraction_source_10_2_p4', '2011-01-01'),
  ('t-s-own', 'A notice found by a per-claim script', 'https://example.org/notice', 'primary', 'enrich:openalex_v1', 'src:own-notice', '2019-01-01'),
  ('t-s-oa6', 'Retraction: "Paper six" — J', 'https://doi.org/10.2/p6', 'primary', 'crossref_retractions_v1', 'crossref_retraction_source_10_2_p6', '2016-08-08');

-- retraction records: the text, claimEmergedAt and the REVERSED row all hold the imported date
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt", "claimEmergedPrecision", metadata, "verificationStatus", "updatedAt")
SELECT 't-rec-' || k, 'The paper "Record ' || k || '" by A. Author in J was retracted on 2015-03-01.', 'crossref_retractions_v1', 'REVERSED', TIMESTAMP '2015-03-01', 'DAY',
       CASE k WHEN 'meta' THEN NULL WHEN 'list' THEN '{"doi": "10.1/list", "title": "Record list", "corrections": [{"batch": "other"}]}'::jsonb
              ELSE jsonb_build_object('doi', '10.1/' || k, 'title', 'Record ' || k || ' (write to a@b.example)') END,
       'VERIFIED', TIMESTAMP '2026-01-01'
FROM unnest(ARRAY['a', 'b', 'c', 'd', 'month', 'early', 'nonotice', 'same', 'meta', 'list']) k;
-- two rows (an earlier RECORDED row) for some, one first REVERSED row for the others
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", "datePrecision", seq)
SELECT c.id || '-RECORDED-2014-01-10', c.id, NULL, 'RECORDED', 'EXPERT_LITERATURE', 'Published.', TIMESTAMP '2014-01-10', 'DAY', 1
FROM "Claim" c WHERE c.id IN ('t-rec-a', 't-rec-c', 't-rec-month', 't-rec-early', 't-rec-list');
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", "datePrecision", seq)
SELECT 't-h-' || c.id, c.id, CASE WHEN EXISTS (SELECT 1 FROM "ClaimStatusHistory" h WHERE h."claimId" = c.id) THEN 'RECORDED' END, 'REVERSED', 'EXPERT_LITERATURE',
       'Paper formally retracted by journal publisher.', TIMESTAMP '2015-03-01', 'DAY', 1 + (SELECT count(*) FROM "ClaimStatusHistory" h WHERE h."claimId" = c.id)
FROM "Claim" c WHERE c."ingestedBy" = 'crossref_retractions_v1';

-- OpenAlex papers labelled REVERSED
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt", "claimEmergedPrecision", metadata, "updatedAt")
SELECT 't-oa-rev-' || k, 'Paper ' || k, 'openalex_v1', 'REVERSED', TIMESTAMP '2010-09-17', 'DAY', jsonb_build_object('doi', 'https://doi.org/10.2/p' || n, 'title', 'Paper ' || k), TIMESTAMP '2026-01-01'
FROM unnest(ARRAY['a', 'b', 'c', 'none', 'own'], ARRAY[1, 2, 3, 4, 5]) AS t(k, n);
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", "datePrecision", seq)
SELECT c.id || ':retraction:0', c.id, NULL, 'RECORDED', 'EXPERT_LITERATURE', 'Published; entered the literature.', TIMESTAMP '2010-09-17', 'DAY', 1 FROM "Claim" c WHERE c.id LIKE 't-oa-rev-%';
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", "datePrecision", "sourceId", seq)
SELECT c.id || '-REVERSED-2011-01-01', c.id, 'RECORDED', 'REVERSED', 'EXPERT_LITERATURE', 'Retracted per the record, dated 2011-01-01.', TIMESTAMP '2011-01-01', 'DAY',
       CASE c.id WHEN 't-oa-rev-a' THEN 't-s-oa1' WHEN 't-oa-rev-b' THEN 't-s-oa2' WHEN 't-oa-rev-c' THEN 't-s-oa3' WHEN 't-oa-rev-none' THEN 't-s-oa4' ELSE 't-s-own' END, 2
FROM "Claim" c WHERE c.id LIKE 't-oa-rev-%';

-- OpenAlex papers labelled RECORDED
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt", "claimEmergedPrecision", metadata, deleted, "updatedAt")
SELECT 't-oa-rec-' || k, 'Paper ' || k, 'openalex_v1', 'RECORDED', TIMESTAMP '2012-05-01', 'DAY',
       CASE k WHEN 'b2' THEN NULL ELSE jsonb_build_object('doi', 'https://doi.org/10.2/' || k, 'title', 'Paper ' || k) END, k = 'del', TIMESTAMP '2026-01-01'
FROM unnest(ARRAY['a', 'b1', 'b2', 'early', 'c', 'year', 'del']) k;
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", "datePrecision", seq)
SELECT 't-h-' || c.id, c.id, NULL, 'RECORDED', 'EXPERT_LITERATURE', 'Research findings entered the expert literature via peer-reviewed publication.', TIMESTAMP '2012-05-01', 'DAY', 1
FROM "Claim" c WHERE c.id LIKE 't-oa-rec-%';
