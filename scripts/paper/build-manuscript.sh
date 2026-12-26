#!/usr/bin/env bash
# build-manuscript.sh — render the manuscript and the supplement.
#
#   scripts/paper/build-manuscript.sh
#
# Writes docs/paper/manuscript.docx, docs/paper/manuscript.pdf (from manuscript.md) and docs/paper/Supplement.pdf
# (from supplement.md; the document that goes into the dataset's Zenodo record), and docs/paper/rendered.json,
# which records what each of them was made from. Its last step copies the two manuscript files into the
# submission folder (docs/paper/submission/; scripts/paper/submission-package.ts), so that no older copy stays there.
#
# What is rendered is the text of the two Markdown files and nothing else:
#   - the manuscript checker has to pass on both files first (scripts/paper/manuscript-check.ts);
#   - scripts/paper/render-lib.ts prepares the text (comments out, the author's markers in bold, the reference
#     list and the figures in their places, column widths for the tables) and changes no word of it;
#   - citations are numbered in the order of first citation and the list is printed in the Nature style, the
#     style of Scientific Data. The entries are those of docs/paper/references.bib, passed as CSL items so that
#     titles are printed as the entries have them (scripts/paper/references-lib.ts, cslItems);
#   - the figures are the PNG files of docs/paper/figures, at the width they were drawn at.
#
# Needs pandoc and tectonic on the PATH (brew install pandoc tectonic). Tectonic fetches the TeX files it needs
# from its own server the first time it runs. The citation style is fetched once, from the commit named below
# of the public repository of CSL styles, into a cache folder outside the repository, and checked against the
# checksum named below; neither request carries anything about the user or the project. No database, no Zenodo.
#
# The same sources give the same files, byte for byte: the dates inside the files are set to the time of the
# release's snapshot, and the PDF engine is run on a LaTeX file in a work folder whose path does not change
# from run to run (the engine derives the identifier it writes into a PDF from what it reads).
set -euo pipefail
cd "$(dirname "$0")/../.."

PAPER=docs/paper
CSL_COMMIT=e0aa3018cd24b7be9a0e2acf3f9d83a6a78d8f0f
CSL_URL="https://raw.githubusercontent.com/citation-style-language/styles/${CSL_COMMIT}/nature.csl"
CSL_SHA256=15b1272a3c360168e0b51ab9257534b08ced67190ed57be7a1c32cea8fc87be8
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/er-paper"
CSL="$CACHE/nature-${CSL_COMMIT:0:8}.csl"

for tool in pandoc tectonic node; do
  command -v "$tool" >/dev/null || { echo "build-manuscript: $tool is not on the PATH" >&2; exit 1; }
done
TOOLS="pandoc $(pandoc --version | head -1 | awk '{print $2}') · tectonic $(tectonic --version | awk '{print $2}') · nature.csl at ${CSL_COMMIT:0:8}"

sha256() { shasum -a 256 "$1" | awk '{print $1}'; }
tsx() { npx tsx "$@" 2> >(grep -v 'DEP0205\|trace-dep' >&2); }

# 1. The text has to pass its check before it is rendered.
for md in manuscript.md supplement.md; do
  tsx scripts/paper/manuscript-check.ts --manuscript "$PAPER/$md" > /dev/null || {
    echo "build-manuscript: $PAPER/$md does not pass scripts/paper/manuscript-check.ts; nothing was rendered" >&2; exit 1; }
done

# 2. The citation style, at a fixed commit and with a known checksum.
if [ ! -f "$CSL" ]; then
  mkdir -p "$CACHE"
  curl -sS --fail -A "csl-fetch/1.0" -o "$CSL.part" "$CSL_URL"
  mv "$CSL.part" "$CSL"
fi
[ "$(sha256 "$CSL")" = "$CSL_SHA256" ] || { echo "build-manuscript: $CSL is not the style file expected (checksum differs); remove it and run again" >&2; exit 1; }

# 3. The text, the reference list and the pictures as pandoc is given them, in a work folder of a fixed path.
WORK="$CACHE/build"
rm -rf "$WORK"
mkdir -p "$WORK/figures"
trap 'rm -rf "$WORK"' EXIT
cp "$PAPER"/figures/fig[0-9]-*.png "$WORK/figures/"
tsx scripts/paper/render-prep.ts prepare "$PAPER/manuscript.md" "$WORK/manuscript.md"
tsx scripts/paper/render-prep.ts prepare "$PAPER/supplement.md" "$WORK/supplement.md"
tsx scripts/paper/render-prep.ts references "$PAPER/references.bib" "$WORK/references.json"

SOURCE_DATE_EPOCH="$(node -e 'console.log(Math.floor(Date.parse(require("./docs/paper/release-figures.json").snapshot) / 1000))')"
export SOURCE_DATE_EPOCH

# The filter comes after --citeproc: it takes the settings of the run out of the document's metadata (pandoc
# writes metadata into the properties of a Word file), and for LaTeX it lets names in code break.
COMMON=(--from markdown+autolink_bare_uris --shift-heading-level-by=-1
  --citeproc --bibliography "$WORK/references.json" --csl "$CSL" -M link-citations=true
  --lua-filter scripts/paper/render-filter.lua
  --resource-path "$WORK" --syntax-highlighting=none)
# US Letter with margins of 25 mm and text of 11 pt: scripts/paper/render-lib.ts (PAGE) sizes table columns for this page.
LATEX=(--standalone -H scripts/paper/render-header.tex
  -V geometry:margin=25mm -V papersize=letter -V fontsize=11pt -V colorlinks=true -V linkcolor=black -V citecolor=black -V urlcolor=black)

# 4. Render. A warning of the TeX engine that text runs past the margin is printed; any other is not.
render_pdf() { # <name in the work folder, without extension> <file to write>
  pandoc "$WORK/$1.md" "${COMMON[@]}" "${LATEX[@]}" -o "$WORK/$1.tex"
  if ! (cd "$WORK" && tectonic "$1.tex" > "$1.out" 2>&1); then cat "$WORK/$1.out" >&2; exit 1; fi
  grep -h 'Overfull \\hbox' "$WORK/$1.out" | sort -u | sed "s|^|  $(basename "$2"): |" || true
  cp "$WORK/$1.pdf" "$2"
}
pandoc "$WORK/manuscript.md" "${COMMON[@]}" -o "$PAPER/manuscript.docx"
render_pdf manuscript "$PAPER/manuscript.pdf"
render_pdf supplement "$PAPER/Supplement.pdf"

# 5. No rendered file may carry a path of this machine or the name of its user: in its text, in its
#    properties, or inside a compressed part of it.
tsx scripts/paper/render-prep.ts clean "$PAPER/manuscript.docx" "$PAPER/manuscript.pdf" "$PAPER/Supplement.pdf"

# 6. What the files were made from.
tsx scripts/paper/render-prep.ts record "$CSL" "$TOOLS" "$PAPER/manuscript.docx" "$PAPER/manuscript.pdf" "$PAPER/Supplement.pdf"

echo "$TOOLS"
for f in manuscript.docx manuscript.pdf Supplement.pdf; do
  printf '%s  %s bytes  sha256 %s\n' "$PAPER/$f" "$(wc -c < "$PAPER/$f" | tr -d ' ')" "$(sha256 "$PAPER/$f")"
done

# 7. The copies of the manuscript files in the submission folder, and the list of them in its README.
tsx scripts/paper/submission-package.ts
