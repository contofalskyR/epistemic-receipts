"""usage-notes-run.py: run the load statements of Usage Notes on the release files and record what they print.

    python -I scripts/paper/usage-notes-run.py <export dir> > docs/paper/usage-notes/run.out
    python -I scripts/paper/usage-notes-run.py <export dir> --readme > docs/paper/usage-notes/readme-run.out

Reads docs/paper/usage-notes/load.sql and load.py, the statements the manuscript prints, and runs them in the
folder of the release: the SQL through DuckDB's Python module, statement by statement, and the Python file as it
is. Prints the output of both under the snapshot of the release and the versions used. A NULL prints as an empty
cell. No database access; nothing is written to the release folder.

With --readme it runs instead the load statements that the README of the release prints: every fenced block of
the section "Loading" of docs/paper/README_DATA.md, the template of that README. It stops if a block is in a
language it cannot run, holds a placeholder, or does not stand word for word in the README of the release. The
Python block prints nothing, so the sizes of what it defines are printed after it.

Needs duckdb, pandas and pyarrow (pip). scripts/paper/release-figures.ts stops if the recorded output is not of
the release it is run on, or does not hold that release's counts.
"""
import contextlib
import io
import json
import os
import platform
import re
import runpy
import sys
from pathlib import Path

import duckdb
import pandas
import pyarrow

if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--readme"):
    sys.exit("usage: usage-notes-run.py <export dir> [--readme]")
notes = Path(__file__).resolve().parents[2] / "docs" / "paper" / "usage-notes"
release = Path(sys.argv[1]).expanduser().resolve()
snapshot = json.loads((release / "MANIFEST.json").read_text(encoding="utf-8"))["snapshot"]["at"]
versions = f"# Python {platform.python_version()} · duckdb {duckdb.__version__} · pandas {pandas.__version__} · pyarrow {pyarrow.__version__}"


def readme_blocks():
    """The fenced blocks of the section "Loading" of the README's template, as (language, code)."""
    template = (notes.parent / "README_DATA.md").read_text(encoding="utf-8")
    loading = re.search(r"^## Loading\n(.*?)^## ", template, re.S | re.M)
    if not loading:
        sys.exit("README_DATA.md: no section Loading")
    blocks = re.findall(r"^```(\w*)\n(.*?)^```$", loading.group(1), re.S | re.M)
    shipped = (release / "README_DATA.md").read_text(encoding="utf-8")
    for language, code in blocks:
        if language not in ("sql", "python"):
            sys.exit(f"README_DATA.md prints a block in '{language}', which this runner cannot run: a statement that was not run is not printed")
        if "{{" in code:
            sys.exit("README_DATA.md: a load statement holds a placeholder")
        if code not in shipped:
            sys.exit(f"the {language} block of the template does not stand in the README of the release")
    if sorted(language for language, _ in blocks) != ["python", "sql"]:
        sys.exit(f"README_DATA.md: expected one sql and one python block under Loading, found {[b[0] for b in blocks]}")
    return dict(blocks)


if len(sys.argv) == 3:
    blocks = readme_blocks()
    print(f"# Output of the load statements that README_DATA.md prints, run in the folder of the release (snapshot {snapshot})")
    print(versions)
    os.chdir(release)
    print("\n## sql (DuckDB)")
    connection = duckdb.connect()
    code = "\n".join(line for line in blocks["sql"].splitlines() if not line.lstrip().startswith("--"))
    first = True
    for statement in [s.strip() for s in code.split(";") if s.strip()]:
        result = connection.execute(statement)
        if not statement.upper().startswith("SELECT"):
            continue
        if not first:
            print()
        first = False
        print(" | ".join(column[0] for column in result.description))
        for row in result.fetchall():
            print(" | ".join("" if cell is None else str(cell) for cell in row))
    print("\n## python (pandas / pyarrow)")
    names = {}
    exec(compile(blocks["python"], "README_DATA.md", "exec"), names)
    print("# the block prints nothing; the sizes of what it defines:")
    print(f"claims {len(names['claims'])} rows · history {len(names['history'])} rows · changes {len(names['changes'])} rows · t1 {int(names['t1'])} · t2 {int(names['t2'])}")
    sys.exit(0)

print(f"# Output of the load snippets of Usage Notes, run in the folder of the release (snapshot {snapshot})")
print(versions)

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
