#!/usr/bin/env bash
# test-retraction-batches.sh: run the two retraction batches of Build 7a and their undo scripts, the
# writes included, on a throwaway local PostgreSQL cluster built from prisma/schema.prisma and
# holding synthetic rows (fixture-retraction-batches.sql, fixture-retraction-check.csv).
#
#   scripts/paper/corrections/test/test-retraction-batches.sh
#
# It never touches the production database: it reads no .env file, creates its own cluster in a
# temporary directory, listens on 127.0.0.1 only, and removes everything on exit. The scripts
# are pointed at it with CORRECTIONS_TEST_DATABASE_URL, which they accept only for this machine.
# Needs local PostgreSQL server binaries (postgres, initdb, pg_ctl); PG_BIN names their directory.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
DIR=scripts/paper/corrections
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  onpath=$(command -v postgres 2>/dev/null || true)
  for d in ${onpath:+"$(dirname "$onpath")"} /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql@18/bin /opt/homebrew/opt/postgresql@16/bin \
           /usr/local/opt/postgresql@17/bin /usr/lib/postgresql/17/bin; do
    if [ -x "$d/postgres" ] && [ -x "$d/initdb" ] && [ -x "$d/pg_ctl" ]; then PG_BIN=$d; break; fi
  done
fi
[ -n "$PG_BIN" ] || { echo "needs local PostgreSQL server binaries (postgres, initdb, pg_ctl): set PG_BIN to their directory" >&2; exit 2; }

T=$(mktemp -d "${TMPDIR:-/tmp}/er-retr.XXXXXX")
PORT="${ER_TEST_PORT:-54331}"
cleanup() { "$PG_BIN/pg_ctl" -D "$T/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$T"; }
trap cleanup EXIT

"$PG_BIN/initdb" -D "$T/data" -U test --auth=trust -E UTF8 >/dev/null
"$PG_BIN/pg_ctl" -D "$T/data" -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c timezone=GMT" -l "$T/log" -w start >/dev/null
DB="host=127.0.0.1 port=$PORT dbname=postgres user=test"
export CORRECTIONS_TEST_DATABASE_URL="postgresql://test@127.0.0.1:$PORT/postgres"
unset DATABASE_URL DATABASE_URL_RO DIRECT_URL || true
q() { psql "$DB" -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
fails=0
check() { if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: got '$2', expected '$3'"; fails=$((fails + 1)); fi; }

# The schema, from prisma/schema.prisma. Tables that need an extension this cluster lacks (pgvector) fail and are not needed.
DATABASE_URL="postgresql://x@127.0.0.1:1/x" DIRECT_URL="postgresql://x@127.0.0.1:1/x" npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > "$T/schema.sql" 2>"$T/schema.err"
psql "$DB" -X -q -f "$T/schema.sql" >"$T/schema.out" 2>&1 || true
check "schema: the three tables exist" "$(q "SELECT count(*) FROM information_schema.tables WHERE table_name IN ('Claim', 'ClaimStatusHistory', 'Source')")" 3
psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "$DIR/test/fixture-retraction-batches.sql"

CHECK="$DIR/test/fixture-retraction-check.csv"
claims() { q "SELECT md5(string_agg(id || '|' || text || '|' || coalesce(\"epistemicAxis\", '') || '|' || coalesce(\"claimEmergedAt\"::text, '') || '|' || coalesce(\"claimEmergedPrecision\", '') || '|' || coalesce(metadata::text, 'NULL'), ',' ORDER BY id)) FROM \"Claim\""; }
rows() { q "SELECT md5(string_agg(h::text, ',' ORDER BY id)) FROM \"ClaimStatusHistory\" h"; }
state() { echo "$(claims) $(rows)"; }
run() { # run <script> <out> [args...]: returns the script's exit status
  local name=$1 out=$2; shift 2
  set +e
  npx tsx "$DIR/$name.ts" --check "$CHECK" "$@" > "$out" 2>&1
  local rc=$?
  set -e
  return $rc
}
val() { q "$1"; }
S0=$(state); N0=$(q 'SELECT count(*) FROM "ClaimStatusHistory"'); SRC0=$(q 'SELECT count(*) FROM "Source"')

echo "── retraction-dates-2026-12 ──"
run 2026-12-retraction-dates "$T/d-dry.out" && rc=0 || rc=$?
check "dry run exits 0" "$rc" 0
check "dry run writes nothing" "$(state)" "$S0"
check "dry run is a read-only session" "$(grep -c 'read-only session: on' "$T/d-dry.out")" 1
check "dry run plans 8 claims" "$(grep -c 'this run: 8 to write + 0 carrying the batch = 8' "$T/d-dry.out")" 1
check "dry run prints no email address" "$(grep -c 'a@b.example' "$T/d-dry.out")" 0
run 2026-12-retraction-dates "$T/d-none.out" --apply && rc=0 || rc=$?
check "apply without a recorded count stops (exit 3)" "$rc" 3
run 2026-12-retraction-dates "$T/d-wrong.out" --apply --expected 9 && rc=0 || rc=$?
check "apply with a wrong recorded count stops (exit 3)" "$rc" 3
check "… and writes nothing" "$(state)" "$S0"

run 2026-12-retraction-dates "$T/d-apply.out" --apply --expected 8 && rc=0 || rc=$?
check "apply exits 0" "$rc" 0
check "apply reports COMPLETE" "$(grep -c '^COMPLETE\.$' "$T/d-apply.out")" 1
check "history rows: none added or deleted" "$(q 'SELECT count(*) FROM "ClaimStatusHistory"')" "$N0"
check "claims carrying the batch" "$(q "SELECT count(*) FROM \"Claim\" WHERE metadata->'corrections' @> '[{\"batch\": \"retraction-dates-2026-12\"}]'")" 8
check "A record: text" "$(val "SELECT right(text, 29) FROM \"Claim\" WHERE id = 't-rec-a'")" " was retracted on 2019-11-20."
check "A record: claimEmergedAt" "$(val "SELECT \"claimEmergedAt\"::date || ' ' || \"claimEmergedPrecision\" FROM \"Claim\" WHERE id = 't-rec-a'")" "2019-11-20 DAY"
check "A record: the row's date, and its source is the notice" "$(val "SELECT h.\"occurredAt\"::date || ' ' || h.\"datePrecision\" || ' ' || s.\"externalId\" || ' ' || s.url FROM \"ClaimStatusHistory\" h JOIN \"Source\" s ON s.id = h.\"sourceId\" WHERE h.id = 't-h-t-rec-a'")" "2019-11-20 DAY crossref_retraction_notice_10_1_n1 https://doi.org/10.1/n1"
check "A record: the row's other columns are as they were" "$(val "SELECT \"fromAxis\" || '|' || \"toAxis\" || '|' || community || '|' || reason || '|' || seq FROM \"ClaimStatusHistory\" WHERE id = 't-h-t-rec-a'")" "RECORDED|REVERSED|EXPERT_LITERATURE|Paper formally retracted by journal publisher.|2"
check "A record: the old values are in the correction record" "$(val "SELECT (e->'before'->>'text' LIKE '%retracted on 2015-03-01.') || ' ' || (e->'before'->'row'->>'occurredAt') || ' ' || (e->'before'->'row'->>'sourceId' IS NULL) FROM \"Claim\", jsonb_array_elements(metadata->'corrections') e WHERE id = 't-rec-a'")" "true 2015-03-01T00:00:00.000Z true"
check "A record, month precision: text, date" "$(val "SELECT right(text, 26) || '|' || \"claimEmergedAt\"::date || ' ' || \"claimEmergedPrecision\" FROM \"Claim\" WHERE id = 't-rec-month'")" " was retracted in 2018-07.|2018-07-01 MONTH"
check "A record, year precision, earlier correction kept" "$(val "SELECT right(text, 23) || '|' || jsonb_array_length(metadata->'corrections') || '|' || (metadata->'corrections'->0->>'batch') FROM \"Claim\" WHERE id = 't-rec-list'")" " was retracted in 2020.|2|other"
check "B record: row re-dated, no source" "$(val "SELECT \"occurredAt\"::date || ' ' || coalesce(\"sourceId\", 'none') FROM \"ClaimStatusHistory\" WHERE id = 't-h-t-rec-b'")" "2016-02-03 none"
check "C record: the text says the date is not known; date and row as they were" "$(val "SELECT right(c.text, 56) || '|' || c.\"claimEmergedAt\"::date || '|' || h.\"occurredAt\"::date FROM \"Claim\" c JOIN \"ClaimStatusHistory\" h ON h.id = 't-h-t-rec-c' WHERE c.id = 't-rec-c'")" " was retracted; the date of the retraction is not known.|2015-03-01|2015-03-01"
check "left as they are: D, early, no notice record, same date" "$(val "SELECT string_agg(right(text, 11) || (coalesce(metadata, '{}'::jsonb) ? 'corrections'), ' ' ORDER BY id) FROM \"Claim\" WHERE id IN ('t-rec-d', 't-rec-early', 't-rec-nonotice', 't-rec-same')")" "2015-03-01.false 2015-03-01.false 2015-03-01.false 2015-03-01.false"
check "A paper: row re-dated, source the notice, text untouched" "$(val "SELECT h.\"occurredAt\"::date || ' ' || s.\"externalId\" || ' ' || c.text FROM \"ClaimStatusHistory\" h JOIN \"Source\" s ON s.id = h.\"sourceId\" JOIN \"Claim\" c ON c.id = h.\"claimId\" WHERE h.id = 't-oa-rev-a-REVERSED-2011-01-01'")" "2021-05-07 crossref_retraction_notice_10_2_n2 Paper a"
check "B paper: row re-dated, source kept" "$(val "SELECT \"occurredAt\"::date || ' ' || \"sourceId\" FROM \"ClaimStatusHistory\" WHERE id = 't-oa-rev-b-REVERSED-2011-01-01'")" "2020-01-15 t-s-oa2"
check "papers left as they are: C, nobody, a row of another script" "$(val "SELECT string_agg(h.\"occurredAt\"::date::text, ' ' ORDER BY h.id) FROM \"ClaimStatusHistory\" h WHERE h.id IN ('t-oa-rev-c-REVERSED-2011-01-01', 't-oa-rev-none-REVERSED-2011-01-01', 't-oa-rev-own-REVERSED-2011-01-01')")" "2011-01-01 2011-01-01 2011-01-01"
check "notices made into sources" "$(q "SELECT count(*) FROM \"Source\" WHERE \"ingestedBy\" = 'crossref_retraction_notices_v1'")" 4
check "an existing source is not changed" "$(q "SELECT name FROM \"Source\" WHERE id = 't-s-oa1'")" 'Retraction: "Paper one" — J'
check "the list names the claim nobody calls retracted" "$(grep -c 'labelled REVERSED and nobody calls it retracted' "$T/d-apply.out")" 1
S1=$(state)
run 2026-12-retraction-dates "$T/d-again.out" --apply --expected 8 && rc=0 || rc=$?
check "apply again exits 0 and changes nothing" "$rc $(state)" "0 $S1"
check "apply again: 0 to write, 8 carrying" "$(grep -c 'this run: 0 to write + 8 carrying the batch = 8' "$T/d-again.out")" 1

echo "── retracted-papers-2026-12 ──"
run 2026-12-retracted-papers "$T/p-dry.out" && rc=0 || rc=$?
check "dry run exits 0, writes nothing" "$rc $(state)" "0 $S1"
check "dry run plans 4 rows" "$(grep -c 'this run: 4 to write + 0 carrying the batch = 4' "$T/p-dry.out")" 1
run 2026-12-retracted-papers "$T/p-wrong.out" --apply --expected 5 && rc=0 || rc=$?
check "apply with a wrong recorded count stops (exit 3), writes nothing" "$rc $(state)" "3 $S1"
run 2026-12-retracted-papers "$T/p-apply.out" --apply --expected 4 && rc=0 || rc=$?
check "apply exits 0" "$rc" 0
check "apply reports COMPLETE" "$(grep -c '^COMPLETE\.$' "$T/p-apply.out")" 1
check "history rows: 4 added" "$(q 'SELECT count(*) FROM "ClaimStatusHistory"')" "$((N0 + 4))"
check "A paper: the new row" "$(val "SELECT h.id || '|' || h.\"fromAxis\" || '|' || h.\"toAxis\" || '|' || h.community || '|' || h.\"occurredAt\"::date || '|' || h.\"datePrecision\" || '|' || h.seq || '|' || s.\"externalId\" FROM \"ClaimStatusHistory\" h JOIN \"Source\" s ON s.id = h.\"sourceId\" WHERE h.\"claimId\" = 't-oa-rec-a' AND h.\"toAxis\" = 'REVERSED'")" "t-oa-rec-a-REVERSED-2014-06-30|RECORDED|REVERSED|EXPERT_LITERATURE|2014-06-30|DAY|2|crossref_retraction_notice_10_2_n3"
check "labels" "$(val "SELECT string_agg(id || '=' || \"epistemicAxis\", ' ' ORDER BY id) FROM \"Claim\" WHERE id LIKE 't-oa-rec-%'")" "t-oa-rec-a=REVERSED t-oa-rec-b1=REVERSED t-oa-rec-b2=REVERSED t-oa-rec-c=RECORDED t-oa-rec-del=RECORDED t-oa-rec-early=RECORDED t-oa-rec-year=REVERSED"
check "B paper with a source of the retraction importer: that source" "$(val "SELECT \"sourceId\" FROM \"ClaimStatusHistory\" WHERE \"claimId\" = 't-oa-rec-b1' AND \"toAxis\" = 'REVERSED'")" "t-s-oa6"
check "B paper without one: the Retraction Watch record, at the paper's own address" "$(val "SELECT s.\"externalId\" || ' ' || s.url || ' ' || s.\"methodologyType\" FROM \"ClaimStatusHistory\" h JOIN \"Source\" s ON s.id = h.\"sourceId\" WHERE h.\"claimId\" = 't-oa-rec-b2' AND h.\"toAxis\" = 'REVERSED'")" "retraction_watch_record_222 https://doi.org/10.2/b2 derivative"
check "year precision: row dated the first day of the year, YEAR" "$(val "SELECT \"occurredAt\"::date || ' ' || \"datePrecision\" FROM \"ClaimStatusHistory\" WHERE \"claimId\" = 't-oa-rec-year' AND \"toAxis\" = 'REVERSED'")" "2015-01-01 YEAR"
check "the correction record names the row" "$(val "SELECT e->'after'->'row'->>'id' FROM \"Claim\", jsonb_array_elements(metadata->'corrections') e WHERE id = 't-oa-rec-b2'")" "t-oa-rec-b2-REVERSED-2017-03-03"
S2=$(state)
run 2026-12-retracted-papers "$T/p-again.out" --apply --expected 4 && rc=0 || rc=$?
check "apply again exits 0 and changes nothing" "$rc $(state)" "0 $S2"
run 2026-12-retraction-dates "$T/d-after.out" && rc=0 || rc=$?
check "the dates batch after the papers batch: nothing more to write" "$(grep -c 'this run: 0 to write + 8 carrying the batch = 8' "$T/d-after.out")" 1

echo "── undo ──"
run 2026-12-retracted-papers.undo "$T/pu-dry.out" && rc=0 || rc=$?
check "undo of the papers batch, dry run: exits 0, writes nothing" "$rc $(state)" "0 $S2"
run 2026-12-retracted-papers.undo "$T/pu.out" --apply --expected 4 && rc=0 || rc=$?
check "undo of the papers batch exits 0" "$rc" 0
check "… reports UNDONE" "$(grep -c '^UNDONE\.$' "$T/pu.out")" 1
check "… and the claims and rows are as before that batch" "$(state)" "$S1"
run 2026-12-retraction-dates.undo "$T/du.out" --apply --expected 8 && rc=0 || rc=$?
check "undo of the dates batch exits 0" "$rc" 0
check "… reports UNDONE" "$(grep -c '^UNDONE\.$' "$T/du.out")" 1
check "… and the claims and rows are as at the start" "$(state)" "$S0"
check "… a claim whose metadata was null has null again" "$(q "SELECT metadata IS NULL FROM \"Claim\" WHERE id = 't-rec-meta'")" t
check "sources the batches made stay (nothing points to them)" "$(q "SELECT count(*) - $SRC0 || ' ' || (SELECT count(*) FROM \"ClaimStatusHistory\" h JOIN \"Source\" s ON s.id = h.\"sourceId\" WHERE s.\"ingestedBy\" IN ('crossref_retraction_notices_v1', 'retraction_watch_records_v1')) FROM \"Source\"")" "7 0"
run 2026-12-retraction-dates.undo "$T/du2.out" --apply --expected 8 && rc=0 || rc=$?
check "undo again: nothing carries the batch, nothing changes" "$rc $(state)" "0 $S0"

echo
if [ "$fails" -eq 0 ]; then echo "all checks passed"; else echo "$fails check(s) FAILED"; for f in "$T"/*.out "$T"/schema.err; do echo "--- $f"; tail -25 "$f"; done; exit 1; fi
