#!/usr/bin/env bash
# run-sql.sh — run the paper's read-only census queries (docs/paper/sql/*.sql)
# against app_ro and write each result to docs/paper/sql/out/<name>.out.
#
#   scripts/paper/run-sql.sh                 # every query
#   scripts/paper/run-sql.sh 03_status_history  # one query (name without .sql)
#
# Reads DATABASE_URL_RO from .env.local (never printed). Every session is
# forced read-only (default_transaction_read_only=on), so even a mistaken
# write in a .sql file fails. The pipeline → domain map is
# docs/paper/domain-map.csv, passed to psql as :domain_map (a VALUES list).
# The pipelines the release excludes are passed as parenthesised lists: :excluded_licence
# (decision = exclude in docs/paper/upstream-licences.csv), :excluded_verification
# (docs/paper/release-exclusions.csv: entries that failed a check against their own
# sources) and :excluded, the two together. The history rows that the enrichment check
# looked at (docs/paper/enrichment-check/results.csv) are passed as VALUES lists of row
# ids: :checked_rows, and :unverified_rows for the rows it did not support, which the
# release sets aside before it counts changes.
set -euo pipefail
cd "$(dirname "$0")/../.."

set -a
# shellcheck disable=SC1091
source .env.local
set +a
: "${DATABASE_URL_RO:?DATABASE_URL_RO missing from .env.local}"

export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=1800000"
DB="${DATABASE_URL_RO%%\?*}?sslmode=require"
SQL_DIR=docs/paper/sql
OUT_DIR=$SQL_DIR/out
mkdir -p "$OUT_DIR"

# (VALUES ('openalex_v1','scholarly_literature'), …) from the CSV, header skipped.
DOMAIN_MAP="(VALUES $(awk -F, 'NR>1 { gsub(/\047/, "\047\047"); printf "%s(\047%s\047,\047%s\047)", (n++ ? "," : ""), $1, $2 }' docs/paper/domain-map.csv))"

# ('who_gho_v1','fred_v1',…). The files have quoted fields, hence a CSV reader. One line per list:
# licence, verification, both; then the checked rows and the unverified rows as ('id'),('id'),….
LISTS=$(python3 -I -c '
import csv, re, sys
rows = lambda f: list(csv.DictReader(open(f, encoding="utf-8")))
tag = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_:.-]{0,119}$")
def lit(v):
    if not tag.match(v): sys.exit("not an identifier: " + repr(v))
    return "\x27" + v + "\x27"
licence = [r["pipeline"] for r in rows(sys.argv[1]) if r["decision"] == "exclude"]
withdrawn = [r["pipeline"] for r in rows(sys.argv[2])]
if any(r["ground"] != "verification" for r in rows(sys.argv[2])): sys.exit(sys.argv[2] + ": a ground other than verification")
if set(licence) & set(withdrawn): sys.exit("an importer is excluded on both grounds")
checks = rows(sys.argv[3])
if len({r["historyId"] for r in checks}) != len(checks): sys.exit(sys.argv[3] + ": a history row has two verdicts")
plist = lambda tags: "(" + (",".join(lit(t) for t in tags) or "\x27\x27") + ")"
vlist = lambda ids: ",".join("(" + lit(i) + ")" for i in ids) or "(\x27\x27)"
print(plist(licence)); print(plist(withdrawn)); print(plist(licence + withdrawn))
print(vlist([r["historyId"] for r in checks]))
print(vlist([r["historyId"] for r in checks if r["outcome"] != "supported"]))
' docs/paper/upstream-licences.csv docs/paper/release-exclusions.csv docs/paper/enrichment-check/results.csv)
EXCLUDED_LICENCE=$(sed -n 1p <<< "$LISTS")
EXCLUDED_VERIFICATION=$(sed -n 2p <<< "$LISTS")
EXCLUDED=$(sed -n 3p <<< "$LISTS")
CHECKED_ROWS=$(sed -n 4p <<< "$LISTS")
UNVERIFIED_ROWS=$(sed -n 5p <<< "$LISTS")
[ -n "$EXCLUDED" ] && [ -n "$CHECKED_ROWS" ] && [ -n "$UNVERIFIED_ROWS" ] || { echo "could not build the exclusion and check lists" >&2; exit 1; }

GIT_SHA=$(git rev-parse --short HEAD)
names=("$@")
if [ ${#names[@]} -eq 0 ]; then
  names=()
  for f in "$SQL_DIR"/[0-9]*.sql; do names+=("$(basename "$f" .sql)"); done
fi

for name in "${names[@]}"; do
  f="$SQL_DIR/$name.sql"
  out="$OUT_DIR/$name.out"
  echo "→ $name"
  {
    echo "-- query: $f"
    echo "-- run:   $(date -u +%Y-%m-%dT%H:%M:%SZ) · git $GIT_SHA · role app_ro (read-only session)"
    echo
    psql "$DB" -X -q -v ON_ERROR_STOP=1 -v domain_map="$DOMAIN_MAP" -v excluded="$EXCLUDED" \
      -v excluded_licence="$EXCLUDED_LICENCE" -v excluded_verification="$EXCLUDED_VERIFICATION" \
      -v checked_rows="$CHECKED_ROWS" -v unverified_rows="$UNVERIFIED_ROWS" -P pager=off -P footer=off -f "$f"
  } > "$out" 2>&1 || { echo "   FAILED — see $out"; exit 1; }
done
