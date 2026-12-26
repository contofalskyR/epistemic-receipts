#!/usr/bin/env bash
# review-packet.sh — the packet the owner reviews (docs/paper/decisions.md §1f, §1g and §1h).
#
#   scripts/paper/review-packet.sh [--to <folder>]
#
# Writes into docs/paper/review/:
#   manuscript.docx          the manuscript for reading in Word: a comment at every [ROBERT WRITES] and [PENDING]
#                            marker says in one line what is needed, with the wording the source suggests, if any;
#                            the DRAFT comments of the source are not in it
#   supplement.pdf           the Supplementary Information, as scripts/paper/build-manuscript.sh rendered it
#   figure2-candidates.pdf   the candidates for Figure 2 with their quoted passages; every address is a link
#   references-to-check.pdf  the references the check could not confirm; every address is a link
#   annotation.xlsx          the items of the annotation sample in their nested order, one row each, with a
#                            drop-down list for the label and for "the source supports the claim", each source
#                            as a link, and the guidelines as a second sheet
#   decisions.pdf            the choices that are the owner's, from docs/paper/review/choices.md, which is written
#                            by hand; this script stops if it does not fit one page
#   manuscript-latex.zip     docs/paper/latex/ and the figures its text includes, for Overleaf
#   packet.json              the name, size and checksum of each of them
# With --to, the seven files the owner opens are copied into that folder as well.
#
# Run scripts/paper/build-manuscript.sh first: this script takes the supplement and the citation style from it,
# and stops if a rendered file is older than its sources.
#
# docs/paper/latex/manuscript.tex is not written by this script. "review-packet.ts latex docs/paper/latex
# --rewrite-prose" wrote it from manuscript.md, for the last time on 2026-12-25 and for the article class; the
# prose is the author's, in his Overleaf project (docs/paper/decisions.md §1h). This script calls the same command
# without the flag, which then writes numbers.tex and references.bib again and checks that every key the text
# uses is defined.
#
# Needs pandoc, tectonic and node. No database, no Zenodo. No network, unless Tectonic lacks a TeX file in its
# cache: then it fetches that file from its own bundle, as in build-manuscript.sh.
set -euo pipefail
cd "$(dirname "$0")/../.."

PAPER=docs/paper
OUT="$PAPER/review"
TO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --to) TO="${2:?--to needs a folder}"; shift 2 ;;
    *) echo "usage: scripts/paper/review-packet.sh [--to <folder>]" >&2; exit 1 ;;
  esac
done

for tool in pandoc tectonic node; do
  command -v "$tool" >/dev/null || { echo "review-packet: $tool is not on the PATH" >&2; exit 1; }
done
sha256() { shasum -a 256 "$1" | awk '{print $1}'; }
tsx() { npx tsx "$@" 2> >(grep -v 'DEP0205\|trace-dep' >&2); }

# 1. The rendered files are those of the present text, and the LaTeX folder exists.
tsx scripts/paper/render-prep.ts state > /dev/null || {
  echo "review-packet: a rendered file is older than its sources; run scripts/paper/build-manuscript.sh first" >&2; exit 1; }
[ -f "$PAPER/latex/manuscript.tex" ] || {
  echo "review-packet: $PAPER/latex/manuscript.tex is not there; write it once with: npx tsx scripts/paper/review-packet.ts latex $PAPER/latex" >&2; exit 1; }
[ -f "$OUT/choices.md" ] || { echo "review-packet: $OUT/choices.md is not there (the choices that are the owner's, written by hand)" >&2; exit 1; }

# 2. The citation style that build-manuscript.sh fetched: the same commit, the same checksum.
CSL_COMMIT="$(sed -n 's/^CSL_COMMIT=//p' scripts/paper/build-manuscript.sh)"
CSL_SHA256="$(sed -n 's/^CSL_SHA256=//p' scripts/paper/build-manuscript.sh)"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/er-paper"
CSL="$CACHE/nature-${CSL_COMMIT:0:8}.csl"
[ -f "$CSL" ] && [ "$(sha256 "$CSL")" = "$CSL_SHA256" ] || {
  echo "review-packet: the citation style is not in the cache; run scripts/paper/build-manuscript.sh first" >&2; exit 1; }

# 3. A work folder of a fixed path (the PDF engine derives the identifier of a PDF from what it reads).
WORK="$CACHE/review"
rm -rf "$WORK"
mkdir -p "$WORK/figures" "$OUT"
trap 'rm -rf "$WORK"' EXIT
cp "$PAPER"/figures/fig[0-9]-*.png "$WORK/figures/"
SOURCE_DATE_EPOCH="$(node -e 'console.log(Math.floor(Date.parse(require("./docs/paper/release-figures.json").snapshot) / 1000))')"
export SOURCE_DATE_EPOCH

# 4. manuscript.docx with the comments. The options are those of build-manuscript.sh (a test holds the two together).
tsx scripts/paper/render-prep.ts prepare "$PAPER/manuscript.md" "$WORK/manuscript.md" --comments
tsx scripts/paper/render-prep.ts references "$PAPER/references.bib" "$WORK/references.json"
COMMON=(--from markdown+autolink_bare_uris --shift-heading-level-by=-1
  --citeproc --bibliography "$WORK/references.json" --csl "$CSL" -M link-citations=true
  --lua-filter scripts/paper/render-filter.lua
  --resource-path "$WORK" --syntax-highlighting=none)
pandoc "$WORK/manuscript.md" "${COMMON[@]}" -o "$OUT/manuscript.docx"
tsx scripts/paper/review-packet.ts comments "$OUT/manuscript.docx" "$WORK/manuscript.md"

# 5. The supplement, as rendered.
cp "$PAPER/Supplement.pdf" "$OUT/supplement.pdf"

# 6. The pages that are text: Markdown, then LaTeX, then the PDF engine. Addresses are links, printed in blue.
page_pdf() { # <name in the work folder, without extension> <file to write> <margin> <size of the text>
  pandoc "$WORK/$1.md" --from markdown+autolink_bare_uris --standalone --lua-filter scripts/paper/render-filter.lua \
    -H scripts/paper/render-header.tex -V geometry:margin="$3" -V papersize=letter -V fontsize="$4" \
    -V colorlinks=true -V linkcolor=black -V citecolor=black -V urlcolor=blue -o "$WORK/$1.tex"
  if ! (cd "$WORK" && { tectonic -X compile --only-cached --keep-logs "$1.tex" > "$1.out" 2>&1 || tectonic -X compile --keep-logs "$1.tex" > "$1.out" 2>&1; }); then
    cat "$WORK/$1.out" >&2; exit 1
  fi
  cp "$WORK/$1.pdf" "$2"
}
pages_of() { sed -n 's/^Output written on .* (\([0-9]*\) pages\{0,1\}, .*/\1/p' "$WORK/$1.log" | tail -1; }
tsx scripts/paper/review-packet.ts figure2 "$WORK/figure2-candidates.md"
page_pdf figure2-candidates "$OUT/figure2-candidates.pdf" 22mm 10pt
tsx scripts/paper/review-packet.ts references "$WORK/references-to-check.md"
page_pdf references-to-check "$OUT/references-to-check.pdf" 25mm 11pt
cp "$OUT/choices.md" "$WORK/decisions.md"
page_pdf decisions "$OUT/decisions.pdf" 13mm 10pt
[ "$(pages_of decisions)" = "1" ] || {
  echo "review-packet: decisions.pdf has $(pages_of decisions) pages; it has to be one (shorten $OUT/choices.md)" >&2; exit 1; }

# 7. The workbook of the annotation.
tsx scripts/paper/review-packet.ts annotation "$OUT/annotation.xlsx"

# 8. The LaTeX folder: numbers.tex and references.bib again, the keys of the text checked, then the zip.
tsx scripts/paper/review-packet.ts latex "$PAPER/latex"
tsx scripts/paper/review-packet.ts zip "$PAPER/latex" "$OUT/manuscript-latex.zip"

# 9. No file of the packet may carry a path of this machine or the name of its user.
FILES=("$OUT/manuscript.docx" "$OUT/supplement.pdf" "$OUT/figure2-candidates.pdf" "$OUT/references-to-check.pdf"
  "$OUT/annotation.xlsx" "$OUT/decisions.pdf" "$OUT/manuscript-latex.zip")
tsx scripts/paper/render-prep.ts clean "${FILES[@]}"

# 10. What the packet is.
tsx scripts/paper/review-packet.ts record "$OUT/packet.json" "${FILES[@]}"
echo "figure2-candidates.pdf: $(pages_of figure2-candidates) pages · references-to-check.pdf: $(pages_of references-to-check) pages · decisions.pdf: $(pages_of decisions) page"
for f in "${FILES[@]}"; do
  printf '%s  %s bytes  sha256 %s\n' "$f" "$(wc -c < "$f" | tr -d ' ')" "$(sha256 "$f")"
done

# 11. The copy the owner opens.
if [ -n "$TO" ]; then
  mkdir -p "$TO"
  cp "${FILES[@]}" "$TO/"
  echo "copied the ${#FILES[@]} files to $TO"
fi
