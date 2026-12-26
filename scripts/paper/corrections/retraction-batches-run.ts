/**
 * retraction-batches-run.ts: the two correction batches of Build 7a against a database.
 * Entry points: 2026-12-retraction-dates.ts, 2026-12-retracted-papers.ts and their .undo.ts.
 *
 * Without --apply this is a dry run: role app_ro (DATABASE_URL_RO), a read-only session, and
 * no statement that writes. With --apply it writes, with the role of DATABASE_URL (app); that
 * run is the owner's, by hand (README.md in this folder). The agent never runs it.
 *
 * The write of one claim is one transaction: the history row through lib/transition-contract
 * (amendRetractionRow, emitTransition) and the correction record in Claim.metadata together.
 * A run that stops can be started again: a claim that carries the batch is not touched twice.
 * Before the first write the whole plan is counted and compared with the count recorded from
 * the dry run (2026-12-retraction-batches.expected.json); the write stops if they differ.
 */
import { createHash } from "node:crypto";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { amendRetractionRow, emitTransition, renumberClaimSeq, stampClaimAxis, type DatePrecisionT, type Db } from "../../../lib/transition-contract";
import {
  BATCH_DATES, BATCH_PAPERS, CHECK_FILE, PAPER_IMPORTERS, RECORD_IMPORTER, RECORD_SOURCE_PREFIX,
  carries, datesEntry, isoOf, maskEmails, paperEntry, planDates, planPaper, readCheck, retractionSentence, sourceKey, tally, titleOf,
  withEntry, withoutEntry,
  type CheckRow, type ClaimState, type DatesChange, type DatesPlan, type PaperAdd, type PaperPlan, type SourceSpec,
} from "./retraction-batches-lib";

type Which = "dates" | "papers";
const EXPECTED_FILE = "scripts/paper/corrections/2026-12-retraction-batches.expected.json";

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes("--" + n);
const opt = (n: string): string | undefined => { const i = argv.indexOf("--" + n); return i >= 0 ? argv[i + 1] : undefined; };
const APPLY = flag("apply");
const out = (s = "") => process.stdout.write(s + "\n");
const today = () => new Date().toISOString().slice(0, 10);

class Refusal extends Error {}

// ── the database ────────────────────────────────────────────────────────────────

function openDb(): { prisma: PrismaClient; pool: Pool; where: string } {
  const test = process.env.CORRECTIONS_TEST_DATABASE_URL;
  let url: string | undefined, where: string;
  if (test) {
    if (!/^postgres(ql)?:\/\/[^@/]*@(127\.0\.0\.1|localhost)[:/]/.test(test)) throw new Error("CORRECTIONS_TEST_DATABASE_URL must name a database on this machine");
    url = test; where = "a local test database";
  } else if (APPLY) { url = process.env.DATABASE_URL; where = "DATABASE_URL"; }
  else { url = process.env.DATABASE_URL_RO; where = "DATABASE_URL_RO"; }
  if (!url) throw new Error(where + " is not set (load .env.local first; the value is never printed)");
  const conc = Number(opt("concurrency") ?? "8");
  const pool = new Pool({
    connectionString: url.replace(/([?&])sslmode=[^&]*&?/, "$1").replace(/[?&]$/, ""),
    ssl: test ? false : { rejectUnauthorized: false },
    max: conc + 2,
    options: APPLY ? "-c statement_timeout=120000" : "-c default_transaction_read_only=on -c statement_timeout=900000",
  });
  return { prisma: new PrismaClient({ adapter: new PrismaPg(pool) }), pool, where };
}

const CLAIM_SELECT = {
  id: true, ingestedBy: true, deleted: true, epistemicAxis: true, text: true, claimEmergedAt: true, claimEmergedPrecision: true, metadata: true,
  statusHistory: {
    orderBy: [{ seq: "asc" as const }, { occurredAt: "asc" as const }, { createdAt: "asc" as const }],
    select: { id: true, seq: true, fromAxis: true, toAxis: true, occurredAt: true, datePrecision: true, sourceId: true, markerSource: { select: { externalId: true } } },
  },
};

async function loadClaims(db: Db, ids: string[]): Promise<Map<string, ClaimState>> {
  const got = new Map<string, ClaimState>();
  for (let i = 0; i < ids.length; i += 1000) {
    const rows = await db.claim.findMany({ where: { id: { in: ids.slice(i, i + 1000) } }, select: CLAIM_SELECT });
    for (const c of rows)
      got.set(c.id, {
        id: c.id, ingestedBy: c.ingestedBy, deleted: c.deleted, epistemicAxis: c.epistemicAxis, text: c.text,
        claimEmergedAt: c.claimEmergedAt, claimEmergedPrecision: c.claimEmergedPrecision, metadata: c.metadata,
        history: c.statusHistory.map((h) => ({ id: h.id, seq: h.seq, fromAxis: h.fromAxis, toAxis: h.toAxis, occurredAt: h.occurredAt, datePrecision: h.datePrecision, sourceId: h.sourceId, sourceExternalId: h.markerSource?.externalId ?? null })),
      });
  }
  return got;
}

async function historyState(db: Db, ids: string[]): Promise<{ rows: number; sum: string }> {
  // every history row of the claims, as one checksum over the columns no batch may change
  const h = createHash("sha256");
  let rows = 0;
  for (let i = 0; i < ids.length; i += 1000) {
    const part = await db.claimStatusHistory.findMany({
      where: { claimId: { in: ids.slice(i, i + 1000) } }, orderBy: { id: "asc" },
      select: { id: true, claimId: true, fromAxis: true, toAxis: true, community: true, reason: true, createdAt: true },
    });
    rows += part.length;
    for (const r of part) h.update([r.id, r.claimId, r.fromAxis ?? "", r.toAxis, r.community, r.reason ?? "", r.createdAt.toISOString()].join("\x01") + "\n");
  }
  return { rows, sum: h.digest("hex").slice(0, 16) };
}

/** The retraction importer's sources, by the key of the paper's DOI: the source of a group-B row where one exists. */
async function recordSources(db: Db): Promise<Map<string, SourceSpec>> {
  const m = new Map<string, SourceSpec>();
  let cursor: string | undefined;
  for (;;) {
    const part = await db.source.findMany({
      where: { externalId: { startsWith: RECORD_SOURCE_PREFIX } }, orderBy: { id: "asc" }, take: 5000, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, externalId: true, name: true, url: true, publishedAt: true, methodologyType: true, ingestedBy: true, deleted: true },
    });
    for (const s of part)
      if (s.externalId && s.url && !s.deleted)
        m.set(s.externalId, { externalId: s.externalId, name: s.name, url: s.url, publishedAt: s.publishedAt ? s.publishedAt.toISOString().slice(0, 10) : "", methodologyType: s.methodologyType === "derivative" ? "derivative" : "primary", ingestedBy: s.ingestedBy });
    if (part.length < 5000) break;
    cursor = part[part.length - 1].id;
  }
  return m;
}

async function pooled<T>(items: T[], n: number, work: (x: T) => Promise<void>, every: (done: number) => void): Promise<void> {
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      await work(items[i]);
      if (++done % 1000 === 0) every(done);
    }
  }));
}

function expected(batch: string): number | null {
  const given = opt("expected");
  if (given !== undefined) return Number(given);
  if (!existsSync(EXPECTED_FILE)) return null;
  const v = (JSON.parse(readFileSync(EXPECTED_FILE, "utf8")) as Record<string, { planned?: number }>)[batch]?.planned;
  return typeof v === "number" ? v : null;
}

function table(head: string[], rows: (string | number)[][]): void {
  const all = [head, ...rows.map((r) => r.map(String))];
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  for (const [k, r] of all.entries()) {
    out("   " + r.map((c, i) => (/^-?[\d,]+$/.test(c) ? c.padStart(w[i]) : c.padEnd(w[i]))).join("  ").trimEnd());
    if (k === 0) out("   " + w.map((n) => "-".repeat(n)).join("  "));
  }
}

const shift = (from: Date, to: Date): string => {
  const d = Math.round((to.getTime() - from.getTime()) / 86400000);
  if (d === 0) return "4 the same day";
  if (d < -365) return "1 earlier by more than a year";
  if (d < 0) return "2 earlier by a year or less";
  if (d <= 31) return "5 later by a month or less";
  if (d <= 365) return "6 later by a year or less";
  if (d <= 5 * 365) return "7 later by 1 to 5 years";
  return "8 later by more than 5 years";
};

async function header(prisma: PrismaClient, where: string, batch: string, mode: string, checkPath: string, check: CheckRow[]): Promise<void> {
  const who = await prisma.$queryRawUnsafe<{ role: string; ro: string }[]>("SELECT current_user::text AS role, current_setting('transaction_read_only')::text AS ro");
  out("== 0. run");
  out("   batch " + batch + " · " + mode + " · " + (APPLY ? "APPLY (writes)" : "dry run (writes nothing)") + " · " + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC");
  out("   database: " + where + " · role " + who[0].role + " · read-only session: " + who[0].ro);
  out("   check file: " + checkPath + " · sha256 " + createHash("sha256").update(readFileSync(checkPath)).digest("hex").slice(0, 16) + " · " + check.length + " rows");
  if (!APPLY && who[0].ro !== "on") throw new Error("a dry run needs a read-only session");
}

// ── retraction-dates-2026-12 ────────────────────────────────────────────────────

const BY_DATES = "scripts/paper/corrections/2026-12-retraction-dates.ts";
const BY_PAPERS = "scripts/paper/corrections/2026-12-retracted-papers.ts";

async function writeDates(prisma: PrismaClient, row: CheckRow): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const c = (await loadClaims(tx, [row.claimId])).get(row.claimId);
    const plan = planDates(row, c);
    if (plan.kind === "done" || plan.kind === "nothing") return plan.kind;
    if (plan.kind === "skip" || !c) throw new Refusal("no longer as planned: " + (plan.kind === "skip" ? plan.why : "gone"));
    let sourceId: string | null = null;
    if (plan.row) {
      const res = await amendRetractionRow(tx, {
        claimId: c.id, rowId: plan.row.id, expectOccurredAt: new Date(plan.row.before.occurredAt), expectSourceId: plan.row.before.sourceId,
        redateTo: plan.row.date, redatePrecision: plan.row.precision, ...(plan.row.notice ? { setSource: plan.row.notice } : {}),
      }, { execute: true, allowRetractionAmend: true });
      if (res.amended !== 1 || !res.after) throw new Refusal(res.violations.join("; ") || "the row was not amended");
      sourceId = res.after.sourceId;
    }
    await tx.claim.update({
      where: { id: c.id },
      data: {
        ...(plan.text ? { text: plan.text.after } : {}),
        ...(plan.emerged ? { claimEmergedAt: plan.emerged.date, claimEmergedPrecision: plan.emerged.precision } : {}),
        metadata: withEntry(c.metadata, datesEntry(row, plan, today(), BY_DATES, sourceId)) as Prisma.InputJsonObject,
      },
      select: { id: true },
    });
    return "changed";
  }, { timeout: 30000 });
}

async function undoDates(prisma: PrismaClient, row: CheckRow): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const c = (await loadClaims(tx, [row.claimId])).get(row.claimId);
    const e = c ? carries(c.metadata, BATCH_DATES) : null;
    if (!c || !e) return "not carrying the batch";
    const b = e.before as { text?: string; claimEmergedAt?: string | null; claimEmergedPrecision?: string | null; row?: { id: string; occurredAt: string; datePrecision: string | null; sourceId: string | null } };
    const a = e.after as { claimEmergedAt?: string; claimEmergedPrecision?: string; retractionDate?: string; row?: { id: string; occurredAt: string; datePrecision: string; sourceId: string | null } };
    if (b.row && a.row) {
      if (!b.row.datePrecision) throw new Refusal("the row had no precision before the batch; put it back by hand");
      const res = await amendRetractionRow(tx, {
        claimId: c.id, rowId: b.row.id, expectOccurredAt: new Date(a.row.occurredAt), expectSourceId: a.row.sourceId,
        redateTo: new Date(b.row.occurredAt), redatePrecision: b.row.datePrecision as DatePrecisionT, restoreSourceId: b.row.sourceId,
      }, { execute: true, allowRetractionAmend: true });
      if (res.amended !== 1) throw new Refusal(res.violations.join("; ") || "the row is not as the batch left it");
    }
    const data: Prisma.ClaimUpdateInput = {};
    if (b.text !== undefined) {
      const written = retractionSentence(b.text, e.group as "A" | "B" | "C", e.group === "C" ? "" : String(a.retractionDate));
      if (c.text !== written) throw new Refusal("the text is not the one the batch wrote");
      data.text = b.text;
    }
    if ("claimEmergedAt" in b) {
      if ((c.claimEmergedAt ? c.claimEmergedAt.toISOString() : null) !== (a.claimEmergedAt ?? null)) throw new Refusal("claimEmergedAt is not the one the batch wrote");
      data.claimEmergedAt = b.claimEmergedAt ? new Date(b.claimEmergedAt) : null;
      data.claimEmergedPrecision = b.claimEmergedPrecision ?? null;
    }
    const meta = withoutEntry(c.metadata, BATCH_DATES);
    data.metadata = meta === null ? Prisma.DbNull : (meta as Prisma.InputJsonObject);
    await tx.claim.update({ where: { id: c.id }, data, select: { id: true } });
    return "undone";
  }, { timeout: 30000 });
}

// ── retracted-papers-2026-12 ────────────────────────────────────────────────────

async function writePaper(prisma: PrismaClient, row: CheckRow, records: Map<string, SourceSpec>): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const c = (await loadClaims(tx, [row.claimId])).get(row.claimId);
    const plan = planPaper(row, c, records.get(RECORD_SOURCE_PREFIX + sourceKey(row.doi)) ?? null);
    if (plan.kind === "done") return "done";
    if (plan.kind === "skip" || !c) throw new Refusal("no longer as planned: " + (plan.kind === "skip" ? plan.why : "gone"));
    // Notices are checked against Crossref's record (the check file), not the publishers' pages, which refuse a program: verifyUrls off.
    const res = await emitTransition(tx, {
      claimId: c.id, fromAxis: "RECORDED", toAxis: "REVERSED", community: "EXPERT_LITERATURE",
      occurredAt: plan.date, datePrecision: plan.precision, reason: plan.reason,
      source: { ...plan.source, publishedAt: plan.source.publishedAt || row.date },
    }, { execute: true, verifyUrls: false });
    if (res.action !== "inserted") throw new Refusal(res.action + ": " + (res.violations.join("; ") || "a row of that day exists"));
    const made = await tx.claimStatusHistory.findUnique({ where: { id: res.id }, select: { id: true, sourceId: true } });
    if (!made) throw new Refusal("the row was not written");
    await tx.claim.update({
      where: { id: c.id },
      data: { metadata: withEntry(c.metadata, paperEntry(row, plan, today(), BY_PAPERS, made.id, made.sourceId)) as Prisma.InputJsonObject },
      select: { id: true },
    });
    return "added";
  }, { timeout: 30000 });
}

async function undoPaper(prisma: PrismaClient, row: CheckRow): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const c = (await loadClaims(tx, [row.claimId])).get(row.claimId);
    const e = c ? carries(c.metadata, BATCH_PAPERS) : null;
    if (!c || !e) return "not carrying the batch";
    const a = e.after as { row?: { id: string; occurredAt: string } };
    const last = c.history[c.history.length - 1];
    if (!a.row || !last || last.id !== a.row.id || last.toAxis !== "REVERSED" || last.fromAxis !== "RECORDED" || last.occurredAt.toISOString() !== a.row.occurredAt)
      throw new Refusal("the row the batch added is not the claim's last row as the batch left it");
    await tx.claimStatusHistory.delete({ where: { id: last.id } });
    await renumberClaimSeq(tx, c.id);
    const axis = await stampClaimAxis(tx, c.id);
    if (axis.axis !== "RECORDED") throw new Refusal("without the row the claim would be labelled " + axis.axis + ", not RECORDED");
    const meta = withoutEntry(c.metadata, BATCH_PAPERS);
    await tx.claim.update({ where: { id: c.id }, data: { metadata: meta === null ? Prisma.DbNull : (meta as Prisma.InputJsonObject) }, select: { id: true } });
    return "undone";
  }, { timeout: 30000 });
}

// ── a run ───────────────────────────────────────────────────────────────────────

interface Planned { row: CheckRow; claim: ClaimState | undefined; plan: DatesPlan | PaperPlan }

function sampleOf(items: Planned[], n: number): Planned[] {
  // A fixed rule: within each importer and group by the SHA-256 of the claim id, then one from each in turn,
  // so that a sample shows every kind of change and not only the most common one.
  const key = (p: Planned) => createHash("sha256").update(p.row.claimId).digest("hex");
  const strata = new Map<string, Planned[]>();
  for (const p of items) { const k = p.row.importer + " " + p.row.group; strata.set(k, [...(strata.get(k) ?? []), p]); }
  const lists = [...strata.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, l]) => l.map((p) => [key(p), p] as const).sort((x, y) => x[0].localeCompare(y[0])).map((x) => x[1]));
  const out: Planned[] = [];
  for (let i = 0; out.length < n && lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length && out.length < n) out.push(l[i]);
  return out;
}

function describe(which: Which, p: Planned): Record<string, string> {
  const c = p.claim!, row = p.row;
  const base = { claim: c.id, importer: c.ingestedBy, group: row.group, title: maskEmails((titleOf(c) ?? "").slice(0, 110)), doi: row.doi };
  if (which === "dates") {
    const pl = p.plan as DatesChange;
    const rev = c.history.find((h) => h.toAxis === "REVERSED");
    return {
      ...base,
      dateBefore: rev ? isoOf(rev.occurredAt, rev.datePrecision) : "", dateAfter: pl.group === "C" ? "not known" : row.date,
      dateFrom: row.dateFrom === "retraction_watch" ? "Retraction Watch" + (row.rwRecordId ? " record " + row.rwRecordId : "") : row.dateFrom === "notice_published" ? "the notice's publication date" : "",
      notice: row.group === "A" ? row.noticeDoi : "",
      changes: [pl.row ? (pl.row.notice ? "row: date and source" : "row: date") : "", pl.text ? "text" : "", pl.emerged ? "claimEmergedAt" : ""].filter(Boolean).join(", "),
      textEnd: pl.text ? maskEmails(pl.text.after.slice(-58)) : "",
    };
  }
  const pl = p.plan as PaperAdd;
  return {
    ...base, published: c.claimEmergedAt ? isoOf(c.claimEmergedAt, c.claimEmergedPrecision) : "", retracted: row.date,
    dateFrom: row.dateFrom === "retraction_watch" ? "Retraction Watch record " + row.rwRecordId : "the notice's publication date",
    notice: row.group === "A" ? row.noticeDoi : "", source: maskEmails(pl.source.name.slice(0, 120)), sourceUrl: pl.source.url,
  };
}

export async function main(which: Which, mode: "do" | "undo"): Promise<void> {
  const batch = which === "dates" ? BATCH_DATES : BATCH_PAPERS;
  const checkPath = opt("check") ?? CHECK_FILE;
  const check = readCheck(checkPath);
  const scope = check.filter((r) => which === "dates"
    ? r.label === "REVERSED" && (r.importer === RECORD_IMPORTER || PAPER_IMPORTERS.includes(r.importer))
    : r.label === "RECORDED" && PAPER_IMPORTERS.includes(r.importer) && (r.group === "A" || r.group === "B"));
  const { prisma, pool, where } = openDb();
  try {
    await header(prisma, where, batch, mode === "undo" ? "UNDO" : "the batch", checkPath, check);
    const ids = scope.map((r) => r.claimId);
    const claims = await loadClaims(prisma, ids);
    const exp = expected(batch);

    if (mode === "undo") {
      const carrying = scope.filter((r) => { const c = claims.get(r.claimId); return c && carries(c.metadata, batch); });
      out(); out("== 1. claims carrying the batch");
      out("   " + carrying.length + " of the " + scope.length + " claims in the batch's scope carry " + batch + "; recorded plan: " + (exp ?? "not recorded"));
      table(["importer", "group", "claims"], tally(carrying, (r) => r.importer + "\t" + r.group).map(([k, n]) => [...k.split("\t"), n]));
      if (exp !== null && carrying.length > exp) { out("   MORE claims carry the batch than it planned. Stopping."); process.exitCode = 3; return; }
      if (!APPLY) { out(); out("   dry run: nothing undone. The undo is the owner's: the same command with --apply."); return; }
      const before = await historyState(prisma, ids);
      const res: string[] = [], failed: string[] = [];
      await pooled(carrying, Number(opt("concurrency") ?? "8"), async (r) => {
        try { res.push(await (which === "dates" ? undoDates(prisma, r) : undoPaper(prisma, r))); }
        catch (e) { if (!(e instanceof Refusal)) console.error(r.claimId, e); failed.push(r.claimId + ": " + (e instanceof Error ? e.message : String(e))); }
      }, (d) => out("   … " + d + " of " + carrying.length));
      const after = await historyState(prisma, ids);
      const left = [...(await loadClaims(prisma, ids)).values()].filter((c) => carries(c.metadata, batch)).length;
      out(); out("== 2. after the undo");
      table(["outcome", "claims"], tally(res, (x) => x));
      out("   history rows of the claims: " + before.rows + " before, " + after.rows + " after" + (which === "papers" ? " (the undo deletes the rows the batch added, and no other)" : " (the undo adds and deletes none)"));
      if (which === "dates") out("   checksum of the columns the batch may not change: " + (before.sum === after.sum ? "unchanged" : "CHANGED " + before.sum + " -> " + after.sum));
      out("   claims still carrying the batch: " + left);
      for (const f of failed.slice(0, 40)) out("   refused  " + f);
      const ok = failed.length === 0 && left === 0 && (which === "papers" ? before.rows - after.rows === res.filter((x) => x === "undone").length : before.rows === after.rows && before.sum === after.sum);
      out(ok ? "UNDONE." : "NOT FULLY UNDONE: " + failed.length + " refused, " + left + " still carry the batch.");
      if (!ok) process.exitCode = 4;
      return;
    }

    const records = which === "papers" ? await recordSources(prisma) : new Map<string, SourceSpec>();
    const planned: Planned[] = scope.map((row) => {
      const claim = claims.get(row.claimId);
      return { row, claim, plan: which === "dates" ? planDates(row, claim) : planPaper(row, claim, records.get(RECORD_SOURCE_PREFIX + sourceKey(row.doi)) ?? null) };
    });
    const act = which === "dates" ? "change" : "add";
    const todo = planned.filter((p) => p.plan.kind === act), done = planned.filter((p) => p.plan.kind === "done");
    const total = todo.length + done.length;

    out(); out("== 1. the claims in the batch's scope, by what the batch does with each");
    out(which === "dates"
      ? "   scope: every claim of the three importers that the check file records as labelled REVERSED"
      : "   scope: every OpenAlex paper that the check file records as labelled RECORDED and puts in group A or B");
    table(["importer", "group", "what", "claims"], tally(planned, (p) => p.row.importer + "\t" + (p.row.group || "none") + "\t" + (p.plan.kind === "skip" ? "left as it is" : p.plan.kind === "nothing" ? "already right" : p.plan.kind === "done" ? "carries the batch" : which === "dates" ? "to change" : "row to add")).sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => [...k.split("\t"), n]));
    if (which === "papers") {
      const rest = check.filter((r) => r.label === "RECORDED" && PAPER_IMPORTERS.includes(r.importer) && r.group !== "A" && r.group !== "B");
      out("   OpenAlex papers labelled RECORDED in the other groups, which keep their label: " + tally(rest, (r) => r.group || "none").map(([g, n]) => g + " " + n).join(" · "));
    }

    out(); out("== 2. claims left as they are, by the reason");
    table(["reason", "claims"], tally(planned.filter((p) => p.plan.kind === "skip"), (p) => (p.plan as { why: string }).why));

    out(); out("== 3. what the batch writes");
    if (which === "dates") {
      const ch = todo.map((p) => p.plan as DatesChange);
      table(["what", "claims"], [
        ["REVERSED row: date or precision", ch.filter((p) => p.row && (new Date(p.row.before.occurredAt).getTime() !== p.row.date.getTime() || p.row.before.datePrecision !== p.row.precision)).length],
        ["REVERSED row: source becomes the notice", ch.filter((p) => p.row?.notice).length],
        ["text of a retraction record: the corrected date", ch.filter((p) => p.text && p.group !== "C").length],
        ["text of a retraction record: the date is not known", ch.filter((p) => p.text && p.group === "C").length],
        ["claimEmergedAt of a retraction record", ch.filter((p) => p.emerged).length],
        ["notices that become a Source (distinct)", new Set(ch.filter((p) => p.row?.notice).map((p) => p.row!.notice!.externalId)).size],
      ]);
      out(); out("   how far the date of the REVERSED row moves (rows the batch changes)");
      table(["importer", "move", "rows"], tally(todo.filter((p) => (p.plan as DatesChange).row), (p) => p.row.importer + "\t" + shift(new Date((p.plan as DatesChange).row!.before.occurredAt), (p.plan as DatesChange).row!.date)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => [k.split("\t")[0], k.split("\t")[1].slice(2), n]));
      out("   precision of the corrected dates: " + tally(todo.filter((p) => (p.plan as DatesChange).row), (p) => (p.plan as DatesChange).row!.precision).map(([k, n]) => k + " " + n).join(" · "));
    } else {
      const ad = todo.map((p) => p.plan as PaperAdd);
      table(["what", "claims"], [
        ["RECORDED -> REVERSED rows to add", ad.length],
        ["… whose source is the notice (A)", ad.filter((p) => p.group === "A").length],
        ["… whose source is the retraction importer's source for the paper (B)", ad.filter((p) => p.group === "B" && p.source.externalId.startsWith(RECORD_SOURCE_PREFIX)).length],
        ["… whose source is the Retraction Watch record (B)", ad.filter((p) => p.group === "B" && !p.source.externalId.startsWith(RECORD_SOURCE_PREFIX)).length],
        ["notices that become a Source (distinct)", new Set(ad.filter((p) => p.group === "A").map((p) => p.source.externalId)).size],
      ]);
      out("   precision of the dates: " + tally(ad, (p) => p.precision).map(([k, n]) => k + " " + n).join(" · "));
      out("   by year of retraction: " + tally(ad, (p) => String(Math.floor(p.date.getUTCFullYear() / 5) * 5)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => k + "–" + (Number(k) + 4) + " " + n).join(" · "));
    }

    out(); out("== 4. twelve of them (by a fixed rule, one from each importer and group in turn; titles cut, email addresses masked)");
    for (const p of sampleOf(todo, 12)) out("   " + Object.entries(describe(which, p)).filter(([, v]) => v).map(([k, v]) => k + "=" + v).join(" | "));

    const sampleFile = opt("sample-out");
    if (sampleFile) {
      const n = Number(opt("sample") ?? "50");
      const skipped = planned.filter((p) => p.plan.kind === "skip");
      writeFileSync(sampleFile, JSON.stringify({
        batch, at: new Date().toISOString(), toWrite: todo.length, carrying: done.length, sample: sampleOf(todo, n).map((p) => describe(which, p)),
        leftAsTheyAre: tally(skipped, (p) => (p.plan as { why: string }).why),
        nobodyCallsRetracted: skipped.filter((p) => p.row.group === "" && p.claim).map((p) => ({ claim: p.row.claimId, importer: p.row.importer, doi: p.row.doi, title: maskEmails((titleOf(p.claim!) ?? "").slice(0, 110)) })),
      }, null, 1));
      out(); out("   sample of " + n + " written to " + sampleFile);
    }

    const planFile = opt("plan-out");
    if (planFile) {
      // what the write would do, one line a claim, for release-rules-preview.ts
      writeFileSync(planFile, todo.map((p) => {
        if (which === "dates") {
          const pl = p.plan as DatesChange;
          return JSON.stringify({ claimId: p.row.claimId, rowId: pl.row?.id ?? null, date: pl.row ? pl.row.date.toISOString() : null, precision: pl.row?.precision ?? null, srcExt: pl.row?.notice?.externalId ?? null, srcUrl: pl.row?.notice?.url ?? null, srcName: pl.row?.notice?.name ?? null, reason: null });
        }
        const pl = p.plan as PaperAdd;
        return JSON.stringify({ claimId: p.row.claimId, rowId: null, date: pl.date.toISOString(), precision: pl.precision, srcExt: pl.source.externalId, srcUrl: pl.source.url, srcName: pl.source.name, reason: pl.reason });
      }).join("\n") + (todo.length ? "\n" : ""));
      out(); out("   plan of " + todo.length + " claims written to " + planFile);
    }

    out(); out("== 5. the count the write is held to");
    out("   this run: " + todo.length + " to write + " + done.length + " carrying the batch = " + total + " · recorded from the dry run: " + (exp ?? "not recorded"));
    if (!APPLY) { out("   dry run: nothing written. The write is the owner's, by hand (README.md)."); return; }
    if (exp === null || exp !== total) { out("   The plan differs from the recorded dry run. Nothing written."); process.exitCode = 3; return; }

    const before = await historyState(prisma, ids);
    const res: string[] = [], failed: string[] = [];
    await pooled(todo, Number(opt("concurrency") ?? "8"), async (p) => {
      try { res.push(await (which === "dates" ? writeDates(prisma, p.row) : writePaper(prisma, p.row, records))); }
      catch (e) { if (!(e instanceof Refusal)) console.error(p.row.claimId, e); failed.push(p.row.claimId + ": " + (e instanceof Error ? e.message : String(e))); }
    }, (d) => out("   … " + d + " of " + todo.length));

    const after = await historyState(prisma, ids);
    const now = await loadClaims(prisma, ids);
    const again = scope.map((row) => (which === "dates" ? planDates(row, now.get(row.claimId)) : planPaper(row, now.get(row.claimId), records.get(RECORD_SOURCE_PREFIX + sourceKey(row.doi)) ?? null)));
    const carrying = again.filter((p) => p.kind === "done").length, still = again.filter((p) => p.kind === act).length;
    out(); out("== 6. after the write");
    table(["outcome", "claims"], tally(res, (x) => x));
    out("   claims carrying the batch: " + carrying + " of " + total + " planned · still to write: " + still);
    if (which === "dates") {
      out("   history rows of the claims: " + before.rows + " before, " + after.rows + " after (the batch adds and deletes none)");
      out("   checksum of id, claim, fromAxis, toAxis, community, reason, createdAt over those rows: " + (before.sum === after.sum ? "unchanged" : "CHANGED " + before.sum + " -> " + after.sum));
    } else out("   history rows of the claims: " + before.rows + " before, " + after.rows + " after (" + (after.rows - before.rows) + " added; " + res.filter((x) => x === "added").length + " claims were given a row)");
    for (const f of failed.slice(0, 40)) out("   refused  " + f);
    if (failed.length > 40) out("   … and " + (failed.length - 40) + " more");
    const rowsOk = which === "dates" ? before.rows === after.rows && before.sum === after.sum : after.rows - before.rows === res.filter((x) => x === "added").length;
    const ok = failed.length === 0 && still === 0 && carrying === total && rowsOk;
    out(ok ? "COMPLETE." : "INCOMPLETE: " + failed.length + " refused, " + still + " still to write" + (rowsOk ? "" : ", and the history rows are not as they should be") + ". Each claim is written whole or not at all; run the command again after looking at the refusals.");
    if (!ok) process.exitCode = 4;
  } finally {
    await prisma.$disconnect();
    await pool.end().catch(() => undefined);
  }
}
