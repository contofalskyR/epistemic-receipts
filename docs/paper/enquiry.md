# Presubmission enquiry — Scientific Data editorial office

**Status: ready to send (Build 5, 2026-12-25). Not sent: the owner sends it, and may change any word of it first.**
The outcome goes into the covering letter (`submission/cover-letter.md` has a marker for it) and into
`submission/checklist.md`.

To: Scientific Data editorial office (presubmission enquiry)
Subject: Presubmission enquiry: disclosure for LLM-drafted records in a Data Descriptor

---

Dear Editors,

I am preparing a Data Descriptor for a corpus of 1.69 million claims generated from public institutional records,
linked to their source documents (97 % have one) and labelled with an epistemic status, with dated status changes
for a subset.
Three parts involved large language models; I would like to confirm the disclosure you require.

1. 5,697 curated trajectories were drafted with LLM assistance. Each status change counted in the paper cites a
   source; human review is recorded for 21.
2. 1,148 source links for these trajectories were proposed by an LLM with web search and accepted by an automated
   check (page fetched, quoted passage found), not by a person.
3. For 603 records from bulk sources an LLM researched what became of the record, one script per record; 439
   carry later status entries it drafted.

I propose to describe all three in Methods, naming models and versions, and to flag the affected rows in the data
files. I will also report a human annotation study. Is this disclosure sufficient, or would you require more?

Yours sincerely,
Robert Contofalsky, Rutgers University

---

Word count of the body (salutation to signature): 183. Figures from `docs/paper/figures-for-paper.md`, as of the
release of 2026-12-25: ACC-8 (1,690,270 released claims), TRJ-5 and TRJ-8 (5,697; 21), LLM-4 (1,148), TRJ-15
(603; 435 + 4 = 439 with a later row). Item 3 was added on 2026-12-24, after the release marked these records
(`enrichedTrajectory`), and "each linked to its source document" became "97 % have one" (SRC-4: 1,643,751 of
1,690,270). Both are proposals, like the rest of the letter. On 2026-12-25 the two sentences that began "We"
were put in the first person singular, as the manuscript is: the paper has one author. In Build 5 the second
sentence of item 1, "Each status change links a cited source", became "Each status change counted in the paper
cites a source": of the 6,113 history rows after the first on curated trajectories, 2 name no source (HIS-11);
all 5,645 counted changes name one (TRJ-17, TRJ-7; counted again from the release files on 2026-12-25).

Not in the letter, and the owner's to add if he wants the editors to know before they answer: 189 of the
scripts of item 3 ran without web access, and of the 289 rows on their claims that name a source, 161 are marked
in the release because a check of each row against the page it names did not find the row supported (CHK-1,
CHK-5); and one importer of 202 claims, whose list a language model wrote into a script, is left out of the
release because it failed a comparison with its own sources (ACC-11). Both are disclosed in Methods and
Technical Validation.
