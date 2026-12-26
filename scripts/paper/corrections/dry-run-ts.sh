#!/usr/bin/env bash
# dry-run-ts.sh: run one of the TypeScript correction scripts as a dry run and keep its output.
#
#   scripts/paper/corrections/dry-run-ts.sh 2026-12-retraction-dates [--sample 50 --sample-out <file>]
#   scripts/paper/corrections/dry-run-ts.sh 2026-12-retracted-papers
#   scripts/paper/corrections/dry-run-ts.sh 2026-12-retraction-dates.undo
#
# Role app_ro (DATABASE_URL_RO from .env.local, never printed), read-only session. The scripts
# write only with --apply, which this wrapper refuses; DATABASE_URL (role app) is taken out of the
# environment before the script starts, so it could not write even then. Connection strings
# are masked in the output, and so is the server address in connection errors; the home
# folder is written ~.
# The write is the owner's, by hand, with the app role (README.md).
# Output: scripts/paper/corrections/out/<name>.dryrun.out; DRYRUN_LABEL=after keeps a run made
# after the owner's write beside the one he approved (out/<name>.after.out).
set -euo pipefail
cd "$(dirname "$0")/../../.."

name="${1:?usage: dry-run-ts.sh <script name without .ts> [options]}"
shift
for a in "$@"; do
  case "$a" in *apply*) echo "apply is not available here: the write is the owner's, by hand" >&2; exit 2 ;; esac
done
f="scripts/paper/corrections/$name.ts"
[ -f "$f" ] || { echo "no such script: $f" >&2; exit 2; }

set -a
# shellcheck disable=SC1091
source .env.local
set +a
: "${DATABASE_URL_RO:?DATABASE_URL_RO missing from .env.local}"
unset DATABASE_URL DIRECT_URL CORRECTIONS_TEST_DATABASE_URL || true

label="${DRYRUN_LABEL:-dryrun}"
case "$label" in *[!a-z0-9-]*|"") echo "DRYRUN_LABEL: lower-case letters, digits and - only" >&2; exit 2 ;; esac
out="scripts/paper/corrections/out/$name.$label.out"
mkdir -p "$(dirname "$out")"
modified=""
for g in "$f" scripts/paper/corrections/retraction-batches-run.ts scripts/paper/corrections/retraction-batches-lib.ts lib/transition-contract.ts; do
  git ls-files --error-unmatch -- "$g" >/dev/null 2>&1 || { modified=" (a script is not committed)"; break; }
  git diff --quiet HEAD -- "$g" 2>/dev/null || { modified=" (a script differs from the commit)"; break; }
done

set +e
{
  echo "-- script:  $f"
  echo "-- run:     $(date -u +%Y-%m-%dT%H:%M:%SZ) · git $(git rev-parse --short HEAD)$modified · role app_ro, read-only session · options: ${*:-none}"
  echo
  NODE_NO_WARNINGS=1 npx tsx "$f" "$@"
  echo
  echo "-- exit status: $?"
} 2>&1 | sed -E -e 's#postgres(ql)?://[^[:space:]"]+#<redacted-url>#g; /(connection to server|could not (connect|translate)|FATAL:|ECONNREFUSED|ETIMEDOUT|ENOTFOUND)/ s/([0-9]{1,3}\.){3}[0-9]{1,3}/<host>/g' -e "s#$HOME#~#g" > "$out"
set -e
if grep -q '^-- exit status: 0$' "$out"; then
  echo "dry run written to $out"
else
  echo "FAILED: see $out" >&2
  exit 1
fi
