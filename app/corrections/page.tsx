import Link from "next/link";
import { Suspense } from "react";
import CorrectionForm from "./CorrectionForm";
import reviewList from "@/data/vote-results-under-review.json";
import { REVIEW_GROUP_LABEL, type ReviewGroup } from "@/lib/vote-review";

// Rendered per request (front door phase 6; the page reads nothing from the
// database). As an ISR page it was prerendered without a query, so after a
// document load of a flag link (?claim=…&transition=…) the client router kept
// a route-cache entry from hydration that sent every <Link> to /corrections
// back to that query for 5 minutes — the form then filed a general correction
// against the earlier transition. /retraction-explorer had the same bug.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Corrections — Epistemic Receipts",
  description:
    "Public audit log of data-quality events: pipeline retirements, fabricated-record corrections, and schema diagnostics.",
};

type EventKind = "RETIRED" | "CORRECTED" | "DEPRECATED" | "DIAGNOSTIC";

interface AuditEntry {
  date: string;            // ISO YYYY-MM-DD
  kind: EventKind;
  source: string;          // pipeline tag, field, or system area
  title: string;
  description: string;
  details?: string[];      // bullet points
  recordsAffected?: number;
  resolutionLinks?: { label: string; href: string }[];
  /** Fragment id, for links from elsewhere on the site (e.g. the vote page's review note). */
  anchor?: string;
}

// The "Result under review" list behind /votes/[id] (data/vote-results-under-review.json).
const reviewCounts = Object.entries(reviewList.counts as Partial<Record<ReviewGroup, number>>).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
const reviewTotal = reviewList.votes.length;

// The links of the entry of 2026-12-25 and of the three entries of 2026-12-24 name a commit, not `main`: the
// scripts, their dry runs, the check of the nuclear-test list and the list in LATER.md are on the branch
// paper/scientific-data until it is merged. Point them at `main` after that.
const ENTRIES: AuditEntry[] = [
  {
    date: "2026-12-25",
    kind: "CORRECTED",
    source: "openalex_v1, openalex_journals_v1 (record texts)",
    title: "218,771 research-paper records carried the opening of the paper's abstract as their text: replaced with the paper's title",
    description:
      "The two importers that read OpenAlex make one record for each research paper. On 218,771 of their 344,462 records the text was not the paper's title but the opening of its abstract, 500 characters at most, as OpenAlex's record of the paper gave it when the record was imported in May and June 2026. An abstract is part of the paper, not of the catalogue entry that describes it. OpenAlex gives its own records freely, and says in its documentation that it does not ship abstracts as plain text for legal reasons. The licence of each paper was not looked up, so the texts could not be kept for those papers whose own licence allows it. Each of these records now has the paper's title as its text, taken character for character from the title the record already stored. The correction kept no copy of the former texts: not in the record's metadata and not in a table of its own. Each record's metadata says that its text was replaced, on what day, under which rule, and how many characters the former text had. Nothing else of a record changed: its label, its dates, its source link and its status history are as they were.",
    details: [
      "By importer: openalex_v1 207,793 of 318,775 records · openalex_journals_v1 10,978 of 25,687. The other 125,691 records already had the title as their text",
      "The former texts: exactly 500 characters 204,093 · fewer 14,678. On 32 of the records the former text was the opening of the title itself",
      "Checked against OpenAlex on 25 December 2026, for 100 of the records drawn by a fixed rule: on 74 the former text was exactly the opening 500 characters of the abstract in OpenAlex's record, or the whole abstract where that is shorter; on 17 it was that opening with small differences; on 8 OpenAlex's record holds another abstract today, and on 1 it holds none. OpenAlex revises its records, so a difference can be a change since the import",
      "Cause: the importer took the abstract, where OpenAlex's record of a paper had one, as the text of the record, cut at 500 characters, and the title only where the record had none. This is read from the records and from two comparisons with OpenAlex, the one above and one of 40 records whose text was already the title, 38 of which have no abstract in OpenAlex's record. The import script has not been changed in this correction; it has to be changed before it runs again",
      "The titles were taken as stored, without cleaning: 6,850 carry markup such as <i> or MathML, 918 an HTML entity, and 63 are longer than 500 characters. 4,138 of the records share their title with another of them: 317 now read \"Retraction\" and 106 \"Statement of Retraction\"",
      "133 of the former texts held an email address, 160 addresses in all, as abstracts sometimes do. None of the titles holds one",
      "The semantic-search embeddings of these records were computed from the former texts on 15 July 2026 and have not been recomputed yet",
      "Not changed: 16 status-history entries and 3 book-match notes whose stated reason quotes a passage of a former text, between 40 and about 240 characters; and the tags of statistical methods on 17,113 of the records, which were derived from the title and the former text",
      "Copies made before this correction still hold the former texts: version 1.0.0 of the dataset in the Zenodo archive, published on 30 September 2026, is a copy of the whole database, and the backups of the database server made before this correction hold them as well. Working files in this project's public code repository, among them audit worksheets, a list of citation mismatches, a test file and the outputs of earlier dry runs, quote passages of at least 290 of them",
    ],
    recordsAffected: 218771,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/8bc4be739f9f122d51b76244bfbf1fecf77174ca/scripts/paper/corrections/2026-12-openalex-title.sql" },
      { label: "Dry run and sample", href: "https://github.com/contofalskyR/epistemic-receipts/blob/8bc4be739f9f122d51b76244bfbf1fecf77174ca/scripts/paper/corrections/out/2026-12-openalex-title.dryrun.out" },
      { label: "The check against OpenAlex, and what was applied", href: "https://github.com/contofalskyR/epistemic-receipts/blob/8bc4be739f9f122d51b76244bfbf1fecf77174ca/scripts/paper/corrections/README.md" },
    ],
  },
  {
    date: "2026-12-24",
    kind: "DIAGNOSTIC",
    anchor: "nuclear-tests-withdrawn",
    source: "nuclear_tests_v1 (202 claims)",
    title: "202 nuclear-test claims withdrawn from the release pending re-verification",
    description:
      "The importer of nuclear weapons tests does not download its records. Its 202 tests are a list typed into the importer's script, and a language model wrote that list. The project's notes described the list as sourced to Wikipedia's test pages and as verified; no record of a check exists. On 24 December 2026 every entry was compared with the page its claim names. For 113 of the 202 there is no page to compare with: the address answers 404, or leads to a disambiguation page. Of the 89 that have a page, 10 state something the page gives otherwise and 8 state something the page does not give. The 113 were then compared with Wikipedia's lists of each country's tests, pages the claims do not cite, and 70 of them do not match: a date or a yield differs, or the lists hold no test of that name or date. The whole importer is therefore left out of version 2.0.0 of the dataset, the release prepared for the Zenodo archive. Nothing has been changed in the database: on this site the 202 claims are still shown, with the status they had. They stay out of the release until the list has been built again from a primary record and checked entry by entry.",
    details: [
      "Compared with the page the claim names: no page 113 (an address that answers 404 for 106, a disambiguation page for 7) · every particular agrees 67 · agrees once a figure is rounded 4 · states something the page does not give 8 · differs from the page 10",
      "Among the 10 that differ from their own page: three tests of Operation Grapple Z whose names and yields are shifted by one place against their dates; Trinity at 20 kt where the page gives 25 kt; Mosaic G2 at 98 kt, a figure the page calls unsubstantiated",
      "The 113 without a page, compared with Wikipedia's lists of each country's tests: a particular differs 46 · no test of that name or date 24, of which 20 Soviet · every particular agrees 32 · agrees once a figure is rounded 7 · a particular not found 4",
      "The comparison was made by code and, where the code could not decide, by a language model reading the fetched page; each such reading is recorded with the passage it rests on. No person has reviewed the readings",
      "Wikipedia is not a primary record of nuclear tests. A mismatch with it is a reason to look, not proof that an entry is wrong, and an entry that agrees has been confirmed against one page only",
      "In that release: the manifest names the importer as excluded on verification grounds and carries the result for each of the 202 entries",
      "Not done: no record has been deprecated or corrected. That will be a separate change, with its own entry here",
    ],
    recordsAffected: 202,
    resolutionLinks: [
      { label: "The check and its rules", href: "https://github.com/contofalskyR/epistemic-receipts/blob/bc5b206cb76dc388e91b49c4be0ed77aada6978e/docs/paper/list-check/README.md" },
      { label: "Every entry that does not agree", href: "https://github.com/contofalskyR/epistemic-receipts/blob/bc5b206cb76dc388e91b49c4be0ed77aada6978e/docs/paper/list-check/mismatches.md" },
      { label: "The export rule", href: "https://github.com/contofalskyR/epistemic-receipts/blob/bc5b206cb76dc388e91b49c4be0ed77aada6978e/docs/paper/release-exclusions.csv" },
    ],
  },
  {
    date: "2026-12-24",
    kind: "CORRECTED",
    source: "epistemicAxis (undated records, 13 pipelines)",
    title: "162,628 undated records were labelled SETTLED, or not labelled, where dated records of the same kind are RECORDED: relabelled",
    description:
      "A record gets its status label from the first entry of its status history, and that entry is written only when the record has a date. Records without a date never got one: most kept the label of an older blanket mapping, SETTLED, and some had no label. In the importers concerned a dated record starts as RECORDED (an archive catalogue entry, a chemical-ontology entry, a sanctions-list entry), so the same kind of record carried two labels depending on whether its date was known. Each undated record now carries the label its importer gives dated records. No record's history changed: no status-history entry was added, and each record's metadata keeps the old label, the new one and the rule.",
    details: [
      "Labelled SETTLED where the importer's dated records start RECORDED, 137,706: nara_catalog_v1 68,733 · chebi_v1 36,591 · jacar_v1 30,767 · ofac_sdn_v1 1,311 · wikidata_chips_v1 132 · taiwan_archives_v1 64 · loc_collections_v1 56 · uk_national_archives_v1 34 · europeana_wwi_v1 11 · openalex_v1 6 · romania_cnsas_v1 1",
      "Labelled SETTLED in an importer with no dated record, whose ingest rule says RECORDED, 1,867: omim_v1 1,512 · pubchem_v1 355",
      "No label at all, 23,055: nara_catalog_v1",
      "Checked against the database: every dated record starts RECORDED in ten of the eleven importers of the first group, 99.9 % in openalex_v1",
      "Unchanged: 15,143 undated records in eleven importers whose dated records start SETTLED or, where there is no dated record, whose ingest rule says SETTLED (drug nomenclature, enacted laws, reference tables)",
      "Cause: the 2026-06-08 mapping of the retired status field (HARD_FACT to SETTLED) was the only label undated records ever received",
    ],
    recordsAffected: 162628,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/scripts/paper/corrections/2026-12-undated-axis.sql" },
      { label: "Dry run and sample", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/scripts/paper/corrections/out/2026-12-undated-axis.dryrun.out" },
      { label: "What was applied", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/scripts/paper/corrections/README.md" },
    ],
  },
  {
    date: "2026-12-24",
    kind: "CORRECTED",
    source: "openalex_v1, courtlistener_scotus_v1 (status labels)",
    title: "271 papers were labelled RECORDED after their status history had moved on, and 60 court opinions had no label: labels brought in line",
    description:
      "A record's label is a copy of the last entry in its status history. For 271 research papers the copy was stale. Entries added between 15 July and 3 September 2026 say the paper's finding was later accepted, disputed or reversed, and the label stayed RECORDED. Sixty Supreme Court opinions had a first history entry and no label. Each label now matches the last entry of the record's history. The history entries are unchanged, and each record's metadata keeps the old label, the new one and the entry it follows.",
    details: [
      "Papers (openalex_v1): RECORDED to SETTLED 205 · RECORDED to CONTESTED 58 · RECORDED to REVERSED 8",
      "Supreme Court opinions (courtlistener_scotus_v1): no label to SETTLED 60",
      "Cause, for the papers: the later entries were researched and drafted by a language model, one script per paper, and those scripts insert history entries directly, without the routine that numbers each entry and copies the last one into the label",
      "Not changed: 165 curated trajectories whose label differs from their last dated entry; they are listed for review",
    ],
    recordsAffected: 331,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/scripts/paper/corrections/2026-12-axis-restamp.sql" },
      { label: "Dry run and sample", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/scripts/paper/corrections/out/2026-12-axis-restamp.dryrun.out" },
      { label: "The curated trajectories not changed", href: "https://github.com/contofalskyR/epistemic-receipts/blob/797233cb3edcce00569378aad4f0c045365e88f2/LATER.md" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "DIAGNOSTIC",
    anchor: "vote-results-under-review",
    source: "voteview_v1 (roll-call results)",
    title: `${reviewTotal.toLocaleString()} roll-call results under review`,
    description:
      "The Voteview importer recorded each roll call as passed when it had more yeas than nays. That is wrong whenever a vote needed a supermajority (three-fifths for cloture and budget waivers, two-thirds to suspend the House rules, override a veto or ratify a treaty), and for ties the Vice President broke. The 475 Senate cloture votes are already corrected (entry below). These remaining votes carry a \"Result under review\" note on their roll-call page until they are fixed, one vote type at a time, each batch under its own rule and approval. About 122 Senate cloture votes from 1975–1988 may also be wrong, but Voteview records no outcome before 1989; they will be checked against the Senate's own table of cloture votes rather than guessed from their descriptions.",
    details: reviewCounts.map(([g, n]) => `${(n ?? 0).toLocaleString()}: ${REVIEW_GROUP_LABEL[g as ReviewGroup]}`),
    recordsAffected: reviewTotal,
    resolutionLinks: [
      { label: "The list", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/data/vote-results-under-review.json" },
      { label: "How it is built", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/build-vote-review-list.ts" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "CORRECTED",
    source: "voteview_v1 (claim texts)",
    title: "85,987 roll-call claims had their vote description cut short — full text restored",
    description:
      "The Voteview importer cut each roll call's description to 77 characters and an ellipsis, so most vote claims named only the start of the question voted on. Each claim was matched to Voteview's record by Congress, chamber and roll-call number, and the full description put back. Nothing else in the text changed, and no vote result changed. Each claim's metadata keeps the old text.",
    details: [
      "Matched on Voteview's HSall_rollcalls.csv: Congress + chamber + roll-call number, one record per claim",
      "Whitespace runs in Voteview's descriptions collapsed to single spaces; the 2 texts that still end in \"...\" are Voteview's own",
      "The semantic-search embeddings for these claims were computed from the shortened texts and have not been recomputed yet",
    ],
    recordsAffected: 85987,
    resolutionLinks: [
      { label: "Restoration script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/restore-voteview-full-text.ts" },
      { label: "Voteview roll-call data", href: "https://voteview.com/data" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "CORRECTED",
    source: "congress_stock_act_v1 (sources)",
    title: "921 STOCK Act trade sources relabelled: they come from Quiver Quantitative, not the official filings",
    description:
      "The congressional stock-trade claims were imported from Quiver Quantitative's congressional-trading data, but each one's source was marked as a primary record and linked to the member's congressional biography page. Each source is now marked derivative, credits Quiver Quantitative by name, and links to Quiver's page for that member (checked live), or to Quiver's congressional-trading page for the 8 members without a congressional biography id. The trades themselves are unchanged. Each claim's metadata keeps the old source values.",
    details: [
      "Source type primary → derivative; \", via Quiver Quantitative\" added to each source name",
      "913 links point to the member's Quiver page (all 59 member pages loaded with a Quiver title); 8 point to Quiver's congressional-trading page",
      "The set is a single 2026-06-08 snapshot and does not grow",
    ],
    recordsAffected: 921,
    resolutionLinks: [
      { label: "Relabelling script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/relabel-stock-act-sources.ts" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "CORRECTED",
    source: "congress_votes_v1 (roll-call results)",
    title: "39 retired roll-call records still called failed votes \"passed\" or \"tied\" — corrected to match Voteview",
    description:
      "Among the 497 duplicate roll-call claims retired in favour of their Voteview records (entry below), 39 still carried the same wrong result the Senate cloture fix had already corrected on the Voteview side: 37 read \"passed\" and 2 \"tied\" where the motion failed for want of three-fifths. Each now carries the corrected result of the Voteview record that replaced it, so every pair of twins agrees. These claims stay retired; their old addresses redirect to the Voteview records.",
    details: [
      "37 read \"passed\" and 2 \"tied\"; all 39 now read failed, as their Voteview twins do",
      "Threshold recorded as three-fifths, from the Voteview twin",
      "Each retired claim's metadata keeps the correction",
    ],
    recordsAffected: 39,
    resolutionLinks: [
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/correct-congress-votes-lv-results.ts" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "CORRECTED",
    source: "congress_votes_v1 → voteview_v1",
    title: "497 duplicate roll-call claims retired in favour of their Voteview records",
    description:
      "Two datasets held the same congressional roll calls: congress_votes_v1 (505 passage and cloture votes on enacted bills since 2013) and voteview_v1 (every roll call since 1789). 497 congress_votes_v1 claims matched exactly one Voteview record on date, official roll-call number, tally and bill number, and are retired: hidden from default views, kept for audit, and each points to the record that replaced it, so its old address redirects there. 37 of them still called failed cloture votes \"passed\", an error already corrected on the Voteview side. Each surviving claim gains the retired record's official senate.gov or clerk.house.gov roll-call page as a second source.",
    details: [
      "Matched on Voteview's official (clerk) roll-call number, date, yea/nay tally and bill number; every match was one-to-one",
      "8 congress_votes_v1 claims stay live: 7 whose official tally differs from Voteview's (4 of them ties broken by the Vice President) and 1 with no Voteview record",
      "Left behind with the retired claims: their topic tags, locations and \"passed during\" relations, whose provenance is undocumented",
      "Also linked: the 92 bills of the 119th Congress tracked as bills and recorded as enacted laws (bill → law)",
    ],
    recordsAffected: 497,
    resolutionLinks: [
      { label: "Deduplication script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/dedupe-congress-votes.ts" },
    ],
  },
  {
    date: "2026-10-13",
    kind: "CORRECTED",
    source: "voteview_v1 (Senate roll calls)",
    title: "475 Senate cloture votes were labelled \"passed\" — they failed",
    description:
      "The Voteview importer inferred each roll call's result as yeas > nays and ignored Voteview's own vote_result and the Senate's supermajority rules. Cloture needs three-fifths of senators (two-thirds on rules changes), so a 59–41 cloture vote fails; 475 such votes since 1989 read \"passed\" (466) or \"tied\" (9). Each claim now ends \"— failed.\", its vote records the failed result and the required threshold, and the claim's metadata keeps the correction: the text before and after, the Voteview roll-call link and tally, and the date. The vote's history is unchanged; only our label was wrong.",
    details: [
      "Evidence: Voteview's HSall_rollcalls.csv, where vote_result names the cloture motion as rejected for every one of the 475",
      "Thresholds recorded from Voteview's majority_requirement: three-fifths 470, two-thirds 3, simple majority 2",
      "Not yet corrected: 122 cloture votes from 1975–1988 (Voteview gives no vote_result before 1989) and 814 other votes whose stored result disagrees with Voteview; each group needs its own rule and is queued",
    ],
    recordsAffected: 475,
    resolutionLinks: [
      { label: "Example: 59–41 cloture vote, 1998", href: "/claims/cmq5l0zit5oyfsal83wd26glu" },
      { label: "Correction script", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/scripts/correct-senate-cloture.ts" },
      { label: "Voteview roll-call data", href: "https://voteview.com/data" },
    ],
  },
  {
    date: "2026-06-08",
    kind: "CORRECTED",
    source: "Claim.currentStatus / epistemicStatus",
    title: "Two undocumented status values discovered and resolved via epistemicAxis backfill",
    description:
      "A pre-migration diagnostic over all 1,466,486 active claims surfaced two values written by historical ingesters that were not in the original schema docstrings: VERIFIED (2,011 records) in currentStatus and established (2,886 records) in epistemicStatus. Rather than retroactively rewrite the source columns, both values were mapped into the new 5-way epistemicAxis column (treated as RECORDED) during backfill, preserving the legacy fields for audit.",
    details: [
      "currentStatus = VERIFIED: 2,011 claims (legacy ingesters that wrote into the wrong column)",
      "epistemicStatus = established: 2,886 claims (not in original docstring)",
      "Resolution: introduced epistemicAxis column with explicit mapping rules; legacy values preserved",
    ],
    recordsAffected: 4897,
    resolutionLinks: [
      { label: "Diagnostic doc", href: "https://github.com/contofalskyR/epistemic-receipts/blob/main/docs/epistemic-status-diagnostic-2026-06-08.md" },
    ],
  },
  {
    date: "2026-05-12",
    kind: "RETIRED",
    source: "uspto_v1 (Pipeline 5)",
    title: "USPTO Patents pipeline retired — fabricated metadata confirmed on audit",
    description:
      "Pipeline 5 ingested 182 US patent claims and 97 distinct patent numbers using a hardcoded curated list. On audit, records were confirmed to contain fabricated metadata sourced from model recall rather than the USPTO registry. The fabrication was structural: model memory produced internally consistent but incorrect records.",
    details: [
      "Exact scope: 182 claims, 97 distinct patent numbers",
      "Failure mode A (fabricated metadata): US4431740 carried the correct patent number but title and inventors were lifted from a different patent — US4237224, the Cohen-Boyer chimeric DNA patent. The two patents share a technological lineage that made the confabulation plausible but unverifiable without live API access. Pattern analysis of other records in the batch showed the same signature.",
      "Failure mode B (structural contamination): court-case-style citation strings were placed in the assignee field for the tobacco patent bucket during ingestion — a separate bug from the fabrication issue, likely caused by inadequate field validation in the ingest script.",
      "Resolution: all 182 claims set to verificationStatus=DEPRECATED with metadata.deprecation_reason documenting both failure modes. Records retained in database for audit trail. Script relocated to scripts/retired/ingest-uspto-patents.ts to prevent re-runs.",
      "Doctrine change: AGENTS.md codified the verifiable-sources rule — 'curated lists in HARD_FACT pipelines must be sourced from a verifiable external record (live API, Wikipedia article with citation, peer-reviewed publication, or government database); training-data recall is not a verifiable source.' GenBank (Pipeline 3) had already implemented this correctly by verifying accessions against ncbi.nlm.nih.gov before approval. The USPTO pipeline failed to do so because the absence of a working USPTO bulk API made model recall feel like an acceptable substitute. It was not.",
    ],
    recordsAffected: 182,
    resolutionLinks: [
      { label: "Pipeline data card — uspto_v1", href: "/datasets/uspto_v1" },
      { label: "Methodology — deprecation policy", href: "/methodology#deprecation" },
      { label: "Methodology — reference-tier test", href: "/methodology#reference-tier" },
    ],
  },
];

const KIND_STYLE: Record<EventKind, string> = {
  RETIRED:    "bg-red-950/60 text-red-300 border-red-900/60",
  CORRECTED:  "bg-blue-950/60 text-blue-300 border-blue-900/60",
  DEPRECATED: "bg-orange-950/60 text-orange-300 border-orange-900/60",
  DIAGNOSTIC: "bg-gray-800/60 text-gray-300 border-gray-700/60",
};

export default function CorrectionsPage() {
  const sorted = [...ENTRIES].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="max-w-3xl mx-auto space-y-10 pb-16">
      {/* Header */}
      <div className="space-y-3">
        <p className="text-xs text-gray-600 font-mono uppercase tracking-widest">
          Corrections
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-white leading-snug">
          Public audit log
        </h1>
        <p className="text-sm text-gray-400 leading-relaxed max-w-2xl">
          We log every meaningful data-quality event on our side of the ledger: pipelines retired,
          records corrected or marked deprecated, schema diagnostics that changed how we read existing data.
          Nothing is hard-deleted &mdash; deprecated records stay in the database with a{" "}
          <span className="font-mono">verificationStatus</span> flag and a written reason, so the audit
          trail outlives any single fix.
        </p>
      </div>

      {/* Flag a receipt — public correction form (rides /api/feedback) */}
      <Suspense fallback={null}>
        <CorrectionForm />
      </Suspense>

      {/* Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-gray-800 bg-gray-900/40 px-5 py-4">
          <p className="text-xs text-gray-500 font-mono uppercase tracking-widest">Logged events</p>
          <p className="mt-1 text-3xl font-semibold text-white tabular-nums">{sorted.length}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900/40 px-5 py-4">
          <p className="text-xs text-gray-500 font-mono uppercase tracking-widest">Pipelines retired</p>
          <p className="mt-1 text-3xl font-semibold text-white tabular-nums">
            {sorted.filter((e) => e.kind === "RETIRED").length}
          </p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900/40 px-5 py-4">
          <p className="text-xs text-gray-500 font-mono uppercase tracking-widest">Records affected</p>
          <p className="mt-1 text-3xl font-semibold text-white tabular-nums">
            {sorted
              .reduce((s, e) => s + (e.recordsAffected ?? 0), 0)
              .toLocaleString()}
          </p>
        </div>
      </div>

      {/* Audit log */}
      <div className="space-y-3">
        {sorted.map((e, i) => (
          <article
            key={i}
            id={e.anchor}
            className="rounded-lg border border-gray-800 bg-gray-900/40 px-5 py-5 space-y-3 scroll-mt-20"
          >
            <header className="flex items-start gap-3 flex-wrap">
              <span className="font-mono text-xs text-gray-500 tabular-nums shrink-0 mt-0.5">
                {e.date}
              </span>
              <span
                className={`text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${KIND_STYLE[e.kind]} shrink-0`}
              >
                {e.kind}
              </span>
              <span className="text-xs font-mono text-gray-400 shrink-0">
                {e.source}
              </span>
              {typeof e.recordsAffected === "number" && (
                <span className="text-xs text-gray-500 shrink-0 ml-auto">
                  {e.recordsAffected.toLocaleString()} records affected
                </span>
              )}
            </header>

            <h2 className="text-sm font-semibold text-white leading-snug">
              {e.title}
            </h2>

            <p className="text-sm text-gray-400 leading-relaxed">{e.description}</p>

            {e.details && e.details.length > 0 && (
              <ul className="text-xs text-gray-500 space-y-1 list-disc pl-5">
                {e.details.map((d, j) => (
                  <li key={j}>{d}</li>
                ))}
              </ul>
            )}

            {e.resolutionLinks && e.resolutionLinks.length > 0 && (
              <div className="flex gap-3 flex-wrap pt-1 border-t border-gray-800">
                {e.resolutionLinks.map((l) =>
                  /^https?:\/\//.test(l.href) ? (
                    <a
                      key={l.href + l.label}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                    >
                      {l.label} &rarr;
                    </a>
                  ) : (
                    <Link
                      key={l.href + l.label}
                      href={l.href}
                      className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                    >
                      {l.label} &rarr;
                    </Link>
                  ),
                )}
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Principles */}
      <div className="rounded-lg border border-gray-800 bg-gray-900/40 px-5 py-5 space-y-3 text-sm text-gray-400 leading-relaxed">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-500">
          How we handle data-quality events
        </h2>
        <ul className="space-y-2 text-sm">
          <li>
            <span className="text-gray-300 font-medium">No hard deletes.</span> Deprecated records
            are flagged, not erased. The audit trail must outlive any single correction.
          </li>
          <li>
            <span className="text-gray-300 font-medium">Reasons are written down.</span> Every
            deprecation carries a <span className="font-mono">metadata.deprecation_reason</span>{" "}
            string referencing the specific failure mode.
          </li>
          <li>
            <span className="text-gray-300 font-medium">Pipelines that fail audit are retired,
              not patched.</span> When a data source can&apos;t support per-record verification at
            reasonable cost, the source is retired rather than left in the canon.
          </li>
          <li>
            <span className="text-gray-300 font-medium">
              humanReviewed and autoApproved stay separate.
            </span>{" "}
            A human review flag is never set by a script to work around a visibility bug &mdash; the
            filter is fixed instead.
          </li>
        </ul>
      </div>
    </div>
  );
}
