# Tag plan: `v1.0-paper`

Written in Build 4 (2026-12-25 UTC); "State now" and the commands were brought up to date at the end of Build 5,
again in Build 6b, after the release was exported a second time on 2026-12-25, and once more that evening,
after PR #48 was merged and the paper pull request was opened.
Nothing here has been run: no tag exists yet and none was pushed. Setting and pushing the tag needs the owner's
word in the session that does it.

## What the tag is for

Code Availability says that the state of the code used for the paper carries the tag `v1.0-paper`. The tag
names the commit from which the submitted `manuscript.pdf` was rendered. It names the code of the paper, not
the version of the dataset, which is 2.0.0.

The tag also keeps five commits reachable that are linked from outside the branch:

| Commit | Linked from | What the links open |
|---|---|---|
| `797233c` | `/corrections` on `main` (six links of the two entries of 2026-12-24, live since PR #46) | the two correction scripts, their dry runs, `scripts/paper/corrections/README.md`, `LATER.md` |
| `bc5b206` | the three links of the `/corrections` entry `nuclear-tests-withdrawn` (on `main` since PR #47) | `docs/paper/list-check/README.md`, `mismatches.md`, `docs/paper/release-exclusions.csv` |
| `8bc4be7` | the three links of the `/corrections` entry `openalex-title-2026-12` (on `main` since PR #48) | the correction script, its dry run, `scripts/paper/corrections/README.md` |
| `58b2f59` | `MANIFEST.json` of the release (`git.commit`) and Code Availability | the export code |
| the tagged commit | Code Availability (by the tag's name) | everything else |

Each file those twelve links name exists at its commit, and `scripts/paper/export.ts` at `58b2f59` (checked with
`git cat-file -e <commit>:<path>` on 2026-12-25 UTC, in Build 6b). The four commits are on `paper/scientific-data` only. GitHub serves a commit while a branch or a
tag reaches it, so the links work as long as the branch exists there or the tag has been pushed.

## State now

- Tags in the repository: `v0-full-site` only.
- `origin/main` is at `19cb6f6` (PR #45 to PR #48 merged). The local `main` is at `ec9acd0`, four
  commits behind; the agent does not move it.
- `paper/scientific-data` left `main` at `ec9acd0` and holds one merge of `main`, `e2882e4`
  (2026-12-25; `decisions.md` 2.103), so `origin/main` is an ancestor of the branch. Nothing was rebased:
  the four commits of the table are reachable from the branch as before.
- A trial merge of the branch into `origin/main` (`git merge-tree`, which changes no branch) is clean, and
  its result is the branch's tree.
- The paper pull request is #49: open, not merged (`submission/paper-pr-plan.md`). The branch's
  `app/corrections/page.tsx` differs from `main`'s in two sentences of the entry
  `openalex-title-2026-12`, reworded on the owner's word (`decisions.md` 2.99).

## When to tag

At submission, not before. The manuscript still changes: the owner's sentences, the annotation results, the
version DOI. The order that leaves nothing circular:

1. The owner's review and edits; the annotation results; Builds 5 and 6b (done; `submission/`, `review/`).
   Before step 2: the things of `submission/zenodo-plan.md` that come before a first yes. The decision on
   abstract text is taken and carried out (the correction of 2026-12-25 and the second export of that day).
2. The Zenodo version (each step on the owner's yes): the draft reserves the version DOI; `zenodo-version.ts`
   writes it into the README and the manifest of the export and uploads the files with `Supplement.pdf`.
   The supplement holds no placeholder for the DOI, so it can be rendered before the draft exists; the script
   refuses to upload a supplement that is older than its sources.
3. The version DOI goes into `manuscript.md` (three `[PENDING: version DOI]` markers), `references.bib`
   (`er_zenodo`: title, version, year) and `CITATION.cff` (the test in `tests/unit/paper-references.test.ts`
   holds the last two together). `scripts/paper/build-manuscript.sh` renders the files again.
   Since 2026-12-25 the text that is submitted is in the owner's Overleaf project (`decisions.md` §1h): he
   writes the DOI at the three notes of his text, and the agent sends him `references.bib` with the entry
   changed.
4. Commit. That commit is the one to tag.
5. Tag and push (below). Code Availability names the tag by its name, which is known beforehand, so the
   manuscript inside the tagged commit can cite the tag. It cannot cite the hash of its own commit.
6. Submit the files of the tagged commit.

If the code is also archived with a DOI (open item of `before-submission.md`; a Zenodo action that needs the
owner's yes): a DOI that Zenodo assigns when a GitHub release is made is known only after the tag, so it could
enter the paper at the first revision. A DOI reserved on a draft upload beforehand can be written into the
manuscript before step 4. Without either, the `[PENDING: … the DOI of the archived code if it is archived]`
marker is deleted and the paper cites the repository and the tag.

## Commands

On the commit of step 4, with a clean working tree:

```sh
git fetch origin
git switch paper/scientific-data
git status --short                                   # prints nothing
for c in 797233c bc5b206 8bc4be7 58b2f59; do git merge-base --is-ancestor $c HEAD || echo "not reachable: $c"; done   # prints nothing
npx tsx scripts/paper/render-prep.ts state           # the three rendered files are in step with their sources
npx tsx scripts/paper/manuscript-check.ts            # 0 errors, 0 DRAFT blocks, no [PENDING]
npx tsx scripts/paper/submission-check.ts --final    # every item of the final consistency pass holds
npm test
git tag -a v1.0-paper -m "Code of the Data Descriptor as submitted to Scientific Data; dataset version 2.0.0, exported by 58b2f59"
git push origin v1.0-paper
git ls-remote --tags origin v1.0-paper               # prints the tag
```

Since 2026-12-25 the two checks of the list above (`manuscript-check.ts`, `submission-check.ts --final`)
do not yet gate what is submitted: they read `manuscript.md`, and the submitted text is the owner's, in his
Overleaf project. Before the tag they have to read the `.tex` he sends back (`before-submission.md`, The
review packet; `decisions.md` 2.106).

The tag is annotated, so it records who set it and when. It is not moved afterwards. A revised manuscript gets
a tag of its own (`v1.1-paper`), and Code Availability names that one.

## Merging the branch

The tag does not depend on how the branch reaches `main`, but the links above do until the tag is pushed.

- Before the tag is pushed: do not delete `paper/scientific-data` on GitHub, and do not squash or rebase it
  away. A squash merge followed by deleting the branch would leave `797233c`, `bc5b206`, `8bc4be7` and
  `58b2f59` on no branch, and the twelve links and the commit that the manifest names would stop working.
- After the tag is pushed: any way of merging keeps them.
- Once the branch is on `main`, the twelve links can point at `main` (the comment at the top of the entries in
  `app/corrections/page.tsx` says so).

The entries `nuclear-tests-withdrawn` and `openalex-title-2026-12` should be live on the site before the Zenodo
version is published, because the release's README points to `/corrections`. Both are on `main` (PR #47 and
PR #48, merged by the owner on 2026-12-25); neither is live until `main` is deployed.
