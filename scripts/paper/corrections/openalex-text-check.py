#!/usr/bin/env python3
"""openalex-text-check.py: is the text of an OpenAlex claim the opening of the work's abstract?

A check made before the correction batch "openalex-title-2026-12" (README.md in this folder), so
that the batch's description of what the texts were rests on a comparison and not on a reading of
the claims alone. The importer's script was not read (docs/paper/decisions.md 2.21).

For a seeded sample of the claims whose text is not the stored title, it asks OpenAlex for the
work's record (one request per work, one at a time, at least 1.5 s apart), rebuilds the abstract
from the record's `abstract_inverted_index` (each word put back at its positions, joined by single
spaces) and compares it with the claim's text.

  python3 -I scripts/paper/corrections/openalex-text-check.py --export <release folder> \
      --answers <folder outside the repository> [--sample 90,10] [--titles 27,3]

With --titles it also draws claims whose text IS the stored title and records whether the record
OpenAlex serves today holds an abstract for them (out/2026-12-openalex-title.title-check.csv). That
is the other half of the cause: whether the importer used the title where the record had no abstract.

What is kept: the result table (claim id, work id, lengths, the outcome), no text. The answers of
OpenAlex hold the abstract index, so they are written to --answers, which must lie outside the
repository; the script refuses a folder inside it. Texts are compared in memory and never printed.

Outcomes: first_500_characters and whole_abstract (the text is exactly that); opening_small_differences
(the text and the opening of the abstract of the same length are at least 95 % alike: punctuation,
spacing, a few characters); record_holds_other_abstract (less alike: the record OpenAlex serves today
holds another abstract than the text); no_abstract_in_record; opening_of_title. A record is what
OpenAlex serves on the day of the check; the claims were imported in May and June 2026, and OpenAlex
revises its records, so a difference can be a change of the record since then.

The request names no person and no project: the client is the string CLIENT below.
Needs the Python package duckdb (to read claims.parquet).
"""
import argparse
import csv
import difflib
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

CLIENT = "abstract-check/1.0 (research data audit; one request at a time)"
API = "https://api.openalex.org/works/{work}?select=id,display_name,abstract_inverted_index"
SEED = "openalex-title-2026-12"
IMPORTERS = ("openalex_v1", "openalex_journals_v1")
PAUSE_S = 1.5
TIMEOUT_S = 20
CUT = 500  # the importer cut the text at 500 characters (MTH-29 of docs/paper/figures-for-paper.md)
NEAR = 0.95  # similarity from which a text counts as the abstract's opening with small differences
FIELDS = ["claimId", "importer", "work", "httpStatus", "textChars", "titleChars", "abstractChars", "commonOpeningChars", "similarityToOpening", "outcome"]
TITLE_FIELDS = ["claimId", "importer", "work", "httpStatus", "titleChars", "abstractChars", "outcome"]


def rebuild(index):
    """The abstract as plain text: every word at each of its positions, joined by single spaces."""
    if not index:
        return None
    at = {}
    for word, positions in index.items():
        for p in positions:
            at[p] = word
    return " ".join(at[p] for p in sorted(at))


def common_opening(a, b):
    n = min(len(a), len(b))
    i = 0
    while i < n and a[i] == b[i]:
        i += 1
    return i


def similarity(text, abstract):
    """Similarity (difflib's ratio, 0 to 1) of the claim text and the opening of the abstract of the same length."""
    return difflib.SequenceMatcher(None, text, abstract[: len(text)], autojunk=False).ratio()


def outcome(text, title, abstract):
    """How the claim text relates to the abstract rebuilt from the record OpenAlex serves today."""
    if abstract is None:
        return "no_abstract_in_record"
    if text == abstract[:CUT]:
        return "first_500_characters" if len(abstract) > CUT else "whole_abstract"
    if text == title[: len(text)]:
        return "opening_of_title"
    if similarity(text, abstract) >= NEAR:
        return "opening_small_differences"
    return "record_holds_other_abstract"


def record_of(work, answers):
    """OpenAlex's record of a work: (HTTP status, record or None, what went wrong or None). One request, or the kept answer."""
    cached = os.path.join(answers, work + ".json")
    try:
        if os.path.exists(cached):
            return 200, json.loads(open(cached, encoding="utf-8").read()), None
        req = urllib.request.Request(API.format(work=work), headers={"User-Agent": CLIENT, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            status, body = r.status, r.read().decode("utf-8")
        open(cached, "w", encoding="utf-8").write(body)
        return status, json.loads(body), None
    except urllib.error.HTTPError as e:
        return e.code, None, "http_error"
    except Exception as e:  # network failure: recorded, not retried
        return None, None, "no_answer:" + type(e).__name__


def draw(con, table, counts):
    rows = []
    for importer, k in zip(IMPORTERS, counts):
        got = con.execute(f"SELECT id, ingestedBy, text, title, work FROM {table} WHERE ingestedBy = ?", [importer]).fetchall()
        got.sort(key=lambda r: hashlib.md5((SEED + r[0]).encode()).hexdigest())
        rows += got[:k]
    return rows


def write_csv(path, fields, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def tally_line(results):
    tally = {}
    for r in results:
        tally[r["outcome"]] = tally.get(r["outcome"], 0) + 1
    return " · ".join(f"{k} {v}" for k, v in sorted(tally.items(), key=lambda kv: -kv[1]))


def repo_root():
    return subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, check=True).stdout.strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--export", required=True, help="release folder that holds claims.parquet")
    ap.add_argument("--answers", required=True, help="folder for OpenAlex's answers; outside the repository")
    ap.add_argument("--sample", default="90,10", help="claims whose text is not the title: of openalex_v1, of openalex_journals_v1")
    ap.add_argument("--titles", default="0,0", help="claims whose text is the title: of openalex_v1, of openalex_journals_v1")
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
    ap.add_argument("--out", default=os.path.join(here, "2026-12-openalex-title.text-check.csv"))
    ap.add_argument("--titles-out", default=os.path.join(here, "2026-12-openalex-title.title-check.csv"))
    args = ap.parse_args()

    answers = os.path.realpath(os.path.expanduser(args.answers))
    root = os.path.realpath(repo_root())
    if answers == root or answers.startswith(root + os.sep):
        sys.exit("--answers lies inside the repository: the answers hold abstract text and are not committed")
    os.makedirs(answers, exist_ok=True)
    n = [int(x) for x in args.sample.split(",")]
    nt = [int(x) for x in args.titles.split(",")]
    if len(n) != 2 or min(n) < 0 or len(nt) != 2 or min(nt) < 0:
        sys.exit("--sample and --titles: two counts each, e.g. 90,10")

    import duckdb  # noqa: E402 (after the argument checks, so that --help needs no package)

    export = os.path.expanduser(args.export)
    con = duckdb.connect()
    con.execute(
        "CREATE TABLE oa AS SELECT id, ingestedBy, text, json_extract_string(metadata, '$.title') AS title, "
        "json_extract_string(metadata, '$.openalex_id') AS work FROM read_parquet(?) WHERE ingestedBy IN (?, ?)",
        [os.path.join(export, "claims.parquet"), *IMPORTERS],
    )
    con.execute("CREATE VIEW t AS SELECT * FROM oa WHERE text IS DISTINCT FROM title")
    con.execute("CREATE VIEW same AS SELECT * FROM oa WHERE text = title")
    population = dict(con.execute("SELECT ingestedBy, count(*) FROM t GROUP BY 1").fetchall())
    rows = draw(con, "t", n)

    asked = 0
    results = []
    for i, (claim_id, importer, text, title, work) in enumerate(rows):
        if asked:
            time.sleep(PAUSE_S)
        asked += 1
        status, record, wrong = record_of(work, answers)
        abstract = rebuild(record.get("abstract_inverted_index")) if record is not None else None
        result = wrong or outcome(text, title, abstract)
        results.append(dict(claimId=claim_id, importer=importer, work=work, httpStatus=status or "", textChars=len(text),
                            titleChars=len(title), abstractChars=len(abstract) if abstract is not None else "",
                            commonOpeningChars=common_opening(text, abstract) if abstract is not None else "",
                            similarityToOpening=f"{similarity(text, abstract):.3f}" if abstract is not None else "", outcome=result))
        print(f"{i + 1:>3}/{len(rows)}  {importer:<22} {result}", flush=True)

    title_results = []
    title_rows = draw(con, "same", nt)
    for i, (claim_id, importer, text, title, work) in enumerate(title_rows):
        if asked:
            time.sleep(PAUSE_S)
        asked += 1
        status, record, wrong = record_of(work, answers)
        abstract = rebuild(record.get("abstract_inverted_index")) if record is not None else None
        result = wrong or ("record_has_no_abstract" if abstract is None else "record_has_an_abstract")
        title_results.append(dict(claimId=claim_id, importer=importer, work=work, httpStatus=status or "", titleChars=len(title),
                                  abstractChars=len(abstract) if abstract is not None else "", outcome=result))
        print(f"{i + 1:>3}/{len(title_rows)}  {importer:<22} text is the title: {result}", flush=True)

    write_csv(args.out, FIELDS, results)
    print("population:", ", ".join(f"{k} {v:,}" for k, v in sorted(population.items())))
    print("sample:", len(results), "·", tally_line(results))
    print("written:", os.path.relpath(args.out, root))
    if title_rows:
        write_csv(args.titles_out, TITLE_FIELDS, title_results)
        print("claims whose text is the title:", len(title_results), "·", tally_line(title_results))
        print("written:", os.path.relpath(args.titles_out, root))


if __name__ == "__main__":
    main()
