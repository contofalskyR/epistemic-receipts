/**
 * release-inputs.ts: the committed tables that the export reads besides the database, as pure functions.
 *
 *   docs/paper/release-exclusions.csv          importers left out of the release on grounds other than a licence
 *   docs/paper/enrichment-check/results.csv    the verdict on each history row of the enrichment check
 *   docs/paper/enrichment-states.csv           the state of the enrichment loop for each script (the scope of that check)
 *   docs/paper/list-check/results.csv          the outcome for each particular of each entry of the lists held in scripts
 *   docs/paper/claim-text-forms.csv            the form of the claim text, per importer
 *
 * export.ts turns them into columns of the release (status_history.unverifiedEnrichment and sourceCheck,
 * claims.listCheck, listCheckOtherPage and listCheckParticulars, pipelines.textForm) and into its rule of
 * exclusion; validate-export.ts and release-figures.ts read them again and compare. Every function takes the
 * text of a file and stops on a row it does not understand, so that a mistyped value cannot reach a released
 * column. No database access, no file access.
 */
import { OUTCOMES, type Outcome } from "./enrichment-lib";
import { parseCsv } from "./list-lib";

/** An identifier that may be written into a SQL literal or a file name: letters, digits and - _ : . only. */
const ID = /^[A-Za-z0-9][A-Za-z0-9_:.-]{0,119}$/;
const need = (ok: boolean, msg: string) => { if (!ok) throw new Error(msg); };

// ── Two definitions that the export and its validator share ──────────────────────────────────────────────────
/**
 * The importers whose later history rows record a retraction or a repeal. Such a row has no source of its own; it
 * counts as a documented change (trajectoryChange = t2_only) where the claim's own source link carries an address.
 */
export const RETRACTION_REPEAL_IMPORTERS = ["crossref_retractions_v1", "nz_repealed_acts_v1", "retraction_watch_v1"] as const;
/** An address a reader can open: a scheme, a host with a dot, anything after. Case-insensitive. */
export const URL_PATTERN = "^https?://[a-z0-9.-]+\\.[a-z]{2,}";

// ── Importers left out on grounds other than a licence ───────────────────────────────────────────────────────
export type Exclusion = { pipeline: string; ground: "verification"; decidedOn: string; reason: string; check: string; see: string[] };

/** docs/paper/release-exclusions.csv. The only ground it knows is a failed check against the importer's own sources. */
export function readExclusions(text: string): Exclusion[] {
  const out: Exclusion[] = [];
  for (const r of parseCsv(text)) {
    need(ID.test(r.pipeline ?? ""), `release-exclusions.csv: "${r.pipeline}" is not an importer tag`);
    need(r.ground === "verification", `release-exclusions.csv: ${r.pipeline} has the ground "${r.ground}"; the only ground this file knows is "verification"`);
    need(/^\d{4}-\d{2}-\d{2}$/.test(r.decided_on ?? ""), `release-exclusions.csv: ${r.pipeline} has no day of decision`);
    need((r.reason ?? "").trim().length > 0, `release-exclusions.csv: ${r.pipeline} has no reason`);
    need(!out.some((x) => x.pipeline === r.pipeline), `release-exclusions.csv: ${r.pipeline} is listed twice`);
    out.push({ pipeline: r.pipeline, ground: "verification", decidedOn: r.decided_on, reason: r.reason.trim(), check: (r.check ?? "").trim(), see: (r.see ?? "").split(";").map((x) => x.trim()).filter(Boolean) });
  }
  return out;
}

// ── The enrichment check ─────────────────────────────────────────────────────────────────────────────────────
/**
 * The values of status_history.sourceCheck: the check's seven outcomes and one more. Where the publisher refused
 * the check's client and only a title and an abstract could be read, the check records event_not_on_page with
 * fullText = unread: the row is not verified, and it is not refuted either. The release says which it is.
 */
export const SOURCE_CHECK_VALUES = [...OUTCOMES, "full_text_unread"] as const;
export type SourceCheckValue = (typeof SOURCE_CHECK_VALUES)[number];
export type SourceCheck = { historyId: string; claimId: string; outcome: Outcome; value: SourceCheckValue };

/** One verdict per history row (docs/paper/enrichment-check/results.csv, columns historyId, claimId, outcome, fullText). */
export function sourceChecks(text: string): SourceCheck[] {
  const out: SourceCheck[] = [];
  const seen = new Set<string>();
  for (const r of parseCsv(text)) {
    need(ID.test(r.historyId ?? "") && ID.test(r.claimId ?? ""), `enrichment-check/results.csv: row ${r.row} has no usable history id or claim id`);
    need((OUTCOMES as readonly string[]).includes(r.outcome), `enrichment-check/results.csv: row ${r.row} has the outcome "${r.outcome}"`);
    need(!seen.has(r.historyId), `enrichment-check/results.csv: the history row ${r.historyId} has two verdicts`);
    const unread = (r.fullText ?? "") === "unread";
    need(unread ? r.outcome === "event_not_on_page" : (r.fullText ?? "") === "", `enrichment-check/results.csv: row ${r.row} has fullText "${r.fullText}" with the outcome ${r.outcome}`);
    seen.add(r.historyId);
    out.push({ historyId: r.historyId, claimId: r.claimId, outcome: r.outcome as Outcome, value: unread ? "full_text_unread" : (r.outcome as Outcome) });
  }
  return out;
}

/** A row leaves T1 and T2 unless the check supported it. */
export const isUnverified = (value: SourceCheckValue) => value !== "supported";

/** The state of the enrichment loop whose rows were checked. */
export const CHECKED_STATE = "no web tools";

/** The claims named by the scripts of one state of the loop (docs/paper/enrichment-states.csv). */
export function claimsOfState(text: string, state: string = CHECKED_STATE): string[] {
  const rows = parseCsv(text);
  need(rows.length > 0 && rows.every((r) => ID.test(r.claimId ?? "") && (r.state ?? "") !== ""), "enrichment-states.csv: every row needs a claim id and a state");
  const ids = rows.filter((r) => r.state === state).map((r) => r.claimId);
  need(new Set(ids).size === ids.length, `enrichment-states.csv: a claim is named twice in the state "${state}"`);
  return ids;
}

// ── The lists held in scripts ────────────────────────────────────────────────────────────────────────────────
export const LIST_OUTCOMES = ["agrees", "agrees_when_rounded", "not_given", "differs", "no_page", "no_address"] as const;
export const OTHER_PAGE_OUTCOMES = ["agrees", "agrees_when_rounded", "not_found", "differs", "no_row"] as const;
export type ListOutcome = (typeof LIST_OUTCOMES)[number];
export type OtherPageOutcome = (typeof OTHER_PAGE_OUTCOMES)[number];
export type ListCheck = {
  claimId: string; importer: string;
  /** the entry against the page the claim cites: the worst of its particulars */
  own: ListOutcome;
  /** the entry against a page the claim does not cite (the second comparison), where one was made */
  other: OtherPageOutcome | null;
  /** particular → outcome against the page the claim cites, in the order of the results file */
  particulars: Record<string, ListOutcome>;
};

const OWN_TOKEN: Record<string, ListOutcome> = {
  agrees: "agrees", "agrees when rounded": "agrees_when_rounded", "not given": "not_given", differs: "differs", "no page": "no_page", "no address": "no_address",
};
const OTHER_TOKEN: Record<string, OtherPageOutcome | "own_label"> = {
  agrees: "agrees", "agrees when rounded": "agrees_when_rounded", "not found in the row": "not_found", differs: "differs", "no row": "no_row", "own label": "own_label",
};
/** The worst outcome first. An entry's result is the first of these that one of its particulars has. */
const OWN_ORDER: ListOutcome[] = ["differs", "not_given", "no_page", "no_address", "agrees_when_rounded", "agrees"];
const OTHER_ORDER: OtherPageOutcome[] = ["differs", "not_found", "no_row", "agrees_when_rounded", "agrees"];

/**
 * One result per entry from the lines of docs/paper/list-check/results.csv (one line per particular). The rule is
 * the one list-check.ts summarises with: an entry's result is the worst of its particulars. A label of the
 * importer's own ("Test No. 147") is not compared in the second comparison and is left out of it.
 */
export function listChecks(text: string): ListCheck[] {
  const byClaim = new Map<string, { importer: string; own: [string, ListOutcome][]; other: OtherPageOutcome[]; anyOther: boolean }>();
  for (const r of parseCsv(text)) {
    need(ID.test(r.claimId ?? "") && ID.test(r.importer ?? ""), `list-check/results.csv: line ${r.n} has no usable claim id or importer`);
    need(/^[A-Za-z][A-Za-z0-9 ()_-]{0,39}$/.test(r.fact ?? ""), `list-check/results.csv: claim ${r.claimId} has the particular "${r.fact}"`);
    const own = OWN_TOKEN[r.outcome];
    need(own !== undefined, `list-check/results.csv: claim ${r.claimId}, ${r.fact}: the outcome "${r.outcome}" is not one the release knows`);
    const e = byClaim.get(r.claimId) ?? { importer: r.importer, own: [], other: [], anyOther: false };
    need(e.importer === r.importer, `list-check/results.csv: claim ${r.claimId} is listed under two importers`);
    need(!e.own.some(([f]) => f === r.fact), `list-check/results.csv: claim ${r.claimId} has the particular "${r.fact}" twice`);
    e.own.push([r.fact, own]);
    if ((r.otherOutcome ?? "") !== "") {
      const other = OTHER_TOKEN[r.otherOutcome];
      need(other !== undefined, `list-check/results.csv: claim ${r.claimId}, ${r.fact}: the outcome "${r.otherOutcome}" of the second comparison is not one the release knows`);
      e.anyOther = true;
      if (other !== "own_label") e.other.push(other);
    }
    byClaim.set(r.claimId, e);
  }
  return [...byClaim].map(([claimId, e]) => ({
    claimId, importer: e.importer,
    own: OWN_ORDER.find((o) => e.own.some(([, x]) => x === o))!,
    other: e.anyOther ? (OTHER_ORDER.find((o) => e.other.includes(o)) ?? "agrees") : null,
    particulars: Object.fromEntries(e.own),
  }));
}

/** Counts of a list of values, most frequent first, ties by name. */
export function tally<T extends string>(values: T[]): Record<string, number> {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return Object.fromEntries([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

// ── The form of the claim text ───────────────────────────────────────────────────────────────────────────────
// Until 2026-12-25 there was a sixth form, title_or_abstract, for the two OpenAlex importers: the text of 218,771 of
// their claims was the opening of the work's abstract. The correction batch openalex-title-2026-12 replaced those
// texts with the stored title in the database (scripts/paper/corrections/README.md), so both importers are "title".
export const TEXT_FORMS = ["sentence", "title", "title_with_fields", "mixed", "drafted"] as const;
export type TextForm = (typeof TEXT_FORMS)[number];
/** What each form is, in the words the paper, the supplement and the data dictionary use. */
export const TEXT_FORM_MEANING: Record<TextForm, string> = {
  sentence: "a sentence or labelled statement that the importer builds from fields of the record",
  title: "the record's own title or name, alone",
  title_with_fields: "the record's title with other fields of the record before or after it (an archive, a creator, a number, a date)",
  mixed: "claims of both kinds (a title; a built sentence)",
  drafted: "a sentence written for the claim (curated trajectories, the book extraction, the earliest case studies)",
};

/** importer → form (docs/paper/claim-text-forms.csv, columns pipeline, textForm). */
export function textForms(text: string): Map<string, TextForm> {
  const out = new Map<string, TextForm>();
  for (const r of parseCsv(text)) {
    need(ID.test(r.pipeline ?? ""), `claim-text-forms.csv: "${r.pipeline}" is not an importer tag`);
    need((TEXT_FORMS as readonly string[]).includes(r.textForm), `claim-text-forms.csv: ${r.pipeline} has the form "${r.textForm}"`);
    need(!out.has(r.pipeline), `claim-text-forms.csv: ${r.pipeline} is listed twice`);
    out.set(r.pipeline, r.textForm as TextForm);
  }
  return out;
}
