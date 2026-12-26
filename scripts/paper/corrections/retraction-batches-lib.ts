/**
 * retraction-batches-lib.ts: what the two correction batches of Build 7a decide, as functions
 * without a database (docs/paper/decisions.md §1i, §2i; README.md in this folder).
 *
 *   retraction-dates-2026-12   claims already labelled REVERSED because of a retraction:
 *                              the date of the retraction, wherever it is stored
 *   retracted-papers-2026-12   OpenAlex papers labelled RECORDED that are retracted with a
 *                              known date: one RECORDED -> REVERSED row each
 *
 * Both read docs/paper/retraction-check/results.csv, the check of every DOI against Crossref,
 * Retraction Watch and OpenAlex (scripts/paper/retraction-check.py). Nothing here guesses a
 * date: a date is the one that file gives, at the precision it gives.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

export const BATCH_DATES = "retraction-dates-2026-12";
export const BATCH_PAPERS = "retracted-papers-2026-12";
export const CHECK_FILE = "docs/paper/retraction-check/results.csv.gz";
export const RECORD_IMPORTER = "crossref_retractions_v1";
export const PAPER_IMPORTERS: readonly string[] = ["openalex_v1", "openalex_journals_v1"];
/** Source.ingestedBy of a notice the batches create, and of a Retraction Watch record. */
export const NOTICE_TAG = "crossref_retraction_notices_v1";
export const RW_TAG = "retraction_watch_records_v1";
/** The sources the retraction importer made, one per paper, whose address is the paper's own DOI. */
export const RECORD_SOURCE_PREFIX = "crossref_retraction_source_";

export type Group = "A" | "B" | "C" | "D" | "";
export type Precision = "DAY" | "MONTH" | "YEAR";

export interface CheckRow {
  claimId: string; importer: string; doi: string; label: string; group: Group;
  date: string; datePrecision: string; dateFrom: string;
  noticeDoi: string; noticeType: string; noticeAtCrossref: string; noticePublished: string;
  rwRecordId: string; flags: string;
}

// ── the check file ──────────────────────────────────────────────────────────────

/** RFC 4180: quoted fields, doubled quotes, line breaks inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  const head = rows.shift() ?? [];
  return rows.filter((r) => r.length > 1 || r[0] !== "").map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

export function readCheck(path: string): CheckRow[] {
  const raw = readFileSync(path);
  const text = path.endsWith(".gz") ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
  const need = ["claimId", "importer", "doi", "label", "group", "date", "datePrecision", "dateFrom", "noticeDoi", "noticeType", "noticeAtCrossref", "noticePublished", "rwRecordId", "flags"];
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error(path + " holds no rows");
  for (const k of need) if (!(k in rows[0])) throw new Error(path + " has no column " + k);
  const seen = new Set<string>();
  for (const r of rows) {
    if (!["A", "B", "C", "D", ""].includes(r.group)) throw new Error("row of " + r.claimId + ": group " + JSON.stringify(r.group));
    if (seen.has(r.claimId)) throw new Error("claim " + r.claimId + " is in the check file twice");
    seen.add(r.claimId);
  }
  return rows as unknown as CheckRow[];
}

// ── dates ───────────────────────────────────────────────────────────────────────

/** "2019", "2019-11" or "2019-11-20", and nothing else: the first day of the period, UTC, with its precision. */
export function dateOf(iso: string): { date: Date; precision: Precision } | null {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]), mo = m[2] ? Number(m[2]) : 1, d = m[3] ? Number(m[3]) : 1;
  if (y < 1600 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { date, precision: m[3] ? "DAY" : m[2] ? "MONTH" : "YEAR" };
}

/** A stored date as the check file writes it, cut to its precision. */
export function isoOf(d: Date, precision: string | null): string {
  const s = d.toISOString();
  return precision === "YEAR" ? s.slice(0, 4) : precision === "MONTH" || precision === "QUARTER" ? s.slice(0, 7) : s.slice(0, 10);
}

/** The date of a check row, or why it cannot be used. */
export function targetOf(row: CheckRow): { date: Date; precision: Precision } | { problem: string } {
  const t = dateOf(row.date);
  if (!t) return { problem: "the check gives no usable date (" + JSON.stringify(row.date) + ")" };
  if (t.precision !== row.datePrecision) return { problem: "the check's date " + row.date + " is not of the precision it states (" + row.datePrecision + ")" };
  return t;
}

// ── the text of a retraction record ─────────────────────────────────────────────

const TAIL = / was retracted on \d{4}-\d{2}-\d{2}\.$/;
export const TAIL_UNKNOWN = " was retracted; the date of the retraction is not known.";

/**
 * The text of a crossref_retractions_v1 claim ends "… was retracted on YYYY-MM-DD." Only that
 * ending is rewritten. A and B: the corrected date, said at its precision. C: that the date is
 * not known. null when the text has another form: such a claim is listed, not changed.
 */
export function retractionSentence(text: string, group: Group, iso: string): string | null {
  if (!TAIL.test(text)) return null;
  if (group === "C") return text.replace(TAIL, () => TAIL_UNKNOWN);
  if (group !== "A" && group !== "B") return null;
  const t = dateOf(iso);
  if (!t) return null;
  return text.replace(TAIL, () => " was retracted " + (t.precision === "DAY" ? "on " : "in ") + iso + ".");
}

// ── sources ─────────────────────────────────────────────────────────────────────

export const sourceKey = (doi: string): string => doi.toLowerCase().replace(/[^a-z0-9]/g, "_");
export const doiUrl = (doi: string): string => "https://doi.org/" + encodeURI(doi).replace(/[<>"#?]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

export interface SourceSpec { externalId: string; name: string; url: string; publishedAt: string; methodologyType: "primary" | "derivative"; ingestedBy: string }

const cut = (s: string, n: number): string => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const WORD: Record<string, string> = { retraction: "Retraction", withdrawal: "Withdrawal", removal: "Removal" };

/** The separate notice of a group-A paper, as a Source. Named from Crossref's record of the paper, not from the publisher's page. */
export function noticeSource(row: CheckRow, title: string | null): SourceSpec {
  const kind = WORD[row.noticeType] ?? "Retraction";
  return {
    externalId: "crossref_retraction_notice_" + sourceKey(row.noticeDoi),
    name: kind + " notice" + (title ? ' for "' + cut(title, 300) + '"' : "") + " (DOI " + row.noticeDoi + ")",
    url: doiUrl(row.noticeDoi),
    publishedAt: row.noticePublished || row.date,
    methodologyType: "primary",
    ingestedBy: NOTICE_TAG,
  };
}

/** The Retraction Watch record of a group-B paper, as a Source. Its address is the paper's own: no other page states the retraction. */
export function recordSource(row: CheckRow, title: string | null): SourceSpec {
  return {
    externalId: "retraction_watch_record_" + row.rwRecordId,
    name: "Retraction Watch record " + row.rwRecordId + (title ? ': retraction of "' + cut(title, 300) + '"' : "") + " (DOI " + row.doi + ")",
    url: doiUrl(row.doi),
    publishedAt: row.date,
    methodologyType: "derivative",
    ingestedBy: RW_TAG,
  };
}

/** The reason of a row that retracted-papers-2026-12 adds. */
export function reasonFor(row: CheckRow): string {
  if (row.group === "A") {
    const kind = (WORD[row.noticeType] ?? "Retraction").toLowerCase();
    const from = row.dateFrom === "retraction_watch"
      ? "The date is Retraction Watch's date for that notice (record " + row.rwRecordId + ")."
      : "The date is the notice's own date of publication in Crossref's record.";
    return "Retracted. Crossref's record of the paper lists a separate " + kind + " notice, DOI " + row.noticeDoi + ". " + from;
  }
  return "Retracted. Retraction Watch record " + row.rwRecordId + " gives the retraction of this paper and its date; Crossref lists no separate notice.";
}

// ── the correction record in Claim.metadata ─────────────────────────────────────

export interface RowState { occurredAt: string; datePrecision: string | null; sourceId: string | null }
export interface Entry {
  batch: string; date: string; field: string; group: string;
  before: Record<string, unknown>; after: Record<string, unknown>;
  rule: string; by: string;
  /** What the write had to create to hold this entry; the undo removes it again. */
  created?: "metadata" | "corrections";
}

export type MetaState = { ok: true; meta: Record<string, unknown> | null; list: unknown[] | null } | { ok: false; problem: string };

export function metaState(metadata: unknown): MetaState {
  if (metadata === null || metadata === undefined) return { ok: true, meta: null, list: null };
  if (typeof metadata !== "object" || Array.isArray(metadata)) return { ok: false, problem: "metadata is not an object" };
  const meta = metadata as Record<string, unknown>;
  if (!("corrections" in meta)) return { ok: true, meta, list: null };
  if (!Array.isArray(meta.corrections)) return { ok: false, problem: "metadata.corrections is not a list" };
  return { ok: true, meta, list: meta.corrections };
}

export function carries(metadata: unknown, batch: string): Entry | null {
  const s = metaState(metadata);
  if (!s.ok || !s.list) return null;
  const e = s.list.find((x) => typeof x === "object" && x !== null && (x as { batch?: unknown }).batch === batch);
  return (e as Entry | undefined) ?? null;
}

/** metadata with the entry appended; the entry says what had to be created for it. */
export function withEntry(metadata: unknown, entry: Entry): Record<string, unknown> {
  const s = metaState(metadata);
  if (!s.ok) throw new Error(s.problem);
  if (s.list && s.list.some((x) => typeof x === "object" && x !== null && (x as { batch?: unknown }).batch === entry.batch)) throw new Error("already carries " + entry.batch);
  const e: Entry = { ...entry };
  if (s.meta === null) e.created = "metadata";
  else if (s.list === null) e.created = "corrections";
  return { ...(s.meta ?? {}), corrections: [...(s.list ?? []), e] };
}

/** metadata as it was before the entry: null when the write created the object, without the key when it created the list. */
export function withoutEntry(metadata: unknown, batch: string): Record<string, unknown> | null {
  const s = metaState(metadata);
  if (!s.ok || !s.list || !s.meta) throw new Error("does not carry " + batch);
  const e = carries(metadata, batch);
  if (!e) throw new Error("does not carry " + batch);
  const rest = s.list.filter((x) => x !== e);
  if (rest.length === 0 && e.created === "metadata" && Object.keys(s.meta).length === 1) return null;
  if (rest.length === 0 && (e.created === "corrections" || e.created === "metadata")) {
    const { corrections: _gone, ...others } = s.meta;
    void _gone;
    return others;
  }
  return { ...s.meta, corrections: rest };
}

// ── what a claim looks like, and what each batch does with it ───────────────────

export interface HistoryRow {
  id: string; seq: number | null; fromAxis: string | null; toAxis: string;
  occurredAt: Date; datePrecision: string | null; sourceId: string | null; sourceExternalId: string | null;
}
export interface ClaimState {
  id: string; ingestedBy: string; deleted: boolean; epistemicAxis: string | null; text: string;
  claimEmergedAt: Date | null; claimEmergedPrecision: string | null; metadata: unknown;
  /** in seq order (seq, then date, then creation) */
  history: HistoryRow[];
}

export const titleOf = (c: ClaimState): string | null => {
  const t = c.metadata && typeof c.metadata === "object" ? (c.metadata as { title?: unknown }).title : null;
  return typeof t === "string" && t.trim() ? t.trim() : null;
};

export interface DatesChange {
  kind: "change"; group: "A" | "B" | "C";
  /** the REVERSED row and what it becomes; absent when the row stays as it is */
  row?: { id: string; before: RowState; date: Date; precision: Precision; notice: SourceSpec | null };
  /** crossref_retractions_v1 only */
  text?: { before: string; after: string };
  emerged?: { before: { at: string | null; precision: string | null }; date: Date; precision: Precision };
}
export type DatesPlan = DatesChange | { kind: "done" } | { kind: "nothing"; group: string } | { kind: "skip"; why: string };

/**
 * retraction-dates-2026-12, one claim. A and B: the corrected date goes wherever the date is
 * stored (a retraction record: its text, claimEmergedAt and its REVERSED row; an OpenAlex
 * paper: its REVERSED row), and in A the row's source becomes the notice. C: a retraction
 * record's text says that the date is not known. D, and a claim nobody calls retracted: nothing.
 */
export function planDates(row: CheckRow, c: ClaimState | undefined): DatesPlan {
  if (!c) return { kind: "skip", why: "the claim is not in the database" };
  if (c.deleted) return { kind: "skip", why: "the claim is deleted" };
  if (c.ingestedBy !== row.importer) return { kind: "skip", why: "the claim is of another importer than the check recorded" };
  const isRecord = c.ingestedBy === RECORD_IMPORTER;
  if (!isRecord && !PAPER_IMPORTERS.includes(c.ingestedBy)) return { kind: "skip", why: "not a claim of the three importers" };
  if (carries(c.metadata, BATCH_DATES)) return { kind: "done" };
  if (c.epistemicAxis !== "REVERSED") return { kind: "skip", why: "not labelled REVERSED" };
  if (row.group === "") return { kind: "skip", why: "labelled REVERSED and nobody calls it retracted: listed, not changed" };
  if (row.group === "D") return { kind: "skip", why: "group D (the record is itself a notice): not changed" };
  const ms = metaState(c.metadata);
  if (!ms.ok) return { kind: "skip", why: ms.problem };
  const rev = c.history.filter((h) => h.toAxis === "REVERSED");
  if (rev.length !== 1) return { kind: "skip", why: "has " + rev.length + " REVERSED rows, not one" };
  const r = rev[0];
  if (!isRecord && !(r.sourceExternalId ?? "").startsWith(RECORD_SOURCE_PREFIX))
    return { kind: "skip", why: "its REVERSED row was written by another script (a source of its own)" };

  if (row.group === "C") {
    if (!isRecord) return { kind: "nothing", group: "C" };
    const after = retractionSentence(c.text, "C", "");
    if (after === null) return { kind: "skip", why: "the text does not end with the sentence the importer wrote" };
    return { kind: "change", group: "C", text: { before: c.text, after } };
  }

  const t = targetOf(row);
  if ("problem" in t) return { kind: "skip", why: t.problem };
  if (row.group === "A" && row.noticeAtCrossref !== "yes") return { kind: "skip", why: "group A, but Crossref holds no record of the notice: not changed" };
  const notice = row.group === "A" ? noticeSource(row, titleOf(c)) : null;
  const at = c.history.indexOf(r);
  const ahead = at > 0 ? c.history[at - 1] : null, behind = at < c.history.length - 1 ? c.history[at + 1] : null;
  if (ahead && t.date.getTime() < ahead.occurredAt.getTime()) return { kind: "skip", why: "the corrected date is before the row ahead of the REVERSED row" };
  if (behind && t.date.getTime() > behind.occurredAt.getTime()) return { kind: "skip", why: "the corrected date is after the row behind the REVERSED row" };

  const out: DatesChange = { kind: "change", group: row.group as "A" | "B" };
  const rowDiffers = r.occurredAt.getTime() !== t.date.getTime() || r.datePrecision !== t.precision || (notice !== null && r.sourceExternalId !== notice.externalId);
  if (rowDiffers)
    out.row = { id: r.id, before: { occurredAt: r.occurredAt.toISOString(), datePrecision: r.datePrecision, sourceId: r.sourceId }, date: t.date, precision: t.precision, notice };
  if (isRecord) {
    const after = retractionSentence(c.text, row.group, row.date);
    if (after === null) return { kind: "skip", why: "the text does not end with the sentence the importer wrote" };
    if (after !== c.text) out.text = { before: c.text, after };
    if (!c.claimEmergedAt || c.claimEmergedAt.getTime() !== t.date.getTime() || c.claimEmergedPrecision !== t.precision)
      out.emerged = { before: { at: c.claimEmergedAt ? c.claimEmergedAt.toISOString() : null, precision: c.claimEmergedPrecision }, date: t.date, precision: t.precision };
  }
  if (!out.row && !out.text && !out.emerged) return { kind: "nothing", group: row.group };
  return out;
}

export const RULE_DATES =
  "Retraction dates checked against Crossref, Retraction Watch and OpenAlex (docs/paper/retraction-check). A: a separate notice; its date, and the notice as the row's source. B: Retraction Watch's date. C: the date is not known, and the record's text says so.";
export const RULE_PAPERS =
  "A paper retracted with a known date (docs/paper/retraction-check, groups A and B) is labelled REVERSED from that date, by one RECORDED to REVERSED row.";

export function datesEntry(row: CheckRow, plan: DatesChange, today: string, by: string, noticeSourceId: string | null): Entry {
  const before: Record<string, unknown> = {}, after: Record<string, unknown> = {};
  if (plan.text) before.text = plan.text.before;
  if (plan.emerged) {
    before.claimEmergedAt = plan.emerged.before.at; before.claimEmergedPrecision = plan.emerged.before.precision;
    after.claimEmergedAt = plan.emerged.date.toISOString(); after.claimEmergedPrecision = plan.emerged.precision;
  }
  if (plan.row) {
    before.row = { id: plan.row.id, ...plan.row.before };
    after.row = { id: plan.row.id, occurredAt: plan.row.date.toISOString(), datePrecision: plan.row.precision, sourceId: plan.row.notice ? noticeSourceId : plan.row.before.sourceId };
  }
  if (plan.group !== "C") {
    after.retractionDate = row.date; after.dateFrom = row.dateFrom;
    if (row.noticeDoi) after.noticeDoi = row.noticeDoi;
    if (row.rwRecordId) after.retractionWatchRecord = row.rwRecordId;
  } else after.retractionDate = "not known";
  return { batch: BATCH_DATES, date: today, field: "retraction date", group: plan.group, before, after, rule: RULE_DATES, by };
}

export interface PaperAdd { kind: "add"; group: "A" | "B"; date: Date; precision: Precision; source: SourceSpec; reason: string }
export type PaperPlan = PaperAdd | { kind: "done" } | { kind: "skip"; why: string };

/**
 * retracted-papers-2026-12, one claim: an OpenAlex paper labelled RECORDED that the check puts
 * in A or B gets one RECORDED -> REVERSED row with the check's date. A: the source is the notice.
 * B: the source is the retraction importer's source for the paper where there is one
 * (recordSourceId: its externalId), else the Retraction Watch record.
 */
export function planPaper(row: CheckRow, c: ClaimState | undefined, existingRecordSource: SourceSpec | null): PaperPlan {
  if (!c) return { kind: "skip", why: "the claim is not in the database" };
  if (c.deleted) return { kind: "skip", why: "the claim is deleted" };
  if (!PAPER_IMPORTERS.includes(c.ingestedBy)) return { kind: "skip", why: "not an OpenAlex paper" };
  if (c.ingestedBy !== row.importer) return { kind: "skip", why: "the claim is of another importer than the check recorded" };
  if (carries(c.metadata, BATCH_PAPERS)) return { kind: "done" };
  if (c.epistemicAxis !== "RECORDED") return { kind: "skip", why: "not labelled RECORDED" };
  if (row.group !== "A" && row.group !== "B") return { kind: "skip", why: "group " + (row.group || "none") + ": keeps its label" };
  const ms = metaState(c.metadata);
  if (!ms.ok) return { kind: "skip", why: ms.problem };
  const t = targetOf(row);
  if ("problem" in t) return { kind: "skip", why: t.problem };
  if (row.group === "A" && row.noticeAtCrossref !== "yes") return { kind: "skip", why: "group A, but Crossref holds no record of the notice: not changed" };
  if (row.group === "B" && !row.rwRecordId) return { kind: "skip", why: "group B without a Retraction Watch record number" };
  if (c.history.length === 0) return { kind: "skip", why: "has no history row to continue" };
  const last = c.history[c.history.length - 1];
  if (last.toAxis !== "RECORDED") return { kind: "skip", why: "its last row is " + last.toAxis + ", not RECORDED" };
  if (c.history.some((h) => h.toAxis === "REVERSED")) return { kind: "skip", why: "already has a REVERSED row" };
  if (t.date.getTime() <= last.occurredAt.getTime()) return { kind: "skip", why: "the retraction is not dated after the claim's last row" };
  if (c.claimEmergedAt && t.date.getTime() < c.claimEmergedAt.getTime()) return { kind: "skip", why: "the retraction is dated before the claim's own date" };
  const source = row.group === "A" ? noticeSource(row, titleOf(c)) : existingRecordSource ?? recordSource(row, titleOf(c));
  return { kind: "add", group: row.group, date: t.date, precision: t.precision, source, reason: reasonFor(row) };
}

export function paperEntry(row: CheckRow, plan: PaperAdd, today: string, by: string, rowId: string, sourceId: string | null): Entry {
  const after: Record<string, unknown> = {
    epistemicAxis: "REVERSED", row: { id: rowId, occurredAt: plan.date.toISOString(), datePrecision: plan.precision, sourceId },
    retractionDate: row.date, dateFrom: row.dateFrom,
  };
  if (row.noticeDoi && row.group === "A") after.noticeDoi = row.noticeDoi;
  if (row.rwRecordId) after.retractionWatchRecord = row.rwRecordId;
  return { batch: BATCH_PAPERS, date: today, field: "epistemicAxis", group: plan.group, before: { epistemicAxis: "RECORDED" }, after, rule: RULE_PAPERS, by };
}

/** An email address never reaches an output of these scripts. */
export const maskEmails = (s: string): string => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email removed]");

export function tally<T>(items: T[], key: (x: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const x of items) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
