-- fixture.sql: synthetic rows for test-local.sh. Not data: every id starts with "t-".
-- A cut-down copy of the three tables the correction scripts read (prisma/schema.prisma).
CREATE TABLE "Claim" (
  id text PRIMARY KEY, text text NOT NULL, "ingestedBy" text NOT NULL, "epistemicAxis" text,
  "claimEmergedAt" timestamp, deleted boolean NOT NULL DEFAULT false, "verificationStatus" text,
  "externalId" text UNIQUE, metadata jsonb, "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT TIMESTAMP '2026-01-01');
CREATE TABLE "Source" (id text PRIMARY KEY, url text);
CREATE TABLE "ClaimStatusHistory" (
  id text PRIMARY KEY, "claimId" text NOT NULL REFERENCES "Claim"(id), "fromAxis" text, "toAxis" text NOT NULL,
  community text, reason text, "occurredAt" timestamp NOT NULL, "sourceId" text REFERENCES "Source"(id),
  "createdAt" timestamp NOT NULL DEFAULT now(), seq int,
  UNIQUE ("claimId", "toAxis", "occurredAt"), UNIQUE ("claimId", seq));
INSERT INTO "Source" VALUES ('t-src-1', 'https://example.org/marker');

-- ── undated-axis ───────────────────────────────────────────────────────────────
-- dated claims with a first row: the convention of each pipeline
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt")
SELECT 't-nara-d' || g, 'dated nara ' || g, 'nara_catalog_v1', 'RECORDED', TIMESTAMP '1950-01-01' FROM generate_series(1, 5) g;
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt")
SELECT 't-chebi-d' || g, 'dated chebi ' || g, 'chebi_v1', 'RECORDED', TIMESTAMP '2001-01-01' FROM generate_series(1, 2) g;
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt")
SELECT 't-alii-d' || g, 'dated africanlii ' || g, 'africanlii_v1', 'SETTLED', TIMESTAMP '2011-01-01' FROM generate_series(1, 2) g;
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt")
SELECT 't-oa-d' || g, 'dated openalex ' || g, 'openalex_v1', CASE WHEN g = 200 THEN 'REVERSED' ELSE 'RECORDED' END, TIMESTAMP '2015-01-01' FROM generate_series(1, 200) g;
INSERT INTO "ClaimStatusHistory" (id, "claimId", "toAxis", community, "occurredAt", seq)
SELECT 't-h-' || c.id, c.id, c."epistemicAxis", 'INSTITUTIONAL', c."claimEmergedAt", 1 FROM "Claim" c;

-- undated claims
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", metadata, "verificationStatus", deleted, "externalId") VALUES
  ('t-nara-u1', 'undated, no metadata',            'nara_catalog_v1', 'SETTLED', NULL, 'VERIFIED', false, NULL),               -- A
  ('t-nara-u2', 'undated, metadata object',        'nara_catalog_v1', 'SETTLED', '{"naId": 1}', 'VERIFIED', false, NULL),     -- A
  ('t-nara-u3', 'undated, an earlier correction',  'nara_catalog_v1', 'SETTLED', '{"corrections": [{"batch": "other"}]}', NULL, false, NULL),  -- A
  ('t-nara-u4', 'undated, already RECORDED',       'nara_catalog_v1', 'RECORDED', '{}', NULL, false, NULL),                    -- no change
  ('t-nara-n1', 'undated, no label; a@b.example',  'nara_catalog_v1', NULL, '{}', NULL, false, NULL),                          -- C
  ('t-nara-n2', 'undated, no label',               'nara_catalog_v1', NULL, NULL, NULL, false, NULL),                          -- C
  ('t-nara-x1', 'undated, deleted',                'nara_catalog_v1', 'SETTLED', '{}', NULL, true, NULL),                      -- out of scope
  ('t-nara-x2', 'undated, DEPRECATED',             'nara_catalog_v1', 'SETTLED', '{}', 'DEPRECATED', false, NULL),             -- out of scope
  ('t-nara-x3', 'undated, curated trajectory',     'nara_catalog_v1', 'SETTLED', '{}', NULL, false, 'trajectory:t-1'),         -- out of scope
  ('t-chebi-u1', 'undated chebi 1',                'chebi_v1', 'SETTLED', '{}', NULL, false, NULL),                            -- A
  ('t-chebi-u2', 'undated chebi 2',                'chebi_v1', 'SETTLED', '{}', NULL, false, NULL),                            -- A
  ('t-alii-u1', 'undated africanlii',              'africanlii_v1', 'SETTLED', '{}', NULL, false, NULL),                       -- no change: convention SETTLED
  ('t-pub-u1', 'undated pubchem 1',                'pubchem_v1', 'SETTLED', '{}', NULL, false, NULL),                          -- B
  ('t-pub-u2', 'undated pubchem 2',                'pubchem_v1', 'SETTLED', NULL, NULL, false, NULL),                          -- B
  ('t-omim-u1', 'TITLE (MIM 1): body text that must not be shown', 'omim_v1', 'SETTLED', '{}', NULL, false, NULL),             -- B
  ('t-rx-u1', 'undated rxnorm',                    'rxnorm_v1', 'SETTLED', '{}', NULL, false, NULL),                           -- no change: template SETTLED
  ('t-oa-u1', 'undated openalex, no history',      'openalex_v1', 'SETTLED', '{}', NULL, false, NULL),                         -- A
  ('t-oa-u2', 'undated openalex, has history',     'openalex_v1', 'SETTLED', '{}', NULL, false, NULL);                         -- out of scope: has a row
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, "occurredAt", seq) VALUES
  ('t-h-oa-u2-1', 't-oa-u2', NULL, 'CONTESTED', 'EXPERT_LITERATURE', '2015-08-04', 1),
  ('t-h-oa-u2-2', 't-oa-u2', 'CONTESTED', 'SETTLED', 'EXPERT_LITERATURE', '2017-02-24', 2);

-- ── axis-restamp ───────────────────────────────────────────────────────────────
INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", "claimEmergedAt", metadata, "externalId") VALUES
  ('t-rs-1', 'later row without seq: SETTLED',        'openalex_v1', 'RECORDED', '2010-01-01', NULL, NULL),          -- A -> SETTLED
  ('t-rs-2', 'two later rows without seq: REVERSED',  'openalex_v1', 'RECORDED', '2004-07-12', '{"k": 1}', NULL),    -- A -> REVERSED
  ('t-rs-3', 'later row on the same date: CONTESTED', 'openalex_v1', 'RECORDED', '2002-01-01', '{}', NULL),          -- A -> CONTESTED
  ('t-rs-4', 'same-date reversal, label right',       'openalex_v1', 'REVERSED', '2012-01-01', '{}', NULL),          -- no mismatch
  ('t-rs-5', 'later row has a placeholder date',      'openalex_v1', 'RECORDED', '2011-01-01', '{}', NULL),          -- no mismatch: placeholder ignored
  ('t-rs-6', 'the two orders disagree',               'openalex_v1', 'RECORDED', '2009-01-01', '{}', NULL),          -- mismatch, left alone
  ('t-rs-7', 'curated trajectory',                    'openalex_v1', 'RECORDED', '2009-01-01', '{}', 'trajectory:t-2'),  -- out of scope
  ('t-sc-1', 'scotus, no label, one row',             'courtlistener_scotus_v1', NULL, '2026-05-14', '{}', NULL),    -- B -> SETTLED
  ('t-sc-2', 'scotus, no label, no row',              'courtlistener_scotus_v1', NULL, '2026-10-14', '{}', NULL),    -- nothing to follow
  ('t-sc-3', 'scotus, labelled',                      'courtlistener_scotus_v1', 'SETTLED', '2020-01-01', '{}', NULL);  -- no mismatch
INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, "occurredAt", seq, "sourceId") VALUES
  ('t-h-rs-1a', 't-rs-1', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2010-01-01', 1, NULL),
  ('t-h-rs-1b', 't-rs-1', 'RECORDED', 'SETTLED', 'EXPERT_LITERATURE', '2015-06-01', NULL, 't-src-1'),
  ('t-h-rs-2a', 't-rs-2', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2004-07-12', 1, NULL),
  ('t-h-rs-2b', 't-rs-2', 'RECORDED', 'CONTESTED', 'EXPERT_LITERATURE', '2004-09-23', NULL, 't-src-1'),
  ('t-h-rs-2c', 't-rs-2', 'CONTESTED', 'REVERSED', 'EXPERT_LITERATURE', '2013-11-12', NULL, 't-src-1'),
  ('t-h-rs-3a', 't-rs-3', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2002-01-01', 1, NULL),
  ('t-h-rs-3b', 't-rs-3', 'RECORDED', 'CONTESTED', 'EXPERT_LITERATURE', '2002-01-01', NULL, NULL),
  ('t-h-rs-4a', 't-rs-4', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2012-01-01', 1, NULL),
  ('t-h-rs-4b', 't-rs-4', 'RECORDED', 'REVERSED', 'EXPERT_LITERATURE', '2012-01-01', 2, NULL),
  ('t-h-rs-5a', 't-rs-5', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2011-01-01', 1, NULL),
  ('t-h-rs-5b', 't-rs-5', 'RECORDED', 'SETTLED', 'EXPERT_LITERATURE', '1970-01-01', 2, NULL),
  ('t-h-rs-6a', 't-rs-6', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2009-01-01', 1, NULL),
  ('t-h-rs-6b', 't-rs-6', 'RECORDED', 'CONTESTED', 'EXPERT_LITERATURE', '2012-01-01', NULL, NULL),
  ('t-h-rs-6c', 't-rs-6', 'RECORDED', 'SETTLED', 'EXPERT_LITERATURE', '2020-01-01', 2, NULL),
  ('t-h-rs-7a', 't-rs-7', NULL, 'RECORDED', 'EXPERT_LITERATURE', '2009-01-01', 1, NULL),
  ('t-h-rs-7b', 't-rs-7', 'RECORDED', 'SETTLED', 'EXPERT_LITERATURE', '2015-01-01', NULL, NULL),
  ('t-h-sc-1', 't-sc-1', NULL, 'SETTLED', 'JUDICIAL', '2026-05-14', NULL, NULL),
  ('t-h-sc-3', 't-sc-3', NULL, 'SETTLED', 'JUDICIAL', '2020-01-01', 1, NULL);
