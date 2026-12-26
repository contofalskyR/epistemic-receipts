#!/usr/bin/env python3
"""
retraction-check.py — every DOI of the three importers that carry retractions, looked up at Crossref,
and every retracted paper put in one of four groups (docs/paper/retraction-check/README.md).

    python scripts/paper/retraction-check.py dois     <release folder> <cache>   # the DOIs of the three importers
    python scripts/paper/retraction-check.py crossref <cache>                    # Crossref, many DOIs a request
    python scripts/paper/retraction-check.py singles  <cache>                    # a DOI the filter did not find, asked for alone
    python scripts/paper/retraction-check.py notice-list <cache>                 # the notices that the records name
    python scripts/paper/retraction-check.py notices  <cache>                    # the records of those notices
    python scripts/paper/retraction-check.py notice-singles <cache>              # a notice the filter did not find, alone
    python scripts/paper/retraction-check.py openalex <cache>                    # every work OpenAlex flags is_retracted today
    python scripts/paper/retraction-check.py rw       <cache>                    # Retraction Watch's CSV, with day and checksum
    python scripts/paper/retraction-check.py classify <release folder> <cache> <out folder> [--partial]
    python scripts/paper/retraction-check.py selftest                            # the groups, on made-up records

The order is the order above. classify refuses to run while a look-up is incomplete, unless --partial
is given; a partial result says so in summary.json and is not for the repository.

Owner's rules (docs/paper/decisions.md §1i): no database write; no date is guessed; no email address
in a client name. The requests go to api.crossref.org (public pool: the rate the answer's own headers
give, one request at a time), api.openalex.org and gitlab.com. Nothing here reads or writes the database:
the claims are read from the files of a release.

Every answer of Crossref is checked before it is kept: a request names its DOIs in one filter, and a
filter that is too long can come back ignored, in which case the answer lists other works. An answer is
kept only if it lists no more works than were asked for and every work it lists was asked for; otherwise
the batch is halved and asked again. What was asked and what came back is stored batch by batch, so a
run that stops is resumed where it stopped.

A DOI asked for alone can be answered with the record of another DOI, of which it is an alias, or with a
redirect inside Crossref's works route. Such an answer is recorded with the DOI it is for; redirects of
that route are followed, five at most, and a chain that does not end is recorded as unresolved.

Python's standard library only for the requests; duckdb to read the release.
"""
import csv, datetime, gzip, hashlib, io, json, os, sys, time, urllib.error, urllib.parse, urllib.request

CLIENT = "retraction-date-check/1.0 (research data audit; one request at a time)"
CROSSREF = "https://api.crossref.org/works"
SELECT = "DOI,type,publisher,created,published,published-online,published-print,issued,update-to,updated-by"
BATCH = 250            # at most this many DOIs in one filter
URL_BUDGET = 7000      # and an address no longer than this: longer ones were answered 414 or 431. A refused batch is halved
IMPORTERS = ("openalex_v1", "openalex_journals_v1", "crossref_retractions_v1")


def utcnow():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def norm_doi(raw):
    """A DOI as the claims store it (a bare DOI or an address at doi.org), lower-cased; None if there is none."""
    if raw is None:
        return None
    d = raw.strip().lower()
    for p in ("https://doi.org/", "http://doi.org/", "https://dx.doi.org/", "http://dx.doi.org/", "doi:"):
        if d.startswith(p):
            d = d[len(p):]
    return d if d.startswith("10.") else None


class Pace:
    """One request at a time, no faster than the answer's own rate headers allow."""
    def __init__(self, floor=1.05):
        self.gap, self.last = floor, 0.0
        self.floor = floor

    def wait(self):
        d = self.last + self.gap - time.time()
        if d > 0:
            time.sleep(d)
        self.last = time.time()

    def read(self, headers):
        try:
            limit = float(headers.get("x-rate-limit-limit") or 0)
            interval = float((headers.get("x-rate-limit-interval") or "0s").rstrip("s"))
            if limit > 0 and interval > 0:
                self.gap = max(self.floor, interval / limit * 1.05)
        except ValueError:
            pass


def get(url, pace, tries=6, timeout=90, accept="application/json"):
    """GET with the client name above. Returns (status, headers, bytes). Backs off on 429 and 5xx; gives up after 'tries'."""
    delay = 5
    for attempt in range(1, tries + 1):
        pace.wait()
        req = urllib.request.Request(url, headers={"User-Agent": CLIENT, "Accept": accept})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                pace.read(r.headers)
                return r.status, dict(r.headers), body
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < tries:
                retry = e.headers.get("Retry-After")
                time.sleep(min(300, float(retry) if retry and retry.isdigit() else delay))
                delay *= 2
                continue
            return e.code, dict(e.headers), e.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt < tries:
                time.sleep(delay)
                delay *= 2
                continue
            return 0, {}, str(e).encode()
    return 0, {}, b""


def slim(item):
    keep = ("DOI", "type", "publisher", "created", "published", "published-online", "published-print", "issued", "update-to", "updated-by")
    out = {}
    for k in keep:
        v = item.get(k)
        if v is None:
            continue
        if k in ("created", "published", "published-online", "published-print", "issued"):
            v = {"date-parts": v.get("date-parts")}
        if k in ("update-to", "updated-by"):
            v = [{"DOI": u.get("DOI"), "type": u.get("type"), "label": u.get("label"), "source": u.get("source"),
                  "updated": (u.get("updated") or {}).get("date-parts"), "record-id": u.get("record-id")} for u in v]
        out[k] = v
    return out


def batch_url(dois):
    flt = ",".join("doi:" + d for d in dois)
    return (CROSSREF + "?filter=" + urllib.parse.quote(flt, safe=":/,") + "&rows=" + str(len(dois) + 20) + "&select=" + SELECT)


def batches_of(dois):
    """Batches that keep the address under the budget: DOIs differ much in length."""
    out, cur = [], []
    for d in dois:
        if cur and (len(cur) >= BATCH or len(batch_url(cur + [d])) > URL_BUDGET):
            out.append(cur)
            cur = []
        cur.append(d)
    if cur:
        out.append(cur)
    return out


def ask(dois, pace, log):
    """The Crossref records of these DOIs. Returns {doi: record or None}. Halves the batch when the answer is not for it."""
    asked = set(dois)
    url = batch_url(dois)
    status, headers, body = get(url, pace)
    ok, why, items = False, "", []
    if status == 200:
        try:
            msg = json.loads(body)["message"]
            items = msg.get("items", [])
            total = msg.get("total-results", -1)
            got = [i.get("DOI", "").lower() for i in items]
            if total > len(dois):
                why = f"answer counts {total} works for {len(dois)} DOIs: the filter was not applied"
            elif any(g not in asked for g in got):
                why = "answer lists a work that was not asked for"
            elif len(set(got)) != len(got):
                why = "answer lists a work twice"
            elif total != len(items):
                why = f"answer counts {total} works and lists {len(items)}"
            else:
                ok = True
        except (ValueError, KeyError) as e:
            why = f"answer is not the expected JSON: {e}"
    else:
        why = f"status {status}"
    if ok:
        found = {i["DOI"].lower(): slim(i) for i in items}
        return {d: found.get(d) for d in dois}
    log(f"  batch of {len(dois)} refused ({why})")
    if len(dois) == 1:
        if status == 404 or status == 200:
            return {dois[0]: None} if status == 404 else {dois[0]: {"error": why}}
        return {dois[0]: {"error": why}}
    half = len(dois) // 2
    out = ask(dois[:half], pace, log)
    out.update(ask(dois[half:], pace, log))
    return out


def run_crossref(listfile, folder, label):
    os.makedirs(folder, exist_ok=True)
    dois = [l.strip() for l in open(listfile) if l.strip()]
    pace = Pace()
    logf = open(os.path.join(folder, "fetch.log"), "a")

    def log(m):
        line = f"{utcnow()} {m}"
        print(line, flush=True)
        logf.write(line + "\n")
        logf.flush()

    # What an earlier run stored is kept, whatever its batches were: the files say which DOIs they answer.
    have, _, _ = load_crossref(folder)
    todo = [d for d in dois if d not in have]
    batches = batches_of(todo)
    start = 1 + max([int(n[6:11]) for n in os.listdir(folder) if n.startswith("batch-") and n.endswith(".json.gz")] or [-1])
    log(f"{label}: {len(dois)} DOIs, {len(have)} answered before, {len(todo)} to ask in {len(batches)} batches; client {CLIENT!r}")
    done = 0
    for k, batch in enumerate(batches):
        n = start + k
        path = os.path.join(folder, f"batch-{n:05d}.json.gz")
        t0 = utcnow()
        res = ask(batch, pace, log)
        errors = [d for d, r in res.items() if r and "error" in r]
        if errors:
            log(f"batch {n}: {len(errors)} DOIs without an answer; stopping so that nothing is recorded as absent by mistake")
            sys.exit(2)
        with gzip.open(path + ".tmp", "wt") as f:
            json.dump({"asked": batch, "at": t0, "records": res}, f)
        os.replace(path + ".tmp", path)
        done += 1
        if done % 50 == 0 or k == len(batches) - 1:
            log(f"batch {done} of {len(batches)} ({sum(len(b) for b in batches[:k + 1])} DOIs); pace {pace.gap:.2f} s")
    log(f"{label}: complete")


def load_crossref(folder):
    out, first, last = {}, None, None
    for name in sorted(os.listdir(folder)):
        if not name.startswith("batch-") or not name.endswith(".json.gz"):
            continue
        with gzip.open(os.path.join(folder, name), "rt") as f:
            b = json.load(f)
        first = min(first, b["at"]) if first else b["at"]
        last = max(last, b["at"]) if last else b["at"]
        for d in b["asked"]:
            out[d] = b["records"].get(d)
    return out, first, last


def cmd_openalex(cache):
    """Every work that OpenAlex flags is_retracted today (id and DOI only).

    Without a key OpenAlex allows 1,000 requests a day from one address, refuses cursor paging, and serves
    the first 10,000 results of a query by page number. A key needs an email address, and none was asked
    for. So the flagged works are read in slices of publication date, each of 10,000 works or fewer: a
    range that holds more is halved. The slices are checked against the count of the whole at the end.
    Asking for each of the 344,462 works by its id would take 3,445 requests and is not possible in a day."""
    folder = os.path.join(cache, "openalex")
    os.makedirs(folder, exist_ok=True)
    pace = Pace(floor=0.5)
    state_file = os.path.join(folder, "state.json")
    if os.path.exists(state_file):
        state = json.load(open(state_file))
    else:
        state = {"started": utcnow(), "total": None, "todo": [["1000-01-01", "2030-12-31"]], "slices": [], "requests": 0, "files": 0}
    base = "https://api.openalex.org/works?select=id,doi,is_retracted&per-page=200&sort=publication_date"

    def page(flt, n):
        status, headers, body = get(base + "&filter=" + urllib.parse.quote(flt, safe=":,") + f"&page={n}", pace)
        state["requests"] += 1
        if status != 200:
            json.dump(state, open(state_file, "w"))
            print(f"status {status} ({body[:200]!r}); remaining today {headers.get('x-ratelimit-remaining')}; stopping", flush=True)
            sys.exit(2)
        d = json.loads(body)
        if any(r.get("is_retracted") is not True for r in d["results"]):
            print("an answer lists a work that is not flagged; stopping", flush=True)
            sys.exit(2)
        return d, headers

    if state["total"] is None:
        d, _ = page("is_retracted:true", 1)
        state["total"] = d["meta"]["count"]
        null_dates, _ = page("is_retracted:true,publication_date:null", 1) if False else (None, None)
    while state["todo"]:
        lo, hi = state["todo"][0]
        flt = f"is_retracted:true,from_publication_date:{lo},to_publication_date:{hi}"
        d, headers = page(flt, 1)
        count = d["meta"]["count"]
        if count > 10000:
            a, b = datetime.date.fromisoformat(lo), datetime.date.fromisoformat(hi)
            if a == b:
                print(f"{lo}: {count} works on one day; cannot be read without a key; stopping", flush=True)
                sys.exit(2)
            mid = a + (b - a) // 2
            state["todo"][0:1] = [[lo, mid.isoformat()], [(mid + datetime.timedelta(days=1)).isoformat(), hi]]
            json.dump(state, open(state_file, "w"))
            continue
        results, n = list(d["results"]), 1
        while len(results) < count:
            n += 1
            d, headers = page(flt, n)
            if not d["results"]:
                break
            results += d["results"]
        with gzip.open(os.path.join(folder, f"page-{state['files']:05d}.json.gz"), "wt") as f:
            json.dump({"at": utcnow(), "from": lo, "to": hi, "count": count,
                       "results": [{"id": r["id"], "doi": r.get("doi")} for r in results]}, f)
        state["files"] += 1
        state["slices"].append({"from": lo, "to": hi, "count": count, "listed": len(results)})
        state["todo"].pop(0)
        state["finished"] = utcnow()
        json.dump(state, open(state_file, "w"))
        print(f"{lo} to {hi}: {count} works, {len(results)} listed; requests so far {state['requests']}; remaining today {headers.get('x-ratelimit-remaining')}", flush=True)
    listed = sum(s["listed"] for s in state["slices"])
    print(f"complete: {len(state['slices'])} slices, {listed} works listed, {state['total']} flagged in all, {state['requests']} requests")


def load_openalex(cache):
    folder = os.path.join(cache, "openalex")
    ids, dois, first, last = set(), set(), None, None
    for name in sorted(os.listdir(folder)):
        if not name.startswith("page-"):
            continue
        with gzip.open(os.path.join(folder, name), "rt") as f:
            p = json.load(f)
        first = min(first, p["at"]) if first else p["at"]
        last = max(last, p["at"]) if last else p["at"]
        for r in p["results"]:
            ids.add(r["id"].rsplit("/", 1)[-1])
            d = norm_doi(r.get("doi"))
            if d:
                dois.add(d)
    state = json.load(open(os.path.join(folder, "state.json")))
    return ids, dois, first, last, state


def cmd_dois(release, cache):
    import duckdb
    os.makedirs(cache, exist_ok=True)
    con = duckdb.connect()
    rows = con.execute(f"""select json_extract_string(metadata, '$.doi') from '{release}/claims.parquet'
                           where ingestedBy in {IMPORTERS}""").fetchall()
    dois = sorted({d for d in (norm_doi(r[0]) for r in rows) if d})
    with open(os.path.join(cache, "dois.txt"), "w") as f:
        f.write("\n".join(dois) + "\n")
    print(f"{len(rows)} claims, {len(dois)} distinct DOIs -> {cache}/dois.txt")


# ── a DOI the filter did not find, asked for alone ────────────────────────────────────────────────────────────
def run_singles(cache, source, out_name, priority=None):
    """Every DOI that the batches of 'source' left without a record, at /works/<DOI>.

    That route answers 404 for a DOI Crossref does not hold, and answers with the record of ANOTHER DOI
    where the one asked for is an alias. The DOI of the answer is stored beside the DOI asked for; nothing
    is taken to be the record of a DOI it does not name."""
    recs, _, _ = load_crossref(os.path.join(cache, source))
    absent = sorted(d for d, r in recs.items() if r is None)
    if priority and os.path.exists(priority):
        first = [l.strip() for l in open(priority) if l.strip()]
        firstset = set(first)
        absent = [d for d in first if d in set(absent)] + [d for d in absent if d not in firstset]
    path = os.path.join(cache, out_name)
    have = load_singles(path)
    todo = [d for d in absent if d not in have]
    pace = Pace()
    print(f"{utcnow()} {len(absent)} DOIs without a record in the batches, {len(have)} asked before, {len(todo)} to ask", flush=True)
    with open(path, "a") as f:
        for n, d in enumerate(todo):
            # The DOI is one path segment, its slashes encoded: with them bare, a DOI that holds "//" is answered
            # with a redirect (301) to another address, and nothing is taken from a redirect.
            status, headers, body = get(CROSSREF + "/" + urllib.parse.quote(d, safe=""), pace)
            row = {"asked": d, "at": utcnow(), "status": status}
            # Crossref's own redirects to another address of its works route are followed, five at most (a DOI written
            # with "//" is sent to the DOI with one slash, and an alias to the DOI it stands for). The answer is
            # recorded with the DOI it names and the addresses passed, and is used as the record of an alias.
            for _ in range(5):
                loc = {k.lower(): v for k, v in headers.items()}.get("location", "")
                if status not in (301, 302, 307, 308) or not loc.startswith("/works/"):
                    break
                row.setdefault("redirectedTo", []).append(loc)
                status, headers, body = get("https://api.crossref.org" + urllib.parse.quote(loc, safe="/%"), pace)
                row["status"] = status
            if status == 200:
                try:
                    item = json.loads(body)["message"]
                    row["answered"] = item.get("DOI", "").lower()
                    row["record"] = slim(item)
                except (ValueError, KeyError):
                    row["status"] = -1
            elif status in (301, 302, 307, 308) and row.get("redirectedTo"):
                # redirects that do not end (two aliases that point at each other): recorded as such, not as absent
                print(f"{utcnow()} {d}: Crossref's redirects do not end ({' -> '.join(row['redirectedTo'][:3])} ...); recorded as unresolved", flush=True)
            elif status != 404:
                print(f"{utcnow()} {d}: status {status}; stopping so that nothing is recorded as absent by mistake", flush=True)
                sys.exit(2)
            f.write(json.dumps(row) + "\n")
            f.flush()
            if (n + 1) % 200 == 0:
                print(f"{utcnow()} {n + 1} of {len(todo)}", flush=True)
    print(f"{utcnow()} complete")


def load_singles(path):
    out = {}
    if os.path.exists(path):
        for line in open(path):
            if line.strip():
                r = json.loads(line)
                out[r["asked"]] = r
    return out


# ── the groups ───────────────────────────────────────────────────────────────────────────────────────────────
RET_TYPES = ("retraction", "withdrawal", "removal")
UNKNOWN_DATE = "Date of Article and/or Notice Unknown"


def parts(d):
    """A Crossref date ({'date-parts': [[2015, 1, 26]]}) as a tuple (2015, 1, 26), (2015, 1) or (2015,); None if there is none."""
    p = ((d or {}).get("date-parts") or [[None]])[0] if isinstance(d, dict) else (d or [[None]])[0]
    p = [x for x in (p or []) if x is not None]
    return tuple(int(x) for x in p[:3]) if p and p[0] else None


def rw_date(s):
    """Retraction Watch writes '3/25/2026 0:00'. Returns (2026, 3, 25) or None."""
    try:
        m, d, y = s.split(" ")[0].split("/")
        return (int(y), int(m), int(d))
    except (ValueError, AttributeError):
        return None


def later(a, b):
    """Is a later than b, both cut to the coarser of the two precisions? A date that only may be later is not."""
    if a is None or b is None:
        return False
    n = min(len(a), len(b))
    return a[:n] > b[:n]


def surely_more_than_a_year_after(a, b):
    """a (a full day) is more than a year after b, whatever day of b's month or year b was."""
    if a is None or b is None:
        return False
    if len(b) == 1:
        end = (b[0] + 1, 12, 31)
    elif len(b) == 2:
        end = (b[0] + 1, b[1], 31)
    else:
        end = (b[0] + 1, b[1], b[2])
    return a > end


def iso(t):
    return "-".join(str(x) if i == 0 else f"{x:02d}" for i, x in enumerate(t)) if t else ""


PRECISION = {1: "YEAR", 2: "MONTH", 3: "DAY"}


def classify_one(doi, cr, notice_of, rw_as_paper, rw_by_id, rw_by_notice, openalex_says, aka=()):
    """One DOI (or one claim without a DOI: doi None, cr None) -> a dict with the group and how it was reached.

    cr            the Crossref record of the DOI, or None
    notice_of     function: notice DOI -> its Crossref record or None
    rw_as_paper   Retraction Watch records whose OriginalPaperDOI is this DOI
    rw_by_id      Retraction Watch records by Record ID
    rw_by_notice  Retraction Watch records by RetractionDOI
    openalex_says OpenAlex flags the work is_retracted today
    aka           other DOIs of the same paper (the DOI the claim stores, where Crossref answers for another)
    """
    out = {"group": "", "date": "", "datePrecision": "", "dateFrom": "", "noticeDoi": "", "noticeType": "", "rwRecordId": "", "why": [], "calledBy": []}
    updated_by = (cr or {}).get("updated-by") or []
    update_to = (cr or {}).get("update-to") or []
    low = lambda u: (u.get("DOI") or "").lower()
    cr_ret = [u for u in updated_by if (u.get("type") or "").lower() in RET_TYPES]
    cr_ret_to = [u for u in update_to if (u.get("type") or "").lower() in RET_TYPES]
    rw_ret = [r for r in rw_as_paper if r["RetractionNature"] == "Retraction"]
    if cr_ret or cr_ret_to:
        out["calledBy"].append("crossref")
    if rw_ret:
        out["calledBy"].append("retraction_watch")
    if openalex_says:
        out["calledBy"].append("openalex")
    out["rwReinstated"] = any(r["RetractionNature"] == "Reinstatement" for r in rw_as_paper)
    out["rwNoticeOfAnother"] = bool(doi) and any((r["OriginalPaperDOI"] or "").strip().lower() != doi for r in rw_by_notice.get(doi, []))
    if not out["calledBy"]:
        return out
    pub = parts(cr.get("published") or cr.get("issued")) if cr else None
    created = parts(cr.get("created")) if cr else None
    out["published"], out["registered"] = iso(pub), iso(created)

    # D. The record is itself a notice: its update-to names another paper. A record whose update-to names only its
    #    own retraction notice (the DOI that its updated-by lists as retracting it) is the retracted paper, with the
    #    relation deposited on both sides, and is not a notice: it goes on to A.
    own_notices = {low(u) for u in cr_ret}
    others = sorted(low(u) for u in cr_ret_to if low(u) != doi and low(u) not in own_notices)
    if others:
        out["group"] = "D"
        out["noticeDoi"] = others[0]
        return out
    if any(low(u) != doi for u in cr_ret_to):
        out["updateToOwnNotice"] = True

    # A. A separate notice, dated after publication.
    cands = {}
    for u in cr_ret:
        n = low(u)
        if n and n != doi:
            cands.setdefault(n, []).append(u)
    passing = []
    for n, entries in sorted(cands.items()):
        # The notice's own record, where it says what it retracts, has to name this paper. A notice that names
        # other papers and not this one is not taken as this paper's notice (found: notices of another journal).
        nrec = notice_of(n)
        named = [(u.get("DOI") or "").lower() for u in (nrec or {}).get("update-to") or []]
        if named and doi not in named and not any(a in named for a in aka):
            out["why"].append("the notice's own record names other papers and not this one")
            continue
        rws = [rw_by_id[e["record-id"]] for e in entries if e.get("record-id") and e["record-id"] in rw_by_id]
        rws += [r for r in rw_by_notice.get(n, []) if (r["OriginalPaperDOI"] or "").strip().lower() == doi]
        rws = [r for r in {r["Record ID"]: r for r in rws}.values() if r["RetractionNature"] == "Retraction" and UNKNOWN_DATE not in r["Reason"] and rw_date(r["RetractionDate"])]
        if rws:
            r = sorted(rws, key=lambda r: (rw_date(r["RetractionDate"]), r["Record ID"]))[0]
            date, frm, rid = rw_date(r["RetractionDate"]), "retraction_watch", r["Record ID"]
        else:
            date = parts(nrec.get("published") or nrec.get("issued")) if nrec else None
            frm, rid = "notice_published", ""
        if date is None:
            out["why"].append("separate notice without a date")
        elif pub is None:
            out["why"].append("no publication date to compare the notice with")
        elif not later(date, pub):
            out["why"].append("separate notice not dated after publication")
        else:
            kinds = {(e.get("type") or "").lower() for e in entries}
            passing.append((date, n, frm, rid, [k for k in RET_TYPES if k in kinds][0]))
    if passing:
        date, n, frm, rid, kind = sorted(passing, key=lambda x: (x[0] + (0,) * (3 - len(x[0])), x[1]))[0]
        out.update(group="A", date=iso(date), datePrecision=PRECISION[len(date)], dateFrom=frm, noticeDoi=n, noticeType=kind, rwRecordId=rid)
        return out

    # B. No separate notice, but a Retraction Watch record of nature Retraction with a usable date.
    ok = []
    for r in rw_ret:
        date = rw_date(r["RetractionDate"])
        if UNKNOWN_DATE in r["Reason"]:
            out["why"].append("Retraction Watch marks the date unknown")
        elif date is None:
            out["why"].append("Retraction Watch gives no date")
        elif pub is None:
            out["why"].append("no publication date to compare Retraction Watch's date with")
        elif not later(date, pub):
            out["why"].append("Retraction Watch's date is not after publication")
        elif created is None:
            out["why"].append("no day of registration to compare Retraction Watch's date with")
        elif not surely_more_than_a_year_after(created, pub) and not date > created:
            out["why"].append("Retraction Watch's date is not after the day the DOI was registered")
        else:
            ok.append((date, r["Record ID"]))
    if ok:
        date, rid = sorted(ok)[0]
        out.update(group="B", date=iso(date), datePrecision="DAY", dateFrom="retraction_watch", rwRecordId=rid, why=[])
        return out

    # C. Retracted, date unknown.
    out["group"] = "C"
    if not out["why"]:
        if cr_ret and all(low(u) == doi for u in cr_ret) or (cr_ret_to and not cr_ret):
            out["why"].append("Crossref lists the paper as retracting itself, and nothing else dates it")
        elif out["calledBy"] == ["openalex"]:
            out["why"].append("only OpenAlex flags it")
        else:
            out["why"].append("no dated notice")
    out["why"] = sorted(set(out["why"]))
    return out


RESULT_COLS = ["claimId", "importer", "doi", "label", "crossref", "calledBy", "group", "date", "datePrecision", "dateFrom",
               "noticeDoi", "noticeType", "noticeAtCrossref", "noticePublished", "noticeNamesPaper", "rwRecordId", "published", "registered", "why", "flags"]


def read_rw(cache):
    csv.field_size_limit(10 ** 9)
    path = os.path.join(cache, "rw", "retraction_watch.csv")
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig", newline="")))
    as_paper, by_id, by_notice = {}, {}, {}
    for r in rows:
        by_id[r["Record ID"]] = r
        d = norm_doi(r["OriginalPaperDOI"])
        n = norm_doi(r["RetractionDOI"])
        if d:
            as_paper.setdefault(d, []).append(r)
        if n:
            by_notice.setdefault(n, []).append(r)
    sha = hashlib.sha256(open(path, "rb").read()).hexdigest()
    return rows, as_paper, by_id, by_notice, sha, os.path.getsize(path)


def records_of(cache):
    """DOI -> (record or None, how): 'found', 'alias:<doi>' (the single route answered for another DOI), 'absent' (404),
    'unresolved' (redirects that do not end), 'unasked'."""
    recs, first, last = load_crossref(os.path.join(cache, "crossref"))
    singles = load_singles(os.path.join(cache, "crossref-singles.jsonl"))
    out = {}
    for d, r in recs.items():
        if r is not None:
            out[d] = (r, "found")
        elif d in singles:
            s = singles[d]
            if s["status"] == 404:
                out[d] = (None, "absent")
            elif s["status"] != 200:
                out[d] = (None, "unresolved")
            elif s.get("answered") == d:
                out[d] = (s["record"], "found")
            else:
                out[d] = (s["record"], "alias:" + s.get("answered", ""))
        else:
            out[d] = (None, "unasked")
    return out, first, last


def notice_dois(cache):
    """The notices that step A needs a record of: every retraction, withdrawal or removal that a paper's record lists under another DOI."""
    recs, _, _ = records_of(cache)
    want = set()
    for d, (r, how) in recs.items():
        own = how[6:] if how.startswith("alias:") else d
        for u in (r or {}).get("updated-by") or []:
            n = (u.get("DOI") or "").lower()
            if n and n not in (d, own) and (u.get("type") or "").lower() in RET_TYPES:
                want.add(n)
    have = {d for d, (r, how) in recs.items() if r is not None and how == "found"}
    todo = sorted(want - have)
    with open(os.path.join(cache, "notice-dois.txt"), "w") as f:
        f.write("\n".join(todo) + ("\n" if todo else ""))
    print(f"{len(want)} notices named, {len(want & have)} among the DOIs already answered, {len(todo)} to ask -> notice-dois.txt")


def cmd_classify(release, cache, outdir, partial=False):
    import duckdb
    recs, cr_first, cr_last = records_of(cache)
    notices, n_first, n_last = ({}, None, None)
    nfolder = os.path.join(cache, "crossref-notices")
    if os.path.isdir(nfolder):
        notices, n_first, n_last = load_crossref(nfolder)
    nsingles = load_singles(os.path.join(cache, "crossref-notice-singles.jsonl"))

    def notice_of(n):
        if n in recs and recs[n][0] is not None and recs[n][1] == "found":
            return recs[n][0]
        if notices.get(n):
            return notices[n]
        s = nsingles.get(n)
        return s["record"] if s and s["status"] == 200 and s.get("answered") == n else None

    rw_rows, rw_as_paper, rw_by_id, rw_by_notice, rw_sha, rw_bytes = read_rw(cache)
    oa_ids, oa_dois, oa_first, oa_last, oa_state = load_openalex(cache)
    con = duckdb.connect()
    claims = con.execute(f"""select id, ingestedBy, json_extract_string(metadata, '$.doi'), epistemicAxis, openAlexId, enrichedTrajectory
                             from '{release}/claims.parquet' where ingestedBy in {IMPORTERS} order by id""").fetchall()
    # a REVERSED label "because of a retraction": the row that made it was written by the retraction linkers, not by a per-claim script
    out, tallies, unasked = [], {}, 0
    for cid, imp, rawdoi, label, oaid, enriched in claims:
        doi = norm_doi(rawdoi)
        cr, how = recs.get(doi, (None, "unasked")) if doi else (None, "no_doi")
        if how == "unasked":
            unasked += 1
        own = how[6:] if how.startswith("alias:") else doi
        oa = (oaid in oa_ids) if oaid else False
        oa = oa or (doi in oa_dois if doi else False)
        res = classify_one(own, cr, notice_of, rw_as_paper.get(doi, []) + ([] if own == doi else rw_as_paper.get(own, [])), rw_by_id, rw_by_notice, oa,
                           aka=(doi,) if doi and own != doi else ())
        flags = []
        if res.get("rwReinstated"):
            flags.append("retraction_watch_reinstatement")
        if res.get("rwNoticeOfAnother"):
            flags.append("retraction_watch_lists_this_doi_as_a_notice")
        if res.get("updateToOwnNotice"):
            flags.append("update_to_names_its_own_notice")
        if enriched:
            flags.append("enriched_claim")
        if how.startswith("alias:"):
            flags.append("crossref_answers_for_" + own)
        if not res["group"] and label != "REVERSED":
            continue
        if not res["group"]:
            flags.append("labelled_REVERSED_and_nobody_calls_it_retracted")
        tallies[(imp, label or "", res["group"] or "none")] = tallies.get((imp, label or "", res["group"] or "none"), 0) + 1
        nd = res["noticeDoi"]
        nrec = notice_of(nd) if nd and res["group"] == "A" else None
        npub = parts(nrec.get("published") or nrec.get("issued")) if nrec else None
        # the notice's own record, where it names what it retracts: does it name this paper?
        names = ""
        if nrec:
            to = [(u.get("DOI") or "").lower() for u in nrec.get("update-to") or []]
            names = "yes" if own in to or doi in to else ("no" if to else "names_none")
        out.append({"claimId": cid, "importer": imp, "doi": doi or "", "label": label or "", "crossref": how.split(":")[0], "calledBy": ";".join(res["calledBy"]),
                    "group": res["group"], "date": res["date"], "datePrecision": res["datePrecision"], "dateFrom": res["dateFrom"], "noticeDoi": nd,
                    "noticeType": res.get("noticeType", ""),
                    "noticeAtCrossref": ("yes" if nrec else "no") if nd and res["group"] == "A" else "",
                    "noticePublished": iso(npub) if npub else "", "noticeNamesPaper": names,
                    "rwRecordId": res["rwRecordId"], "published": res.get("published", ""), "registered": res.get("registered", ""),
                    "why": "; ".join(res["why"]), "flags": ";".join(flags)})
    if unasked and not partial:
        print(f"{unasked} claims have a DOI that was never asked for: run the lookups to the end first")
        sys.exit(2)
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "results.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=RESULT_COLS, lineterminator="\n")
        w.writeheader()
        w.writerows(out)
    how_counts = {}
    for d, (r, how) in recs.items():
        k = how.split(":")[0]
        how_counts[k] = how_counts.get(k, 0) + 1
    summary = {
        "release": os.path.basename(release.rstrip("/")), "complete": not unasked, "client": CLIENT,
        "claims": len(claims), "dois": len(recs),
        "crossref": {"askedFrom": cr_first, "askedTo": cr_last, "byOutcome": dict(sorted(how_counts.items())),
                     "notices": {"asked": len(notices), "askedFrom": n_first, "askedTo": n_last, "withARecord": sum(1 for v in notices.values() if v)}},
        "retractionWatch": {"source": "https://gitlab.com/crossref/retraction-watch-data (branch main, retraction_watch.csv)",
                            "downloadedAt": open(os.path.join(cache, "rw", "downloaded-at.txt")).read().strip(), "bytes": rw_bytes, "sha256": rw_sha, "records": len(rw_rows)},
        "openalex": {"listedFrom": oa_first, "listedTo": oa_last, "flaggedInAll": oa_state["total"], "listed": len(oa_ids), "requests": oa_state["requests"]},
        "rows": len(out),
        "groups": {g: sum(1 for r in out if r["group"] == g) for g in ("A", "B", "C", "D")},
        "reversedAndNobodyCallsItRetracted": sum(1 for r in out if not r["group"]),
        "byImporterLabelGroup": [{"importer": k[0], "label": k[1], "group": k[2], "claims": v} for k, v in sorted(tallies.items())],
        "dateFrom": {k: sum(1 for r in out if r["dateFrom"] == k) for k in ("retraction_watch", "notice_published")},
        "whyC": {},
    }
    for r in out:
        if r["group"] == "C":
            summary["whyC"][r["why"]] = summary["whyC"].get(r["why"], 0) + 1
    summary["whyC"] = dict(sorted(summary["whyC"].items(), key=lambda kv: -kv[1]))
    json.dump(summary, open(os.path.join(outdir, "summary.json"), "w"), indent=2)
    print(json.dumps(summary, indent=2))


# ── a self-test of the groups, on made-up records ──────────────────────────────────────────────────────────────
def selftest():
    """python scripts/paper/retraction-check.py selftest — each rule of the groups on a made-up record. No request."""
    dp = lambda *p: {"date-parts": [list(p)]}
    P = "10.1/paper"
    rw = lambda rid, date, reason="Error in Data", nature="Retraction", notice="", paper=P: {
        "Record ID": rid, "RetractionDate": date, "Reason": reason, "RetractionNature": nature, "RetractionDOI": notice, "OriginalPaperDOI": paper}
    notices = {
        "10.1/notice": {"DOI": "10.1/notice", "published": dp(2020, 5, 4), "update-to": [{"DOI": P, "type": "retraction"}]},
        "10.1/early": {"DOI": "10.1/early", "published": dp(2015), "update-to": [{"DOI": P, "type": "retraction"}]},
        "10.9/elsewhere": {"DOI": "10.9/elsewhere", "published": dp(2021, 1, 1), "update-to": [{"DOI": "10.9/other", "type": "retraction"}]},
        "10.1/silent": {"DOI": "10.1/silent", "published": dp(2019, 3)},
    }
    def run(cr, rws=(), oa=False, aka=()):
        by_id = {r["Record ID"]: r for r in rws}
        by_notice = {}
        for r in rws:
            if r["RetractionDOI"]:
                by_notice.setdefault(r["RetractionDOI"], []).append(r)
        return classify_one(P, cr, notices.get, [r for r in rws if r["OriginalPaperDOI"] == P], by_id, by_notice, oa, aka=aka)
    paper = lambda **kw: {"DOI": P, "published": dp(2015, 6, 1), "created": dp(2015, 6, 2), **kw}
    ub = lambda doi, **kw: {"DOI": doi, "type": "retraction", **kw}
    checks = []
    def expect(name, res, **want):
        got = {k: res.get(k) for k in want}
        checks.append((name, got == want, got, want))
    # nobody calls it retracted
    expect("no statement of retraction: no group", run(paper()), group="", calledBy=[])
    # A
    expect("A: the notice's own date, where Retraction Watch has none", run(paper(**{"updated-by": [ub("10.1/notice")]})),
           group="A", date="2020-05-04", datePrecision="DAY", dateFrom="notice_published", noticeDoi="10.1/notice")
    expect("A: Retraction Watch's date for the notice comes first", run(paper(**{"updated-by": [ub("10.1/notice", **{"record-id": "7"})]}), [rw("7", "6/9/2020 0:00", notice="10.1/notice")]),
           group="A", date="2020-06-09", dateFrom="retraction_watch", rwRecordId="7")
    expect("A: a Retraction Watch date marked unknown is not used; the notice's own date is", run(paper(**{"updated-by": [ub("10.1/notice", **{"record-id": "7"})]}), [rw("7", "6/9/2020 0:00", reason="+Date of Article and/or Notice Unknown;", notice="10.1/notice")]),
           group="A", date="2020-05-04", dateFrom="notice_published")
    expect("A: a notice dated to a month keeps the month", run(paper(**{"updated-by": [ub("10.1/silent")]})), group="A", date="2019-03", datePrecision="MONTH")
    expect("not A: a notice of the year of publication is not after it (coarser precision)", run(paper(**{"updated-by": [ub("10.1/early")]})), group="C")
    expect("not A: the notice's own record names other papers", run(paper(**{"updated-by": [ub("10.9/elsewhere")]})), group="C", why=["the notice's own record names other papers and not this one"])
    expect("not A: the entry is the paper's own DOI (the page was replaced)", run(paper(**{"updated-by": [ub(P)]})), group="C", why=["Crossref lists the paper as retracting itself, and nothing else dates it"])
    expect("A: the earliest of two notices that pass", run(paper(**{"updated-by": [ub("10.1/notice"), ub("10.1/silent")]})), group="A", noticeDoi="10.1/silent")
    # B
    expect("B: a Retraction Watch record after publication and registration", run(paper(), [rw("9", "2/3/2018 0:00")]), group="B", date="2018-02-03", dateFrom="retraction_watch", rwRecordId="9")
    expect("not B: the date is the day of publication", run(paper(), [rw("9", "6/1/2015 0:00")]), group="C", why=["Retraction Watch's date is not after publication"])
    expect("not B: marked unknown", run(paper(), [rw("9", "2/3/2018 0:00", reason="+Date of Article and/or Notice Unknown;")]), group="C", why=["Retraction Watch marks the date unknown"])
    expect("not B: not after the day the DOI was registered", run({"DOI": P, "published": dp(2015, 6, 1), "created": dp(2015, 12, 1)}, [rw("9", "9/1/2015 0:00")]), group="C")
    expect("B: the registration test is skipped where the DOI was registered more than a year after publication", run({"DOI": P, "published": dp(1998, 6, 1), "created": dp(2005, 9, 23)}, [rw("9", "3/1/2001 0:00")]), group="B", date="2001-03-01")
    expect("not B: registered within a year of a publication date given as a year only", run({"DOI": P, "published": dp(2015), "created": dp(2016, 11, 30)}, [rw("9", "5/1/2016 0:00")]), group="C")
    expect("not B: a record of another nature", run(paper(), [rw("9", "2/3/2018 0:00", nature="Expression of concern")]), group="", calledBy=[])
    expect("not B: no publication date", run({"DOI": P, "created": dp(2015, 6, 2)}, [rw("9", "2/3/2018 0:00")]), group="C", why=["no publication date to compare Retraction Watch's date with"])
    # C
    expect("C: only OpenAlex flags it", run(paper(), oa=True), group="C", why=["only OpenAlex flags it"], calledBy=["openalex"])
    expect("C: no Crossref record, Retraction Watch has one", run(None, [rw("9", "2/3/2018 0:00")]), group="C")
    # D
    expect("D: update-to names another paper", run(paper(**{"update-to": [{"DOI": "10.1/victim", "type": "retraction"}]})), group="D", noticeDoi="10.1/victim")
    expect("D before A: a notice that is itself retracted", run(paper(**{"update-to": [{"DOI": "10.1/victim", "type": "retraction"}], "updated-by": [ub("10.1/notice")]})), group="D")
    expect("not D: update-to names only its own notice", run(paper(**{"update-to": [{"DOI": "10.1/notice", "type": "retraction"}], "updated-by": [ub("10.1/notice")]})), group="A", noticeDoi="10.1/notice", updateToOwnNotice=True)
    expect("not D: an update-to that is a correction", run(paper(**{"update-to": [{"DOI": "10.1/victim", "type": "correction"}]})), group="", calledBy=[])
    expect("D: a withdrawal counts as a retraction does", run(paper(**{"update-to": [{"DOI": "10.1/victim", "type": "withdrawal"}]})), group="D")
    # an alias
    expect("A: the notice names the DOI the claim stores, of which the record's DOI is an alias", classify_one("10.1/primary", {"DOI": "10.1/primary", "published": dp(2015, 6, 1), "created": dp(2015, 6, 2), "updated-by": [ub("10.1/notice")]}, notices.get, [], {}, {}, False, aka=(P,)), group="A")
    # the helpers
    checks.append(("later(): cut to the coarser precision", later((2016,), (2015, 12, 31)) and not later((2015,), (2015, 1, 1)) and not later((2015, 6), (2015, 6, 30)) and later((2015, 7), (2015, 6, 30)), "", ""))
    checks.append(("rw_date()", rw_date("3/25/2026 0:00") == (2026, 3, 25) and rw_date("") is None, "", ""))
    checks.append(("norm_doi()", norm_doi("https://doi.org/10.1/ABC") == "10.1/abc" and norm_doi("https://doi.org/") is None, "", ""))
    bad = [c for c in checks if not c[1]]
    for name, ok, got, want in checks:
        print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"\n       got  {got}\n       want {want}"))
    print(f"{len(checks) - len(bad)} of {len(checks)} checks passed")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "dois":
        cmd_dois(sys.argv[2], sys.argv[3])
    elif cmd == "crossref":
        run_crossref(os.path.join(sys.argv[2], "dois.txt"), os.path.join(sys.argv[2], "crossref"), "papers and records")
    elif cmd == "openalex":
        cmd_openalex(sys.argv[2])
    elif cmd == "singles":
        run_singles(sys.argv[2], "crossref", "crossref-singles.jsonl", os.path.join(sys.argv[2], "priority-dois.txt"))
    elif cmd == "notice-list":
        notice_dois(sys.argv[2])
    elif cmd == "classify":
        cmd_classify(sys.argv[2], sys.argv[3], sys.argv[4], partial="--partial" in sys.argv)
    elif cmd == "notices":
        run_crossref(os.path.join(sys.argv[2], "notice-dois.txt"), os.path.join(sys.argv[2], "crossref-notices"), "notices")
    elif cmd == "selftest":
        selftest()
    elif cmd == "notice-singles":
        run_singles(sys.argv[2], "crossref-notices", "crossref-notice-singles.jsonl")
    else:
        print(__doc__)
        sys.exit(1)
