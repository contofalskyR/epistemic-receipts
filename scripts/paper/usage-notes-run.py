"""usage-notes-run.py: run the load statements of Usage Notes on the release files and record what they print.

    python -I scripts/paper/usage-notes-run.py <export dir> > docs/paper/usage-notes/run.out

Reads docs/paper/usage-notes/load.sql and load.py, the statements the manuscript prints, and runs them in the
folder of the release: the SQL through DuckDB's Python module, statement by statement, and the Python file as it
is. Prints the output of both under the snapshot of the release and the versions used. A NULL prints as an empty
cell. No database access; nothing is written to the release folder.

Needs duckdb, pandas and pyarrow (pip). scripts/paper/release-figures.ts stops if the recorded output is not of
the release it is run on, or does not hold that release's counts.
"""
import contextlib
import io
import json
import os
import platform
import runpy
import sys
from pathlib import Path

import duckdb
import pandas
import pyarrow

if len(sys.argv) != 2:
    sys.exit("usage: usage-notes-run.py <export dir>")
notes = Path(__file__).resolve().parents[2] / "docs" / "paper" / "usage-notes"
release = Path(sys.argv[1]).expanduser().resolve()
snapshot = json.loads((release / "MANIFEST.json").read_text(encoding="utf-8"))["snapshot"]["at"]

print(f"# Output of the load snippets of Usage Notes, run in the folder of the release (snapshot {snapshot})")
print(f"# Python {platform.python_version()} · duckdb {duckdb.__version__} · pandas {pandas.__version__} · pyarrow {pyarrow.__version__}")

os.chdir(release)

print("\n## load.sql")
sql = "\n".join(line for line in (notes / "load.sql").read_text(encoding="utf-8").splitlines() if not line.lstrip().startswith("--"))
connection = duckdb.connect()
statements = [s.strip() for s in sql.split(";") if s.strip()]
for i, statement in enumerate(statements):
    result = connection.execute(statement)
    print(" | ".join(column[0] for column in result.description))
    for row in result.fetchall():
        print(" | ".join("" if cell is None else str(cell) for cell in row))
    if i < len(statements) - 1:
        print()

print("\n## load.py")
captured = io.StringIO()
with contextlib.redirect_stdout(captured):
    runpy.run_path(str(notes / "load.py"), run_name="__main__")
print(captured.getvalue(), end="")
