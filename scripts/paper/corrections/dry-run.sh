#!/usr/bin/env bash
# dry-run.sh: run a correction script as a dry run and keep its output.
#
#   scripts/paper/corrections/dry-run.sh 2026-12-undated-axis [-v template_only=1] [-v unlabelled=1]
#   scripts/paper/corrections/dry-run.sh 2026-12-axis-restamp [-v scotus_unlabelled=1]
#   scripts/paper/corrections/dry-run.sh 2026-12-openalex-title
#
# Role app_ro (DATABASE_URL_RO from .env.local, never printed), read-only session, apply=0.
# Connection strings are masked in the output, and so is the server address in connection errors.
# It cannot write: app_ro has no write grants, the session refuses writes, and this
# wrapper refuses apply. The write is the owner's, by hand, with the app role (README.md).
# Output: scripts/paper/corrections/out/<name>[.<options>].dryrun.out
# After the owner's write, DRYRUN_LABEL=after keeps the run beside the earlier one
# (out/<name>[.<options>].after.out) instead of replacing the output he approved.
set -euo pipefail
cd "$(dirname "$0")/../../.."

name="${1:?usage: dry-run.sh <script name without .sql> [-v name=value ...]}"
shift
for a in "$@"; do
  case "$a" in *apply*) echo "apply is not available here: the write is the owner's, by hand" >&2; exit 2 ;; esac
done
f="scripts/paper/corrections/$name.sql"
[ -f "$f" ] || { echo "no such script: $f" >&2; exit 2; }

set -a
# shellcheck disable=SC1091
source .env.local
set +a
: "${DATABASE_URL_RO:?DATABASE_URL_RO missing from .env.local}"
export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=900000"
DB="${DATABASE_URL_RO%%\?*}?sslmode=require"

# out/<name>.dryrun.out, or out/<name>.<opt>+<opt>.dryrun.out when options are given
opts=$(printf '%s\n' "$@" | grep -v '^-v$' | sed 's/=1$//' | paste -sd+ - || true)
label="${DRYRUN_LABEL:-dryrun}"
case "$label" in *[!a-z0-9-]*|"") echo "DRYRUN_LABEL: lower-case letters, digits and - only" >&2; exit 2 ;; esac
out="scripts/paper/corrections/out/$name${opts:+.$opts}.$label.out"
mkdir -p "$(dirname "$out")"
modified=$(git diff --quiet HEAD -- "$f" 2>/dev/null && echo "" || echo " (script differs from the commit)")
git ls-files --error-unmatch -- "$f" >/dev/null 2>&1 || modified=" (script is not committed)"

set +e
{
  echo "-- script:  $f"
  echo "-- run:     $(date -u +%Y-%m-%dT%H:%M:%SZ) · git $(git rev-parse --short HEAD)$modified · role app_ro, read-only session · options: ${*:-none}"
  echo
  psql "$DB" -X -q -v ON_ERROR_STOP=1 -v apply=0 "$@" -P pager=off -P footer=off -f "$f"
  echo
  echo "-- psql exit status: $?"
} 2>&1 | sed -E 's#postgres(ql)?://[^[:space:]"]+#<redacted-url>#g; /(psql: error|connection to server|could not (connect|translate)|FATAL:)/ s/([0-9]{1,3}\.){3}[0-9]{1,3}/<host>/g' > "$out"
set -e
if grep -q '^-- psql exit status: 0$' "$out"; then
  echo "dry run written to $out"
else
  echo "FAILED: see $out" >&2
  exit 1
fi
