import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";

// Guards for docs/VERCEL-HOBBY-LIMITS.md: the changes that keep function CPU
// and invocations inside the Hobby plan. Each case names the pattern that cost
// CPU before, so that it does not come back unnoticed. (robots.txt has its own
// file, tests/unit/robots.test.ts; the member page's caches are in
// tests/unit/member-aggregates.test.ts.)

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const curated = vi.hoisted(() => ({ getCuratedTrajectories: vi.fn() }));
vi.mock("@/lib/trajectory-list", () => ({ getCuratedTrajectories: curated.getCuratedTrajectories }));
// The explorer's client component is not under test (and pulls in the whole UI).
vi.mock("@/app/settling-curve/SettlingCurve", () => ({ default: () => null }));

import sitemap, { generateSitemaps } from "@/app/sitemap";
import { GET as sitemapIndexGET } from "@/app/sitemap-index.xml/route";
import SettlingCurvePage from "@/app/settling-curve/page";
import * as votePage from "@/app/votes/[id]/page";
import * as claimPage from "@/app/claims/[id]/page";
import * as receiptPage from "@/app/receipts/[id]/page";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mp = prisma as any;

beforeEach(() => {
  curated.getCuratedTrajectories.mockReset();
  mp.claim.count = vi.fn().mockResolvedValue(0);
  mp.claim.findMany = vi.fn().mockResolvedValue([]);
  mp.topic.findMany = vi.fn().mockResolvedValue([]);
});

describe("sitemap: no claim files", () => {
  it("has two files, static and topics, and counts nothing to list them", async () => {
    expect(await generateSitemaps()).toEqual([{ id: "static" }, { id: "topics" }]);
    expect(mp.claim.count).not.toHaveBeenCalled();
  });

  it("the index lists exactly those two", async () => {
    const xml = await (await sitemapIndexGET()).text();
    expect([...xml.matchAll(/<loc>[^<]*\/sitemap\/([^<]+)\.xml<\/loc>/g)].map((m) => m[1])).toEqual(["static", "topics"]);
  });

  it.each(["claims-0", "claims-31", "anything"])("/sitemap/%s.xml is empty and runs no query", async (id) => {
    expect(await sitemap({ id: Promise.resolve(id) })).toEqual([]);
    expect(mp.claim.findMany).not.toHaveBeenCalled();
    expect(mp.topic.findMany).not.toHaveBeenCalled();
  });

  it("the static file still lists the curated trajectories, and no claim page", async () => {
    mp.claim.findMany = vi.fn().mockResolvedValue([{ externalId: "trajectory:h-pylori", updatedAt: new Date("2026-01-01T00:00:00Z") }]);
    const urls = (await sitemap({ id: Promise.resolve("static") })).map((e) => new URL(e.url).pathname);
    expect(urls).toContain("/settling-curve/h-pylori");
    expect(urls).toContain("/settling-curve");
    expect(urls.filter((u) => u.startsWith("/claims/"))).toEqual([]);
  });
});

describe("/settling-curve: a deep link does not load or ship the curated list", () => {
  type El = { props: { initialList: unknown[] } };

  it("?t=<id> renders with an empty list and never reads the list cache", async () => {
    const el = (await SettlingCurvePage({ searchParams: Promise.resolve({ t: "cmplzmytq03hvsat0rn14mubm" }) })) as unknown as El;
    expect(el.props.initialList).toEqual([]);
    expect(curated.getCuratedTrajectories).not.toHaveBeenCalled();
  });

  it("without ?t= the grid still renders from the cached list", async () => {
    const list = [{ id: "h-pylori" }];
    curated.getCuratedTrajectories.mockResolvedValue(list);
    const el = (await SettlingCurvePage({ searchParams: Promise.resolve({}) })) as unknown as El;
    expect(el.props.initialList).toBe(list);
    expect(curated.getCuratedTrajectories).toHaveBeenCalledTimes(1);
  });

  it("the share button gives the permalink, not the ?t= URL (robots.txt closes query URLs to preview bots)", () => {
    const src = read("app/settling-curve/SettlingCurve.tsx");
    expect(src).toMatch(/\$\{window\.location\.origin\}\/settling-curve\/\$\{encodeURIComponent\(activeId\)\}/);
    expect(src).not.toMatch(/<ShareButtons\s+url=\{typeof window !== "undefined" \? window\.location\.href/);
  });
});

describe("cached pages", () => {
  it("/votes/[id] opts in to on-demand ISR: an empty generateStaticParams and a revalidate", async () => {
    expect(await votePage.generateStaticParams()).toEqual([]);
    expect(votePage.revalidate).toBe(86400);
    // A request-time API would make the page dynamic again, whatever it exports.
    expect(read("app/votes/[id]/page.tsx")).not.toMatch(/searchParams|cookies\(|headers\(|force-dynamic/);
  });

  it("claim and receipt pages stay on-demand ISR", async () => {
    for (const page of [claimPage, receiptPage]) {
      expect(await page.generateStaticParams()).toEqual([]);
      expect(page.revalidate).toBeGreaterThanOrEqual(86400);
    }
    // Next reads `revalidate` without running the file: it must be a literal.
    for (const f of ["app/claims/[id]/page.tsx", "app/receipts/[id]/page.tsx", "app/votes/[id]/page.tsx"]) {
      expect(read(f)).toMatch(/^export const revalidate = \d+;/m);
    }
  });

  it("the corpus count, read by the root layout on every page, is cached for at least a day", () => {
    // The shortest lifetime on a route wins, so this is the longest any cached
    // page can live. At 3600 every claim page was rendered again each hour.
    const src = read("lib/corpus.ts");
    const m = /const CORPUS_CACHE_SECONDS = ([\d_]+);/.exec(src);
    expect(m).not.toBeNull();
    expect(Number(m![1].replace(/_/g, ""))).toBeGreaterThanOrEqual(86400);
    expect(src.match(/revalidate: CORPUS_CACHE_SECONDS, tags: \["corpus-count"\]/g)).toHaveLength(3);
    expect(src).not.toMatch(/revalidate: 3600/);
  });
});

describe("vercel.json", () => {
  const crons = (JSON.parse(read("vercel.json")) as { crons: { path: string; schedule: string }[] }).crons;

  it("schedules a job only if its route exists", () => {
    for (const c of crons) {
      expect(fs.existsSync(path.join(ROOT, "app", c.path, "route.ts")), c.path).toBe(true);
    }
  });

  // embed-incremental and reconcile-pipelines answer 503 while the site is
  // read-only (ALLOW_EDITS unset, the launch state), so a daily schedule only
  // spent invocations; they are run by hand in an editing session. Putting a
  // job back on the schedule is a deliberate change to this list.
  it("schedules the weekly topic alerts and nothing else", () => {
    expect(crons).toEqual([{ path: "/api/cron/topic-alerts", schedule: "0 0 * * 1" }]);
  });
});
