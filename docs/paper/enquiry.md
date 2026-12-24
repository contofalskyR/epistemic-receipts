# Presubmission enquiry — Scientific Data editorial office

To: Scientific Data editorial office (presubmission enquiry)
Subject: Presubmission enquiry: disclosure for LLM-drafted records in a Data Descriptor

---

Dear Editors,

I am preparing a Data Descriptor for a corpus of 1.69 million claims generated from public institutional records,
linked to their source documents (97 % have one) and labelled with an epistemic status, with dated status changes
for a subset.
Three parts involved large language models; I would like to confirm the disclosure you require.

1. 5,697 curated trajectories were drafted with LLM assistance. Each status change links a cited source; human
   review is recorded for 21.
2. 1,148 source links for these trajectories were proposed by an LLM with web search and accepted by an automated
   check (page fetched, quoted passage found), not by a person.
3. For 603 records from bulk sources an LLM researched what became of the record, one script per record; 439
   carry later status entries it drafted.

We propose to describe all three in Methods, naming models and versions, and to flag the affected rows in the data
files. We will also report a human annotation study. Is this disclosure sufficient, or would you require more?

Yours sincerely,
Robert Contofalsky, Rutgers University

---

Word count of the body (salutation to signature): 180. Figures from `docs/paper/figures-for-paper.md`: ACC-8
(1,690,472 released claims), TRJ-5 and TRJ-8 (5,697; 21), LLM-4 (1,148), TRJ-15 (603; 435 + 4 = 439 with a later row). Item 3 was added on 2026-12-24,
after the release marked these records (`enrichedTrajectory`), and "each linked to its source document" became
"97 % have one" (SRC-4: 1,643,953 of 1,690,472). Both are proposals, like the rest of the letter.
