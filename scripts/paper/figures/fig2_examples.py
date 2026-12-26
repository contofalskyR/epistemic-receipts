"""Figure 2. The stored history rows of a few LLM-drafted, source-linked curated trajectories.

The claims are those named in docs/paper/figures/fig2-examples.json, which scripts/paper/figures/figure2-candidates.ts
writes (the second draw): the three that the owner picked among the listed candidates, or, until there is a pick,
the first three of the list, and the file then says "provisional". This script makes no request and chooses
nothing. For each claim it prints the text whole, the key and the
current label, and then one entry per row of status_history in the order of Table 4 (seq, rows without one last,
then occurredAt, then createdAt): the date at its stored precision, the status before the row and the status the
row records as stored, the ratifying community, the host of the source the row names, and whether the release
counts the row as a change (status_history.trajectoryChange).

The marker of a row has the colour of the status the row records; the name of the status stands beside it, so
the colour repeats what the text says. The rows are evenly spaced: the figure is a list, not a time axis.

    python -I scripts/paper/figures/fig2_examples.py <export dir>

Writes docs/paper/figures/fig2-examples.svg, .png and .csv.
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (AXIS, INK, INK2, MM, OUT, SINGLE, STATUS_COLOUR, SURFACE, connect, export_dir, manifest, plt,  # noqa: E402
                    provenance, save, setup, text_width, write_csv)
from matplotlib.patches import Circle  # noqa: E402

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
W = SINGLE * 72  # the width of the figure in points; all positions below are in points from the top-left corner
X_MARK, X_DATE, X_STATUS, X_RIGHT = 3.2 * MM * 72, 6.6 * MM * 72, 29.5 * MM * 72, W - 1.5 * MM * 72
TEXT, SMALL, LEAD, LEAD_SMALL = 6.5, 6.0, 8.2, 7.6


def date_at_precision(ts, precision: str) -> str:
    if precision == "YEAR":
        return str(ts.year)
    if precision == "MONTH":
        return f"{MONTHS[ts.month - 1]} {ts.year}"
    if precision == "QUARTER":
        return f"quarter {(ts.month - 1) // 3 + 1} of {ts.year}"
    if precision == "DAY":
        return f"{ts.day} {MONTHS[ts.month - 1]} {ts.year}"
    sys.exit(f"a date precision the figure does not know: {precision}")


def host(url: str) -> str:
    h = urlsplit(url).netloc
    return h[4:] if h.startswith("www.") else h


def wrap(ax, text: str, size: float, width: float) -> list[str]:
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if cur and text_width(ax, trial, size) > width:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    return lines + [cur]


def main() -> None:
    folder = export_dir()
    setup()
    con = connect(folder)
    choice = json.loads((OUT / "fig2-examples.json").read_text(encoding="utf-8"))
    if choice["release"] != folder.name or choice["snapshot"] != manifest(folder)["snapshot"]["at"]:
        sys.exit("docs/paper/figures/fig2-examples.json was made on another export; run figure2-candidates.ts verify on this one")
    if choice.get("draw") != "second":
        sys.exit("docs/paper/figures/fig2-examples.json is not the file of the second draw (figure2-candidates.ts verify writes it)")
    if not choice["chosen"]:
        sys.exit("no example is named: the list of candidates is empty")
    how = ("picked by the owner among the candidates of the second draw" if choice.get("pickedBy") == "owner" and not choice["provisional"]
           else "PROVISIONAL: the first three candidates of the second draw, until the owner has picked")

    examples = []
    for n, ch in enumerate(choice["chosen"]):
        claim = con.execute('SELECT text, "epistemicAxis", "ingestedBy", "externalId", "curatedTrajectory", "trajectoryT1" FROM claims WHERE id = ?',
                            [ch["claimId"]]).fetchone()
        if claim is None or not (claim[4] and claim[5]):
            sys.exit(f"{ch['claimId']} is not a curated trajectory that meets T1 in this export")
        rows = con.execute('''
            SELECT h."occurredAt", h."datePrecision", h."fromAxis", h."toAxis", h.community, h."rowKind", h."trajectoryChange",
                   h."placeholderDate", s.url, s.name
            FROM status_history h LEFT JOIN sources s ON s.id = h."sourceId" WHERE h."claimId" = ?
            ORDER BY h.seq ASC NULLS LAST, h."occurredAt", h."createdAt"''', [ch["claimId"]]).fetchall()
        if rows[0][5] != "first" or any(r[5] == "first" for r in rows[1:]) or any(r[7] or not r[8] for r in rows):
            sys.exit(f"{ch['claimId']}: the rows are not those the selection tested")
        examples.append({"letter": "abcdefgh"[n], "id": ch["claimId"], "text": " ".join(claim[0].split()), "label": claim[1],
                         "script": claim[2], "externalId": claim[3], "rows": rows})

    write_csv(
        "fig2-examples.csv",
        ["panel", "claimId", "ingestedBy", "externalId", "epistemicAxis", "text", "row", "occurredAt", "datePrecision", "fromAxis",
         "toAxis", "community", "rowKind", "trajectoryChange", "sourceHost", "sourceUrl", "sourceName"],
        [[e["letter"], e["id"], e["script"], e["externalId"], e["label"], e["text"], i + 1, r[0].date().isoformat(), r[1], r[2] or "", r[3],
          r[4] or "", r[5], r[6] or "", host(r[8]), r[8], r[9]] for e in examples for i, r in enumerate(e["rows"])],
        f"Figure 2: the history rows of the example trajectories as stored ({how}; candidates listed by "
        f"scripts/paper/figures/figure2-candidates.ts, sources requested on {choice['requestedOn']}); {provenance(folder)}")

    # First pass: lay the figure out on a scratch figure of the same width, to learn its height.
    scratch = plt.figure(figsize=(SINGLE, 1))
    probe = scratch.add_axes([0, 0, 1, 1])
    ops: list[tuple] = []  # ("text", x, y, string, size, colour, weight) | ("mark", y, colour) | ("line", y0, y1)
    y = 1.5 * MM * 72
    for k, e in enumerate(examples):
        if k:
            y += 4.2 * MM * 72
        first_line = y + TEXT
        ops.append(("text", 0.6 * MM * 72, first_line, e["letter"], 8, INK, "bold"))
        for line in wrap(probe, e["text"], TEXT, X_RIGHT - X_DATE):
            y += LEAD
            ops.append(("text", X_DATE, y, line, TEXT, INK, "normal"))
        # The key and the label on one line where they fit, on two where they do not (keys differ in width).
        meta = [f"claims.id {e['id']}", f"current label (epistemicAxis) {e['label']}"]
        if text_width(probe, "  ·  ".join(meta), SMALL) <= X_RIGHT - X_DATE:
            meta = ["  ·  ".join(meta)]
        y += 0.8
        for line in meta:
            y += LEAD_SMALL
            ops.append(("text", X_DATE, y, line, SMALL, INK2, "normal"))
        y += 2.6 * MM * 72
        marks = []
        for i, r in enumerate(e["rows"]):
            at, precision, frm, to, community, kind, change, _, url, _ = r
            y += LEAD
            marks.append(y - TEXT * 0.36)
            ops.append(("text", X_DATE, y, date_at_precision(at, precision), TEXT, INK, "normal"))
            status = to if i == 0 else f"{frm} → {to}"
            if i == 0:
                tag = "status assigned at ingest"
            elif change:
                tag = f"counted change ({change})"
            else:
                tag = "not counted: status unchanged" if frm == to else "not counted as a change"
            ops.append(("text", X_STATUS, y, status, TEXT, INK, "bold"))
            status_w = text_width(probe, status, TEXT, "bold")
            if X_STATUS + status_w + 6 + text_width(probe, tag, SMALL) + 2 <= X_RIGHT:
                ops.append(("text", X_STATUS + status_w + 6, y, tag, SMALL, INK2, "normal"))
                detail = f"{community}  ·  {host(url)}"
            else:
                detail = f"{tag}  ·  {community}  ·  {host(url)}"
            for line in wrap(probe, detail, SMALL, X_RIGHT - X_STATUS):
                y += LEAD_SMALL
                ops.append(("text", X_STATUS, y, line, SMALL, INK2, "normal"))
            y += 1.5 * MM * 72
        y -= 1.5 * MM * 72
        ops.append(("line", marks[0], marks[-1]))
        ops += [("mark", m, STATUS_COLOUR[r[3]]) for m, r in zip(marks, e["rows"])]
    height = y + 1.5 * MM * 72
    plt.close(scratch)

    fig = plt.figure(figsize=(SINGLE, height / 72))
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W)
    ax.set_ylim(height, 0)
    ax.set_aspect("equal")
    ax.axis("off")
    for op in ops:
        if op[0] == "line":
            ax.plot([X_MARK, X_MARK], [op[1], op[2]], color=AXIS, linewidth=0.75, solid_capstyle="butt", zorder=1)
    for op in ops:
        if op[0] == "mark":  # a 6 pt dot with a ring of the surface, so that the line does not touch it
            ax.add_patch(Circle((X_MARK, op[1]), 4.0, facecolor=SURFACE, edgecolor="none", zorder=2))
            ax.add_patch(Circle((X_MARK, op[1]), 3.0, facecolor=op[2], edgecolor="none", zorder=3))
        elif op[0] == "text":
            _, x, ty, s, size, colour, weight = op
            ax.text(x, ty, s, fontsize=size, color=colour, fontweight=weight, ha="left", va="baseline", zorder=4)
    save(fig, "fig2-examples")


if __name__ == "__main__":
    main()
