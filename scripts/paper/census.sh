#!/usr/bin/env bash
# census.sh — the census of the export day: every read-only query of docs/paper/sql/ (scripts/paper/run-sql.sh),
# then the four scripts that read the corrections page, the scripts folder and git. The outputs go to
# docs/paper/sql/out/, where scripts/paper/release-figures.ts reads them; it stops if one of them was produced on
# another UTC day than the export's snapshot, so the census is run on the day of the export.
#
#   git fetch origin                       # corrections-counts-main.out reads the page as origin/main holds it
#   scripts/paper/census.sh > ~/er-export/<release>.census.log 2>&1; echo "census exit: $?" >> ~/er-export/<release>.census.log
#
# Reads the database through app_ro in read-only sessions (run-sql.sh) and writes nothing to it. Each output of
# the four scripts is written beside its target and moved into place only when its command succeeded.
#
# The builds of 2026-12-24 and 2026-12-25 ran these commands from a file outside the repository; this is that
# file, committed on 2026-12-25.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=docs/paper/sql/out
date -u +"census started %Y-%m-%dT%H:%M:%SZ"
scripts/paper/run-sql.sh
into() { local target=$1; shift; "$@" > "$target.tmp" && mv "$target.tmp" "$target" && echo "→ $(basename "$target")"; }
into $OUT/corrections-counts.out npx tsx scripts/paper/corrections-counts.ts
into $OUT/corrections-counts-main.out npx tsx scripts/paper/corrections-counts.ts --ref origin/main
into $OUT/pipeline-scripts.tsv npx tsx scripts/paper/pipeline-scripts.ts --md docs/paper/sources.md
into $OUT/seed-commit-trailers.out scripts/paper/seed-commit-trailers.sh
into $OUT/verification-status.out npx tsx scripts/paper/verification-status.ts
date -u +"census finished %Y-%m-%dT%H:%M:%SZ"
