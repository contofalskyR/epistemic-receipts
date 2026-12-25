# The paper PR: the plan

**No pull request for the paper branch has been opened.** It is opened only on the owner's yes, and the agent
never merges. Two pull requests of one file each carry the corrections entries to `main` ahead of it: PR #47
(the withdrawn nuclear-test claims), which the owner merged on 2026-12-25, and PR #48 (the batch
`openalex-title-2026-12`), which is open and waits for his merge. **PR #48 comes before the paper pull
request.**

Written in Build 5; measured again at the end of Build 6b, and the figures below are those of Build 6b.

## State, measured on 2026-12-25 at 19:15 UTC

| | |
|---|---|
| Branch | `paper/scientific-data`, at `58b2f59` before the commit that closes Build 6b |
| Left `main` at | `ec9acd0` (39 commits on the branch since, before that one) |
| `origin/main` | `90cd6f6` (PR #45, PR #46 and PR #47 merged) |
| PR #47 | merged by the owner on 2026-12-25, 14:18 UTC |
| PR #48 | open, mergeable, not merged: `corrections/2026-12-openalex-title` at `ee43fe6`, 1 file, 28 lines added and 3 removed |
| Tags | `v0-full-site` only |
| Trial merge of the branch into `origin/main` | **conflict in one file**, `app/corrections/page.tsx` |
| Trial merge of the branch into the branch of PR #48 | **clean** (tree `85deddef`) |

Both trial merges were made with `git merge-tree --write-tree`, which changes no branch. The branch's
`app/corrections/page.tsx` is the file of PR #48, byte for byte. So once PR #48 is merged, the paper branch
merges into `main` without a conflict, as it did between the merge of PR #47 and the commit that brought the
entry of PR #48 to the branch. If the paper PR is opened before that, GitHub shows it as conflicting until
PR #48 is in, and starts no checks on it: the workflow of a pull request runs on a trial merge, which cannot be
made while there is a conflict (`../decisions.md` 2.98 says where that was read).

## What the branch carries

271 files differ from the point where the branch left `main`, counted with the commit that closes Build 6b
(246 before it; that commit adds the LaTeX text, the review packet, six scripts and two test files):

| Where | Files | What |
|---|---|---|
| `docs/paper/` | 163 | the manuscript, the supplement, the figures table, the checks and their results, the logs, the LaTeX text (`latex/`) and the review packet (`review/`) |
| `scripts/paper/` | 77 | the export, the validator, the census, the figure scripts, the checks, the render, the review packet and the conversion to LaTeX |
| `tests/unit/` | 15 | the tests that hold the paper to its files |
| the site | 4 | `app/license/page.tsx`, `app/terms/page.tsx`, `app/HomepageSections.tsx`, `app/corrections/page.tsx` |
| the repository | 12 | `LICENSE`, `README.md`, `CITATION.cff`, `package.json`, `package-lock.json`, `AGENTS.md`, `LATER.md`, `.gitignore`, two files in `legal/`, `docs/handoffs/scientific-data-writing.md`, `vercel.json` |

`vercel.json` carries the change that `main` already has (the SCOTUS cron entry is gone on both), so the merge
leaves it as it is on `main`.

## What goes live on the site with the merge

Only after `main` is deployed. The hosting account is paused (`../before-submission.md`, Hosting).

- **The licence page** (`/license`): CC BY 4.0 for the data and MIT for the code, the Zenodo DOI named before
  the site, and the sources that the release leaves out. Owner's decision of 2026-12-23.
- **`/terms`, section 3**, and **one line of the homepage**: the same licence.
- **`/corrections`**: nothing beyond PR #47 and PR #48, which bring the two entries (the withdrawn claims; the
  titles of the OpenAlex claims). The page of the branch is the page of PR #48.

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

## CI has not run on this branch

CI runs on pull requests (`.github/workflows/ci.yml`: install, type check, lint, unit tests, schema validation,
integration tests, the registry check, a secrets scan). The paper branch has had no pull request, so none of
this has run on it on GitHub. Locally, at the end of Build 6b (2026-12-25): both type checks pass; `npm test`
passes (57 files, 1,214 tests, 1 skipped in a test of the site); `npx eslint .` reports no error in a tracked
file (its 39 errors are in `logs/`, a folder that git ignores and that exists on this machine only) and one
warning in a script of the paper. The integration tests, the schema validation and the registry check were not
run locally.

One difference to expect questions from: CI runs Node 20, and the work was done under Node 26.10. A search of
the 56 TypeScript files of the paper (scripts and tests; 49 at the end of Build 5) for language features that Node 20 lacks (grouping
functions, set methods, iterator helpers, `Promise.withResolvers`, `fs.globSync` and a few more) found none.
That is a search for a list of names, not a run. The first CI run on the pull request is the test.

No test reads the release folder, which is on the owner's machine only: the tests read committed files. The two
test files that build a small export with DuckDB skip those cases where the package cannot be loaded.

## How to merge

- **PR #48 first** (PR #47 is in). Then the paper PR has no conflict, and its checks run.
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
   live licence page says something other than the record does, and the corrections entry has to reach `main`
   through PR #47 alone.

The decision on abstract text (`zenodo-plan.md`, f) came first, as this plan asked: it was made on 2026-12-25,
the release was exported again in Build 6b, and the files of the branch are those of the second export.

One thing is new since Build 5 and bears on the second order as well: the manuscript is the owner's LaTeX text
from the review packet on (`../before-submission.md`, The review packet). The commits that follow the merge
bring his edits of `docs/paper/latex/manuscript.tex`.

## The pull request as it would be opened

```sh
gh pr create --base main --head paper/scientific-data --title "<title>" --body-file <file with the body>
```

Title: `Scientific Data paper: manuscript, release tooling, checks; site licence page to CC BY 4.0`

Body:

> The working branch of the Data Descriptor for *Scientific Data*.
>
> **Site changes (live when `main` is deployed):** the licence page states CC BY 4.0 for the data and MIT for
> the code; `/terms` section 3 and one line of the homepage say the same. The corrections page is the one of
> PR #47 and PR #48, which are merged.
>
> **Repository:** `LICENSE` (MIT), `CITATION.cff`, a License section in `README.md`, a development dependency
> (`@duckdb/node-api`), `AGENTS.md` (the nuclear-test list), `LATER.md` (items found and not carried out).
>
> **The paper:** `docs/paper/` (manuscript, the same text as LaTeX, supplement, figures table, checks, logs, the
> submission package, the review packet), `scripts/paper/` (export, validator, census, figures, checks, render,
> review packet), `tests/unit/paper-*.test.ts`.
>
> **The agent's work on this branch made no database write and no Zenodo call.** Three correction batches that
> the branch prepared were run by the owner by hand (`scripts/paper/corrections/README.md`). The release files
> are not in the repository.
>
> **Merge with a merge commit, not a squash, and keep the branch** until the tag `v1.0-paper` is pushed:
> the corrections page and the release's manifest link to commits of this branch (`797233c`, `bc5b206`,
> `8bc4be7`, `58b2f59`; `docs/paper/tag-plan.md`).
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

The body is a draft like every other text here: the owner changes it or writes his own.
