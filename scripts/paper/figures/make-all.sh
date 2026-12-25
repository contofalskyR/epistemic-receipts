#!/usr/bin/env bash
# make-all.sh — draw the four figures of the Data Descriptor from one export folder.
#
#   scripts/paper/figures/make-all.sh ~/er-export/<release> [python]
#
# Needs Python with duckdb and matplotlib, and Graphviz (`dot`) for Figure 1. Figure 2 shows the claims named in
# docs/paper/figures/fig2-examples.json; that file is written by choose-examples.ts, which asks the claims'
# source pages whether they answer and is therefore not part of this script (run it by hand, once, on the
# release; its header says what it requests).
#
# Each script reads only the files of the export folder and writes docs/paper/figures/figN-*.svg, .png and .csv.
set -euo pipefail
cd "$(dirname "$0")/../../.."
dir="${1:?usage: make-all.sh <export dir> [python]}"
py="${2:-python3}"
# No bytecode cache beside the scripts: a cache file holds the path of the machine it was written on.
export PYTHONDONTWRITEBYTECODE=1
for script in fig1_structure fig2_examples fig3_axis fig4_coverage; do
  "$py" -I "scripts/paper/figures/$script.py" "$dir"
done
