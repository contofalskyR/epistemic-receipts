"""Figure 3. The status label of the released claims, by domain.

One bar for each of the ten values of `claims.domain`, split by the value of `claims.epistemicAxis`; beside
each name, the number of claims of the domain. Four status values are drawn as segments of their own. The
other three (ABANDONED, OPEN, UNRESOLVABLE) and the claims with no label are under 1 % of every domain and are
drawn as one segment; the CSV gives every count.

    python -I scripts/paper/figures/fig3_axis.py <export dir>

Writes docs/paper/figures/fig3-axis.svg, .png and .csv.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (INK, INK2, INSIDE, MM, OTHER, SINGLE, STATUS_COLOUR, STATUS_ORDER, connect, export_dir,  # noqa: E402
                    flow_legend, plt, provenance, rounded_end, save, setup, text_width, thousands, write_csv)

DRAWN = ["RECORDED", "SETTLED", "REVERSED", "CONTESTED"]
FOLDED = ["ABANDONED", "OPEN", "UNRESOLVABLE", ""]  # "" is a claim with no label
FOLD_NAME = "ABANDONED, OPEN, UNRESOLVABLE or no label"


def main() -> None:
    folder = export_dir()
    setup()
    con = connect(folder)
    counts: dict[str, dict[str, int]] = {}
    for domain, axis, n in con.execute(
            'SELECT domain, coalesce("epistemicAxis", \'\') AS axis, count(*) FROM claims GROUP BY 1, 2').fetchall():
        counts.setdefault(domain, {})[axis] = n
    unknown = {a for d in counts.values() for a in d} - set(STATUS_ORDER) - {""}
    if unknown:
        sys.exit(f"status values the figure does not know: {sorted(unknown)}")
    domains = sorted(counts, key=lambda d: (-sum(counts[d].values()), d))
    total = {d: sum(counts[d].values()) for d in domains}
    worst_fold = max(sum(counts[d].get(a, 0) for a in FOLDED) / total[d] for d in domains)
    if worst_fold >= 0.01:
        sys.exit(f"the folded values reach {worst_fold:.1%} of a domain; the figure says they are under 1 %")

    write_csv(
        "fig3-axis.csv",
        ["domain", "claims"] + STATUS_ORDER + ["no_label"] + [f"share_{a}" for a in STATUS_ORDER] + ["share_no_label"],
        [[d, total[d]] + [counts[d].get(a, 0) for a in STATUS_ORDER + [""]]
         + [f"{100 * counts[d].get(a, 0) / total[d]:.2f}" for a in STATUS_ORDER + [""]] for d in domains],
        f"Figure 3: claims by domain and status label (claims.domain, claims.epistemicAxis); shares in % of the domain; {provenance(folder)}")

    pitch = 6.6 * MM  # one domain: its name over its bar
    top, bottom = 13.0 * MM, 7.5 * MM
    height = top + len(domains) * pitch + bottom
    fig = plt.figure(figsize=(SINGLE, height))
    left, right = 1.5 * MM, 3.0 * MM
    ax = fig.add_axes([left / SINGLE, bottom / height, (SINGLE - left - right) / SINGLE, len(domains) * pitch / height])
    ax.set_xlim(0, 100)
    ax.set_ylim(len(domains) - 0.42, -0.58)
    fig.canvas.draw()

    bar_h = 0.40
    pt_per_unit = (SINGLE - left - right) * 72 / 100
    for i, d in enumerate(domains):
        y0, y1 = i + 0.02, i + 0.02 + bar_h
        ax.text(0, i - 0.12, d, ha="left", va="baseline", fontsize=6.5, color=INK)
        ax.text(100, i - 0.12, thousands(total[d]), ha="right", va="baseline", fontsize=6.5, color=INK)
        clip = rounded_end(ax, 0, 100, y0, y1)
        ax.add_patch(clip)
        x = 0.0
        segments = [(a, counts[d].get(a, 0), STATUS_COLOUR[a]) for a in DRAWN]
        segments.append((FOLD_NAME, sum(counts[d].get(a, 0) for a in FOLDED), OTHER))
        for name, n, colour in segments:
            if n == 0:
                continue
            w = 100 * n / total[d]
            bar = ax.barh(i + 0.02 + bar_h / 2, w, left=x, height=bar_h, color=colour, linewidth=0)[0]
            bar.set_clip_path(clip)
            if x > 0 and w * pt_per_unit > 1.5:  # a hairline of the surface between two segments
                ax.plot([x, x], [y0, y1], color="#ffffff", linewidth=0.7, solid_capstyle="butt", clip_path=clip)
            share = f"{100 * n / total[d]:.1f} %" if n != total[d] else "100 %"
            if text_width(ax, share, 5.5) + 4 <= w * pt_per_unit:
                ax.text(x + 2.0 / pt_per_unit, i + 0.02 + bar_h / 2, share, ha="left", va="center_baseline",
                        fontsize=5.5, color=INSIDE[colour])
            x += w

    ax.set_yticks([])
    ax.set_xticks([0, 25, 50, 75, 100])
    ax.set_xlabel("Share of the claims of the domain (%)")
    for side in ("left", "right", "top"):
        ax.spines[side].set_visible(False)
    ax.tick_params(axis="x", length=2, pad=2)

    fig.text(left / SINGLE, 1 - 10.4 * MM / height, "Domain", fontsize=6, color=INK2, ha="left", va="baseline")
    fig.text(1 - right / SINGLE, 1 - 10.4 * MM / height, "Claims", fontsize=6, color=INK2, ha="right", va="baseline")
    flow_legend(fig, [(STATUS_COLOUR[a], a) for a in DRAWN] + [(OTHER, FOLD_NAME)], left, 1.0 * MM, SINGLE - left - right)
    save(fig, "fig3-axis")


if __name__ == "__main__":
    main()
