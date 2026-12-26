-- fixture-openalex-title.sql: synthetic rows for the openalex-title part of test-local.sh.
-- Not data: every id starts with "t-". A cut-down copy of the tables that
-- 2026-12-openalex-title.sql reads (prisma/schema.prisma), loaded into a database of its own.
-- Every text that the script has to replace and must not keep holds the word ZZABSTRACT, so
-- that the test can look for it in the table, in the dry run and in the output of the write.
CREATE TABLE "Claim" (
  id text PRIMARY KEY, text text NOT NULL, "ingestedBy" text NOT NULL, "epistemicAxis" text,
  "claimEmergedAt" timestamp(3), deleted boolean NOT NULL DEFAULT false, "verificationStatus" text,
  "externalId" text UNIQUE, "openAlexId" text, metadata jsonb,
  "createdAt" timestamp(3) NOT NULL DEFAULT TIMESTAMP '2026-05-20',
  "searchVector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(text, ''))) STORED,
  "updatedAt" timestamp(3) NOT NULL DEFAULT TIMESTAMP '2026-06-10');
CREATE TABLE "ClaimStatusHistory" (
  id text PRIMARY KEY, "claimId" text NOT NULL REFERENCES "Claim"(id), "fromAxis" text, "toAxis" text NOT NULL,
  community text, reason text, "occurredAt" timestamp(3) NOT NULL, "sourceId" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT TIMESTAMP '2026-07-02', seq int);
CREATE TABLE "ClaimEmbedding" (
  id text PRIMARY KEY, "claimId" text UNIQUE NOT NULL REFERENCES "Claim"(id), embedding text,
  model text NOT NULL, "contentHash" text NOT NULL, "updatedAt" timestamp(3) NOT NULL);
CREATE TABLE "TrajectorySearchDoc" (id text PRIMARY KEY, "claimId" text UNIQUE NOT NULL REFERENCES "Claim"(id), "fullText" text NOT NULL);
CREATE TABLE "BookClaimMatch" (
  id text PRIMARY KEY, "bookClaimId" text NOT NULL, "claimId" text NOT NULL REFERENCES "Claim"(id),
  "similarityScore" double precision, "matchType" text, reason text);

INSERT INTO "Claim" (id, text, "ingestedBy", "epistemicAxis", deleted, "verificationStatus", "externalId", "openAlexId", metadata) VALUES
  -- to change: another text, metadata with other keys
  ('t-oa-1', 'ZZABSTRACT one. Background: the first sentences of an abstract that the record gave, long enough to be searched in pieces.',
   'openalex_v1', 'RECORDED', false, 'PROVISIONAL', 'openalex:W1', 'W1',
   '{"title": "Title one", "doi": "https://doi.org/10.1/one", "venue": "Journal A", "cited_by_count": 3}'),
  -- to change: 500 characters, a title with markup, an earlier correction, a tag list
  ('t-oa-2', rpad('ZZABSTRACT two. ', 500, 'An abstract of five hundred characters. '),
   'openalex_v1', 'SETTLED', false, NULL, 'openalex:W2', 'W2',
   '{"title": "Title <i>two</i> &amp; its markup", "corrections": [{"batch": "axis-restamp-2026-12", "field": "epistemicAxis"}], "statMethods": ["anova"]}'),
  -- to change: the text is the opening of the title
  ('t-oa-3', 'A long title that goes', 'openalex_v1', 'RECORDED', false, NULL, 'openalex:W3', NULL, '{"title": "A long title that goes on after the cut"}'),
  -- not to change: the text is the title
  ('t-oa-4', 'Title four, already the text', 'openalex_v1', 'RECORDED', false, NULL, 'openalex:W4', NULL, '{"title": "Title four, already the text"}'),
  -- to change: a deleted claim and a DEPRECATED one are in scope
  ('t-oa-5', 'ZZABSTRACT five, on a deleted claim, with enough characters to be looked for.', 'openalex_v1', 'RECORDED', true, NULL, 'openalex:W5', NULL, '{"title": "Title five"}'),
  ('t-oa-6', 'ZZABSTRACT six, on a deprecated claim.', 'openalex_v1', 'RECORDED', false, 'DEPRECATED', 'openalex:W6', NULL, '{"title": "Title six"}'),
  -- to change: a text of one character
  ('t-oa-7', '.', 'openalex_v1', 'RECORDED', false, NULL, 'openalex:W7', NULL, '{"title": "Title seven"}'),
  -- to change: the second importer; the text holds two email addresses
  ('t-oj-1', 'ZZABSTRACT of a journal article, which becomes its title. Correspondence: a@b.example and c@d.example.', 'openalex_journals_v1', 'RECORDED', false, NULL, 'openalex_journals:W8', NULL,
   '{"title": "Title eight", "venue": "Journal B"}'),
  -- not to change: the text is the title
  ('t-oj-2', 'Title nine', 'openalex_journals_v1', 'RECORDED', false, NULL, 'openalex_journals:W9', NULL, '{"title": "Title nine"}'),
  -- out of scope: other importers
  ('t-x-1', 'ZZOTHER a claim of another importer whose text is not its title', 'crossref_retractions_v1', 'REVERSED', false, 'VERIFIED', NULL, NULL, '{"title": "Another title"}'),
  ('t-x-2', 'ZZOTHER a claim without metadata', 'nara_catalog_v1', 'RECORDED', false, NULL, NULL, NULL, NULL);

INSERT INTO "ClaimStatusHistory" (id, "claimId", "fromAxis", "toAxis", community, reason, "occurredAt", seq) VALUES
  ('t-h-oa-1a', 't-oa-1', NULL, 'RECORDED', 'EXPERT_LITERATURE', 'Published.', '2010-01-01', 1),
  -- a reason that quotes a passage of the claim text: listed by the dry run, left as it is by the write
  ('t-h-oa-1b', 't-oa-1', 'RECORDED', 'SETTLED', 'EXPERT_LITERATURE',
   'A later review repeats it, "the first sentences of an abstract that the record gave", and agrees.', '2015-01-01', 2),
  ('t-h-oa-2a', 't-oa-2', NULL, 'SETTLED', 'EXPERT_LITERATURE', 'Published in Journal A, a reason long enough to be looked through.', '2012-01-01', 1);

INSERT INTO "ClaimEmbedding" (id, "claimId", embedding, model, "contentHash", "updatedAt") VALUES
  ('t-e-1', 't-oa-1', '[0.1]', 'text-embedding-3-small', 'aaaa', '2026-07-15'),
  ('t-e-2', 't-oa-4', '[0.2]', 'text-embedding-3-small', 'bbbb', '2026-07-15'),
  ('t-e-3', 't-oj-1', '[0.3]', 'text-embedding-3-small', 'cccc', '2026-07-15');

INSERT INTO "BookClaimMatch" (id, "bookClaimId", "claimId", "similarityScore", "matchType", reason) VALUES
  ('t-m-1', 't-bc-1', 't-oa-1', 0.9, 'RELATED', 'Both say that "the first sentences of an abstract that the record gave" matter.'),
  ('t-m-2', 't-bc-2', 't-oa-2', 0.5, 'RELATED', 'A reason that repeats nothing of the claim.');
