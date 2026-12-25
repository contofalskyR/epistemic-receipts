#!/usr/bin/env bash
# test-local.sh: run the correction scripts, the write included, on a throwaway local
# PostgreSQL cluster holding synthetic rows (fixture.sql; fixture-openalex-title.sql in a
# database of its own).
#
#   scripts/paper/corrections/test/test-local.sh
#
# It never touches the production database: it reads no .env file, creates its own cluster
# in a temporary directory, listens on 127.0.0.1 only, and removes everything on exit.
# Needs local PostgreSQL server binaries (postgres, initdb, pg_ctl), e.g. Homebrew postgresql@17; PG_BIN names their directory.
# The scripts' recorded dry-run counts are replaced by the fixture's counts in temporary
# copies; the committed scripts are not changed.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
DIR=scripts/paper/corrections
# Server binaries: PG_BIN, or wherever "postgres" is on PATH, or a Homebrew / Debian install.
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  onpath=$(command -v postgres 2>/dev/null || true)
  for d in ${onpath:+"$(dirname "$onpath")"} /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql@18/bin /opt/homebrew/opt/postgresql@16/bin \
           /usr/local/opt/postgresql@17/bin /usr/lib/postgresql/17/bin; do
    if [ -x "$d/postgres" ] && [ -x "$d/initdb" ] && [ -x "$d/pg_ctl" ]; then PG_BIN=$d; break; fi
  done
fi
[ -n "$PG_BIN" ] || { echo "needs local PostgreSQL server binaries (postgres, initdb, pg_ctl): set PG_BIN to their directory" >&2; exit 2; }

T=$(mktemp -d "${TMPDIR:-/tmp}/er-corr.XXXXXX")
PORT="${ER_TEST_PORT:-54329}"
cleanup() { "$PG_BIN/pg_ctl" -D "$T/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$T"; }
trap cleanup EXIT

"$PG_BIN/initdb" -D "$T/data" -U test --auth=trust -E UTF8 >/dev/null
"$PG_BIN/pg_ctl" -D "$T/data" -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c timezone=GMT" -l "$T/log" -w start >/dev/null
DB="host=127.0.0.1 port=$PORT dbname=postgres user=test"
q() { psql "$DB" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
fails=0
check() { # check <description> <actual> <expected>
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: got '$2', expected '$3'"; fails=$((fails + 1)); fi
}
# run <script> <expected_a> <expected_b> <expected_c> <out> [psql args...]: returns psql's exit status
run() {
  local name=$1 a=$2 b=$3 c=$4 out=$5; shift 5
  sed -E "s/^\\\\set expected_a .*/\\\\set expected_a $a/; s/^\\\\set expected_b .*/\\\\set expected_b $b/; s/^\\\\set expected_c .*/\\\\set expected_c $c/" "$DIR/$name.sql" > "$T/$name.sql"
  set +e
  psql "$DB" -X -q -v ON_ERROR_STOP=1 "$@" -P pager=off -f "$T/$name.sql" > "$out" 2>&1
  local rc=$?
  set -e
  return $rc
}
state() { q "SELECT md5(string_agg(id || '|' || coalesce(\"epistemicAxis\", '') || '|' || coalesce(metadata::text, '') || '|' || \"updatedAt\", ',' ORDER BY id)) FROM \"Claim\""; }
labels() { q "SELECT string_agg(id || '=' || coalesce(\"epistemicAxis\", '-'), ' ' ORDER BY id) FROM \"Claim\" WHERE id = ANY('{$1}')"; }

psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "$DIR/test/fixture.sql"
HIST=$(q 'SELECT count(*) FROM "ClaimStatusHistory"')
HIST_SUM=$(q "SELECT md5(string_agg(h::text, ',' ORDER BY id)) FROM \"ClaimStatusHistory\" h")

echo "── undated-axis ──"
S0=$(state)
run 2026-12-undated-axis 6 3 2 "$T/u-dry.out" && rc=0 || rc=$?
check "dry run exits 0" "$rc" 0
check "dry run writes nothing" "$(state)" "$S0"
check "dry run counts A 6, B 3, C 2" "$(grep -c 'this run:  6  claims (A  6 , B  3 , C  2 )' "$T/u-dry.out")" 1
check "decision table agrees with the fixture" "$(grep -c 'start with its label): t' "$T/u-dry.out")" 1
check "sample masks an email address" "$(grep -c 'a@b.example' "$T/u-dry.out")" 0
check "sample shows only the title of an omim_v1 entry" "$(grep -c 'body text that must not be shown' "$T/u-dry.out")" 0

run 2026-12-undated-axis 7 3 2 "$T/u-wrong.out" -v apply=1 && rc=0 || rc=$?
check "apply with a wrong recorded count stops (exit 3)" "$rc" 3
check "… and writes nothing" "$(state)" "$S0"

run 2026-12-undated-axis 6 3 2 "$T/u-a.out" -v apply=1 && rc=0 || rc=$?
check "apply part A exits 0" "$rc" 0
check "apply part A commits" "$(grep -c '^COMMITTED\.$' "$T/u-a.out")" 1
check "part A labels" "$(labels 't-nara-u1,t-nara-u2,t-nara-u3,t-chebi-u1,t-chebi-u2,t-oa-u1')" "t-chebi-u1=RECORDED t-chebi-u2=RECORDED t-nara-u1=RECORDED t-nara-u2=RECORDED t-nara-u3=RECORDED t-oa-u1=RECORDED"
check "parts B and C untouched without their switches" "$(labels 't-pub-u1,t-pub-u2,t-omim-u1,t-nara-n1,t-nara-n2')" "t-nara-n1=- t-nara-n2=- t-omim-u1=SETTLED t-pub-u1=SETTLED t-pub-u2=SETTLED"
check "out-of-scope and no-change claims untouched" "$(labels 't-nara-u4,t-nara-x1,t-nara-x2,t-nara-x3,t-alii-u1,t-rx-u1,t-oa-u2')" "t-alii-u1=SETTLED t-nara-u4=RECORDED t-nara-x1=SETTLED t-nara-x2=SETTLED t-nara-x3=SETTLED t-oa-u2=SETTLED t-rx-u1=SETTLED"
check "claims carrying the batch" "$(q "SELECT count(*) FROM \"Claim\" WHERE metadata->'corrections' @> '[{\"batch\": \"undated-axis-2026-12\"}]'")" 6
check "correction entry on a claim that had no metadata" "$(q "SELECT metadata->'corrections'->0->'before'->>'epistemicAxis' || '>' || (metadata->'corrections'->0->'after'->>'epistemicAxis') || ' ' || (metadata->'corrections'->0->>'basis') || ' ' || (metadata->'corrections'->0->>'field') FROM \"Claim\" WHERE id = 't-nara-u1'")" "SETTLED>RECORDED dated_siblings epistemicAxis"
check "other metadata keys kept" "$(q "SELECT metadata->>'naId' FROM \"Claim\" WHERE id = 't-nara-u2'")" 1
check "an earlier correction entry kept, the new one appended" "$(q "SELECT (metadata->'corrections'->0->>'batch') || ',' || (metadata->'corrections'->1->>'batch') FROM \"Claim\" WHERE id = 't-nara-u3'")" "other,undated-axis-2026-12"
check "updatedAt set on changed claims only" "$(q "SELECT count(*) FROM \"Claim\" WHERE \"updatedAt\" > TIMESTAMP '2026-01-01'")" 6
check "updatedAt is UTC" "$(q "SELECT bool_and(abs(extract(epoch FROM (\"updatedAt\" - (now() AT TIME ZONE 'UTC')))) < 120) FROM \"Claim\" WHERE \"updatedAt\" > TIMESTAMP '2026-01-01'")" t

S1=$(state)
run 2026-12-undated-axis 6 3 2 "$T/u-again.out" -v apply=1 && rc=0 || rc=$?
check "running part A again exits 0 and says nothing to do" "$rc:$(grep -c '^Nothing to do' "$T/u-again.out")" "0:1"
check "… and writes nothing" "$(state)" "$S1"

run 2026-12-undated-axis 0 3 2 "$T/u-bc.out" -v apply=1 -v template_only=1 -v unlabelled=1 && rc=0 || rc=$?
check "apply parts B and C exits 0" "$rc" 0
check "parts B and C labels" "$(labels 't-pub-u1,t-pub-u2,t-omim-u1,t-nara-n1,t-nara-n2')" "t-nara-n1=RECORDED t-nara-n2=RECORDED t-omim-u1=RECORDED t-pub-u1=RECORDED t-pub-u2=RECORDED"
check "part C records that there was no label before" "$(q "SELECT jsonb_typeof(metadata->'corrections'->0->'before'->'epistemicAxis') FROM \"Claim\" WHERE id = 't-nara-n2'")" null
check "part B basis" "$(q "SELECT metadata->'corrections'->0->>'basis' FROM \"Claim\" WHERE id = 't-pub-u2'")" template_only
check "claims carrying the batch after all parts" "$(q "SELECT count(*) FROM \"Claim\" WHERE metadata->'corrections' @> '[{\"batch\": \"undated-axis-2026-12\"}]'")" 11

q "INSERT INTO \"Claim\" (id, text, \"ingestedBy\", \"epistemicAxis\") VALUES ('t-new-u1', 'undated claim of a pipeline the table does not name', 'unknown_pipeline_v1', 'SETTLED')"
S2=$(state)
run 2026-12-undated-axis 0 0 0 "$T/u-table.out" -v apply=1 && rc=0 || rc=$?
check "a pipeline missing from the decision table stops the write (exit 3)" "$rc:$(grep -c 'NOT IN THE TABLE' "$T/u-table.out")" "3:1"
check "… and writes nothing" "$(state)" "$S2"
q "DELETE FROM \"Claim\" WHERE id = 't-new-u1'"

echo "── axis-restamp ──"
S3=$(state)
run 2026-12-axis-restamp 3 1 0 "$T/r-dry.out" && rc=0 || rc=$?
check "dry run exits 0" "$rc" 0
check "dry run writes nothing" "$(state)" "$S3"
check "dry run counts A 3, B 1" "$(grep -c 'this run:  3  claims (A  3 , B  1 )' "$T/r-dry.out")" 1

run 2026-12-axis-restamp 4 1 0 "$T/r-wrong.out" -v apply=1 && rc=0 || rc=$?
check "apply with a wrong recorded count stops (exit 3)" "$rc" 3
check "… and writes nothing" "$(state)" "$S3"

run 2026-12-axis-restamp 3 1 0 "$T/r-a.out" -v apply=1 && rc=0 || rc=$?
check "apply part A exits 0 and commits" "$rc:$(grep -c '^COMMITTED\.$' "$T/r-a.out")" "0:1"
check "part A labels follow the latest row" "$(labels 't-rs-1,t-rs-2,t-rs-3')" "t-rs-1=SETTLED t-rs-2=REVERSED t-rs-3=CONTESTED"
check "left alone: right label, placeholder date, orders disagree, curated, part B" "$(labels 't-rs-4,t-rs-5,t-rs-6,t-rs-7,t-sc-1,t-sc-2,t-sc-3')" "t-rs-4=REVERSED t-rs-5=RECORDED t-rs-6=RECORDED t-rs-7=RECORDED t-sc-1=- t-sc-2=- t-sc-3=SETTLED"
check "correction entry names the row it follows" "$(q "SELECT (metadata->'corrections'->0->'evidence'->>'historyRowId') || ' ' || (metadata->'corrections'->0->'evidence'->>'occurredAt') || ' ' || (metadata->'corrections'->0->'before'->>'epistemicAxis') || '>' || (metadata->'corrections'->0->'after'->>'epistemicAxis') FROM \"Claim\" WHERE id = 't-rs-2'")" "t-h-rs-2c 2013-11-12 RECORDED>REVERSED"
check "other metadata keys kept" "$(q "SELECT metadata->>'k' FROM \"Claim\" WHERE id = 't-rs-2'")" 1

run 2026-12-axis-restamp 0 1 0 "$T/r-b.out" -v apply=1 -v scotus_unlabelled=1 && rc=0 || rc=$?
check "apply part B exits 0" "$rc" 0
check "part B label" "$(labels 't-sc-1,t-sc-2')" "t-sc-1=SETTLED t-sc-2=-"
check "claims carrying the batch" "$(q "SELECT count(*) FROM \"Claim\" WHERE metadata->'corrections' @> '[{\"batch\": \"axis-restamp-2026-12\"}]'")" 4
S4=$(state)
run 2026-12-axis-restamp 0 0 0 "$T/r-again.out" -v apply=1 -v scotus_unlabelled=1 && rc=0 || rc=$?
check "running it again exits 0 and says nothing to do" "$rc:$(grep -c '^Nothing to do' "$T/r-again.out")" "0:1"
check "… and writes nothing" "$(state)" "$S4"

echo "── both ──"
check "ClaimStatusHistory row count unchanged" "$(q 'SELECT count(*) FROM "ClaimStatusHistory"')" "$HIST"
check "ClaimStatusHistory rows unchanged" "$(q "SELECT md5(string_agg(h::text, ',' ORDER BY id)) FROM \"ClaimStatusHistory\" h")" "$HIST_SUM"
check "no claim text, date or pipeline changed" "$(q "SELECT count(*) FROM \"Claim\" WHERE text IS NULL OR \"ingestedBy\" IS NULL")" 0

echo "── openalex-title ──"
# A database of its own: its fixture has the columns this script reads (a generated searchVector, embeddings, book matches).
q 'CREATE DATABASE oatitle'
DB2="host=127.0.0.1 port=$PORT dbname=oatitle user=test"
q2() { psql "$DB2" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
# run2 <expected> <out> [psql args...]: returns psql's exit status
run2() {
  local n=$1 out=$2; shift 2
  sed -E "s/^\\\\set expected .*/\\\\set expected $n/" "$DIR/2026-12-openalex-title.sql" > "$T/2026-12-openalex-title.sql"
  set +e
  psql "$DB2" -X -q -v ON_ERROR_STOP=1 "$@" -P pager=off -f "$T/2026-12-openalex-title.sql" > "$out" 2>&1
  local rc=$?
  set -e
  return $rc
}
# Every row of every table, as one checksum.
state2() { q2 "SELECT md5(concat_ws('/', (SELECT string_agg(c::text, ',' ORDER BY id) FROM \"Claim\" c), (SELECT string_agg(h::text, ',' ORDER BY id) FROM \"ClaimStatusHistory\" h), (SELECT string_agg(e::text, ',' ORDER BY id) FROM \"ClaimEmbedding\" e), (SELECT string_agg(m::text, ',' ORDER BY id) FROM \"BookClaimMatch\" m)))"; }
others2() { q2 "SELECT md5(concat_ws('/', (SELECT string_agg(h::text, ',' ORDER BY id) FROM \"ClaimStatusHistory\" h), (SELECT string_agg(e::text, ',' ORDER BY id) FROM \"ClaimEmbedding\" e), (SELECT string_agg(m::text, ',' ORDER BY id) FROM \"BookClaimMatch\" m), (SELECT string_agg(c::text, ',' ORDER BY id) FROM \"Claim\" c WHERE id IN ('t-oa-4', 't-oj-2', 't-x-1', 't-x-2'))))"; }
psql "$DB2" -X -q -v ON_ERROR_STOP=1 -f "$DIR/test/fixture-openalex-title.sql"
O0=$(state2); OTH=$(others2)

run2 7 "$T/o-dry.out" && rc=0 || rc=$?
check "dry run exits 0" "$rc" 0
check "dry run writes nothing" "$(state2)" "$O0"
check "dry run counts 7 claims to change" "$(grep -c 'this run:  7  claims to change; recorded dry run:  7' "$T/o-dry.out")" 1
check "dry run prints no text that is to be replaced" "$(grep -c 'ZZABSTRACT\|b\.example' "$T/o-dry.out")" 0
check "dry run counts the texts with an email address (1 text, 2 addresses, no title)" "$(grep -A3 'email addresses in the texts to change' "$T/o-dry.out" | tail -1 | tr -d ' ')" "1|2|0"
check "dry run lists the history row whose reason quotes the text, and no other" "$(grep -c 't-h-oa-1b' "$T/o-dry.out"):$(grep -c 't-h-oa-1a\|t-h-oa-2a' "$T/o-dry.out")" "1:0"
check "dry run lists the book match whose reason quotes the text, and no other" "$(grep -c 't-m-1' "$T/o-dry.out"):$(grep -c 't-m-2' "$T/o-dry.out")" "1:0"
check "dry run sample shows the seven claims with their titles" "$(grep -c '^ *[1-6] | t-o[aj]-[0-9] ' "$T/o-dry.out")" 7

run2 8 "$T/o-wrong.out" -v apply=1 && rc=0 || rc=$?
check "apply with a wrong recorded count stops (exit 3)" "$rc" 3
check "… and writes nothing" "$(state2)" "$O0"

q2 "INSERT INTO \"Claim\" (id, text, \"ingestedBy\", metadata) VALUES ('t-oa-bad1', 'a claim of the importer without a title', 'openalex_v1', '{\"venue\": \"x\"}')"
S=$(state2)
run2 7 "$T/o-notitle.out" -v apply=1 && rc=0 || rc=$?
check "a claim of the importers without a title stops the write (exit 3)" "$rc:$(grep -c '^STOP: a claim stands in the way' "$T/o-notitle.out")" "3:1"
check "… and writes nothing" "$(state2)" "$S"
q2 "UPDATE \"Claim\" SET metadata = '{\"title\": \"   \"}' WHERE id = 't-oa-bad1'"
run2 7 "$T/o-blank.out" -v apply=1 && rc=0 || rc=$?
check "a title of white space only stops the write (exit 3)" "$rc" 3
q2 "UPDATE \"Claim\" SET metadata = '{\"title\": \"A title\", \"corrections\": {\"batch\": \"x\"}}' WHERE id = 't-oa-bad1'"
S=$(state2)
run2 8 "$T/o-notlist.out" -v apply=1 && rc=0 || rc=$?
check "a corrections value that is not a list stops the write (exit 3)" "$rc:$(grep -c '^STOP: a claim stands in the way' "$T/o-notlist.out")" "3:1"
check "… and writes nothing" "$(state2)" "$S"
q2 "DELETE FROM \"Claim\" WHERE id = 't-oa-bad1'"
check "fixture restored" "$(state2)" "$O0"

# A change that the script does not make must undo the whole write: a trigger that alters another column, then one that adds a history row.
q2 "CREATE FUNCTION t_meddle() RETURNS trigger LANGUAGE plpgsql AS \$f\$ BEGIN NEW.\"openAlexId\" := 'meddled'; RETURN NEW; END \$f\$; CREATE TRIGGER t_meddle BEFORE UPDATE ON \"Claim\" FOR EACH ROW EXECUTE FUNCTION t_meddle()"
run2 7 "$T/o-meddle.out" -v apply=1 && rc=0 || rc=$?
check "another column changed during the write: rolled back (exit 3)" "$rc:$(grep -c '^ROLLED BACK' "$T/o-meddle.out")" "3:1"
q2 'DROP TRIGGER t_meddle ON "Claim"; DROP FUNCTION t_meddle()'
check "… and nothing written" "$(state2)" "$O0"
q2 "CREATE FUNCTION t_hist() RETURNS trigger LANGUAGE plpgsql AS \$f\$ BEGIN INSERT INTO \"ClaimStatusHistory\" (id, \"claimId\", \"toAxis\", \"occurredAt\") VALUES ('t-h-x-' || NEW.id, NEW.id, 'RECORDED', '2026-12-25'); RETURN NEW; END \$f\$; CREATE TRIGGER t_hist AFTER UPDATE ON \"Claim\" FOR EACH ROW EXECUTE FUNCTION t_hist()"
run2 7 "$T/o-hist.out" -v apply=1 && rc=0 || rc=$?
check "a history row added during the write: rolled back (exit 3)" "$rc:$(grep -c '^ROLLED BACK' "$T/o-hist.out")" "3:1"
q2 'DROP TRIGGER t_hist ON "Claim"; DROP FUNCTION t_hist()'
check "… and nothing written" "$(state2)" "$O0"

run2 7 "$T/o-apply.out" -v apply=1 && rc=0 || rc=$?
check "apply exits 0 and commits" "$rc:$(grep -c '^COMMITTED\.$' "$T/o-apply.out")" "0:1"
check "the output of the write prints no text that was replaced" "$(grep -c 'ZZABSTRACT\|b\.example' "$T/o-apply.out")" 0
check "the text is the stored title on every claim of the two importers" "$(q2 "SELECT count(*) FILTER (WHERE text = metadata->>'title') || '/' || count(*) FROM \"Claim\" WHERE \"ingestedBy\" IN ('openalex_v1', 'openalex_journals_v1')")" "9/9"
check "the title is taken character for character, markup included" "$(q2 "SELECT text FROM \"Claim\" WHERE id = 't-oa-2'")" 'Title <i>two</i> &amp; its markup'
check "deleted and deprecated claims are changed too" "$(q2 "SELECT string_agg(text, '|' ORDER BY id) FROM \"Claim\" WHERE id IN ('t-oa-5', 't-oa-6')")" "Title five|Title six"
check "no replaced text is left in the Claim table: not in text, not in metadata, not in the search vector" "$(q2 "SELECT count(*) FROM \"Claim\" c WHERE \"ingestedBy\" LIKE 'openalex%' AND (c::text ILIKE '%zzabstract%' OR c::text LIKE '%.example%' OR \"searchVector\" @@ to_tsquery('simple', 'zzabstract'))")" 0
check "the search vector follows the new text" "$(q2 "SELECT bool_and(\"searchVector\" = to_tsvector('english', text)) FROM \"Claim\"")" t
check "claims carrying the batch" "$(q2 "SELECT count(*) FROM \"Claim\" WHERE metadata->'corrections' @> '[{\"batch\": \"openalex-title-2026-12\"}]'")" 7
check "the entry: no text kept, the length and the form of the former text" "$(q2 "SELECT jsonb_typeof(e->'before'->'text') || ' ' || (e->'before'->>'kept') || ' ' || (e->'before'->>'characters') || ' ' || (e->'before'->>'form') || ' ' || (e->'after'->>'textFrom') || ' ' || (e->>'field') FROM (SELECT metadata->'corrections'->0 AS e FROM \"Claim\" WHERE id = 't-oa-1') x")" "null false 122 other_text metadata.title text"
check "the entry on a text that was the opening of the title" "$(q2 "SELECT (metadata->'corrections'->0->'before'->>'form') || ' ' || (metadata->'corrections'->0->'before'->>'characters') FROM \"Claim\" WHERE id = 't-oa-3'")" "title_opening 22"
check "an earlier correction entry kept, the new one appended, 500 characters recorded" "$(q2 "SELECT (metadata->'corrections'->0->>'batch') || ',' || (metadata->'corrections'->1->>'batch') || ',' || (metadata->'corrections'->1->'before'->>'characters') || ',' || jsonb_array_length(metadata->'corrections') FROM \"Claim\" WHERE id = 't-oa-2'")" "axis-restamp-2026-12,openalex-title-2026-12,500,2"
check "other metadata keys kept" "$(q2 "SELECT (metadata->>'doi') || ' ' || (metadata->>'venue') || ' ' || (metadata->>'cited_by_count') FROM \"Claim\" WHERE id = 't-oa-1'") $(q2 "SELECT metadata->'statMethods'->>0 FROM \"Claim\" WHERE id = 't-oa-2'")" "https://doi.org/10.1/one Journal A 3 anova"
check "label, status, identifiers and dates of the changed claims as before" "$(q2 "SELECT string_agg(concat_ws(' ', id, \"epistemicAxis\", \"verificationStatus\", deleted, \"externalId\", \"openAlexId\", \"createdAt\"::date), '; ' ORDER BY id) FROM \"Claim\" WHERE id IN ('t-oa-2', 't-oa-5', 't-oj-1')")" "t-oa-2 SETTLED f openalex:W2 W2 2026-05-20; t-oa-5 RECORDED t openalex:W5 2026-05-20; t-oj-1 RECORDED f openalex_journals:W8 2026-05-20"
check "updatedAt set on the changed claims only, in UTC" "$(q2 "SELECT count(*) || ' ' || bool_and(abs(extract(epoch FROM (\"updatedAt\" - (now() AT TIME ZONE 'UTC')))) < 120)::text FROM \"Claim\" WHERE \"updatedAt\" > TIMESTAMP '2026-07-01'")" "7 true"
check "history rows, embeddings, book matches, and the claims not to change: untouched" "$(others2)" "$OTH"
check "the reason that quotes the former text is left as it is (reported, not changed)" "$(q2 "SELECT count(*) FROM \"ClaimStatusHistory\" WHERE reason LIKE '%the first sentences of an abstract that the record gave%'")" 1

O1=$(state2)
run2 7 "$T/o-again.out" -v apply=1 && rc=0 || rc=$?
check "running it again exits 0 and says nothing to do" "$rc:$(grep -c '^Nothing to do' "$T/o-again.out")" "0:1"
check "… and writes nothing" "$(state2)" "$O1"
run2 7 "$T/o-after.out" && rc=0 || rc=$?
check "a dry run after the write exits 0 and finds no claim to change" "$rc:$(grep -c 'this run:  0  claims to change' "$T/o-after.out")" "0:1"

if [ "$fails" -eq 0 ]; then echo "all checks passed"; else echo "$fails check(s) FAILED"; [ -n "${ER_TEST_KEEP:-}" ] && { mkdir -p "$ER_TEST_KEEP"; cp "$T"/*.out "$ER_TEST_KEEP"/ 2>/dev/null || true; }; exit 1; fi
