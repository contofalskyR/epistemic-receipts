# The paper PR: the plan

**No pull request for the paper branch has been opened.** It is opened only on the owner's yes, and the agent
never merges. The one pull request the owner asked for in Build 5, PR #47 (the corrections entry on the
withdrawn nuclear-test claims, one file), is open and waits for his merge.

## State, measured on 2026-12-25

| | |
|---|---|
| Branch | `paper/scientific-data`, at `2523bc0` before the commit that adds this file |
| Left `main` at | `ec9acd0` (33 commits on the branch since, before this one) |
| `origin/main` | `405caf5` (PR #45 and PR #46 merged) |
| PR #47 | open, mergeable, not merged: `corrections/2026-12-nuclear-tests` at `cd8c1bf`, 1 file, 27 lines added and 2 removed |
| Tags | `v0-full-site` only |
| Trial merge of the branch into `origin/main` | **conflict in one file**, `app/corrections/page.tsx` |
| Trial merge of the branch into the branch of PR #47 | **clean** (tree `b0799535`) |

Both trial merges were made with `git merge-tree --write-tree`, which changes no branch. The branch's
`app/corrections/page.tsx` is the file of PR #47, byte for byte. So once PR #47 is merged, the paper branch
merges into `main` without a conflict. If the paper PR is opened before that, GitHub shows it as conflicting
until PR #47 is in.

## What the branch carries

218 files differ from the point where the branch left `main` (at `2523bc0`; the commit that adds this folder
brings more files under `docs/paper/submission/`, `scripts/paper/` and `tests/unit/`):

| Where | Files | What |
|---|---|---|
| `docs/paper/` | 130 | the manuscript, the supplement, the figures table, the checks and their results, the logs |
| `scripts/paper/` | 60 | the export, the validator, the census, the figure scripts, the checks, the render |
| `tests/unit/` | 12 | the tests that hold the paper to its files |
| the site | 4 | `app/license/page.tsx`, `app/terms/page.tsx`, `app/HomepageSections.tsx`, `app/corrections/page.tsx` |
| the repository | 12 | `LICENSE`, `README.md`, `CITATION.cff`, `package.json`, `package-lock.json`, `AGENTS.md`, `LATER.md`, `.gitignore`, two files in `legal/`, `docs/handoffs/scientific-data-writing.md`, `vercel.json` |

`vercel.json` carries the change that `main` already has (the SCOTUS cron entry is gone on both), so the merge
leaves it as it is on `main`.

## What goes live on the site with the merge

Only after `main` is deployed. The hosting account is paused (`../before-submission.md`, Hosting).

- **The licence page** (`/license`): CC BY 4.0 for the data and MIT for the code, the Zenodo DOI named before
  the site, and the sources that the release leaves out. Owner's decision of 2026-12-23.
- **`/terms`, section 3**, and **one line of the homepage**: the same licence.
- **`/corrections`**: the entry on the withdrawn claims. The same change as PR #47.

Not changed by the branch and still the owner's: `/terms` section 5 (a prohibited use that does not fit a CC BY
release) and the Hugging Face dataset card (`../before-submission.md`).

## What else the merge brings

- **A development dependency**, `@duckdb/node-api` 1.5.6-r.1, with the lockfile entries of its platform packages
  (156 lines of `package-lock.json`). Only `scripts/paper/` and the tests import it; no file under `app/` or
  `lib/` does. Not checked: what the hosting build does with it. A build that installs development dependencies
  downloads the platform package each time.
- **`"license": "MIT"`** in `package.json`, `LICENSE` at the root, a License section in `README.md`, `CITATION.cff`.
- **`AGENTS.md`**: the sentences on the nuclear-test list say what the comparison with its sources found.
- **`LATER.md`**: 362 lines of items found during the paper's work, none of them carried out.

## CI has not run on this branch

CI runs on pull requests (`.github/workflows/ci.yml`: install, type check, lint, unit tests, schema validation,
integration tests, the registry check, a secrets scan). The paper branch has had no pull request, so none of
this has run on it on GitHub. Locally, on 2026-12-25: both type checks pass; `npm test` passes (55 files, 1,130
tests, 1 skipped in a test of the site); `npx eslint .` reports no error in a tracked file (its 39 errors are
in `logs/`, a folder that git ignores and that exists on this machine only) and one warning in a script of the
paper. The integration tests, the schema validation and the registry check were not run locally.

One difference to expect questions from: CI runs Node 20, and the work was done under Node 26.10. A search of
the 49 TypeScript files of the paper (scripts and tests) for language features that Node 20 lacks (grouping
functions, set methods, iterator helpers, `Promise.withResolvers`, `fs.globSync` and a few more) found none.
That is a search for a list of names, not a run. The first CI run on the pull request is the test.

No test reads the release folder, which is on the owner's machine only: the tests read committed files. The two
test files that build a small export with DuckDB skip those cases where the package cannot be loaded.

## How to merge

- **PR #47 first.** Then the paper PR has no conflict.
- **A merge commit. No squash, no rebase**, and the branch is not deleted before the tag `v1.0-paper` is
  pushed. The corrections page and the manifest of the release link to two commits of this branch (`797233c`,
  `bc5b206`); a squash followed by deleting the branch would leave them on no branch, and nine links would stop
  working (`../tag-plan.md`).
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

Either way the decision on abstract text (`zenodo-plan.md`, f) comes first: if the release is exported again,
many files of the branch change, and a pull request opened before that is reviewed twice.

## The pull request as it would be opened

```sh
gh pr create --base main --head paper/scientific-data --title "<title>" --body-file <file with the body>
```

Title: `Scientific Data paper: manuscript, release tooling, checks; site licence page to CC BY 4.0`

Body:

> The working branch of the Data Descriptor for *Scientific Data*.
>
> **Site changes (live when `main` is deployed):** the licence page states CC BY 4.0 for the data and MIT for
> the code; `/terms` section 3 and one line of the homepage say the same; `/corrections` has the entry on the
> 202 withdrawn nuclear-test claims (the change of PR #47).
>
> **Repository:** `LICENSE` (MIT), `CITATION.cff`, a License section in `README.md`, a development dependency
> (`@duckdb/node-api`), `AGENTS.md` (the nuclear-test list), `LATER.md` (items found and not carried out).
>
> **The paper:** `docs/paper/` (manuscript, supplement, figures table, checks, logs, the submission package),
> `scripts/paper/` (export, validator, census, figures, checks, render), `tests/unit/paper-*.test.ts`.
>
> **No database write and no Zenodo call was made by this branch's work.** The release files are not in the
> repository.
>
> **Merge with a merge commit, not a squash, and keep the branch** until the tag `v1.0-paper` is pushed:
> the corrections page and the release's manifest link to commits `797233c` and `bc5b206`
> (`docs/paper/tag-plan.md`).
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

The body is a draft like every other text here: the owner changes it or writes his own.
