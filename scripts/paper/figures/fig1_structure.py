"""Figure 1. The files of the release, how they join, and where the two layers are.

The script reads the manifest (rows of each file) and the Parquet files (the columns named in the figure must
exist; the counts of the layers are counted), writes a Graphviz description of the figure and runs `dot` on it.
The description is committed beside the figure, so the figure can be redrawn without the data.

A box is a file. An arrow runs from the file that holds a reference to the file it refers to; the line under
the name of the referring column says which key it holds. The arrow is broken where the column is empty on
some rows. Colour carries nothing in this figure.

    python -I scripts/paper/figures/fig1_structure.py <export dir>

Writes docs/paper/figures/fig1-structure.dot, .svg, .png and .csv. Needs Graphviz (`dot`) on the PATH.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import INK, INK2, MM, OUT, SINGLE, connect, export_dir, manifest, provenance, thousands, write_csv  # noqa: E402

HEAD = "#ececec"  # the band behind a file's name
LINE = "#8a8a8a"
SIZE, SMALL = 7.0, 6.5

#: file → what one row is (the wording of Table 3, shortened)
UNIT = {
    "pipelines": "an importer",
    "claims": "a claim",
    "status_history": "a status of a claim on a date",
    "edges": "a link from a claim to a source",
    "sources": "a source document",
    "claim_relations": "a link between two claims",
    "claim_relations_context": "a context link between two claims",
}
#: (file, column) → (file, key) it refers to
REFERENCES = [
    ("claims", "ingestedBy", "pipelines", "pipeline"),
    ("status_history", "claimId", "claims", "id"),
    ("status_history", "sourceId", "sources", "id"),
    ("edges", "claimId", "claims", "id"),
    ("edges", "sourceId", "sources", "id"),
    ("claim_relations", "fromClaimId", "claims", "id"),
    ("claim_relations", "toClaimId", "claims", "id"),
    ("claim_relations_context", "fromClaimId", "claims", "id"),
    ("claim_relations_context", "toClaimId", "claims", "id"),
]
#: other columns the figure names
NAMED = [("claims", "trajectoryT2"), ("claims", "trajectoryT1"), ("claims", "curatedTrajectory"),
         ("claims", "enrichedTrajectory"), ("status_history", "trajectoryChange"), ("status_history", "rowKind")]


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def run(text: str, *, bold: bool = False, colour: str = INK, size: float = SMALL) -> str:
    """A stretch of text in one weight, colour and size."""
    t = f"<B>{esc(text)}</B>" if bold else esc(text)
    return f'<FONT COLOR="{colour}" POINT-SIZE="{size}">{t}</FONT>'


def cell(*lines: str, align: str = "LEFT", span: int = 2, bg: str | None = None) -> str:
    """A cell of one or more lines; each line is text or a sequence of run()s."""
    body = "".join(f'{ln if ln.startswith("<") else run(ln)}<BR ALIGN="{align}"/>' for ln in lines)
    attrs = f'ALIGN="{align}" BALIGN="{align}" VALIGN="BOTTOM" COLSPAN="{span}"' + (f' BGCOLOR="{bg}"' if bg else "")
    return f"<TD {attrs}>{body}</TD>"


RULE = "<HR/>"


def table(rows: list[str]) -> str:
    inner = "".join(r if r == RULE else f"<TR>{r}</TR>" for r in rows)
    return f'<<TABLE BORDER="1" COLOR="{LINE}" CELLBORDER="0" CELLSPACING="0" CELLPADDING="2.2">{inner}</TABLE>>'


def head(name: str) -> str:
    return cell(run(name, bold=True, size=SIZE), bg=HEAD)


def grey(text: str) -> str:
    return run(text, colour=INK2)


def beside_bold(text: str) -> str:
    """Text for the cell beside a bold label. Graphviz sets the baseline of a line from the fonts on it, and the
    bold face sits about a point higher than the regular one; a bold space at the start gives both cells the
    same line."""
    return run(" ", bold=True) + run(text)


def main() -> None:
    folder = export_dir()
    if not shutil.which("dot"):
        sys.exit("Graphviz is not installed: `dot` is not on the PATH")
    con = connect(folder)
    rows = {t: v["rows"] for t, v in manifest(folder)["profile"]["tables"].items()}
    if set(rows) != set(UNIT):
        sys.exit(f"the manifest lists other files than the figure draws: {sorted(set(rows) ^ set(UNIT))}")
    columns = {t: {r[0] for r in con.execute(f'DESCRIBE "{t}"').fetchall()} for t in rows}
    for t, c in [(a, b) for a, b, _, _ in REFERENCES] + [(c, d) for _, _, c, d in REFERENCES] + NAMED:
        if c not in columns[t]:
            sys.exit(f"{t} has no column {c}; the figure names it")
    empty = {(t, c): con.execute(f'SELECT count(*) FROM "{t}" WHERE "{c}" IS NULL').fetchone()[0] for t, c, _, _ in REFERENCES}

    t2, t1 = con.execute('SELECT count(*) FILTER (WHERE "trajectoryT2"), count(*) FILTER (WHERE "trajectoryT1") FROM claims').fetchone()
    upstream, enriched, curated = con.execute(
        'SELECT count(*) FILTER (WHERE NOT "curatedTrajectory" AND NOT "enrichedTrajectory"), '
        'count(*) FILTER (WHERE "enrichedTrajectory"), count(*) FILTER (WHERE "curatedTrajectory") '
        'FROM claims WHERE "trajectoryT1"').fetchone()
    if upstream + enriched + curated != t1:
        sys.exit("the three origins do not sum to the T1 claims")
    first, counted = con.execute('SELECT count(*) FILTER (WHERE "rowKind" = \'first\'), count("trajectoryChange") FROM status_history').fetchone()
    kinds = {r[0] for r in con.execute('SELECT DISTINCT "trajectoryChange" FROM status_history WHERE "trajectoryChange" IS NOT NULL').fetchall()}
    if kinds != {"t1", "t2_only"}:
        sys.exit(f"trajectoryChange has other values than the figure names: {sorted(kinds)}")
    with_source = rows["status_history"] - empty[("status_history", "sourceId")]

    def ref(t: str, c: str) -> str:
        to = next(f"{a}.{b}" for x, y, a, b in REFERENCES if (x, y) == (t, c))
        return f"{c} → {to}"

    n = rows
    nodes = {
        "pipelines": table([
            head("pipelines"),
            cell(grey(f"{thousands(n['pipelines'])} rows, one per importer")),
            cell("key: pipeline"),
        ]),
        "relations": table([
            head("claim_relations"),
            cell(grey(f"{thousands(n['claim_relations'])} rows, one per link"), grey("between two claims")),
            head("claim_relations_context"),
            cell(grey(f"{thousands(n['claim_relations_context'])} rows, one per context link"), grey("between two claims")),
            RULE,
            cell("in both files:", "fromClaimId → claims.id", "toClaimId → claims.id"),
        ]),
        "claims": table([
            head("claims"),
            cell(grey(f"{thousands(n['claims'])} rows, one per claim")),
            cell("key: id", span=1) + cell(ref("claims", "ingestedBy"), span=1, align="RIGHT"),
            RULE,
            cell(run("Record layer", bold=True), span=1) + cell(beside_bold("every row"), span=1, align="RIGHT"),
            RULE,
            cell(run("Trajectory layer", bold=True), span=1)
            + cell(beside_bold(f"trajectoryT2 = true: {thousands(t2)} claims"), span=1, align="RIGHT"),
            cell("of these, with a change whose row", "names a dated source of its own", span=1)
            + cell(f"trajectoryT1 = true: {thousands(t1)} claims", span=1, align="RIGHT"),
            RULE,
            cell(grey("Origin of the change")),
            cell("an upstream record (neither flag below)", span=1)
            + cell(f"{thousands(upstream)} T1 claims", span=1, align="RIGHT"),
            cell("a per-claim script drafted by a language", "model (enrichedTrajectory)", span=1)
            + cell(thousands(enriched), span=1, align="RIGHT"),
            cell("an LLM-drafted curated trajectory", "(curatedTrajectory)", span=1) + cell(thousands(curated), span=1, align="RIGHT"),
        ]),
        "status_history": table([
            head("status_history"),
            cell(grey(f"{thousands(n['status_history'])} rows, one per status"), grey("of a claim on a date")),
            cell(ref("status_history", "claimId")),
            cell(ref("status_history", "sourceId"), f"(on {thousands(with_source)} rows)"),
            RULE,
            cell("rowKind = 'first': the status", f"assigned at ingest ({thousands(first)} rows)"),
            cell("trajectoryChange = 't1' or 't2_only':", f"a counted change ({thousands(counted)} rows)"),
        ]),
        "edges": table([
            head("edges"),
            cell(grey(f"{thousands(n['edges'])} rows, one per link"), grey("from a claim to a source")),
            cell(ref("edges", "claimId")),
            cell(ref("edges", "sourceId")),
        ]),
        "sources": table([
            head("sources"),
            cell(grey(f"{thousands(n['sources'])} rows, one per source document")),
            cell("key: id"),
        ]),
    }

    def arrow(a: str, b: str, *, back: bool = False, broken: bool = False) -> str:
        attrs = []
        if back:
            attrs.append("dir=back")
        if broken:
            attrs.append('style=dashed')
        return f"  {a} -> {b}" + (f" [{', '.join(attrs)}]" if attrs else "") + ";"

    broken = empty[("status_history", "sourceId")] > 0
    if any(n for (t, c), n in empty.items() if (t, c) != ("status_history", "sourceId")):
        sys.exit(f"a reference the figure draws as always filled is empty on some rows: {empty}")
    dot = "\n".join([
        f"// Figure 1 of the Data Descriptor. Written by scripts/paper/figures/fig1_structure.py from {provenance(folder)}.",
        "// Do not edit: run the script again.",
        "digraph release {",
        '  graph [rankdir=TB, nodesep=0.11, ranksep=0.3, margin=0, pad=0.02, bgcolor="white", splines=true];',
        f'  node [shape=plain, fontname="Arial", fontsize={SMALL}, fontcolor="{INK}"];',
        f'  edge [color="{INK2}", penwidth=0.6, arrowsize=0.45];',
        *[f"  {name} [label={label}];" for name, label in nodes.items()],
        "  { rank=same; pipelines; relations; }",
        "  { rank=same; status_history; edges; }",
        "  // An arrow points at the file that is referred to.",
        arrow("pipelines", "claims", back=True),
        arrow("relations", "claims"),
        arrow("claims", "status_history", back=True),
        arrow("claims", "edges", back=True),
        arrow("status_history", "sources", broken=broken),
        arrow("edges", "sources"),
        "}",
        "",
    ])
    OUT.mkdir(parents=True, exist_ok=True)
    spec = OUT / "fig1-structure.dot"
    spec.write_text(dot, encoding="utf-8")
    subprocess.run(["dot", "-Tsvg", str(spec), "-o", str(OUT / "fig1-structure.svg")], check=True)
    subprocess.run(["dot", "-Tpng", "-Gdpi=600", str(spec), "-o", str(OUT / "fig1-structure.png")], check=True)
    svg = (OUT / "fig1-structure.svg").read_text(encoding="utf-8")
    width_pt, height_pt = (float(x) for x in re.search(r'<svg width="([\d.]+)pt" height="([\d.]+)pt"', svg).groups())
    print(f"wrote docs/paper/figures/fig1-structure.dot, .svg, .png ({width_pt / 72 / MM:.1f} mm × {height_pt / 72 / MM:.1f} mm)")
    if width_pt / 72 > SINGLE + 0.01:
        sys.exit(f"the figure is {width_pt / 72 / MM:.1f} mm wide; a column of the journal is 88 mm")

    write_csv(
        "fig1-structure.csv",
        ["kind", "file", "column_or_layer", "refers_to_or_rule", "rows_or_claims", "rows_with_the_column_empty"],
        [["file", t, "", f"one row per {UNIT[t].split(' ', 1)[1]}", rows[t], ""] for t in UNIT]
        + [["reference", t, c, f"{a}.{b}", rows[t] - empty[(t, c)], empty[(t, c)]] for t, c, a, b in REFERENCES]
        + [["layer", "claims", "record layer", "every row", rows["claims"], ""],
           ["layer", "claims", "trajectory layer (T2)", "trajectoryT2 = true", t2, ""],
           ["layer", "claims", "trajectory layer (T1)", "trajectoryT1 = true", t1, ""],
           ["origin", "claims", "upstream record", "trajectoryT1 and neither flag", upstream, ""],
           ["origin", "claims", "per-claim script drafted by a language model", "trajectoryT1 and enrichedTrajectory", enriched, ""],
           ["origin", "claims", "LLM-drafted curated trajectory", "trajectoryT1 and curatedTrajectory", curated, ""],
           ["rows", "status_history", "status assigned at ingest", "rowKind = 'first'", first, ""],
           ["rows", "status_history", "counted change", "trajectoryChange is 't1' or 't2_only'", counted, ""]],
        f"Figure 1: the files of the release, the references between them and the layers; {provenance(folder)}")


if __name__ == "__main__":
    main()
