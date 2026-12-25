"""Figure 4. The released claims by the date of their record, and the trajectory layer on the same periods.

Panel a: the claims with a date (`claims.claimEmergedAt`, placeholder dates left out), by decade and domain.
The five largest domains are drawn; the other five are one class. Panel b: the claims of the trajectory layer
on the same periods. The whole column is T2; its grey part is the claims in T2 only (retraction notices and
repealed acts), and the coloured parts are the T1 claims by the origin of their change, as the release marks
it: neither flag (an upstream record), `enrichedTrajectory`, `curatedTrajectory`.

Periods are decades of the common era from 1800 on, and one period for every earlier date. Claims without a
date or with a placeholder date are on neither panel; the CSV gives their number.

    python -I scripts/paper/figures/fig4_coverage.py <export dir>

Writes docs/paper/figures/fig4-coverage.svg, .png and .csv.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (GRID, INK, INK2, MM, OTHER, SINGLE, SLOTS, connect, export_dir, flow_legend, plt,  # noqa: E402
                    provenance, save, setup, stacked_columns, thousands, write_csv)
from matplotlib.ticker import FuncFormatter  # noqa: E402

KINDS = [
    ("t1_upstream", "T1, change read from an upstream record", SLOTS[0]),
    ("t1_enriched", "T1, change drafted by a language model in a per-claim script", SLOTS[1]),
    ("t1_curated", "T1, LLM-drafted curated trajectory", SLOTS[2]),
    ("t2_only", "T2 only: a retraction notice or a repealed act", OTHER),
]


def main() -> None:
    folder = export_dir()
    setup()
    con = connect(folder)
    bad = con.execute('SELECT count(*) FROM claims WHERE ("trajectoryT1" AND NOT "trajectoryT2") '
                      'OR ("curatedTrajectory" AND "enrichedTrajectory")').fetchone()[0]
    if bad:
        sys.exit(f"{bad} claims are in T1 and not in T2, or carry both flags; the figure assumes neither")
    rows = con.execute('''
        SELECT CASE WHEN year("claimEmergedAt") < 1800 THEN 1790 ELSE (year("claimEmergedAt") // 10) * 10 END AS bin,
               domain, count(*) AS claims,
               count(*) FILTER (WHERE "trajectoryT1" AND NOT "curatedTrajectory" AND NOT "enrichedTrajectory") AS t1_upstream,
               count(*) FILTER (WHERE "trajectoryT1" AND "enrichedTrajectory") AS t1_enriched,
               count(*) FILTER (WHERE "trajectoryT1" AND "curatedTrajectory") AS t1_curated,
               count(*) FILTER (WHERE "trajectoryT2" AND NOT "trajectoryT1") AS t2_only
        FROM claims WHERE "claimEmergedAt" IS NOT NULL AND NOT "claimEmergedPlaceholder"
        GROUP BY 1, 2''').fetchall()
    undated, placeholder = con.execute('SELECT count(*) FILTER (WHERE "claimEmergedAt" IS NULL), '
                                       'count(*) FILTER (WHERE "claimEmergedPlaceholder") FROM claims').fetchone()
    last = max(r[0] for r in rows)
    bins = [1790] + list(range(1800, last + 10, 10))
    domains = sorted({r[1] for r in rows}, key=lambda d: (-sum(r[2] for r in rows if r[1] == d), d))
    shown, folded = domains[:5], domains[5:]
    by = {(r[0], r[1]): r[2:] for r in rows}
    claims = {d: [by.get((b, d), (0,))[0] for b in bins] for d in domains}
    kinds = {k: [sum(by.get((b, d), (0, 0, 0, 0, 0))[i + 1] for d in domains) for b in bins] for i, (k, _, _) in enumerate(KINDS)}
    other = [sum(claims[d][j] for d in folded) for j in range(len(bins))]

    name = lambda b: "before 1800" if b == 1790 else f"{b}s"  # noqa: E731
    write_csv(
        "fig4-coverage.csv",
        ["period"] + domains + ["claims", "t1_upstream_record", "t1_enrichment_script", "t1_curated_trajectory", "t1", "t2_only", "t2"],
        [[name(b)] + [claims[d][j] for d in domains] + [sum(claims[d][j] for d in domains)]
         + [kinds["t1_upstream"][j], kinds["t1_enriched"][j], kinds["t1_curated"][j],
            kinds["t1_upstream"][j] + kinds["t1_enriched"][j] + kinds["t1_curated"][j], kinds["t2_only"][j],
            sum(kinds[k][j] for k in kinds)] for j, b in enumerate(bins)],
        f"Figure 4: claims by period of claims.claimEmergedAt (UTC year) and domain, and the claims of the trajectory layer "
        f"by kind; not on the figure: {undated} claims without a date and {placeholder} with a placeholder date; {provenance(folder)}")

    left, right = 12.5 * MM, 1.5 * MM
    plot_w = SINGLE - left - right
    plot_h = 33 * MM
    lead = 9.0 / 72
    xs = [0.0] + [1.7 + i for i in range(len(bins) - 1)]  # a gap after the open-ended first period
    width = 0.76

    fig0 = plt.figure(figsize=(SINGLE, 2))  # to measure how many rows each legend takes
    items_a = [(SLOTS[i], d) for i, d in enumerate(shown)] + [(OTHER, f"the other {len(folded)} domains")]
    items_b = [(c, label) for _, label, c in KINDS]
    rows_a = round(flow_legend(fig0, items_a, left, 0, plot_w) / lead)
    rows_b = round(flow_legend(fig0, items_b, left, 0, plot_w) / lead)
    plt.close(fig0)

    top_a = 1.5 * MM
    leg_a = rows_a * lead
    gap = 5.5 * MM
    leg_b = rows_b * lead
    bottom = 9.5 * MM
    height = top_a + leg_a + 1.5 * MM + plot_h + gap + leg_b + 1.5 * MM + plot_h + bottom
    fig = plt.figure(figsize=(SINGLE, height))
    y_a = bottom + plot_h + 1.5 * MM + leg_b + gap
    ax_a = fig.add_axes([left / SINGLE, y_a / height, plot_w / SINGLE, plot_h / height])
    ax_b = fig.add_axes([left / SINGLE, bottom / height, plot_w / SINGLE, plot_h / height])

    for ax, top_value, step in ((ax_a, 350_000, 100_000), (ax_b, 15_000, 5_000)):
        ax.set_xlim(-0.75, xs[-1] + 0.75)
        ax.set_ylim(0, top_value)
        ax.set_yticks(range(0, top_value + 1, step))
        ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: thousands(v)))
        ax.set_ylabel("Claims")
        ax.grid(axis="y", color=GRID, linewidth=0.5, zorder=0)
        ax.set_axisbelow(True)
        for side in ("left", "right", "top"):
            ax.spines[side].set_visible(False)
        ax.tick_params(axis="y", length=0, pad=2)
    if max(sum(claims[d][j] for d in domains) for j in range(len(bins))) > 350_000 or \
            max(sum(kinds[k][j] for k in kinds) for j in range(len(bins))) > 15_000:
        sys.exit("a column is taller than its axis; raise the axis limits of the figure")

    stacked_columns(ax_a, xs, [(SLOTS[i], claims[d]) for i, d in enumerate(shown)] + [(OTHER, other)], width)
    stacked_columns(ax_b, xs, [(c, kinds[k]) for k, _, c in KINDS], width)

    # The decade that starts in 1800 stands directly after the gap; its tick is drawn without a label, which
    # would run into the label of the open-ended period beside it.
    ticks = [(xs[0], "before\n1800")] + [(xs[j], str(b) if b > 1800 else "") for j, b in enumerate(bins) if b >= 1800 and b % 50 == 0]
    ax_a.set_xticks([x for x, _ in ticks])
    ax_a.set_xticklabels([])
    ax_a.tick_params(axis="x", length=2)
    ax_b.set_xticks([x for x, _ in ticks])
    ax_b.set_xticklabels([t for _, t in ticks])
    ax_b.tick_params(axis="x", length=2, pad=2)
    ax_b.set_xlabel("Date of the record, by decade")

    flow_legend(fig, items_a, left, top_a, plot_w)
    flow_legend(fig, items_b, left, height - (bottom + plot_h + 1.5 * MM + leg_b), plot_w)
    fig.text(1.2 * MM / SINGLE, 1 - (top_a + 2.2 * MM) / height, "a", fontsize=8, fontweight="bold", color=INK, va="baseline")
    fig.text(1.2 * MM / SINGLE, (bottom + plot_h + 1.5 * MM + leg_b - 2.2 * MM) / height, "b", fontsize=8, fontweight="bold",
             color=INK, va="baseline")
    _ = INK2
    save(fig, "fig4-coverage")


if __name__ == "__main__":
    main()
