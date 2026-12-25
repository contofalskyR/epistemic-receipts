# The paper PR: the plan, and the pull request

**The paper pull request is #49. It was opened on the owner's yes on 2026-12-25 at 19:57 UTC, and it is not
merged: the merge is the owner's, and the agent never merges.** Two pull requests of one file each carried the
corrections entries to `main` ahead of it, and the owner merged both on 2026-12-25: PR #47 (the withdrawn
nuclear-test claims) and PR #48 (the batch `openalex-title-2026-12`).

Written in Build 5 as a plan; measured again at the end of Build 6b; brought to the open pull request on
2026-12-25 (`../decisions.md` §1h, 2.103, 2.104). The figures below are those of 20:16 UTC that day.

## State, measured on 2026-12-25 at 20:16 UTC

| | |
|---|---|
| Pull request | #49, `paper/scientific-data` into `main`: open, not a draft, mergeable, not merged |
| Branch | `paper/scientific-data`, at `e2882e4` before the commit that records this |
| `origin/main` | `19cb6f6` (PR #45 to PR #48 merged); it is an ancestor of the branch |
| On the branch and not on `main` | 42 commits, 271 files (70,549 lines added, 87 removed) |
| Check `quality` (the repository's CI) | **passed**, 2 min 41 s, its first run on this branch |
| Check `Vercel` | fails: "Account is blocked", the paused hosting account |
| Tags | `v0-full-site` only |
| Trial merge of the branch into `origin/main` | **clean**; its result is the branch's tree |

How the branch came to merge cleanly. When PR #48 was merged, the branch carried its entry byte for byte and
would have merged without a conflict. The same hour the owner asked for two sentences of that entry to be
reworded on the paper branch only (`ad27d9d`), and with that the branch and `main` each held a change of the
same lines. So `main` was merged into the branch (`e2882e4`), with the branch's `app/corrections/page.tsx`
taken for the one conflict. The tree of that merge is the tree of the commit before it: `main` held nothing
that the branch lacked. Nothing was rebased, and the commits that the corrections page and the manifest of the
release name are reachable as before. The trial merges were made with `git merge-tree --write-tree`, which
changes no branch.

GitHub reports the pull request as mergeable and "unstable": that word is for the failing `Vercel` check.

## What the branch carries

271 files differ from `main` as it is now (the count of the pull request):

| Where | Files | What |
|---|---|---|
| `docs/paper/` | 163 | the manuscript, the supplement, the figures table, the checks and their results, the logs, the LaTeX text (`latex/`) and the review packet (`review/`) |
| `scripts/paper/` | 78 | the export, the validator, the census, the figure scripts, the checks, the render, the review packet and the conversion to LaTeX |
| `tests/unit/` | 15 | the tests that hold the paper to its files |
| the site | 4 | `app/license/page.tsx`, `app/terms/page.tsx`, `app/HomepageSections.tsx`, `app/corrections/page.tsx` |
| the repository | 11 | `LICENSE`, `README.md`, `CITATION.cff`, `package.json`, `package-lock.json`, `AGENTS.md`, `LATER.md`, `.gitignore`, two files in `legal/`, `docs/handoffs/scientific-data-writing.md` |

One script more than at the end of Build 6b (`scripts/paper/corrections/scan-former-texts.py`), and one file
fewer in the last row: `vercel.json` is the same on both sides since `main` was merged into the branch.

## What goes live on the site with the merge

Only after `main` is deployed. The hosting account is paused (`../before-submission.md`, Hosting).

- **The licence page** (`/license`): CC BY 4.0 for the data and MIT for the code, the Zenodo DOI named before
  the site, and the sources that the release leaves out. Owner's decision of 2026-12-23.
- **`/terms`, section 3**, and **one line of the homepage**: the same licence.
- **`/corrections`**: the entries are those of `main` (PR #46, #47, #48). The branch rewords two sentences of
  the entry on the titles of the OpenAlex claims: the correction kept no copy of the former texts, and copies
  made before it remain at Zenodo, in the server's backups and in working files of the repository
  (`../decisions.md` 2.99).

Not changed by the branch and still the owner's: `/terms` section 5 (a prohibited use that does not fit a CC BY
release) and the Hugging Face dataset card (`../before-submission.md`).

## What else the merge brings

- **A development dependency**, `@duckdb/node-api` 1.5.6-r.1, with the lockfile entries of its platform packages
  (156 lines of `package-lock.json`). Only `scripts/paper/` and the tests import it; no file under `app/` or
  `lib/` does. Not checked: what the hosting build does with it. A build that installs development dependencies
  downloads the platform package each time.
- **`"license": "MIT"`** in `package.json`, `LICENSE` at the root, a License section in `README.md`, `CITATION.cff`.
- **`AGENTS.md`**: the sentences on the nuclear-test list say what the comparison with its sources found.
- **`LATER.md`**: 440 lines of items found during the paper's work, none of them carried out.
- **Binary files of the review packet** under `docs/paper/review/` (a Word file, four PDFs, a workbook, a zip;
  about 3.7 MB together), beside the rendered manuscript that was there before. They are the packet of
  2026-12-25 as the owner received it; a test holds the folder to its list of checksums.

## CI ran on this branch for the first time with the pull request, and passed

CI runs on pull requests (`.github/workflows/ci.yml`: install, type check, lint, unit tests, schema validation,
migrations, integration tests, the registry check, a secrets scan). Its first run on this branch was the one
of PR #49, on `e2882e4`: every step passed, in 2 minutes 41 seconds. It runs again on every push to the
branch. Locally, at the end of Build 6b (2026-12-25): both type checks pass; `npm test`
passes (57 files, 1,214 tests, 1 skipped in a test of the site); `npx eslint .` reports no error in a tracked
file (its 39 errors are in `logs/`, a folder that git ignores and that exists on this machine only) and one
warning in a script of the paper. The integration tests, the schema validation and the registry check were not
run locally; CI ran them.

One difference to expect questions from: CI runs Node 20, and the work was done under Node 26.10. A search of
the 56 TypeScript files of the paper (scripts and tests; 49 at the end of Build 5) for language features that Node 20 lacks (grouping
functions, set methods, iterator helpers, `Promise.withResolvers`, `fs.globSync` and a few more) found none.
That is a search for a list of names, not a run. The first CI run on the pull request was the test, and it
passed under Node 20.

No test reads the release folder, which is on the owner's machine only: the tests read committed files. The two
test files that build a small export with DuckDB skip those cases where the package cannot be loaded.

## How to merge

- PR #47 and PR #48 are in, and the pull request has no conflict.
- **A merge commit. No squash, no rebase**, and the branch is not deleted before the tag `v1.0-paper` is
  pushed. The corrections page and the manifest of the release link to commits of this branch (`797233c`,
  `bc5b206`, and `8bc4be7` in the entry of PR #48; the manifest of the second export records `58b2f59`); a
  squash followed by deleting the branch would leave them on no branch, and the links would stop working
  (`../tag-plan.md`).
- **Deploy `main` when the hosting account is back**, before anything else runs there (`../before-submission.md`).

## When

Two orders are possible. The recommendation is the first.

1. **Merge before the Zenodo version is published, and again at submission.** The licence page, the corrections
   entry and the Zenodo record then agree on the day the record becomes public. The manuscript keeps changing
   after that (the owner's sentences, the annotation results, the version DOI), so the commits that follow go
   to `main` in a second, small pull request from the same branch at submission.
2. **Merge once, at submission, from the tagged commit.** One pull request. But the Zenodo version is published
   before the tag (the manuscript in the tagged commit cites the version DOI), so for the time between, the
   live licence page says something other than the record does, and the corrections entries reach `main`
   through PR #47 and PR #48 alone (both are merged; the rewording of 2.99 would wait).

The decision on abstract text (`zenodo-plan.md`, f) came first, as this plan asked: it was made on 2026-12-25,
the release was exported again in Build 6b, and the files of the branch are those of the second export.

One thing is new since Build 5 and bears on the second order as well: since 2026-12-25 the manuscript is the
text of the owner's Overleaf project (`../decisions.md` §1h, 2.106; `../before-submission.md`, The review
packet). The commits that follow the merge bring `numbers.tex`, `references.bib` and figure files when
they change, and the copy of his text that he sends back for the final pass.

## The pull request as it was opened

```sh
gh pr create --base main --head paper/scientific-data --title "<title>" --body-file <file with the body>
```

Title: `Scientific Data paper: manuscript, release tooling, checks; site licence page to CC BY 4.0`

Body, as sent:

> The working branch of the Data Descriptor for *Scientific Data*.
>
> **Site changes (live when `main` is deployed):**
> - The licence page states CC BY 4.0 for the data and MIT for the code; `/terms` section 3 and one line of the homepage say the same.
> - `/corrections`: the entries are the ones that are on `main` already (#46, #47, #48). This branch rewords two sentences of the entry of 25 December 2026 on research-paper records: the correction kept no copy of the former texts, and copies made before it remain in version 1.0.0 at Zenodo, in the backups of the database server and in working files of this repository.
>
> **Repository:** `LICENSE` (MIT), `CITATION.cff`, a License section in `README.md`, a development dependency (`@duckdb/node-api`), `AGENTS.md` (the nuclear-test list), `LATER.md` (items found and not carried out).
>
> **The paper:** `docs/paper/` (manuscript, the same text as LaTeX, supplement, figures table, checks, logs, the submission package, the review packet), `scripts/paper/` (export, validator, census, figures, checks, render, review packet), `tests/unit/paper-*.test.ts`.
>
> **The agent's work on this branch made no database write and no Zenodo call.** Three correction batches that the branch prepared were run by the owner by hand (`scripts/paper/corrections/README.md`). The release files are not in the repository.
>
> **The branch holds one merge of `main`** (`e2882e4`), made so that it merges without a conflict: `main` and the branch differed in those two sentences of the corrections page. Nothing was rebased.
>
> **Merge with a merge commit, not a squash, and keep the branch** until the tag `v1.0-paper` is pushed: the corrections page and the release's manifest link to commits of this branch (`797233c`, `bc5b206`, `8bc4be7`, `58b2f59`; `docs/paper/tag-plan.md`). The work on the manuscript goes on after this pull request is opened, and the merge is the owner's.
>
> The checks of this repository have not run on this branch before: this pull request is their first run on it.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

The plan of Build 5 held a draft of this body; what was sent adds the rewording of the corrections entry and
the merge of `main`. The owner can change the text on GitHub.
