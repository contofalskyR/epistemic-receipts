#!/usr/bin/env python3
"""scan-former-texts.py: where the public repository still quotes a text that the batch
openalex-title-2026-12 replaced.

  python scripts/paper/corrections/scan-former-texts.py <older export> <newer export> [<repository>]

<older export> is a release folder made before the batch (its claims.parquet holds the former texts),
<newer export> one made after it. For each claim of the two OpenAlex importers whose text differs between
the two, the first passage of 80 plain characters of the former text that the new text does not hold is a
needle; a claim without such a passage cannot be found by this scan. The needles are looked for in every
blob that the remote branches and the tags reach (what the public repository serves), every version of
every file.

Prints counts only: paths, numbers of versions, numbers of distinct claims. It never prints a text.
Reads only; needs duckdb.
"""
import collections, os, re, subprocess, sys
import duckdb

if len(sys.argv) < 3: raise SystemExit(__doc__)
older, newer = (os.path.expanduser(a) for a in sys.argv[1:3])
repo = sys.argv[3] if len(sys.argv) > 3 else '.'
L = 80

con = duckdb.connect()
rows = con.execute("""
  select o.id, o.text, n.text from read_parquet(?) o join read_parquet(?) n using (id)
  where o.text <> n.text and o."ingestedBy" in ('openalex_v1', 'openalex_journals_v1')
""", [os.path.join(older, 'claims.parquet'), os.path.join(newer, 'claims.parquet')]).fetchall()
print('claims of the two importers whose text differs between', os.path.basename(older), 'and', os.path.basename(newer) + ':', len(rows))
plain = re.compile(r"[A-Za-z0-9 ,.()\-]{40,}")
needles = {}
for cid, old, new in rows:
    for m in plain.finditer(old):
        run = m.group(0).strip()
        if len(run) >= L and run[:L] not in new:
            needles.setdefault(run[:L], cid)
            break
print('claims with a passage of', L, 'plain characters that the new text does not hold:', len(needles))
index = collections.defaultdict(list)
for n in needles: index[n[:10]].append(n)

def scan(text):
    hits = set()
    for i in range(len(text) - 9):
        k = text[i:i + 10]
        if k in index:
            for n in index[k]:
                if text.startswith(n, i): hits.add(needles[n])
    return hits

def git(*a):
    return subprocess.run(['git', '-C', repo, *a], capture_output=True, check=True).stdout.decode()

def objects(*revs):
    out = {}
    for line in git('rev-list', '--objects', *revs).split('\n'):
        sha, _, path = line.partition(' ')
        if path: out.setdefault(sha, path)
    return out

everything = objects('--remotes', '--tags')
on_main = set(objects('origin/main'))
tree = lambda rev: {l.split()[2]: l.split('\t', 1)[1] for l in git('ls-tree', '-r', rev).split('\n') if l}
main_now, branch_now = tree('origin/main'), tree('HEAD')

batch = subprocess.Popen(['git', '-C', repo, 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
found = {}          # blob -> set of claim ids
blobs = size = 0
for sha in everything:
    batch.stdin.write((sha + '\n').encode()); batch.stdin.flush()
    head = batch.stdout.readline().split()
    n = int(head[2]); data = batch.stdout.read(n); batch.stdout.read(1)
    if head[1] != b'blob' or n > 40_000_000: continue
    blobs += 1; size += n
    h = scan(data.decode('utf-8', 'ignore'))
    if h: found[sha] = h
batch.stdin.close(); batch.wait()

def union(shas): return set().union(*[found[s] for s in shas if s in found]) if shas else set()
print('blobs that the remote branches and the tags reach:', blobs, '(' + str(size), 'bytes); with a former text:', len(found))
print('distinct claims quoted, anywhere:', len(union(found)))
print('  in a blob that origin/main reaches (any version):', len(union(set(found) & on_main)))
print('  in a file of origin/main as it is now:', len(union(main_now)), 'in', sum(1 for s in main_now if s in found), 'files')
print('  in a file of this branch as it is now:', len(union(branch_now)), 'in', sum(1 for s in branch_now if s in found), 'files')
by_path = collections.defaultdict(lambda: [0, set(), False, False])
for sha, ids in found.items():
    e = by_path[everything[sha]]; e[0] += 1; e[1] |= ids
    e[2] = e[2] or sha in main_now; e[3] = e[3] or sha in branch_now
print('by path (versions with a former text; distinct claims; where the file stands now):')
for path, (n, ids, m, b) in sorted(by_path.items()):
    print('  ', path, '·', n, '·', len(ids), '·', ('main and branch' if m and b else 'main' if m else 'branch' if b else 'earlier versions only'))
