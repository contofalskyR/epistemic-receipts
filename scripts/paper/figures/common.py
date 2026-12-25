"""What the figure scripts of the Data Descriptor share: sizes, type, colours, reading the export, saving.

Every figure is drawn from the files of one export folder (the release) and from nothing else, and is saved
under docs/paper/figures/ as SVG and PNG with the numbers it shows beside it as CSV.

Colours. The categorical colours are eight fixed hues used in a fixed order; the order is what keeps neighbours
apart for readers with a colour-vision deficiency. The seven status values take the first seven, always the
same one, in every figure. The order was checked with a validator of lightness, chroma, separation under
simulated protanopia and deuteranopia (Machado, Oliveira and Fernandes 2009) and contrast: for the seven in
this order the worst neighbouring pair is 11.8 apart under simulated colour-vision deficiency (distance in OKLab
times 100; 8 is the target) and 20.5 apart in normal vision (15 is the floor). Four of them (orange, aqua, yellow, magenta)
have less than 3:1 contrast against white, so no figure relies on colour alone: every mark that carries a
status is labelled with its name or stands beside a legend, and the CSV gives every value. The grey for a
folded class ("other") is at least 10.2 apart from each of the first five under the same simulation; a lighter
grey would be 1.0 apart from the aqua.

Type. Arial, with Helvetica and DejaVu Sans as fall-backs, 5.5 to 7 pt at the printed size. A figure is drawn
at the width of one column of the journal (88 mm) unless its script says otherwise.

Needs: duckdb, matplotlib (pip install duckdb matplotlib).
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

import duckdb
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.path import Path as MplPath  # noqa: E402
from matplotlib.patches import PathPatch  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "docs" / "paper" / "figures"

MM = 1 / 25.4
SINGLE = 88 * MM  # one column of the journal, in inches
DOUBLE = 180 * MM

SURFACE = "#ffffff"
INK = "#191919"
INK2 = "#666666"
GRID = "#e7e7e7"
AXIS = "#c2c2c2"
SLOTS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
OTHER = "#7a7a7a"
#: Text set inside a fill: white, except near-black on the yellow.
INSIDE = {c: "#ffffff" for c in SLOTS + [OTHER]} | {"#f2a600": "#0b0b0b"}

STATUS_ORDER = ["RECORDED", "SETTLED", "REVERSED", "CONTESTED", "ABANDONED", "OPEN", "UNRESOLVABLE"]
STATUS_COLOUR = dict(zip(STATUS_ORDER, SLOTS))


def setup() -> None:
    plt.rcParams.update({
        "font.family": "sans-serif",
        "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
        "font.size": 6.5,
        "text.color": INK,
        "axes.edgecolor": AXIS,
        "axes.labelcolor": INK2,
        "axes.linewidth": 0.5,
        "xtick.color": INK2,
        "ytick.color": INK2,
        "xtick.major.width": 0.5,
        "ytick.major.width": 0.5,
        "xtick.major.size": 2,
        "ytick.major.size": 2,
        "xtick.labelsize": 6,
        "ytick.labelsize": 6,
        "axes.labelsize": 6.5,
        "legend.fontsize": 6,
        "legend.frameon": False,
        "figure.facecolor": SURFACE,
        "axes.facecolor": SURFACE,
        "savefig.facecolor": SURFACE,
        # Text is measured to decide what fits (a share inside a segment, a tag beside a status). Measured at the
        # resolution of the PNG and without hinting, the width is the width that is drawn; at the default 100 dpi
        # with hinting a 6 pt line measured 5 % short.
        "figure.dpi": 600,
        "text.hinting": "none",
        "svg.fonttype": "none",  # text stays text in the SVG
        "svg.hashsalt": "er-figures",  # the same ids on every run
    })


def export_dir() -> Path:
    if len(sys.argv) != 2:
        sys.exit(f"usage: {Path(sys.argv[0]).name} <export dir>")
    folder = Path(sys.argv[1]).expanduser().resolve()
    if not (folder / "MANIFEST.json").exists():
        sys.exit(f"{folder} holds no MANIFEST.json")
    return folder


def manifest(folder: Path) -> dict:
    return json.loads((folder / "MANIFEST.json").read_text(encoding="utf-8"))


def connect(folder: Path) -> duckdb.DuckDBPyConnection:
    """A DuckDB connection with one view per Parquet file of the export."""
    con = duckdb.connect()
    for f in sorted(folder.glob("*.parquet")):
        con.execute(f"CREATE VIEW \"{f.stem}\" AS SELECT * FROM read_parquet('{f}')")
    return con


def thousands(n: float) -> str:
    return f"{int(round(n)):,}"


def write_csv(name: str, header: list[str], rows: list[list], note: str) -> Path:
    """The numbers of a figure. The first line is a comment that says which export they are of."""
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    with path.open("w", encoding="utf-8", newline="") as fh:
        fh.write(f"# {note}\n")
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(header)
        w.writerows(rows)
    return path


def provenance(folder: Path) -> str:
    m = manifest(folder)
    return f"release {folder.name}, snapshot {m['snapshot']['at']}, export code {str(m['git']['commit'])[:7]}"


def save(fig, stem: str) -> None:
    """SVG and PNG, without a date in either so that a second run gives the same files."""
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / f"{stem}.svg", metadata={"Date": None, "Creator": None})
    fig.savefig(OUT / f"{stem}.png", dpi=600, metadata={"Software": None})
    plt.close(fig)
    print(f"wrote docs/paper/figures/{stem}.svg, .png")


def rounded_end(ax, x0: float, x1: float, y0: float, y1: float, r_pt: float = 1.6) -> PathPatch:
    """The outline of a bar from x0 to x1 that is square at x0 and rounded at x1, for clipping its segments.

    The radius is given in points and converted to data units on each axis, so the corners are round on paper.
    """
    fig = ax.figure
    inv = ax.transData.inverted()
    (ax0, ay0), (ax1, ay1) = inv.transform([(0, 0), (r_pt * fig.dpi / 72, r_pt * fig.dpi / 72)])
    rx, ry = abs(ax1 - ax0), abs(ay1 - ay0)
    rx, ry = min(rx, abs(x1 - x0) / 2), min(ry, abs(y1 - y0) / 2)
    k = 0.5523  # circle by cubic Bezier
    verts = [
        (x0, y0), (x1 - rx, y0),
        (x1 - rx + k * rx, y0), (x1, y0 + ry - k * ry), (x1, y0 + ry),
        (x1, y1 - ry),
        (x1, y1 - ry + k * ry), (x1 - rx + k * rx, y1), (x1 - rx, y1),
        (x0, y1), (x0, y0),
    ]
    codes = [MplPath.MOVETO, MplPath.LINETO, MplPath.CURVE4, MplPath.CURVE4, MplPath.CURVE4, MplPath.LINETO,
             MplPath.CURVE4, MplPath.CURVE4, MplPath.CURVE4, MplPath.LINETO, MplPath.CLOSEPOLY]
    return PathPatch(MplPath(verts, codes), transform=ax.transData, facecolor="none", edgecolor="none")


def text_width(ax, s: str, size: float, weight: str = "normal") -> float:
    """Width of a text in points, measured with the figure's renderer."""
    fig = ax.figure
    t = fig.text(0, 0, s, fontsize=size, fontweight=weight)
    w = t.get_window_extent(renderer=fig.canvas.get_renderer()).width * 72 / fig.dpi
    t.remove()
    return w


def flow_legend(fig, items: list[tuple[str, str]], left: float, top: float, width: float, size: float = 6.0,
                swatch: float = 5.0, gap: float = 8.0, leading: float = 9.0) -> float:
    """A legend of colour swatches and names that flows from left to right and wraps like text.

    left and top are in inches from the figure's top-left corner, width in inches; swatch, gap and leading in
    points. Names are set in the text colour, never in the colour of the series. Returns the height used, in inches.
    """
    from matplotlib.patches import Rectangle

    fw, fh = fig.get_size_inches()
    ax = fig.add_axes([0, 0, 1, 1], facecolor="none")
    ax.set_xlim(0, fw * 72)
    ax.set_ylim(0, fh * 72)
    ax.axis("off")
    x, row = 0.0, 0
    for colour, label in items:
        w = swatch + 2.5 + text_width(ax, label, size)
        if x > 0 and x + w > width * 72:
            x, row = 0.0, row + 1
        px = left * 72 + x
        py = fh * 72 - top * 72 - row * leading
        ax.add_patch(Rectangle((px, py - swatch), swatch, swatch, facecolor=colour, edgecolor="none"))
        ax.text(px + swatch + 2.5, py - swatch / 2, label, fontsize=size, color=INK, va="center_baseline", ha="left")
        x += w + gap
    return ((row + 1) * leading) / 72


def rounded_top(ax, x0: float, x1: float, y0: float, y1: float, r_pt: float = 1.2) -> PathPatch:
    """The outline of a column from y0 up to y1 that is square at y0 and rounded at y1, for clipping its segments."""
    fig = ax.figure
    inv = ax.transData.inverted()
    (ax0, ay0), (ax1, ay1) = inv.transform([(0, 0), (r_pt * fig.dpi / 72, r_pt * fig.dpi / 72)])
    rx, ry = min(abs(ax1 - ax0), abs(x1 - x0) / 2), min(abs(ay1 - ay0), abs(y1 - y0))
    k = 0.5523
    verts = [
        (x0, y0), (x0, y1 - ry),
        (x0, y1 - ry + k * ry), (x0 + rx - k * rx, y1), (x0 + rx, y1),
        (x1 - rx, y1),
        (x1 - rx + k * rx, y1), (x1, y1 - ry + k * ry), (x1, y1 - ry),
        (x1, y0), (x0, y0),
    ]
    codes = [MplPath.MOVETO, MplPath.LINETO, MplPath.CURVE4, MplPath.CURVE4, MplPath.CURVE4, MplPath.LINETO,
             MplPath.CURVE4, MplPath.CURVE4, MplPath.CURVE4, MplPath.LINETO, MplPath.CLOSEPOLY]
    return PathPatch(MplPath(verts, codes), transform=ax.transData, facecolor="none", edgecolor="none")


def stacked_columns(ax, xs: list[float], series: list[tuple[str, list[float]]], width: float) -> None:
    """Columns stacked from one baseline, first series lowest, with a hairline of the surface between segments."""
    fig = ax.figure
    fig.canvas.draw()
    y_pt = abs(ax.transData.transform((0, 1))[1] - ax.transData.transform((0, 0))[1]) * 72 / fig.dpi
    for j, x in enumerate(xs):
        total = sum(values[j] for _, values in series)
        if total <= 0:
            continue
        clip = rounded_top(ax, x - width / 2, x + width / 2, 0, total)
        ax.add_patch(clip)
        base = 0.0
        for colour, values in series:
            v = values[j]
            if v <= 0:
                continue
            ax.bar(x, v, width=width, bottom=base, color=colour, linewidth=0, zorder=2)[0].set_clip_path(clip)
            if base > 0 and v * y_pt > 1.5:
                ax.plot([x - width / 2, x + width / 2], [base, base], color=SURFACE, linewidth=0.5,
                        solid_capstyle="butt", zorder=3)
            base += v
