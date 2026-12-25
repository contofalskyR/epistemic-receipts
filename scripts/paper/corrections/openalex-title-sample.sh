#!/usr/bin/env bash
# openalex-title-sample.sh: the 50 sampled claims of the dry run of "openalex-title-2026-12",
# each with its present text and the title that replaces it, as one PDF for the owner.
#
#   scripts/paper/corrections/openalex-title-sample.sh <folder outside the repository>
#
# The correction script prints no present text, so that none reaches a committed file. This
# is the one place where the sample is shown with its texts. It reads the 50 ids from the
# committed dry run (out/2026-12-openalex-title.dryrun.out, section 5), reads id, text and
# title of those claims as app_ro in a read-only session (DATABASE_URL_RO from .env.local,
# never printed), and writes openalex-title-sample.pdf into the folder given. The folder must
# lie outside the repository: the script refuses one inside it. The texts pass through one
# temporary file in that folder, removed when the script ends.
# After the write the texts are gone: run then, the PDF would show the title twice.
# Needs psql, python3, pandoc and tectonic on the PATH.
set -euo pipefail
cd "$(dirname "$0")/../../.."
ROOT=$(pwd -P)
dest="${1:?usage: openalex-title-sample.sh <folder outside the repository>}"
mkdir -p "$dest"
DEST=$(cd "$dest" && pwd -P)
case "$DEST/" in "$ROOT"/*) echo "the folder lies inside the repository: the sample holds the present texts and is not committed" >&2; exit 2 ;; esac
DRY=scripts/paper/corrections/out/2026-12-openalex-title.dryrun.out
[ -f "$DRY" ] || { echo "no dry run: $DRY" >&2; exit 2; }
for tool in psql python3 pandoc tectonic; do command -v "$tool" >/dev/null || { echo "needs $tool on the PATH" >&2; exit 2; }; done

# group|id of the sample rows, in the order of the dry run
rows=$(sed -n '/^== 5\. sample/,$p' "$DRY" | sed -nE 's/^ +([1-6]) \| ([A-Za-z0-9-]+) +\| openalex.*$/\1|\2/p')
n=$(printf '%s\n' "$rows" | grep -c . || true)
[ "$n" -ge 1 ] || { echo "no sample rows found in $DRY" >&2; exit 2; }
ids=$(printf '%s\n' "$rows" | cut -d'|' -f2 | paste -sd, -)

set -a
# shellcheck disable=SC1091
source .env.local
set +a
: "${DATABASE_URL_RO:?DATABASE_URL_RO missing from .env.local}"
export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=120000"
DB="${DATABASE_URL_RO%%\?*}?sslmode=require"

umask 077
TMP=$(mktemp -d "$DEST/.sample.XXXXXX")
trap 'rm -rf "$TMP"' EXIT
if ! psql "$DB" -X -q -At -v ON_ERROR_STOP=1 -v ids="$ids" > "$TMP/rows.jsonl" 2> "$TMP/err" <<'SQL'
SELECT json_build_object('id', c.id, 'importer', c."ingestedBy", 'text', c.text, 'title', c.metadata->>'title')::text
FROM "Claim" c WHERE c.id = ANY(string_to_array(:'ids', ','));
SQL
then
  sed -E 's#postgres(ql)?://[^[:space:]"]+#<redacted-url>#g; s/([0-9]{1,3}\.){3}[0-9]{1,3}/<host>/g' "$TMP/err" >&2
  exit 1
fi

ROWS="$rows" python3 -I - "$TMP/rows.jsonl" "$TMP/sample.html" "$(git rev-parse --short HEAD)" "$(date -u +%Y-%m-%dT%H:%MZ)" <<'PY'
import html, json, os, sys
rows_file, out, commit, when = sys.argv[1:5]
order = [line.split("|") for line in os.environ["ROWS"].splitlines() if line.strip()]
got = {}
for line in open(rows_file, encoding="utf-8"):
    if line.strip():
        r = json.loads(line)
        got[r["id"]] = r
missing = [i for _, i in order if i not in got]
if missing:
    sys.exit(f"{len(missing)} sampled claims were not found in the database")
GROUPS = {"1": "the text is the opening of the title", "2": "a title of more than 500 characters", "3": "a title with markup",
          "4": "a text of fewer than 20 characters", "5": "openalex_journals_v1", "6": "openalex_v1"}
e = html.escape
same = sum(1 for _, i in order if got[i]["text"] == got[i]["title"])
p = ['<html><head><meta charset="utf-8"><title>Correction batch openalex-title-2026-12: the sample of 50 claims</title></head><body>',
     f"<p>The {len(order)} claims of the dry run's sample (section 5 of its output), in the same order, each with its text as the "
     f"database holds it now and the title that the write puts in its place. Read through the role app_ro on {e(when)}; "
     f"repository at {e(commit)}. Groups: " + "; ".join(f"{k} = {e(v)}" for k, v in GROUPS.items()) + ". "
     "A claim is in the first group that fits. Characters that the font of this document lacks are left blank.</p>",
     "<p><strong>This file holds the texts that the correction removes. It is not part of the repository; delete it after the write.</strong></p>"]
if same:
    p.append(f"<p><strong>On {same} of these claims the text already is the title: the write has been made, and this sample no longer shows what it replaced.</strong></p>")
for n, (grp, i) in enumerate(order, 1):
    r = got[i]
    p.append(f"<h2>{n}. {e(i)}</h2>")
    p.append(f"<p>{e(r['importer'])} · group {e(grp)} ({e(GROUPS[grp])})</p>")
    p.append(f"<p><strong>Text now ({len(r['text'])} characters)</strong></p><blockquote><p>{e(r['text'])}</p></blockquote>")
    p.append(f"<p><strong>Title, which becomes the text ({len(r['title'])} characters)</strong></p><blockquote><p>{e(r['title'])}</p></blockquote>")
p.append("</body></html>")
open(out, "w", encoding="utf-8").write("\n".join(p))
print(f"{len(order)} claims")
PY

(cd "$TMP" && pandoc sample.html -f html -t latex -s -V mainfont="Arial Unicode MS" -V geometry:margin=22mm -V papersize=letter -V fontsize=10pt \
    -o sample.tex && if ! tectonic sample.tex > tectonic.out 2>&1; then tail -20 tectonic.out >&2; exit 1; fi)
lacking=$(grep -c 'Missing character' "$TMP/tectonic.out" || true)
mv "$TMP/sample.pdf" "$DEST/openalex-title-sample.pdf"
echo "written: $DEST/openalex-title-sample.pdf ($n claims; characters the font lacks: $lacking)"
