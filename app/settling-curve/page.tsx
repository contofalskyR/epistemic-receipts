import type { Metadata } from "next";
import SettlingCurve from "./SettlingCurve";
import { FEATURED_TRAJECTORIES } from "@/lib/featured-trajectories";
import { getCuratedTrajectories } from "@/lib/trajectory-list";
import { trajectoryOgImage } from "@/lib/og";

// Not ISR: generateMetadata reads ?t= (share card), which makes the route
// dynamic. The data is cached instead — see SettlingCurvePage below.
//
// It stays rendered per request on purpose (docs/VERCEL-HOBBY-LIMITS.md,
// change 2). As a prerendered page it would be served from the cache for every
// ?t= URL, but the page reads its own query on the client, and a prerendered
// page that does so has the navigation bug of front door phase 6 (see
// app/retraction-explorer/page.tsx): built that way on 2026-12-23, the nav
// link to this page landed back on the deep link's ?t= after a visit to it.
// What a ?t= request costs is cut below instead.
export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ t?: string }>;
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const t = params.t;

  if (!t) {
    return {
      title: "Settling Curve — Epistemic Receipts",
      description:
        "Trace how scientific confidence in a claim builds — or unravels — across expert literature, institutions, courts, and public consensus.",
      // Filter variants (?status=, ?shape=, …) are views of this page.
      alternates: { canonical: "/settling-curve" },
    };
  }

  const featured = FEATURED_TRAJECTORIES.find((ft) => ft.id === t);
  const title = featured
    ? `${featured.hook} — Epistemic Receipts`
    : "Settling Curve — Epistemic Receipts";

  const ogImageUrl = trajectoryOgImage(t).url; // encodes the raw ?t= value

  return {
    title,
    description:
      "Trace how scientific confidence in a claim builds — or unravels — across expert literature, institutions, courts, and public consensus.",
    // Canonical points to the permalink page so crawlers index the SSR version.
    alternates: { canonical: `/settling-curve/${encodeURIComponent(t)}` },
    openGraph: {
      title,
      images: [{ url: ogImageUrl, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      images: [ogImageUrl],
    },
  };
}

export default async function SettlingCurvePage({ searchParams }: Props) {
  // The curated grid renders server-side from the hourly cache
  // (lib/trajectory-list.ts) — this page is dynamic because generateMetadata
  // reads ?t= for the share card, so a route-level `revalidate` never applied
  // and every visit used to run the 1.4 s curated query (Phase 5). The client
  // still refreshes the full list (curated + auto) from /api/trajectories.
  //
  // A deep link (?t=<id>) opens the detail view, which does not show the grid,
  // yet until this change every such request read the whole curated list from
  // the cache and shipped it in the page (a 3.7 MB response). There is one
  // ?t= URL for each claim with a status history, linked from its claim page,
  // so that was the dearest request on the site. A deep link now gets an empty
  // list; the client loads the list from /api/trajectories as it always did.
  const { t } = await searchParams;
  const initialList = t ? [] : await getCuratedTrajectories();
  return <SettlingCurve initialList={initialList as Parameters<typeof SettlingCurve>[0]["initialList"]} />;
}
