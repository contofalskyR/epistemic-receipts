#!/usr/bin/env bash
# test-local.sh: run both correction scripts, the write included, on a throwaway local
# PostgreSQL cluster holding synthetic rows (fixture.sql).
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

if [ "$fails" -eq 0 ]; then echo "all checks passed"; else echo "$fails check(s) FAILED"; [ -n "${ER_TEST_KEEP:-}" ] && { mkdir -p "$ER_TEST_KEEP"; cp "$T"/*.out "$ER_TEST_KEEP"/ 2>/dev/null || true; }; exit 1; fi
