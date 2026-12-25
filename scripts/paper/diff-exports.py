"""Compare two exports of the release, file by file.

For each Parquet file both exports hold: the rows that left, the rows that came, the columns that only one of the
two has and, on the rows both hold, how many rows differ in each column both have. For the claims that left or
came it also gives the importers. It reads the two folders and nothing else, and prints counts only.

Why it exists: the link check, the two checks of rows against their sources and the draw of the annotation
sample were made on the files of 2026-12-24, and the paper describes the files of 2026-12-25. The paper says
what differs between the two; this is the comparison behind that sentence. scripts/paper/release-figures.ts
reads the output (row ACC-14) and stops if it is not about the release it is given.

    python -I scripts/paper/diff-exports.py <older export dir> <newer export dir> > docs/paper/sql/out/export-diff.out

Needs the duckdb module (pip install duckdb).
"""
import json
import sys
from pathlib import Path

import duckdb

KEYS = {
    "claims": "id",
    "status_history": "id",
    "sources": "id",
    "edges": "id",
    "claim_relations": "id",
    "claim_relations_context": "id",
    "pipelines": "pipeline",
}


def stamp(folder: Path) -> str:
    manifest = json.loads((folder / "MANIFEST.json").read_text(encoding="utf-8"))
    commit = str(manifest.get("git", {}).get("commit", ""))[:7] or "not recorded"
    return f"{folder.name} (snapshot {manifest['snapshot']['at']}, export code {commit})"


def names(values: list[str]) -> str:
    return ", ".join(values) if values else "none"


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: diff-exports.py <older export dir> <newer export dir>")
    old, new = (Path(p).expanduser().resolve() for p in sys.argv[1:3])
    con = duckdb.connect()
    print("== Two exports compared, file by file ==")
    print(f"old: {stamp(old)}")
    print(f"new: {stamp(new)}")
    for table, key in KEYS.items():
        a = f"read_parquet('{old / (table + '.parquet')}')"
        b = f"read_parquet('{new / (table + '.parquet')}')"
        cols_a = [r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {a}").fetchall()]
        cols_b = [r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {b}").fetchall()]
        rows_a = con.execute(f"SELECT count(*) FROM {a}").fetchone()[0]
        rows_b = con.execute(f"SELECT count(*) FROM {b}").fetchone()[0]
        on = f'a."{key}" = b."{key}"'
        left = con.execute(f"SELECT count(*) FROM {a} a ANTI JOIN {b} b ON {on}").fetchone()[0]
        came = con.execute(f"SELECT count(*) FROM {b} b ANTI JOIN {a} a ON {on}").fetchone()[0]
        common = [c for c in cols_a if c in cols_b and c != key]
        counts = con.execute(
            "SELECT "
            + ", ".join(f'count(*) FILTER (WHERE a."{c}" IS DISTINCT FROM b."{c}")' for c in common)
            + f" FROM {a} a JOIN {b} b ON {on}"
        ).fetchone()
        differ = [f"{c} {n}" for c, n in zip(common, counts) if n]
        print(
            f"{table}: {rows_a} -> {rows_b} rows; left {left}; came {came}; "
            f"columns only in the new file: {names([c for c in cols_b if c not in cols_a])}; "
            f"columns only in the old file: {names([c for c in cols_a if c not in cols_b])}; "
            f"columns that differ on the rows both hold: {names(differ)}"
        )
        if table == "claims":
            for label, x, y in (("left", a, b), ("came", b, a)):
                by = con.execute(
                    f'SELECT x."ingestedBy", count(*) FROM {x} x ANTI JOIN {y} y ON x.id = y.id GROUP BY 1 ORDER BY 2 DESC, 1'
                ).fetchall()
                print(f"claims that {label}, by importer: {names([f'{p} {n}' for p, n in by])}")


if __name__ == "__main__":
    main()
