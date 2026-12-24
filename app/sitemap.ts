import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { isPublicRoute } from "@/lib/publicEdition";
import { LIVE_CLAIM_WHERE } from "@/lib/corpus";
import { STAT_METHOD_SLUGS } from "@/lib/statMethods";
import { getDataPipelines } from "@/lib/pipelines/registry";

// Sitemap chunks: with generateSitemaps(), Next serves /sitemap/[id].xml
// (per-chunk files) but does NOT emit an index — that is
// app/sitemap-index.xml/route.ts, served at /sitemap.xml by the beforeFiles
// rewrite in next.config.ts (it takes its ids from generateSitemaps() below).
// Receipts (/receipts/[id]) are deliberately absent: they are noindex with a
// canonical to their claim, and there are 1.8M of them.
//
// The claim pages are absent too (docs/VERCEL-HOBBY-LIMITS.md). Until this
// change the sitemap listed every claim with a status history, 1.58M URLs in
// 32 files, and each URL a crawler takes from here is a page render and a
// middleware invocation on a plan that allows a million a month. Claim pages
// stay public and indexable, but a crawler now finds one only through a link,
// so most bulk record pages will no longer be crawled.
// Each chunk must stay under the 50k-URL protocol cap (the static chunk has
// about 5,800 URLs).

const STATIC_URLS_ALL: MetadataRoute.Sitemap = [
  { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1.0 },
  { url: `${SITE_URL}/start-here`, changeFrequency: "monthly", priority: 0.9 },
  { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/glossary`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${SITE_URL}/sources`, changeFrequency: "weekly", priority: 0.7 },
  { url: `${SITE_URL}/search`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${SITE_URL}/reversals`, changeFrequency: "weekly", priority: 0.7 },
  { url: `${SITE_URL}/canon`, changeFrequency: "daily", priority: 0.8 },
  { url: `${SITE_URL}/case-studies`, changeFrequency: "weekly", priority: 0.9 },
  { url: `${SITE_URL}/stories`, changeFrequency: "monthly", priority: 0.8 },
  { url: `${SITE_URL}/stories/h-pylori`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/smoking-lung-cancer`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/continental-drift`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/cold-fusion`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/semaglutide-glp1`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/cfc-ozone-depletion`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/dietary-fat-heart`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/stories/voting-rights-act-1965`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/open-questions`, changeFrequency: "weekly", priority: 0.7 },
  { url: `${SITE_URL}/split-ledger`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/communities`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/settling-curve`, changeFrequency: "daily", priority: 1.0 },
  { url: `${SITE_URL}/opinions`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/retraction-explorer`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/patterns`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/law-settler`, changeFrequency: "weekly", priority: 0.8 },
  { url: `${SITE_URL}/methodology`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${SITE_URL}/datasets`, changeFrequency: "monthly", priority: 0.6 },
  // Listings only: the vote and member pages stay out of the sitemap (owner,
  // 2026-10-13); the claims behind them are already in it.
  { url: `${SITE_URL}/votes`, changeFrequency: "weekly", priority: 0.5 },
  { url: `${SITE_URL}/members`, changeFrequency: "monthly", priority: 0.5 },
  { url: `${SITE_URL}/analysis/settling-rate`, changeFrequency: "weekly", priority: 0.6 },
  { url: `${SITE_URL}/corrections`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${SITE_URL}/feedback`, changeFrequency: "yearly", priority: 0.3 },
  { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.3 },
  { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  { url: `${SITE_URL}/license`, changeFrequency: "yearly", priority: 0.3 },
  // One provenance card per pipeline with a method (lib/pipelines/registry.ts).
  ...getDataPipelines().map((p) => ({
    url: `${SITE_URL}/datasets/${p.tag}`,
    changeFrequency: "weekly" as const,
    priority: 0.5,
  })),
];

// Page routes are deny-by-default (lib/publicEdition.ts). Advertising a URL the
// middleware answers with the login gate is a crawl-quality own-goal, so every
// list here is filtered through the SAME predicate the middleware uses — the
// sitemap then cannot drift from what is served.
const onlyPublic = (entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap =>
  entries.filter((e) => isPublicRoute(e.url.slice(SITE_URL.length) || "/"));

const STATIC_URLS: MetadataRoute.Sitemap = onlyPublic(STATIC_URLS_ALL);

export async function generateSitemaps() {
  return [
    { id: "static" }, // static pages + curated trajectories
    { id: "topics" }, // topic pages (+ statistics explorer slugs, dropped while they are Lab)
  ];
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const id = await props.id;

  // Chunk 0: static pages + curated hand-built trajectories
  if (id === "static") {
    const curated = await prisma.claim.findMany({
      where: { ...LIVE_CLAIM_WHERE, externalId: { startsWith: "trajectory:" } },
      select: { externalId: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    });

    const curatedUrls: MetadataRoute.Sitemap = curated.map((c) => ({
      url: `${SITE_URL}/settling-curve/${c.externalId!.replace(/^trajectory:/, "")}`,
      lastModified: c.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    }));

    return onlyPublic([...STATIC_URLS, ...curatedUrls]);
  }

  // Chunk 1: topic pages + statistics explorer method pages
  if (id === "topics") {
    const topics = await prisma.topic.findMany({
      select: { slug: true },
      orderBy: { slug: "asc" },
    });

    const topicUrls: MetadataRoute.Sitemap = topics.map((t) => ({
      url: `${SITE_URL}/topics/${t.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

    const explorerUrls: MetadataRoute.Sitemap = STAT_METHOD_SLUGS.map((slug) => ({
      url: `${SITE_URL}/statistics/explorer/${slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));

    // The explorer pages are Lab; onlyPublic() drops them until they are not.
    return onlyPublic([...topicUrls, ...explorerUrls]);
  }

  // Any other id: an empty sitemap, without a query. Through the route this is
  // not reached: Next answers 404 for an id that generateSitemaps() does not
  // list, so the claim files /sitemap/claims-N.xml that existed until this
  // change are now 404.
  return [];
}
