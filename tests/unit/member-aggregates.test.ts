import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";

// docs/VERCEL-HOBBY-LIMITS.md, change 6: the aggregates of /members/[memberId]
// are cached for a day (lib/member-aggregates.ts). The page reads ?page=, so it
// is rendered on every request; before the change each request ran them all.

// unstable_cache stand-in, as in tests/unit/cache-keys.test.ts: one store per
// wrapper, keyed by JSON.stringify(args), and the value round-trips through JSON
// like the real cache's stored body, so a bigint or a Date in a cached value
// fails here as it would on a production hit.
const cache = vi.hoisted(() => ({
  calls: [] as { key: string; args: unknown[] }[],
  stores: new Map<string, Map<string, string>>(),
}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => Promise<unknown>, keyParts: string[]) => {
    const key = keyParts.join(",");
    const store = new Map<string, string>();
    cache.stores.set(key, store);
    return async (...args: unknown[]) => {
      cache.calls.push({ key, args });
      const k = JSON.stringify(args);
      const hit = store.get(k);
      if (hit !== undefined) return JSON.parse(hit);
      const v = await fn(...args);
      store.set(k, JSON.stringify(v));
      return v;
    };
  },
}));

import { memberSummary, memberLandmarkUnity, ideologyPeerMedians } from "@/lib/member-aggregates";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mp = prisma as any;
const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

beforeEach(() => {
  cache.calls.length = 0;
  for (const s of cache.stores.values()) s.clear();
  mp.memberVote = {
    count: vi.fn(async ({ where }: { where: { vote?: { in: string[] } } }) =>
      !where.vote ? 100 : where.vote.in.includes("Yea") ? 60 : 30,
    ),
    groupBy: vi.fn(async ({ by }: { by: string[] }) =>
      by[0] === "chamber"
        ? [{ chamber: "House of Representatives", _count: { _all: 70 } }, { chamber: "Senate", _count: { _all: 30 } }]
        : [{ memberParty: "Democrat", _count: { _all: 90 } }, { memberParty: null, _count: { _all: 10 } }],
    ),
  };
  mp.$queryRaw = vi.fn(async () => [{ matches: BigInt(80), decided: BigInt(88) }]);
});

describe("memberSummary", () => {
  const expected = {
    totalVotes: 100,
    yeaCount: 60,
    nayCount: 30,
    chambers: [{ chamber: "House of Representatives", count: 70 }, { chamber: "Senate", count: 30 }],
    parties: [{ party: "Democrat", count: 90 }, { party: null, count: 10 }],
    unity: { matches: 80, decided: 88 },
  };

  it("returns plain numbers (the bigint counts of the raw query converted)", async () => {
    expect(await memberSummary("S000148", ["lv1"])).toEqual(expected);
  });

  it("a second call is served from the cache: same value, no query", async () => {
    await memberSummary("S000148", ["lv1"]);
    mp.memberVote.count.mockClear();
    mp.memberVote.groupBy.mockClear();
    mp.$queryRaw.mockClear();
    expect(await memberSummary("S000148", ["lv1"])).toEqual(expected);
    expect(mp.memberVote.count).not.toHaveBeenCalled();
    expect(mp.memberVote.groupBy).not.toHaveBeenCalled();
    expect(mp.$queryRaw).not.toHaveBeenCalled();
  });

  it("leaves the doubled roll calls out of every count", async () => {
    await memberSummary("S000148", ["lv1", "lv2"]);
    for (const [arg] of [...mp.memberVote.count.mock.calls, ...mp.memberVote.groupBy.mock.calls]) {
      expect(arg.where).toMatchObject({ memberId: "S000148", legislativeVoteId: { notIn: ["lv1", "lv2"] } });
    }
    const [strings, ...values] = mp.$queryRaw.mock.calls[0] as [string[], ...unknown[]];
    expect(strings.join("?")).toContain('<> ALL(?::text[])');
    expect(values).toEqual(["S000148", ["lv1", "lv2"]]);
  });

  it("one entry per member, and the doubled list is part of the key", async () => {
    await memberSummary("S000148", ["lv1"]);
    await memberSummary("P000197", ["lv1"]);
    await memberSummary("S000148", ["lv1"]);
    await memberSummary("S000148", ["lv1", "lv2"]);
    expect(cache.stores.get("member-summary,v1")!.size).toBe(3);
  });
});

describe("memberLandmarkUnity and ideologyPeerMedians", () => {
  it("landmark unity: numbers, and a cache hit runs no query", async () => {
    expect(await memberLandmarkUnity("S000148")).toEqual({ matches: 80, decided: 88 });
    mp.$queryRaw.mockClear();
    expect(await memberLandmarkUnity("S000148")).toEqual({ matches: 80, decided: 88 });
    expect(mp.$queryRaw).not.toHaveBeenCalled();
  });

  it("landmark unity: the key carries a fingerprint of the landmark list", () => {
    // The list ships with the code and the Data Cache outlives a deployment.
    expect([...cache.stores.keys()].filter((k) => /^member-landmark-unity,v1,[0-9a-f]{12}$/.test(k))).toHaveLength(1);
  });

  it("landmark unity with no row is zero over zero, not an error", async () => {
    mp.$queryRaw = vi.fn(async () => []);
    expect(await memberLandmarkUnity("S000148")).toEqual({ matches: 0, decided: 0 });
  });

  it("peer medians: keyed by Congress, chamber and party; null medians stay null", async () => {
    mp.$queryRaw = vi.fn(async () => [{ partyMedian: -0.31, congressMedian: null }]);
    expect(await ideologyPeerMedians(110, "Senate", "Democrat")).toEqual({ partyMedian: -0.31, congressMedian: null });
    expect(await ideologyPeerMedians(110, "Senate", "Democrat")).toEqual({ partyMedian: -0.31, congressMedian: null });
    expect(mp.$queryRaw).toHaveBeenCalledTimes(1);
    await ideologyPeerMedians(110, "Senate", null);
    expect(mp.$queryRaw).toHaveBeenCalledTimes(2);
    mp.$queryRaw = vi.fn(async () => []);
    expect(await ideologyPeerMedians(1, "House", "Whig")).toEqual({ partyMedian: null, congressMedian: null });
  });
});

describe("the member page: bounded cache keys", () => {
  const page = read("app/members/[memberId]/page.tsx");

  it("checks isPublicMember() before the cached summary, so a made-up id writes no cache entry", () => {
    const gate = page.indexOf("if (!(await isPublicMember(memberId))) notFound();");
    const cached = page.indexOf("memberSummary(memberId");
    expect(gate).toBeGreaterThan(-1);
    expect(cached).toBeGreaterThan(gate);
  });

  it("sorts the doubled list before it becomes part of the key", () => {
    expect(page).toContain("memberSummary(memberId, [...doubled].sort())");
  });

  it("runs no aggregate of its own any more", () => {
    expect(page).not.toMatch(/memberVote\.(count|groupBy)\(|\$queryRaw/);
    for (const f of ["app/members/[memberId]/IdeologySection.tsx", "app/members/[memberId]/LandmarkAnalytics.tsx"]) {
      expect(read(f)).not.toMatch(/\$queryRaw/);
    }
  });

  it("isPublicMember() itself is not behind the Data Cache", () => {
    const src = read("lib/us-votes.ts");
    const fn = src.slice(src.indexOf("export const isPublicMember"));
    expect(fn.startsWith("export const isPublicMember = cache(")).toBe(true); // React's per-request cache
    expect(fn).not.toMatch(/unstable_cache/);
  });
});
