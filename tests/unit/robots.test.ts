import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import robots from "@/app/robots";
import { SITE_URL } from "@/lib/site";

// One robots.txt (front door phase 6, 2026-10-01). Under `next start` a file in
// public/ is served before an app route, so a stale public/robots.txt
// (re-added 2026-07-13) shadowed app/robots.ts in production: no /api/ rule,
// rules for deleted /api/v1 routes, and a sitemap on another host. app/robots.ts
// is the only source now, and it keeps /api/og/ open for link-preview bots.

const ROOT = path.resolve(__dirname, "../..");

/** robots.txt as Next serves it. Next's serializer (resolveRobots, Next 16.2.6)
 *  is loaded lazily, so a moved internal fails these cases, not the
 *  public/ shadow guard. */
function served(): string {
  const req = createRequire(import.meta.url);
  const { resolveRobots } = req("next/dist/build/webpack/loaders/metadata/resolve-route-data.js") as {
    resolveRobots: (r: ReturnType<typeof robots>) => string;
  };
  return resolveRobots(robots());
}

/** RFC 9309 for the `User-agent: *` group: the longest matching pattern wins,
 *  an equally long Allow beats Disallow, no match means allowed; `*` matches
 *  any run of characters and a final `$` anchors the pattern. */
function allowed(txt: string, urlPath: string): boolean {
  const rules = txt
    .split("\n")
    .map((l) => /^(Allow|Disallow):\s*(\S*)\s*$/i.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m && m[2] !== "")
    .map((m) => ({ allow: m[1].toLowerCase() === "allow", pattern: m[2] }));
  let best: { len: number; allow: boolean } | null = null;
  for (const r of rules) {
    const anchored = r.pattern.endsWith("$");
    const body = anchored ? r.pattern.slice(0, -1) : r.pattern;
    const re = new RegExp(
      "^" + body.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (anchored ? "$" : ""),
    );
    if (!re.test(urlPath)) continue;
    if (!best || r.pattern.length > best.len || (r.pattern.length === best.len && r.allow)) {
      best = { len: r.pattern.length, allow: r.allow };
    }
  }
  return best ? best.allow : true;
}

describe("robots.txt", () => {
  it("has no public/ file shadowing an app metadata route", () => {
    for (const f of ["robots.txt", "sitemap.xml", "sitemap-index.xml", "favicon.ico", "sitemap"]) {
      expect(fs.existsSync(path.join(ROOT, "public", f)), `public/${f}`).toBe(false);
    }
    for (const f of ["robots.ts", "sitemap.ts", "sitemap-index.xml/route.ts", "favicon.ico"]) {
      expect(fs.existsSync(path.join(ROOT, "app", f)), `app/${f}`).toBe(true);
    }
  });

  it("allows /api/og/, disallows the rest of /api/, and points at this deployment's sitemap", () => {
    const txt = served();
    expect(txt).toMatch(/^Allow: \/api\/og\/$/m);
    expect(txt).toMatch(/^Disallow: \/api\/$/m);
    expect(txt).toContain(`Sitemap: ${SITE_URL}/sitemap.xml\n`);
    expect(txt).not.toContain("api/v1");
  });

  it.each([
    "/", "/claims/abc", "/topics/medicine", "/settling-curve", "/settling-curve/continental-drift",
    "/votes/abc", "/members/S000148", "/datasets/openalex_v1",
    "/api/og/claim?id=x", "/api/og/trajectory?id=y", "/api/og/receipt?id=z", "/api/og/default",
  ])(
    "%s is crawlable",
    (p) => {
      expect(allowed(served(), p)).toBe(true);
    },
  );

  // Crawl budget (docs/VERCEL-HOBBY-LIMITS.md): every URL with a query string,
  // the receipt pages and the embed frames. "Allow: /api/og/" is longer than
  // "Disallow: /*?", so the card images above keep their ?id=.
  it.each([
    "/settling-curve?t=continental-drift",
    "/settling-curve?t=cmplzmytq03hvsat0rn14mubm&status=REVERSED",
    "/settling-curve?curated=1",
    "/members/S000148?page=2",
    "/search?q=thalidomide",
    "/retraction-explorer?q=cancer",
    "/?utm_source=x",
    "/claims/abc?x=1",
    "/receipts/csh:trajectory:hiv-causes-aids:1",
    "/receipts/x",
    "/embed/trajectory/h-pylori",
  ])("%s is disallowed (crawl budget)", (p) => {
    expect(allowed(served(), p)).toBe(false);
  });

  it("lists the crawl-budget rules as Next serves them", () => {
    const txt = served();
    expect(txt).toMatch(/^Disallow: \/\*\?$/m);
    expect(txt).toMatch(/^Disallow: \/receipts\/$/m);
    expect(txt).toMatch(/^Disallow: \/embed\/$/m);
  });

  // /api/oembed and the read APIs that client-rendered public pages fetch from
  // (/api/topics/…, /api/opinions, /api/retractions) stay disallowed until the
  // owner decides otherwise — allowing one is a deliberate change to this list.
  it.each([
    "/api/claims",
    "/api/search?q=x",
    "/api/topics/medicine",
    "/api/opinions",
    "/api/oembed?url=x",
    "/login",
    "/login?from=%2Fx",
    "/review",
    "/admin/feedback",
    "/labs/claim-diff",
    "/claims/abc/edit",
  ])("%s is disallowed", (p) => {
    expect(allowed(served(), p)).toBe(false);
  });
});
