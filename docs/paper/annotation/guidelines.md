# Annotation guidelines: status labels

<!-- DRAFT: agent. This is the study instrument and it is Robert's to settle. The definitions are quoted from the
site. Decisions D1 to D7 were made on 2026-12-23; the wording of the rules and the examples are still proposals.
Settle them before the first item is labelled, because changing a rule afterwards means labelling again. -->

## 0. Decisions

Sections 1 to 6 are the instrument. This section records the decisions behind it.

| # | Decision | Status | Why it matters |
|---|---|---|---|
| D1 | Where RECORDED ends and SETTLED begins for institutional records: a completed institutional act is SETTLED, a record that an item exists is RECORDED (rule 2) | **Decided: yes** (Robert, 2026-12-23) | The site's definition gives "a law is recorded in the parliamentary record" as an example of RECORDED, while the data label enacted laws SETTLED (`lib/corpus-completeness.ts`, BORN_SETTLED). The annotator needs one rule, or his labels will differ from the data for reasons that are not errors. |
| D2 | Status as of when: the status on the release snapshot date, so a repealed statute, a withdrawn drug or an overruled judgment is REVERSED (rule 9) | **Decided: yes** (Robert, 2026-12-23) | The data record repeal only where an importer supplies it. See the note below the table. |
| D3 | Whether the annotator sees the pipeline name: no (the sampler's default; `--show-pipeline` adds it) | **Decided: hidden** (Robert, 2026-12-23) | The pipeline name nearly gives the label away for bulk records. |
| D4 | What the annotator may consult: the listed sources and the open web; not the Epistemic Receipts site, not the dataset (section 2) | **Decided: as proposed** (Robert, 2026-12-23) | The site and the dataset show the label under test. |
| D5 | The second question, "does the listed source support the claim" (`source_supports`: yes / no / cannot open) | **Decided: add the column** (Robert, 2026-12-23). The rules for answering it (section 4, S1 to S5) are proposed | It measures the source links, which the status label does not. |
| D6 | Who labels: one annotator, the dataset's author, in one pass. No second annotator, no adjudication, no measure of agreement between annotators | **Decided** (Robert, 2026-12-23; before that day the plan was two annotators) | What the study can show changes with it: how often the dataset's label is the label one person gives under these rules, and how often a listed source supports its claim. It cannot show how far two people would agree on the labels. See the note below. |
| D7 | How many items: the file is numbered in a nested order, so that the first m items are a stratified sample for every m. The annotator labels from item 1 down and stops at a size he decides; the labelled rows are the sample | **Decided** (Robert, 2026-12-23) | The size is chosen from the margins the design allows (the table below, and `--check`), which no label enters. It must not be chosen from a score: stopping when the figures look good would bias them. See the note below. |

**What one annotator means (D6).** The annotator built the dataset and made decisions D1 to D5, so he knows how the
importers assign labels. What he does not see while labelling is the label of an item: `sample.csv` carries no
label, no pipeline name and no sampling stratum, and `key.csv` stays closed until the file is scored (section 2,
rules 1 and 2). The analysis is `scripts/paper/annotation-score.ts`: precision and recall of the dataset's label
per status value, the count matrix, and the share of claims whose listed source supports them. It computes nothing
between annotators. `scripts/paper/kappa.ts`, written for two annotators, stays in the repository in case a second
annotator is added later; it is not part of this study. The paper states the single annotator as a limitation, in
a sentence that is Robert's to write.

**Where to stop (D7).** The 850 items were drawn once (500 bulk records, 350 curated trajectories; square-root
allocation with a minimum of 15 per stratum and of 30 per rare status value). On 2026-12-23 the same items were
numbered again in a nested order: within each of the two parts the strata are interleaved in proportion, and the
two parts are interleaved in the ratio of 500 to 350. The first m items of the file are then a stratified sample
for every m, with the allocation of the whole file scaled down: each part's share of m rounded to the nearest
item, and each stratum within 1.9 items of its exact share (measured over every prefix; `sample-manifest.json`,
`order`). The minima per stratum and per rare value hold for the whole file and shrink in proportion: OPEN and
UNRESOLVABLE have three claims each in the frame, so the first 400 items hold one of each.

What a prefix can show, from the design alone (no label enters these figures): the half-width of a 95 % interval
for a share, in percentage points, for the bulk records and for the curated trajectories, if the share were 50 %
in every stratum (the widest case) and if it were 90 %. Hours are at three minutes an item (rule 4).

| First n items | Bulk | Curated | Strata with an item | Bulk, ± at 50 % / at 90 % | Curated, ± at 50 % / at 90 % | Hours |
|---:|---:|---:|---:|---:|---:|---:|
| 200 | 118 | 82 | 46 of 56 | 12.1 / 7.3 | 17.9 / 10.7 | 10 |
| 300 | 176 | 124 | 47 of 56 | 9.7 / 5.8 | 14.4 / 8.7 | 15 |
| 400 | 235 | 165 | 48 of 56 | 8.5 / 5.1 | 12.3 / 7.4 | 20 |
| 500 | 294 | 206 | 56 of 56 | 7.7 / 4.6 | 11.5 / 6.9 | 25 |
| 600 | 353 | 247 | 56 of 56 | 7.0 / 4.2 | 10.4 / 6.2 | 30 |
| 700 | 412 | 288 | 56 of 56 | 6.4 / 3.8 | 9.5 / 5.7 | 35 |
| 850 | 500 | 350 | 56 of 56 | 5.8 / 3.5 | 8.6 / 5.2 | 42.5 |

The margins are wide for a sample of this size because the allocation spends items on small strata and rare
values: the weighted share of a part rests on the few strata that hold most of its claims. A single status value
in one part has far fewer items and a wider margin still; `--plan n` prints the margin of each (section 6).
Strata with no item in a prefix are not represented in its figures: from 250 to 400 items those are eight or
nine strata that hold one claim each, and from 500 items on every stratum has an item.

**Time.** At about three minutes an item (rule 4), the 850 items are about 42 hours of work; see the table.

**Expected under D2 (Robert, 2026-12-23).** Old statutes that the dataset labels SETTLED are expected to score low:
many have since been repealed or replaced, an annotator who checks will answer REVERSED, and the dataset records a
repeal only where the importer supplies one. A low agreement for SETTLED among old legislation is a finding about
the dataset, to be reported as one. It is not a scoring error: do not change rule 9, the labels or the scoring when
it shows.

Also kept (Robert, 2026-12-23): claims already reviewed by a person stay outside the sampling frame.

## 1. What you do

Copy `sample.csv` to `labels.csv` in the same folder and work in the copy (`sample.csv` stays as it is; its
checksum is in `sample-manifest.json`). The file has one claim per row, in the order to label them:

| Column | What it is |
|---|---|
| `item` | Row number of the study, and the order of labelling: start at 1, skip none (D7) |
| `claim_id` | The claim's identifier. Do not change it |
| `claim_date` | The date the dataset stores for the claim (blank if none). For ancient events it can be wrong; rely on the text |
| `claim_text` | The claim |
| `source_1` … `source_6` | Links to the sources the dataset gives for the claim |
| `sources_total` | How many source links the claim has in all |
| `annotator_label` | **You fill this in**: one of the eight labels in section 3 |
| `source_supports` | **You fill this in** when the row lists a source: `yes`, `no` or `cannot open` (section 4, S1 to S5). Leave it empty when `sources_total` is 0 |
| `notes` | Optional. Required when you answer CANNOT_JUDGE |

For each row you answer two questions.

1. **Status.** Read the claim, open its sources, decide which label describes the status of the claim **on the
   snapshot date of the release, 24 December 2026**, and type the label.
   Do not leave it blank; if you cannot decide, answer CANNOT_JUDGE and say why.
2. **Source.** Do the listed sources support what the claim says? Answer `yes`, `no` or `cannot open`.

The two answers are independent: a claim can be well supported by its source and REVERSED, or SETTLED with a link
that leads nowhere. Spelling in upper or lower case is fine.

## 2. Rules of the study

1. One annotator, one pass. Label the items once, in the order of the file, from item 1 down, skipping none. You
   may stop after any item: the labelled rows are the sample (D7). Decide where to stop from the margins the
   design allows (the table in section 0; section 6, step 1), never from a score. Do not open `key.csv` and do not
   run the scoring (section 6, step 3) before you have stopped for good: both show how the dataset labels the
   items, and a label given after a score is not blind to it. Checking the file (section 6, step 1) is safe at any
   time; it compares nothing.
2. Do not look the claim up on the Epistemic Receipts site or in the dataset. They show the label you are being
   asked to give independently.
3. You may open the listed sources and search the web. Machine translation is fine for sources in other languages.
4. Aim for about three minutes an item. If the sources do not open and a short search does not settle it, answer
   CANNOT_JUDGE.
5. Do not change, sort, add or delete rows or columns. Save as CSV.
6. A label stands once it is given. Correct a typing mistake when you see it; do not go back over earlier items
   because later ones made you think again. There is no second annotator and no adjudication.

## 3. The labels

The seven definitions are quoted from the site's methodology page (`app/methodology/page.tsx`).

**RECORDED.** "The claim has been entered into the record — it exists in an authoritative source — but no active
community consensus has evaluated it. Most bulk-ingested pipeline records start here: a drug approval is recorded
in the Federal Register, a patent is recorded in the USPTO database, a law is recorded in the parliamentary
record."

**SETTLED.** "A community (usually expert literature or institutional bodies) has reached stable consensus that
the claim is correct. The consensus is not permanent — a SETTLED claim can be RE-EVALUATED — but it is stable
enough that reversal would require new evidence, not just argument."

**CONTESTED.** "Active, credentialed dispute. Multiple communities, or credible minority communities within the
same field, hold incompatible views and are producing evidence on both sides. Contested claims are not
“false” — they are genuinely open in the scientific or legal record."

**OPEN.** "The claim is in the record and not currently contested, but the question it poses has not been
resolved. It is waiting — waiting for data, for a trial to conclude, for an appeal to be heard. Open claims are
distinct from CONTESTED claims: there is no active dispute, just an unresolved question."

**UNRESOLVABLE.** "The claim cannot be resolved with available methods, even in principle, or the question is
structured such that no evidence could settle it. This is rare and always assigned by hand."

**REVERSED.** "A claim that was SETTLED and was subsequently formally overturned. Not a correction — a reversal.
The original claim was genuinely believed by the relevant community; new evidence or a formal re-evaluation
changed that."

**ABANDONED.** "A claim or research programme that was actively pursued but quietly stopped — not formally
refuted, just no longer pursued. The lack of follow-up is itself a data point."

**CANNOT_JUDGE.** Not a status. Use it when the sources do not open and a short search does not settle the
status, or when the claim text cannot be understood. Always add a note.

## 4. Decision rules

Rule 2 and rule 9 are decided (D1, D2). The other rules are proposals.

### The status label

1. **Judge the status of what the claim records, in its own community of record** (a court, a legislature, a
   regulator, the expert literature). The label is not a verdict on whether the sentence is true. A row that reads
   "The paper X was retracted on …" is a true sentence about a paper whose status is REVERSED.
2. **Institutional records: RECORDED or SETTLED.** A completed act of an institution is SETTLED: a law that was
   enacted, a judgment that was issued, a vote whose result was certified, a marketing authorisation in force, an
   adopted standard or nomenclature. A record that only says an item exists is RECORDED: a published paper, an
   archive catalogue entry, a registry entry, an indicator value, a filing, a bill that was introduced.
   An act that was later undone falls under rule 9.
3. **A published paper is RECORDED** unless the sources show that its finding has become the accepted view
   (SETTLED), is actively disputed (CONTESTED) or has been retracted (REVERSED). How plausible the abstract sounds
   does not count.
4. **REVERSED needs a formal act** by a body with the authority to undo the claim: a retraction notice, a repeal,
   an overruling judgment, a withdrawal of approval. Where such an act exists, answer REVERSED even if some people
   still defend the claim.
5. **CONTESTED needs an active dispute between credentialed parties**, with evidence on both sides, on the
   snapshot date. Criticism by one author, or a dispute that ended, is not enough.
6. **OPEN or UNRESOLVABLE.** OPEN: the question could be answered and has not been. UNRESOLVABLE: no evidence
   that could settle it exists or could be obtained.
7. **ABANDONED**: the claim or programme was pursued and then dropped without a formal act against it. If there
   was a formal act, it is REVERSED.
8. **When two labels seem to fit**, prefer the one backed by a formal act (REVERSED over CONTESTED, SETTLED over
   RECORDED), and write a note.
9. **The status is the one on the snapshot date.** A claim describes an act at the time it was made; you judge
   where it stands now. A statute that has been repealed, an approval that has been withdrawn, a judgment that has
   been overruled is REVERSED (rule 4), whatever the claim text says about its adoption. Check whether the act
   still stands when the sources or a short search can tell you; if they cannot, judge from what you have and
   write a note.

### The source question (`source_supports`)

S1. **Judge the sources listed in the row**, `source_1` to `source_6`, and nothing else. What you find by
    searching may inform the status label; it does not count here.
S2. **yes**: at least one listed source that you opened states what the claim states: the act, finding or event,
    with the names, dates and numbers the claim gives. Differences of wording do not matter. A source that is the
    record itself (the catalogue entry, the roll-call page, the retraction notice) counts.
S3. **no**: you opened at least one listed source, and none of those you opened supports the claim: it is about
    something else, it contradicts the claim, or it is a general page (a home page, a search form) that does not
    show the record. Note which links did not open, if any.
S4. **cannot open**: no listed source could be read: a dead link, an error or refusal, a login or paywall that
    hides the text that matters. If one source opens and settles the question, answer from it.
S5. **Other languages**: machine translation is fine. If the row lists no source (`sources_total` is 0), leave the
    cell empty.

## 5. Examples from the data (proposed; confirm or replace each)

The claims below are kept out of the sample: the sampler reads the identifiers in this file and leaves them out.
Four of them were already reviewed by a person and are outside the sampling frame for that reason. OPEN and
UNRESOLVABLE have one example each, because the release holds four claims of each.

| Label | Claim | Sources | Why |
|---|---|---|---|
| RECORDED | `cmpm8ztf83rtdsadnh6ilzz51` "The scientific study of associative learning began nearly 100 years ago with the pioneering studies of Thorndike and Pavlov, and it continues today as an active area of research and theory. …" (1997) | https://doi.org/10.1146/annurev.psych.48.1.573 | A published paper. Publication puts it in the record; nothing in the sources shows a community verdict on it (rule 3). |
| RECORDED | `cmq2rubki00tdsay2rklllnqx` "“Letter from E. W. Kenworthy to John Sengstacke” — archived at NARA, Record Group 220" (1950) | https://catalog.archives.gov/id/284920885 | An archive catalogue entry: a record that the item exists (rule 2). |
| SETTLED | `cmq5l12065tnwsal8afqclyq9` "The U.S. House of Representatives voted 418-1 on “Providing for the consideration of H.R. 1088, Investor and Capital Markets Fee Relief Act” (Congress 107, Roll Call 161, 2001-06-14) — passed." | https://voteview.com/rollcall/RH1070161 | A certified vote result: a completed institutional act (rule 2). |
| SETTLED | `cmq7e9w4h0000sa8h5733e00z` "Tobacco smoking is a primary cause of lung cancer in humans." (1950) | https://www.ncbi.nlm.nih.gov/pmc/articles/PMC2038856/ ; https://profiles.nlm.nih.gov/spotlight/nn/catalog/nlm:nlmuid-101584932X202-doc ; https://www.naag.org/our-work/naag-center-for-tobacco-and-public-health/the-master-settlement-agreement/ | Stable consensus of the expert literature and of public-health bodies. |
| CONTESTED | `cmq7e9wms000fsa8htr59wa9u` "Dietary saturated fat is a primary cause of coronary heart disease." (1953) | https://pubmed.ncbi.nlm.nih.gov/20071648/ ; https://pubmed.ncbi.nlm.nih.gov/13085148/ ; https://odphp.health.gov/our-work/nutrition-physical-activity/dietary-guidelines/previous-dietary-guidelines/1980 | Guidelines assert it and peer-reviewed meta-analyses dispute it: an active dispute with evidence on both sides (rule 5). |
| CONTESTED | `cmqkas9tm013asaxya8zy5xr7` "The American Academy of Pediatrics issued its first Clinical Practice Guideline for childhood obesity on 9 January 2023, recommending that clinicians treat children and adolescents with obesity promptly and intensively …" | https://publications.aap.org/pediatrics/article/151/2/e2022060640/190443/Clinical-Practice-Guideline-for-the-Evaluation-and ; https://www.aafp.org/pubs/afp/issues/2023/1000/editorial-aap-guideline-childhood-obesity.html | The second source is an editorial in another professional body's journal that disputes the guideline. |
| REVERSED | `cmq7jlox70000sa7ebs5sx088` "Racial segregation in public schools is constitutional." (1896) | https://supreme.justia.com/cases/federal/us/163/537/ ; https://supreme.justia.com/cases/federal/us/347/483/ ; https://supreme.justia.com/cases/federal/us/339/629/ | Held in Plessy v. Ferguson, overruled for public schools by Brown v. Board of Education: a formal act (rule 4). |
| REVERSED | `cmp9sl3cz13jvplosbzmvrrf8` "The paper “Notice of Retraction: Assessment of Trace Metal Pollution in Surface Sediments of a Eutrophic Lake” by D. Y. Zhao in 2011 5th International Conference on Bioinformatics and Biomedical Engineering was retracted on 2011-05-31." | https://doi.org/10.1109/icbbe.2011.5780821 | A retraction notice. The sentence is true; the status of the paper it records is REVERSED (rules 1 and 4). |
| ABANDONED | `cmq7e9wra000jsa8hmlpw28v3` "Nuclear fusion of deuterium can be induced electrochemically at room temperature (“cold fusion”)." (1989) | https://doi.org/10.1016/0022-0728(89)80006-3 ; https://www.osti.gov/servlets/purl/5144772 | Pursued, not reproduced, and dropped by the field without a formal act against it (rule 7). |
| ABANDONED | `cmqj7xppw000tsat6bbr9xe37` "Prefrontal leucotomy (lobotomy), introduced by António Egas Moniz and Almeida Lima in 1935--1936, has therapeutic value as a treatment for severe psychoses and mental illness." | https://www.nobelprize.org/prizes/medicine/1949/moniz/facts/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC11578627/ | A practice that medicine stopped using; no body formally overturned the claim. |
| OPEN | `cmqzjduw3000asa1juv9at4qn` "… Bernhard Riemann conjectured that all the non-trivial zeros of the Riemann zeta function have real part equal to 1/2 — the Riemann hypothesis. …" (1859) | https://www.claymath.org/library/monographs/MPPc.pdf ; https://en.wikipedia.org/wiki/Riemann_hypothesis | Unproved and not disputed: a question that could be answered and has not been (rule 6). |
| UNRESOLVABLE | `cmqghetl900g9sa5i0ioqi6l5` "An epidemic broke out in Athens in the early summer of 430 BCE during the Peloponnesian War and was described in clinical detail by Thucydides, who caught and survived it; the identity of the disease has never been determined." | https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.01.0200:book=2:chapter=47 ; https://doi.org/10.1016/j.ijid.2005.09.001 | The evidence that could settle it is not known to survive (rule 6). |

## 6. After labelling

Three steps, in this order.

1. **Check the file.** At any time while labelling, and once more when you stop:

   ```
   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv --check
   ```

   It reads the file against the item list and says which rows before the last labelled one have no label or no
   source answer yet, which spellings it does not know, and how many items carry each answer. When the labelled
   rows run from item 1 without a gap it also prints what a sample of that size can show: the half-width of a
   95 % interval for a share, for each part and for each status value in it. Those margins come from the design
   alone. It compares nothing with the dataset's labels and writes nothing. The same margins for any size,
   without a labels file:

   ```
   npx tsx scripts/paper/annotation-score.ts --plan 400
   ```

2. **Stop, and commit the file**, so that its history shows it was final before it was scored. The rows after
   your last label stay empty.

3. **Score it, once:**

   ```
   npx tsx scripts/paper/annotation-score.ts --labels docs/paper/annotation/labels.csv --annotator RC
   ```

   The labelled rows are the sample, whatever their number: an item stands for the claims of its stratum divided
   by the labelled items of that stratum, and the report opens with the size of the sample, the strata it does
   not represent and its margins. It writes `results.md` and `results.json` beside the key: for each status
   value, precision and recall of the dataset's label against yours, weighted to the release, with 95 %
   intervals; the overall agreement of the dataset's label with yours; the count matrix; and the share of claims
   whose listed source supports them, with the share whose source could not be opened. Each is given for all items, for the bulk records (with the
   enriched claims, without them, and for them alone) and for the curated trajectories. Items answered
   CANNOT_JUDGE are counted and left out of the comparison. No figure describes agreement between annotators,
   because there is one annotator.

The score shows how the dataset's labels compare with yours, so the labels have to be final before step 3, and
so does the size of the sample: labelling on after a score, and scoring again, is a second look. If the labels
file is changed after it was scored, the script refuses to score it again unless it is told to (`--rescore`), and
the report then says that the labels changed after they were first scored. A file with a gap (an unlabelled row
before the last labelled one, or a labelled row without its answer about the source) is refused; it can be
scored with `--allow-incomplete`, and the report says that the labelled rows are then not the nested sample.
