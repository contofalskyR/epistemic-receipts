import { unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { compactCount } from "@/lib/format";

// ─── The corpus total ────────────────────────────────────────────────────────
//
// ONE definition, ONE query, NO literals (STATUS.md, locked 2026-09-30):
// every Claim row with deleted = false. Not "classified", not "non-deprecated" —
// the ~138k never-classified rows and the 182 DEPRECATED (retired uspto_v1)
// rows are corpus rows with receipts. Default *views* still hide deprecated
// rows (LIVE_CLAIM_WHERE below); the headline counts them, and /stats says so.
//
// Before this helper the site carried four definitions and two hand-written
// literals at once: the homepage said 1.62M (Prisma's `not: "DEPRECATED"`
// silently drops NULL status) while the nav said "1.76M". Every rendered
// corpus total now goes through corpusCount(); the public figure is
// corpusCountCompact() ("1.76M"), derived, never typed.
//
// Cached in the Data Cache for a day so app/layout.tsx (every page) never pays
// the COUNT(*) per request.
//
// This lifetime is also the longest any cached page on the site can live:
// Next gives a route the shortest lifetime of anything read while it renders
// (next/dist/server/web/spec-extension/unstable-cache.js), and the root layout
// reads corpusCount() on every page. At one hour, as it was until
// docs/VERCEL-HOBBY-LIMITS.md (change 5), every claim page was rendered again
// an hour after its last render whatever its own `revalidate` said. After a
// data change the counts follow within a day; sooner with a redeploy without
// the build cache (STATUS.md).
const CORPUS_CACHE_SECONDS = 86_400;

export const corpusCount = unstable_cache(
  async (): Promise<number> => prisma.claim.count({ where: { deleted: false } }),
  ["corpus-count"],
  { revalidate: CORPUS_CACHE_SECONDS, tags: ["corpus-count"] },
);

/** The public figure — "1.76M" — derived from corpusCount(). */
export async function corpusCountCompact(): Promise<string> {
  return compactCount(await corpusCount());
}

export type PipelineCount = { ingestedBy: string; count: number };

/**
 * Per-pipeline breakdown under the SAME definition as corpusCount(), so tiles
 * and pipeline tables sum to the headline instead of each running their own
 * GROUP BY with its own filter (homepage, /pipelines, /sources and
 * /api/corpus-stats had four). Sorted by count, descending.
 */
export const corpusCountByPipeline = unstable_cache(
  async (): Promise<PipelineCount[]> => {
    const rows = await prisma.claim.groupBy({
      by: ["ingestedBy"],
      where: { deleted: false },
      _count: { _all: true },
      orderBy: { _count: { ingestedBy: "desc" } },
    });
    return rows.map((r) => ({ ingestedBy: r.ingestedBy, count: r._count._all }));
  },
  ["corpus-count-by-pipeline"],
  { revalidate: CORPUS_CACHE_SECONDS, tags: ["corpus-count"] },
);

export type PipelineStats = PipelineCount & {
  /** Range of claimEmergedAt years (SQL historical years); null when undated. */
  emergedFirstYear: number | null;
  emergedLastYear: number | null;
  /** max(createdAt) as an ISO string — "newest record added", not a run log
   *  (PipelineRun has no rows). */
  newestRecordAt: string | null;
  deprecated: number;
  /** verificationStatus IS NULL — never classified, still counted. */
  unclassified: number;
};

/** The SQL behind corpusStatsByPipeline: fixed text, no bound input. */
export const PIPELINE_STATS_SQL = Prisma.sql`
  SELECT "ingestedBy",
         count(*)::int AS count,
         min(extract(year FROM "claimEmergedAt"))::int AS "emergedFirstYear",
         max(extract(year FROM "claimEmergedAt"))::int AS "emergedLastYear",
         to_char(max("createdAt"), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "newestRecordAt", -- timestamp(3), stored in UTC
         (count(*) FILTER (WHERE "verificationStatus" = 'DEPRECATED'))::int AS deprecated,
         (count(*) FILTER (WHERE "verificationStatus" IS NULL))::int AS unclassified
  FROM "Claim"
  WHERE deleted = false
  GROUP BY "ingestedBy"
  ORDER BY count DESC`;

/**
 * corpusCountByPipeline() plus what a provenance card needs, from ONE
 * GROUP BY under the same deleted = false definition (/sources). Strings and
 * numbers only, so it survives the Data Cache.
 */
export const corpusStatsByPipeline = unstable_cache(
  async (): Promise<PipelineStats[]> => prisma.$queryRaw<PipelineStats[]>(PIPELINE_STATS_SQL),
  ["corpus-stats-by-pipeline"],
  { revalidate: CORPUS_CACHE_SECONDS, tags: ["corpus-count"] },
);

// ─── The default-view filter ─────────────────────────────────────────────────
//
// What a list, exemplar or per-topic count shows by default: non-deleted and
// not DEPRECATED. NULL verificationStatus (never classified) is IN — Prisma's
// bare `{ not: "DEPRECATED" }` compiles to `<> 'DEPRECATED'`, which SQL
// evaluates to NULL for NULL rows and so drops ~138k claims on the floor.
// Always use these two, never hand-roll the condition.

export const LIVE_CLAIM_WHERE = {
  deleted: false,
  OR: [{ verificationStatus: null }, { verificationStatus: { not: "DEPRECATED" } }],
} satisfies Prisma.ClaimWhereInput;

/** Raw-SQL twin of LIVE_CLAIM_WHERE for $queryRaw; `alias` is the Claim alias. */
export function liveClaimSql(alias = "c"): Prisma.Sql {
  const a = Prisma.raw(alias);
  return Prisma.sql`${a}.deleted = false AND ${a}."verificationStatus" IS DISTINCT FROM 'DEPRECATED'`;
}
