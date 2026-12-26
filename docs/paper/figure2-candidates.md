# Figure 2: candidates of the second draw

Written by `scripts/paper/figures/figure2-candidates.ts verify` from the release `release-2026-12-25b`, the pages in its cache and the readings in `docs/paper/figures/fig2-readings.jsonl`. Do not edit: change the readings or the pick and run it again.

**For the owner.** You asked for candidates "where every row's source resolves and you can quote a passage giving the row's date to the day", up to six, and said you would pick three by opening the pages yourself. They are below, in the order in which they were tried. To pick, put three claim ids into `docs/paper/figures/fig2-pick.json` (the file says how) or name them, and the figure is drawn again from them.

**No pick yet.** Until there is one, Figure 2 shows candidates 1, 2, 3 (the first three of the list), and its legend says that the choice is pending.

## What the list is, and what it is not

- **The pool** is fixed by the files of the release: LLM-drafted curated trajectories that meet T1 5,077 → three or four history rows 755 → no row with a placeholder date 751 → every row names a source with an address 747 → rows consistent as stored 696 → label is the status of the latest row 671 → text names no year BC or BCE 661 → text of at most 240 characters 249 → every row dated to the day 119. The first eight conditions are those of the first draw; the last is new. By seed script: `seed:human-history-trajectories` 96, `seed:medicine-trajectories` 8, `law-settler` 7, `seed-trajectories` 2, `seed:historical-trajectories` 2, `seed-court-reversals` 4; none in `seed:climate-trajectories`, `seed:astronomy-trajectories`, `seed:nutrition-trajectories`.
- **The order** was fixed before any page was asked for: the seed scripts by size, one candidate of each in turn, the candidates of a script in a seeded order (seed `er-figure-2-second-draw`, another than the first draw's).
- **Three tests**, the first that fails decides. A: every row's source resolves for the check's client (`link-check/1.0 (research link-rot audit; one request per host at a time)`), by the rule of the link check. B: by code, the text fetched from each row's address writes the row's date to the day. C: for every row a passage is quoted that gives the date as the date of what the row records; I read the pages for this (the AI assistant that prepared the list), and the script then checks by code that each quoted passage stands in the text that was fetched and gives the date.
- **Asked for:** the pages of all 119 candidates of the pool, on 2026-12-25 (UTC), 315 addresses in all. By code, 85 candidates fail A, 21 fail B and 13 pass both.
- **Read:** the candidates that pass both, in the order of the list, until the sixth had passed C: 6 read, 0 of them fail C, 6 are listed. 7 more pass A and B and were not read (tried as numbers 72, 75, 77, 79, 91, 110, 115; all of `seed:human-history-trajectories`). They are next in line if you set a listed candidate aside.
- **What a quoted passage shows:** that the page gives that date for that event. It does not show that the page supports the row's status, and nobody has compared the rows with their pages beyond the date. The rows were drafted by a language model, which also chose their sources.
- A page that refused the client was not asked for in another way, so a candidate whose source is at such a site fails test A whatever the page says. Those pages may open in a browser.

## The candidates

### Candidate 1

> U.S. courts must exclude evidence obtained in violation of the Fourth Amendment's guarantee against unreasonable searches and seizures — a rule first established for federal courts in Weeks v. United States (1914).

- claim id `cmr3hmoi7000bsa3lllpw8zft` · seed script `law-settler` · current label CONTESTED · 4 history rows · tried as number 3

**Row 1: 1914-02-24, SETTLED (the status assigned at ingest)**

- The row's reason, as stored: Weeks v. United States (232 U.S. 383, 24 Feb 1914): A unanimous Court held that letters seized from Weeks's home by a federal officer without a warrant had to be returned and could not be used against him, because admitting illegally seized evidence would render the Fourth Amendment's protections meaningless. The ruling established the federal exclusionary rule as the enforcement mechanism for the Fourth Amendment.
- Source, as stored: Day J. Weeks v. United States, 232 U.S. 383 (1914). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/232/383>, status 200, page title "\| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "FREMONT WEEKS, Plff. in Err., v. UNITED STATES. No. 461. Argued and submitted December 2 and 3, 1913. Decided February 24, 1914."

**Row 2: 1949-06-27, SETTLED → CONTESTED**, a counted change (`t1`)

- The row's reason, as stored: Wolf v. Colorado (338 U.S. 25, 27 Jun 1949): The Court held that the Fourth Amendment's core protection is enforceable against the states through the Fourteenth Amendment, but declined to require the exclusionary rule in state prosecutions, holding that states could rely on alternative remedies such as civil suits and police discipline. This split the right from its federal remedy and left contested whether exclusion was constitutionally compelled.
- Source, as stored: Frankfurter J. Wolf v. Colorado, 338 U.S. 25 (1949). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/338/25>, status 200, page title "WOLF v. PEOPLE OF THE STATE OF COLORADO (two cases). \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "WOLF v. PEOPLE OF THE STATE OF COLORADO (two cases). Nos. 17 and 18. Argued Oct. 19, 1948. Decided June 27, 1949."

**Row 3: 1961-06-19, CONTESTED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: Mapp v. Ohio (367 U.S. 643, 19 Jun 1961): A 6–3 Court overruled Wolf, holding that 'all evidence obtained by searches and seizures in violation of the Constitution is, by that same authority, inadmissible in a state court.' The decision extended the exclusionary rule to the states, making it a uniform, constitutionally required remedy and resolving the federal/state inconsistency Wolf had created.
- Source, as stored: Clark J. Mapp v. Ohio, 367 U.S. 643 (1961). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/367/643>, status 200, page title "Dollree MAPP, etc., Appellant, v. OHIO. \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "Dollree MAPP, etc., Appellant, v. OHIO. No. 236. Argued March 29, 1961. Decided June 19, 1961."

**Row 4: 1984-07-05, SETTLED → CONTESTED**, a counted change (`t1`)

- The row's reason, as stored: United States v. Leon (468 U.S. 897, 5 Jul 1984): The Court created a 'good-faith' exception, holding that evidence seized by officers in objectively reasonable reliance on a warrant later found defective need not be excluded. By reframing the exclusionary rule as a judicially created deterrent remedy rather than a personal constitutional right, Leon reopened contestation over the rule's scope and triggered decades of further narrowing (e.g., Herring, Davis).
- Source, as stored: White J. United States v. Leon, 468 U.S. 897 (1984). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/468/897>, status 200, page title "UNITED STATES, Petitioner v. Alberto Antonio LEON et al. \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "UNITED STATES, Petitioner v. Alberto Antonio LEON et al. No. 82-1771. Supreme Court of the United States Argued Jan. 17, 1984. Decided July 5, 1984."

### Candidate 2

> Due process requires the prosecution to disclose to the defense evidence favorable and material to guilt or punishment — the Brady disclosure duty established in Brady v. Maryland (1963).

- claim id `cmr3hmoo6000osa3la42akx4y` · seed script `law-settler` · current label SETTLED · 3 history rows · tried as number 29 · also one of the three examples of the first draw

**Row 1: 1963-05-13, SETTLED (the status assigned at ingest)**

- The row's reason, as stored: Brady v. Maryland (373 U.S. 83, 13 May 1963): The Court held that 'the suppression by the prosecution of evidence favorable to an accused upon request violates due process where the evidence is material either to guilt or to punishment, irrespective of the good faith or bad faith of the prosecution.' The ruling established an affirmative constitutional disclosure obligation on prosecutors as a component of the fair-trial guarantee.
- Source, as stored: Douglas J. Brady v. Maryland, 373 U.S. 83 (1963). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/373/83>, status 200, page title "John L. BRADY, Petitioner, v. STATE OF MARYLAND. \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "John L. BRADY, Petitioner, v. STATE OF MARYLAND. No. 490. Argued March 18 and 19, 1963. Decided May 13, 1963."

**Row 2: 1985-07-02, SETTLED → CONTESTED**, a counted change (`t1`)

- The row's reason, as stored: United States v. Bagley (473 U.S. 667, 2 Jul 1985): The Court unified the standard for Brady violations around a single materiality test — evidence is material only if there is 'a reasonable probability that, had the evidence been disclosed, the result of the proceeding would have been different.' By conditioning the constitutional violation on this outcome-based standard rather than the fact of suppression, Bagley made the doctrine's application uncertain and heavily litigated.
- Source, as stored: Blackmun J. United States v. Bagley, 473 U.S. 667 (1985). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/473/667>, status 200, page title "UNITED STATES, Petitioner, v. Hughes Anderson BAGLEY. \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "UNITED STATES, Petitioner, v. Hughes Anderson BAGLEY. No. 84-48. Argued March 20, 1985. Decided July 2, 1985."

**Row 3: 1995-04-19, CONTESTED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: Kyles v. Whitley (514 U.S. 419, 19 Apr 1995): The Court clarified that Brady materiality is assessed by the cumulative effect of all suppressed favorable evidence, not item by item, and that the prosecution bears an inescapable duty to learn of and disclose favorable evidence known to police even if not communicated to the prosecutor. The decision stabilized the Bagley standard into a workable, enforceable rule.
- Source, as stored: Souter J. Kyles v. Whitley, 514 U.S. 419 (1995). Opinion of the Court.
- Address: <https://www.law.cornell.edu/supremecourt/text/514/419>, status 200, page title "Curtis Lee KYLES, Petitioner, v. John P. WHITLEY, Warden. \| Supreme Court \| US Law \| LII / Legal Information Institute"
- Passage: "Curtis Lee KYLES, Petitioner, v. John P. WHITLEY, Warden. No. 93-7927. Supreme Court of the United States Argued Nov. 7, 1994. Decided April 19, 1995."

### Candidate 3

> Iran and the P5+1 (United States, United Kingdom, France, Russia, China, and Germany) concluded the Joint Comprehensive Plan of Action (JCPOA), limiting Iran's nuclear programme in exchange for sanctions relief, in Vienna on 14 July 2015.

- claim id `cmqip76wx02mosax2qb6ximn3` · seed script `seed:human-history-trajectories` · current label CONTESTED · 3 history rows · tried as number 51

**Row 1: 2015-07-14, RECORDED (the status assigned at ingest)**

- The row's reason, as stored: After years of negotiation, Iran and the P5+1 announced agreement on the JCPOA in Vienna on 14 July 2015. The accord capped Iranian uranium enrichment levels and stockpiles, redesigned the Arak reactor, and imposed IAEA verification and monitoring in exchange for the lifting of nuclear-related sanctions.
- Source, as stored: Wikipedia — "Joint Comprehensive Plan of Action": agreement reached in Vienna 14 July 2015.
- Address: <https://en.wikipedia.org/wiki/Joint_Comprehensive_Plan_of_Action>, status 200, page title "Iran nuclear deal - Wikipedia"
- Passage: "The agreement was finalized in Vienna on 14 July 2015, between Iran and the P5+1 (the five permanent members of the United Nations Security Council (UNSC)—China, France, Russia, the United Kingdom, and the United States—plus Germany)"
- Reader's note: The address names the article "Joint Comprehensive Plan of Action"; Wikipedia serves it under the title "Iran nuclear deal".

**Row 2: 2016-01-16, RECORDED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: The UN Security Council unanimously endorsed the deal in Resolution 2231 on 20 July 2015, and on 16 January 2016 ("Implementation Day") the IAEA verified that Iran had completed the required nuclear-programme reductions, triggering the agreed sanctions relief. International legal endorsement plus verified compliance settled the JCPOA as an operative agreement.
- Source, as stored: Wikipedia — "Joint Comprehensive Plan of Action": UNSC Resolution 2231 adopted 20 July 2015; Implementation Day 16 January 2016.
- Address: <https://en.wikipedia.org/wiki/Joint_Comprehensive_Plan_of_Action>, status 200, page title "Iran nuclear deal - Wikipedia"
- Passage: "After the IAEA certified that Iran had met the relevant JCPOA requirements, all nuclear sanctions were lifted by the UN, the E.U. and the U.S. on 16 January 2016, "Implementation Day"."

**Row 3: 2018-05-08, SETTLED → CONTESTED**, a counted change (`t1`)

- The row's reason, as stored: On 8 May 2018 US President Donald Trump announced the United States' withdrawal from the JCPOA and the reimposition of sanctions, despite IAEA confirmation that Iran remained compliant. The withdrawal split the signatories, prompted Iran to begin exceeding agreed limits, and threw the deal's operative status into open international dispute.
- Source, as stored: Wikipedia — "United States withdrawal from the Joint Comprehensive Plan of Action": announced 8 May 2018.
- Address: <https://en.wikipedia.org/wiki/United_States_withdrawal_from_the_Joint_Comprehensive_Plan_of_Action>, status 200, page title "United States withdrawal from the Iran nuclear deal - Wikipedia"
- Passage: "On 8 May 2018, the United States under the first Trump administration announced its withdrawal from the Iran nuclear deal, formally known as the Joint Comprehensive Plan of Action (JCPOA)."

### Candidate 4

> Archbishop Thomas Becket was murdered by four knights of Henry II inside Canterbury Cathedral on 29 December 1170; he was canonized as a martyr by Pope Alexander III on 21 February 1173.

- claim id `cmqizpblr02x1sakzr4sbts2k` · seed script `seed:human-history-trajectories` · current label SETTLED · 3 history rows · tried as number 61

**Row 1: 1170-12-29, RECORDED (the status assigned at ingest)**

- The row's reason, as stored: Four knights of Henry II — Reginald FitzUrse, Hugh de Morville, William de Tracy, and Richard le Breton — strike down Archbishop Thomas Becket near the altar of Canterbury Cathedral. The clerk Edward Grim, who tried to shield Becket and had his own arm cut by the same blow, records the murder in his Vita Sancti Thomae, one of several eyewitness and near-contemporary accounts.
- Source, as stored: Edward Grim. Vita S. Thomae, Cantuariensis Archiepiscopi et Martyris — eyewitness account of the murder of Thomas Becket, 29 December 1170. (c. 1180; Fordham Medieval Sourcebook)
- Address: <https://sourcebooks.fordham.edu/source/grim-becket.asp>, status 200, page title "Internet History Sourcebooks: Medieval Sourcebook"
- Passage: "Thomas Becket, Archbishop of Canterbury was murdered on December 29, 1170 in Canterbury Cathedral."
- Reader's note: The passage is the sourcebook's introduction to Edward Grim's account, not a sentence of the account.

**Row 2: 1173-02-21, RECORDED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: Amid rapid and widespread veneration across Europe, Pope Alexander III canonizes Becket as a saint and martyr on 21 February 1173, little more than two years after the murder — formally settling Becket's status as martyr and the murder as established fact within the Church.
- Source, as stored: Canonization of Thomas Becket by Pope Alexander III, 21 February 1173; modern scholarship on the murder and cult of St Thomas of Canterbury.
- Address: <https://en.wikipedia.org/wiki/Thomas_Becket>, status 200, page title "Thomas Becket - Wikipedia"
- Passage: "Soon after, the faithful throughout Europe began venerating Becket as a martyr, and on 21 February 1173 – little more than two years after his death – he was canonised by Pope Alexander III in St Peter's Church, Segni."

**Row 3: 1174-07-12, SETTLED → SETTLED**, not counted as a change

- The row's reason, as stored: Henry II performs public penance at Becket's tomb in Canterbury on 12 July 1174, submitting to scourging by the monks and acknowledging his role in provoking the murder — a public royal act that further consolidates the established account of the assassination and its responsibility.
- Source, as stored: Henry II's public penance at Canterbury, 12 July 1174 — historical record.
- Address: <https://en.wikipedia.org/wiki/Thomas_Becket>, status 200, page title "Thomas Becket - Wikipedia"
- Passage: "On 12 July 1174, amidst the Revolt of 1173–1174, Henry humbled himself in public penance at Becket's tomb and at St Dunstan's Church, Canterbury, which became a popular pilgrimage site."

### Candidate 5

> The SARS-CoV-2 lineage B.1.617.2, first detected in India in late 2020, was designated a global Variant of Concern by the WHO on 11 May 2021 and given the name "Delta" on 31 May 2021.

- claim id `cmqi14myz01qh8ouh841cnd2f` · seed script `seed:human-history-trajectories` · current label SETTLED · 3 history rows · tried as number 63

**Row 1: 2020-10-05, OPEN (the status assigned at ingest)**

- The row's reason, as stored: The lineage that would become Delta was first detected in a sample from India dated 5 October 2020. Whether this new lineage carried enhanced transmissibility or immune escape — or was epidemiologically unremarkable — was initially an open question.
- Source, as stored: Wikipedia. "SARS-CoV-2 Delta variant" (lineage history and WHO designation timeline).
- Address: <https://en.wikipedia.org/wiki/SARS-CoV-2_Delta_variant>, status 200, page title "SARS-CoV-2 Delta variant - Wikipedia"
- Passage: "The Delta variant (B.1.617.2) was \[…\] a variant of SARS-CoV-2, the virus that causes COVID-19. It was first detected in India on 5 October 2020."

**Row 2: 2021-05-11, OPEN → RECORDED**, a counted change (`t1`)

- The row's reason, as stored: On 11 May 2021 the WHO reclassified B.1.617.2 from a Variant of Interest to a global Variant of Concern, citing evidence of higher transmissibility and reduced neutralisation amid India's catastrophic second wave.
- Source, as stored: Wikipedia. "SARS-CoV-2 Delta variant" (WHO Variant of Concern designation, 11 May 2021).
- Address: <https://en.wikipedia.org/wiki/SARS-CoV-2_Delta_variant>, status 200, page title "SARS-CoV-2 Delta variant - Wikipedia"
- Passage: "On 11 May 2021, the WHO also classified this lineage VOC, and said that it showed evidence of higher transmissibility and reduced neutralisation."

**Row 3: 2021-05-31, RECORDED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: On 31 May 2021 WHO assigned the Greek-letter label "Delta" to B.1.617.2 under its new variant-naming system. Over the following months Delta displaced earlier lineages to become the globally dominant variant, confirming the heightened transmissibility that motivated its designation.
- Source, as stored: WHO. "WHO announces simple, easy-to-say labels for SARS-CoV-2 Variants of Interest and Concern," 31 May 2021.
- Address: <https://www.who.int/news/item/31-05-2021-who-announces-simple-easy-to-say-labels-for-sars-cov-2-variants-of-interest-and-concern>, status 200, page title "WHO announces simple, easy-to-say labels for SARS-CoV-2 Variants of Interest and Concern"
- Passage: "WHO announces simple, easy-to-say labels for SARS-CoV-2 Variants of Interest and Concern 31 May 2021 Departmental update \[…\] WHO has assigned simple, easy to say and remember labels for key variants of SARS-CoV-2, the virus that causes COVID-19, using letters of the Greek alphabet."
- Reader's note: The day is the date printed under the heading of the announcement. The page says that labels were assigned and does not print the label Delta; the Wikipedia article of rows 1 and 2 says "The Delta variant was named on 31 May 2021".

### Candidate 6

> Civil rights workers James Chaney, Andrew Goodman, and Michael Schwerner were abducted and murdered by Ku Klux Klansmen near Philadelphia, Mississippi, on 21 June 1964 during the Freedom Summer voter-registration campaign.

- claim id `cmqi6f2os01ybsabaieykqm2g` · seed script `seed:human-history-trajectories` · current label SETTLED · 4 history rows · tried as number 70

**Row 1: 1964-06-21, RECORDED (the status assigned at ingest)**

- The row's reason, as stored: The three workers disappeared on 21 June 1964 after being arrested in Neshoba County and released into a Klan ambush. When their burned station wagon was found two days later, their deaths were widely presumed; the FBI opened the "Mississippi Burning" (MIBURN) investigation under intense national press attention.
- Source, as stored: Wikipedia. "Murders of Chaney, Goodman, and Schwerner" — abduction and disappearance, 21 June 1964.
- Address: <https://en.wikipedia.org/wiki/Murders_of_Chaney,_Goodman,_and_Schwerner>, status 200, page title "Murders of Chaney, Goodman, and Schwerner - Wikipedia"
- Passage: "On June 21, 1964, three civil rights movement activists, James Chaney, Andrew Goodman, and Michael Schwerner, were murdered in Neshoba County, Mississippi, by local members of the White Knights of the Ku Klux Klan."

**Row 2: 1964-08-04, RECORDED → SETTLED**, a counted change (`t1`)

- The row's reason, as stored: On 4 August 1964 the FBI recovered the three bodies from an earthen dam outside Philadelphia, Mississippi, confirming that the men had been murdered. The recovery and autopsies established the deaths as fact and intensified national pressure that helped advance civil rights legislation.
- Source, as stored: Wikipedia. "Murders of Chaney, Goodman, and Schwerner" — bodies recovered 4 August 1964.
- Address: <https://en.wikipedia.org/wiki/Murders_of_Chaney,_Goodman,_and_Schwerner>, status 200, page title "Murders of Chaney, Goodman, and Schwerner - Wikipedia"
- Passage: "The bodies of the CORE activists were found only after an informant (discussed in FBI reports only as "Mr. X") passed along a tip to federal authorities. \[…\] They were discovered on August 4, 1964, 44 days after their murder, underneath an earthen dam on Burrage's farm."

**Row 3: 1967-10-20, SETTLED → SETTLED**, not counted as a change

- The row's reason, as stored: In October 1967 a federal jury convicted seven defendants of conspiracy to deprive the victims of their civil rights — the first convictions in Mississippi for the killing of civil rights workers. The state of Mississippi brought no murder charges at the time.
- Source, as stored: Wikipedia. "Murders of Chaney, Goodman, and Schwerner" — 1967 federal civil-rights conspiracy convictions.
- Address: <https://en.wikipedia.org/wiki/Murders_of_Chaney,_Goodman,_and_Schwerner>, status 200, page title "Murders of Chaney, Goodman, and Schwerner - Wikipedia"
- Passage: "Seven defendants, mostly from Lauderdale County, were convicted. \[…\] Those found guilty on October 20, 1967, were Cecil Price, Klan Imperial Wizard Samuel Bowers, Alton Wayne Roberts, Jimmy Snowden, Billy Wayne Posey, Horace Barnette, and Jimmy Arledge."
- Reader's note: The row's stored reason says "In October 1967"; the row itself is dated to the day, and the page gives that day.

**Row 4: 2005-06-21, SETTLED → SETTLED**, not counted as a change

- The row's reason, as stored: Exactly 41 years to the day after the murders, on 21 June 2005, a Mississippi state jury convicted Klan organizer Edgar Ray Killen of three counts of manslaughter — the first state prosecution and conviction in the case.
- Source, as stored: Wikipedia. "Murders of Chaney, Goodman, and Schwerner" — Edgar Ray Killen convicted 21 June 2005.
- Address: <https://en.wikipedia.org/wiki/Murders_of_Chaney,_Goodman,_and_Schwerner>, status 200, page title "Murders of Chaney, Goodman, and Schwerner - Wikipedia"
- Passage: "On June 21, 2005, a jury convicted Killen on three counts of manslaughter; he was described as the man who planned and directed the killing of the civil rights workers."

## Candidates tried and not listed

**Pass tests A and B by code; not read** (after the last candidate listed).

| Tried | Claim | Seed script | Hosts of the rows' sources |
|---:|---|---|---|
| 72 | `cmqg9zsjy00cwsao71saf3ud4` | `seed:human-history-trajectories` | who.int |
| 75 | `cmqiycjdb02vpsa5urf0e5qo5` | `seed:human-history-trajectories` | en.wikipedia.org |
| 77 | `cmqil52at02gpsa8x6hjtp9oj` | `seed:human-history-trajectories` | en.wikipedia.org |
| 79 | `cmqkzbe9s04k5sawlhdzxxejs` | `seed:human-history-trajectories` | en.wikipedia.org |
| 91 | `cmqkzy6ov01bisa2dlmudy2c4` | `seed:human-history-trajectories` | en.wikipedia.org |
| 110 | `cmqjcj8ep00tzsa5c0l40xxpb` | `seed:human-history-trajectories` | en.wikipedia.org |
| 115 | `cmqil52s102hdsa8x32gx39w2` | `seed:human-history-trajectories` | en.wikipedia.org |

**Failed test B (a page does not write its row's date to the day): 21 candidates.** By the host of the first row whose date was not found:

| Host | Candidates |
|---|---:|
| en.wikipedia.org | 8 |
| nps.gov | 2 |
| aljazeera.com | 1 |
| bl.uk | 1 |
| cdc.gov | 1 |
| fourmilab.ch | 1 |
| gov.za | 1 |
| healthlaw.org | 1 |
| history.com | 1 |
| journals.aps.org | 1 |
| nsarchive2.gwu.edu | 1 |
| technologyreview.com | 1 |
| usgs.gov | 1 |

**Failed test A (a source does not resolve for this client): 85 candidates.** By the first row that fails: bot-refused 47, gone 25, unreachable 9, a condition of this draw (a PDF file, a readable text, an address of its own) 2, no answer 2. By its host and what it answered:

| Host | Answer | Candidates |
|---|---|---:|
| supreme.justia.com | bot-refused: status 403 | 12 |
| nature.com | unreachable: status 503 | 7 |
| pubmed.ncbi.nlm.nih.gov | bot-refused: a page for blocked clients, served with status 203 | 6 |
| archives.gov | gone: status 404 | 3 |
| gallica.bnf.fr | bot-refused: status 403 | 3 |
| loc.gov | bot-refused: status 403 | 3 |
| nejm.org | bot-refused: status 403 | 3 |
| avalon.law.yale.edu | gone: status 404 | 2 |
| cnsa.gov.cn | gone: status 404 | 2 |
| en.wikisource.org | gone: status 404 | 2 |
| isro.gov.in | gone: status 404 | 2 |
| nytimes.com | bot-refused: status 403 | 2 |
| science.org | bot-refused: status 403 | 2 |
| articles.adsabs.harvard.edu | bot-refused: status 405 | 1 |
| bbc.co.uk | gone: status 404 | 1 |
| bbc.com | gone: status 404 | 1 |
| biodiversitylibrary.org | bot-refused: status 403 | 1 |
| bl.uk | gone: status 404 | 1 |
| britannica.com | bot-refused: status 403 | 1 |
| cacmap.fda.gov | bot-refused: status 403 | 1 |
| cia.gov | resolves, but no text could be read from the answer | 1 |
| constitutionofindia.net | gone: status 404 | 1 |
| courtlistener.com | bot-refused: status 202 | 1 |
| discovermagazine.com | bot-refused: status 403 | 1 |
| documentarchiv.de | no answer (ERR\_SSL\_SSL/TLS\_ALERT\_HANDSHAKE\_FAILURE) | 1 |
| doi.org | bot-refused: status 403 | 1 |
| echo.mpiwg-berlin.mpg.de | bot-refused: status 403 | 1 |
| eisenhowerlibrary.gov | gone: status 404 | 1 |
| elections.org.za | bot-refused: status 403 | 1 |
| en.wikipedia.org | gone: status 404 | 1 |
| fai.org | bot-refused: status 403 | 1 |
| famous-trials.com | bot-refused: status 403 | 1 |
| gov.za | gone: status 404 | 1 |
| hayabusa2.jaxa.jp | gone: status 404 | 1 |
| home.cern | gone: status 404 | 1 |
| iaea.org | bot-refused: status 403 | 1 |
| icty.org | gone: status 404 | 1 |
| legislation.gov.uk | gone: status 404 | 1 |
| link.springer.com | unreachable: status 503 | 1 |
| mayoclinicproceedings.org | bot-refused: status 403 | 1 |
| nationalarchives.gov.uk | gone: status 404 | 1 |
| ncbi.nlm.nih.gov | bot-refused: a page for blocked clients, served with status 200 | 1 |
| news.bbc.co.uk | gone: status 404 | 1 |
| nps.gov | no answer (timeout) | 1 |
| rki.de | gone: status 404 | 1 |
| rmslusitania.info | bot-refused: status 409 | 1 |
| thelancet.com | bot-refused: status 403 | 1 |
| threemileisland.org | names a PDF file, answered with another kind of document | 1 |
| who.int | unreachable: status 500 | 1 |

Every address asked for, with its answer and the test each candidate failed: `docs/paper/figures/fig2-candidates-log.csv`. The record of the first draw: `docs/paper/figures/first-draw/`.
