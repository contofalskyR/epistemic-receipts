# Submission package

What goes to *Scientific Data* with the Data Descriptor, and the working documents that prepare the submission.
Written in Build 5 (2026-12-25) and brought to the second export of that day in Build 6b. Nothing in this folder
has been sent to anyone: the author submits.

## What is uploaded to the journal

| When | File | Note |
|---|---|---|
| First round | `manuscript.pdf` | One PDF with the text, the tables, and the figures with their legends at the end. The journal takes a single PDF in the first round (`../journal-requirements.md`). |
| First round | a covering letter | A file has to be uploaded; the journal asks for no specific content. `cover-letter.md` is a draft for the author to rewrite. |
| First round, on the form | Author contributions, Competing interests, Acknowledgements | Entered in the submission system and left out of the manuscript file. Frames and the facts that bear on each are in `../statements.md`; the author writes them. |
| Revision | `manuscript.docx` | The journal asks for Word or TeX at revision. |
| Revision | `figures/*.svg`, `figures/*.png` | The figure files on their own. Which formats the journal takes at revision was not read: its page answered 503 on 2026-12-25 and was not asked again (`checklist.md`). |

**Not uploaded to the journal:** `Supplement.pdf` (`docs/paper/Supplement.pdf`). It is a document of the dataset's
Zenodo record (owner, 2026-12-24), uploaded there with the files of the release (`zenodo-plan.md`); the manuscript
cites it through the dataset's reference. The working documents below are not uploaded either.

## Since the review packet (Build 6b): the manuscript is a LaTeX text

On 2026-12-25 the owner made LaTeX the source of truth, and the same evening his own Overleaf project
(`../decisions.md` §1g, §1h). The prose is his there, in the standard `article` class with a preamble he
gave; he writes Background & Summary himself and pastes the other sections in from
`docs/paper/latex/manuscript.tex`, which holds them as the agent drafted them. Every number is a macro of
`numbers.tex`, and the agent edits `numbers.tex`, `references.bib` and the figure files only, when he sends
them back. The two copies `manuscript.pdf` and `manuscript.docx`
of this folder are renderings of `docs/paper/manuscript.md` as it stood at the handover. They are no longer the
manuscript: what is uploaded is the PDF compiled from his project in the first round, and its LaTeX files at
revision (the journal takes Word or TeX).

Not done yet, and to be done before anything is uploaded (`../before-submission.md`, The review packet):
`scripts/paper/submission-package.ts` does not copy the LaTeX files or a PDF compiled from them; the consistency
pass reads `manuscript.md` and not his text, which the agent sees only when he sends it back; and the files
were compiled here with another engine than pdfLaTeX (`../decisions.md` 2.105, 2.106).

The packet the owner reviews is in `../review/`, with a copy on his Desktop: `scripts/paper/review-packet.sh`
writes it.

## The copies in this folder

The rendered manuscript and the figure files are made elsewhere (`scripts/paper/build-manuscript.sh` writes
`docs/paper/manuscript.*`, `scripts/paper/figures/make-all.sh` writes `docs/paper/figures/`). This folder holds a
copy of each, so that what is uploaded is in one place. **Do not edit a copy.** `scripts/paper/submission-package.ts`
copies what changed and writes the list below; the two scripts above run it as their last step, and a unit test
(`tests/unit/paper-submission.test.ts`) fails if a copy is not its source byte for byte or the list is not current.

<!-- BEGIN FILES by scripts/paper/submission-package.ts: do not edit between the markers -->

| File in this folder | A copy of | Bytes | sha256 (first 16) | What it is |
|---|---|---:|---|---|
| `manuscript.pdf` | `docs/paper/manuscript.pdf` | 1,861,779 | `599dfbaf4e16e77d` | the manuscript with its figures; the journal takes a single PDF in the first round |
| `manuscript.docx` | `docs/paper/manuscript.docx` | 1,567,193 | `00f15a9f8ab0ecc3` | the manuscript as a Word file, which a revision needs |
| `figures/fig1-structure.svg` | `docs/paper/figures/fig1-structure.svg` | 13,472 | `69a2dee6bcdf46b8` | Figure 1, vector |
| `figures/fig1-structure.png` | `docs/paper/figures/fig1-structure.png` | 474,548 | `ea4415fc2080e763` | Figure 1, 600 dpi |
| `figures/fig2-examples.svg` | `docs/paper/figures/fig2-examples.svg` | 29,664 | `08d36042b0bb5762` | Figure 2, vector |
| `figures/fig2-examples.png` | `docs/paper/figures/fig2-examples.png` | 688,895 | `624b1a3f7215d8de` | Figure 2, 600 dpi |
| `figures/fig3-axis.svg` | `docs/paper/figures/fig3-axis.svg` | 29,036 | `269bc584792fdc1c` | Figure 3, vector |
| `figures/fig3-axis.png` | `docs/paper/figures/fig3-axis.png` | 278,936 | `1206072f5a661376` | Figure 3, 600 dpi |
| `figures/fig4-coverage.svg` | `docs/paper/figures/fig4-coverage.svg` | 91,427 | `796867e808ffacff` | Figure 4, vector |
| `figures/fig4-coverage.png` | `docs/paper/figures/fig4-coverage.png` | 221,337 | `799b24f7c1f69270` | Figure 4, 600 dpi |

<!-- END FILES -->

A copy can be current and still be older than the text: `manuscript.pdf` is what the last render gave.
`npx tsx scripts/paper/submission-check.ts` says whether the rendered files are what their sources give now.

## The working documents

| File | What it is | Whose |
|---|---|---|
| `cover-letter.md` | Draft of the covering letter, under 250 words | The author rewrites it |
| `checklist.md` | Every requirement of the journal marked done, Robert or blocked; the status of the presubmission enquiry; the preconditions of the Zenodo version; the final consistency pass as printed | The items marked Robert are his |
| `reviewer-questions.md` | The ten hardest questions a reviewer could ask, each with the paper's answer, where it stands and what is open; reviewer expertise areas | For the author's reading before he submits |
| `zenodo-plan.md` | The metadata diff and the file plan of version 2.0.0, from a dry run that made no request | Nothing is sent to Zenodo without the author's yes |
| `paper-pr-plan.md` | The plan for the pull request that brings the paper branch to `main` | Opened only on the author's yes |

`cover-letter.md` and `reviewer-questions.md` are held to the same rules as the manuscript: every number stands in
a row of `../figures-for-paper.md` that its sentence cites, and the words the handoff keeps out of the paper are
kept out of them (a test runs the manuscript checker on both).

## Commands

```sh
npx tsx scripts/paper/submission-package.ts            # copy what changed, write the list above
npx tsx scripts/paper/submission-package.ts --check    # exit 1 if a copy is not its source
npx tsx scripts/paper/submission-check.ts              # the final consistency pass; exit 1 if an item fails now
npx tsx scripts/paper/submission-check.ts --final      # exit 1 unless every item holds: run it on the commit to be tagged
npx tsx scripts/paper/zenodo-version.ts --export ~/er-export/release-2026-12-25b  # the Zenodo dry run: no request
scripts/paper/review-packet.sh [--to <folder>]         # the review packet, into docs/paper/review/ (and a copy)
npx tsx scripts/paper/review-packet.ts latex docs/paper/latex   # numbers.tex and references.bib again; the text is kept
```

The order of the steps from here to the submission is in `../tag-plan.md`; what is still open, item by item, in
`../before-submission.md`.
