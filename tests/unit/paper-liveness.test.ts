/**
 * How the link check sorts an answer (scripts/paper/liveness-lib.ts), and the two summaries of the release as
 * committed against the answers they were built from.
 *
 * The answers in the first part are made up for the tests. To drop this file, delete it with
 * scripts/paper/liveness-lib.ts and take the import out of url-liveness.ts and release-figures.ts.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import { BLOCK_PAGE_HOSTS, BUCKETS, CATEGORY_NOTE, atBlockPage, bucket, resolvedHosts } from "../../scripts/paper/liveness-lib";
import { parseCsv } from "../../scripts/paper/list-lib";
import { readExclusions } from "../../scripts/paper/release-inputs";

describe("bucket", () => {
  it("sorts a final status into one of the four outcomes", () => {
    expect([200, 203, 204, 301, 304].map((status) => bucket({ status }))).toEqual(Array(5).fill("resolve"));
    expect([202, 400, 401, 403, 405, 429, 451].map((status) => bucket({ status }))).toEqual(Array(7).fill("bot-refused"));
    expect([404, 410].map((status) => bucket({ status }))).toEqual(["gone", "gone"]);
    expect([500, 503, 520].map((status) => bucket({ status }))).toEqual(Array(3).fill("unreachable"));
    expect(bucket({ status: null })).toBe("unreachable");
  });
  it("takes an answer that ended at a site's page for blocked clients for a refusal, whatever its status of success", () => {
    expect(bucket({ status: 200, final_host: "unblock.federalregister.gov" })).toBe("bot-refused");
    expect(bucket({ status: 200, final_host: "www.Unblock.FederalRegister.gov" })).toBe("bot-refused");
    expect(bucket({ status: 301, final_host: "unblock.federalregister.gov" })).toBe("bot-refused");
    // The site itself, and any other host, stay as their status says.
    expect(bucket({ status: 200, final_host: "www.federalregister.gov" })).toBe("resolve");
    expect(bucket({ status: 200, final_host: "" })).toBe("resolve");
    expect(bucket({ status: 404, final_host: "unblock.federalregister.gov" })).toBe("gone");
    expect(bucket({ status: 503, final_host: "unblock.federalregister.gov" })).toBe("unreachable");
  });
  it("names every page for blocked clients in the note that the summaries print", () => {
    expect(BLOCK_PAGE_HOSTS.length).toBeGreaterThan(0);
    for (const h of BLOCK_PAGE_HOSTS) { expect(CATEGORY_NOTE).toContain(h); expect(atBlockPage(h)).toBe(true); }
    expect(CATEGORY_NOTE).toMatch(/not that the document was served/);
    expect(atBlockPage(null)).toBe(false);
  });
});

describe("resolvedHosts", () => {
  const answers = [
    ...Array(6).fill({ status: 200, final_host: "linkinghub.elsevier.com", url: "https://doi.org/10.1/x" }),
    ...Array(2).fill({ status: 203, final_host: "pubmed.ncbi.nlm.nih.gov", url: "https://pubmed.ncbi.nlm.nih.gov/1/" }),
    { status: 200, final_host: "", url: "https://www.example.org/a" },
    { status: 200, final_host: "unblock.federalregister.gov", url: "https://www.federalregister.gov/d/1" },
    { status: 403, final_host: "example.com", url: "https://example.com/" },
    { status: null, final_host: "", url: "https://example.net/" },
  ];
  it("counts the resolved answers by the host of the final answer, and those at hosts under the threshold together", () => {
    expect(resolvedHosts(answers, 5)).toEqual({ hosts: [["linkinghub.elsevier.com", 6]], others: 3, resolved: 9 });
    expect(resolvedHosts(answers, 1).hosts).toEqual([["linkinghub.elsevier.com", 6], ["pubmed.ncbi.nlm.nih.gov", 2], ["example.org", 1]]);
  });
  it("leaves out an answer that is not resolved", () => {
    expect(resolvedHosts(answers, 1).hosts.map(([h]) => h)).not.toContain("unblock.federalregister.gov");
    expect(resolvedHosts([], 5)).toEqual({ hosts: [], others: 0, resolved: 0 });
  });
});

describe("the summaries of the release as committed", () => {
  const dir = "docs/paper/url-liveness", exclusions = "docs/paper/release-exclusions.csv";
  for (const tag of ["", "-markers"]) {
    const results = `${dir}/results-release${tag}.csv`, summary = `${dir}/summary-release${tag}.md`;
    it.runIf(fs.existsSync(results) && fs.existsSync(summary) && fs.existsSync(exclusions))(`${summary}: its counts are the stored answers of the importers of the release, sorted by the rule`, () => {
      const out = new Set(readExclusions(fs.readFileSync(exclusions, "utf8")).map((e) => e.pipeline));
      const answers = parseCsv(fs.readFileSync(results, "utf8")).filter((r) => !out.has(r.pipeline)).map((r) => ({ status: r.status === "" ? null : Number(r.status), final_host: r.final_host, url: r.url }));
      const text = fs.readFileSync(summary, "utf8");
      const table = new Map([...text.matchAll(/^\| (resolve|bot-refused|gone|unreachable) \| (\d+) \|/gm)].map((m) => [m[1], Number(m[2])]));
      expect(Object.fromEntries(table)).toEqual(Object.fromEntries(BUCKETS.map((b) => [b, answers.filter((r) => bucket(r) === b).length])));
      expect(Number(text.match(/^\| \*\*Total\*\* \| \*\*(\d+)\*\* \|/m)?.[1])).toBe(answers.length);
      expect(text).toContain(CATEGORY_NOTE);
      // A summary that was sorted again after its run says so, and says how many answers changed place.
      const moved = answers.filter((r) => atBlockPage(r.final_host) && r.status !== null && r.status < 400 && r.status !== 202).length;
      if (moved) expect(text).toContain(`${moved} answers ended at a site's page for blocked clients with a status of success; the run's own summary counted them as resolve`);
    });
  }
});
