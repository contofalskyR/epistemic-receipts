#!/usr/bin/env bash
# retraction-batches-sample.sh: the dry runs of the two retraction batches of Build 7a through app_ro, and
# from each a PDF for the owner: what the batch would write, the claims it leaves as they are, and a
# sample of 50 claims with the value now and the value after.
#
#   scripts/paper/corrections/retraction-batches-sample.sh <folder outside the repository>
#
# It runs dry-run-ts.sh for 2026-12-retraction-dates and 2026-12-retracted-papers (role app_ro, read-only
# session; nothing is written to the database), which also renews the committed dry-run outputs under out/.
# Into the folder it writes retraction-dates-sample.pdf and retracted-papers-sample.pdf; the first also
# lists every claim labelled REVERSED that nobody calls retracted now. The plan of each batch (one line a
# claim, for release-rules-preview.ts) goes to ~/er-export/retraction-check/plan-<batch>.jsonl.
# Needs python3, pandoc and tectonic on the PATH.
set -euo pipefail
cd "$(dirname "$0")/../../.."
ROOT=$(pwd -P)
dest="${1:?usage: retraction-batches-sample.sh <folder outside the repository>}"
mkdir -p "$dest"
DEST=$(cd "$dest" && pwd -P)
case "$DEST/" in "$ROOT"/*) echo "the folder lies inside the repository: the PDFs are for the owner and are not committed" >&2; exit 2 ;; esac
for tool in python3 pandoc tectonic; do command -v "$tool" >/dev/null || { echo "needs $tool on the PATH" >&2; exit 2; }; done
PLANS="${ER_RETRACTION_CACHE:-$HOME/er-export/retraction-check}"
mkdir -p "$PLANS"
TMP=$(mktemp -d "$DEST/.sample.XXXXXX")
trap 'rm -rf "$TMP"' EXIT

for b in retraction-dates retracted-papers; do
  scripts/paper/corrections/dry-run-ts.sh "2026-12-$b" --sample 50 --sample-out "$TMP/$b.json" --plan-out "$PLANS/plan-$b.jsonl"
  python3 -I - "$TMP/$b.json" "$TMP/$b.html" "$(git rev-parse --short HEAD)" <<'PY'
import html, json, sys
src, out, commit = sys.argv[1:4]
d = json.load(open(src, encoding="utf-8"))
e = html.escape
link = lambda u: f'<a href="{e(u)}">{e(u)}</a>'
doi = lambda x: link("https://doi.org/" + x) if x else ""
dates = d["batch"].startswith("retraction-dates")
p = [f'<html><head><meta charset="utf-8"><title>Correction batch {e(d["batch"])}: dry run and sample</title></head><body>']
p.append(f'<p>Dry run through the role app_ro (a read-only session; nothing was written), {e(d["at"][:16].replace("T", " "))} UTC; repository at {e(commit)}. '
         f'The batch would write <strong>{d["toWrite"]:,}</strong> claims; {d["carrying"]:,} already carry it.</p>')
if dates:
    p.append("<p>For a claim already labelled REVERSED because of a retraction, the batch corrects the date of the retraction wherever it is stored: in a retraction record, "
             "the text, the claim's date and its REVERSED row; on a paper, the row. In group A the row's source becomes the notice. In group C the text of a retraction record "
             "says that the date is not known. It adds and deletes no row; the former values go into the claim's metadata.</p>")
else:
    p.append("<p>For a paper labelled RECORDED that the check puts in group A or B, the batch adds one row, RECORDED to REVERSED, with the date and the source the check found. "
             "The label of the claim follows the row. Groups C and D keep their label.</p>")
p.append("<h2>Claims the batch leaves as they are</h2><table><tr><th>Reason</th><th>Claims</th></tr>")
for why, n in d["leftAsTheyAre"]:
    p.append(f"<tr><td>{e(why)}</td><td>{n:,}</td></tr>")
p.append("</table>")
p.append(f'<h2>Sample of {len(d["sample"])} claims</h2><p>Chosen by a fixed rule: within each importer and group in the order of the SHA-256 of the claim id, one from each in turn. '
         "Titles are cut at 110 characters. Characters that the font of this document lacks are left blank.</p>")
for n, r in enumerate(d["sample"], 1):
    p.append(f'<p><strong>{n}. {e(r["claim"])}</strong> · {e(r["importer"])} · group {e(r["group"])}<br>')
    if r.get("title"): p.append(f'{e(r["title"])}<br>')
    p.append(f'Paper: {doi(r.get("doi", ""))}<br>')
    if dates:
        p.append(f'Date of the retraction now: <strong>{e(r.get("dateBefore", ""))}</strong>; after: <strong>{e(r.get("dateAfter", ""))}</strong>' + (f' (from {e(r["dateFrom"])})' if r.get("dateFrom") else "") + "<br>")
        if r.get("notice"): p.append(f'Notice, which becomes the source of the row: {doi(r["notice"])}<br>')
        p.append(f'Changes: {e(r.get("changes", ""))}' + (f'<br>The text would end: …{e(r["textEnd"])}' if r.get("textEnd") else "") + "</p>")
    else:
        p.append(f'Published: {e(r.get("published", ""))}; retracted: <strong>{e(r.get("retracted", ""))}</strong> (from {e(r.get("dateFrom", ""))})<br>')
        if r.get("notice"): p.append(f'Notice: {doi(r["notice"])}<br>')
        p.append(f'Source of the new row: {e(r.get("source", ""))}, {link(r.get("sourceUrl", ""))}</p>')
nobody = d.get("nobodyCallsRetracted") or []
if dates:
    p.append(f"<h2>Labelled REVERSED, and nobody calls it retracted now ({len(nobody):,} claims)</h2><p>Neither Crossref, nor Retraction Watch, nor OpenAlex calls these retracted today. "
             "The batch changes nothing on them; they are listed for a decision.</p>")
    for r in nobody:
        p.append(f'<p>{e(r["claim"])} · {e(r["importer"])} · {doi(r.get("doi", ""))}<br>{e(r.get("title", ""))}</p>')
p.append("</body></html>")
open(out, "w", encoding="utf-8").write("\n".join(p))
PY
  (cd "$TMP" && pandoc "$b.html" -f html -t latex -s -V mainfont="Arial Unicode MS" -V geometry:margin=22mm -V papersize=letter -V fontsize=10pt -V colorlinks=true \
      -o "$b.tex" && if ! tectonic "$b.tex" > "$b.tectonic.out" 2>&1; then tail -20 "$b.tectonic.out" >&2; exit 1; fi)
  lacking=$(grep -c 'Missing character' "$TMP/$b.tectonic.out" || true)
  mv "$TMP/$b.pdf" "$DEST/$b-sample.pdf"
  echo "written: $DEST/$b-sample.pdf (characters the font lacks: $lacking)"
done
