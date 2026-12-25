#!/usr/bin/env bash
# make-all.sh — draw the four figures of the Data Descriptor from one export folder.
#
#   scripts/paper/figures/make-all.sh ~/er-export/<release> [python]
#
# Needs Python with duckdb and matplotlib, and Graphviz (`dot`) for Figure 1. Figure 2 shows the claims named in
# docs/paper/figures/fig2-examples.json; that file is written by figure2-candidates.ts (the second draw), whose
# search asks the claims' source pages for their text and is therefore not part of this script (its header says
# what it requests; "verify" makes no request and writes the file again from the readings and the owner's pick).
#
# Each script reads only the files of the export folder and writes docs/paper/figures/figN-*.svg, .png and .csv.
# The last step copies the figure files into the submission folder (docs/paper/submission/figures;
# scripts/paper/submission-package.ts). The rendered manuscript holds the pictures as they were when it was
# rendered: after a figure is drawn again, render again (scripts/paper/build-manuscript.sh).
set -euo pipefail
cd "$(dirname "$0")/../../.."
dir="${1:?usage: make-all.sh <export dir> [python]}"
py="${2:-python3}"
# No bytecode cache beside the scripts: a cache file holds the path of the machine it was written on.
export PYTHONDONTWRITEBYTECODE=1
for script in fig1_structure fig2_examples fig3_axis fig4_coverage; do
  "$py" -I "scripts/paper/figures/$script.py" "$dir"
done
npx tsx scripts/paper/submission-package.ts 2> >(grep -v 'DEP0205\|trace-dep' >&2)
