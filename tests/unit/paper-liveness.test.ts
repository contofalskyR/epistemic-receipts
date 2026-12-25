/**
 * How the link check sorts an answer (scripts/paper/liveness-lib.ts), and the summaries of the release as
 * committed against the answers they were built from: those of the run of 2026-12-24 (run-2026-12-24/), which
 * read no page, and those of the run that keeps page titles.
 *
 * The answers in the first part are made up for the tests. To drop this file, delete it with
 * scripts/paper/liveness-lib.ts and take the import out of url-liveness.ts and release-figures.ts.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import { BLOCK_PAGE_HOSTS, BLOCK_PAGE_TITLES, BUCKETS, CATEGORY_NOTE, atBlockPage, blockPageTitle, bucket, categoryNote, refusedWithSuccess, resolvedHosts, titleOf } from "../../scripts/paper/liveness-lib";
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
    for (const h of BLOCK_PAGE_HOSTS) { expect(CATEGORY_NOTE).toContain(h); expect(categoryNote("get")).toContain(h); expect(atBlockPage(h)).toBe(true); }
    for (const t of BLOCK_PAGE_TITLES) expect(categoryNote("get")).toContain(`"${t.title}"`);
    expect(CATEGORY_NOTE).toMatch(/not that the document was served/);
    expect(categoryNote("get")).toMatch(/not that the document was served/);
    // The note of a run that read no page names no title and says how that run asked.
    expect(CATEGORY_NOTE).toBe(categoryNote("head"));
    expect(CATEGORY_NOTE).toContain("HEAD was retried as GET");
    expect(CATEGORY_NOTE).not.toContain("title");
    expect(categoryNote("get")).toContain("requested once with GET");
    expect(atBlockPage(null)).toBe(false);
  });
  it("takes an answer with a status of success for a refusal where the page carries the title of a page for blocked clients", () => {
    for (const t of BLOCK_PAGE_TITLES) {
      expect(bucket({ status: 200, final_host: "example.org", title: t.title })).toBe("bot-refused");
      expect(bucket({ status: 203, final_host: "example.org", title: `  ${t.title.toUpperCase()}  ` })).toBe("bot-refused");
      expect(refusedWithSuccess({ status: 200, final_host: "example.org", title: t.title })).toBe(true);
      // The whole title is compared: a document whose title only holds the words stays resolved.
      expect(bucket({ status: 200, final_host: "example.org", title: `${t.title} and other essays` })).toBe("resolve");
      // The status still decides where it is not one of success.
      expect(bucket({ status: 404, final_host: "example.org", title: t.title })).toBe("gone");
      expect(bucket({ status: 503, final_host: "example.org", title: t.title })).toBe("unreachable");
      expect(refusedWithSuccess({ status: 403, final_host: "example.org", title: t.title })).toBe(false);
    }
    // No title (a run that kept none, a PDF file, a page without one): the status and the host decide.
    expect(bucket({ status: 200, final_host: "example.org", title: "" })).toBe("resolve");
    expect(bucket({ status: 200, final_host: "example.org", title: null })).toBe("resolve");
    expect(bucket({ status: 200, final_host: "example.org" })).toBe("resolve");
    expect(blockPageTitle("")).toBeUndefined();
    expect(refusedWithSuccess({ status: 202, final_host: "example.org" })).toBe(false);
    expect(refusedWithSuccess({ status: 200, final_host: "unblock.federalregister.gov" })).toBe(true);
  });
  it("lists a title only with a committed record that shows it", () => {
    expect(BLOCK_PAGE_TITLES.length).toBeGreaterThan(0);
    expect(new Set(BLOCK_PAGE_TITLES.map((t) => t.title.toLowerCase())).size).toBe(BLOCK_PAGE_TITLES.length);
    for (const t of BLOCK_PAGE_TITLES) {
      expect(fs.existsSync(t.record), `${t.record} (record of "${t.title}")`).toBe(true);
      expect(fs.readFileSync(t.record, "utf8"), `"${t.title}" in ${t.record}`).toContain(t.title);
    }
  });
});

describe("titleOf", () => {
  it("gives the content of the first title element, tags out and spaces collapsed", () => {
    expect(titleOf("<html><head><TITLE lang=en>\n  The   <i>Act</i> of 1850 </TITLE></head><body><title>second</title></body></html>")).toBe("The Act of 1850");
    expect(titleOf("<html><body>no title here</body></html>")).toBe("");
    expect(titleOf("<title></title>")).toBe("");
  });
  it("decodes entities with the function it is given, and cuts a long title", () => {
    expect(titleOf("<title>A &amp; B</title>", (s) => s.replace(/&amp;/g, "&"))).toBe("A & B");
    const long = titleOf(`<title>${"word ".repeat(100)}</title>`);
    expect(long.length).toBe(201);
    expect(long.endsWith("…")).toBe(true);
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
  const exclusions = "docs/paper/release-exclusions.csv";
  // The run of 2026-12-24 (HEAD, no page read) and the run that keeps titles; each summary against its own answers.
  for (const [dir, kind] of [["docs/paper/url-liveness/run-2026-12-24", "head"], ["docs/paper/url-liveness", "get"]] as const) for (const tag of ["", "-markers"]) {
    const results = `${dir}/results-release${tag}.csv`, summary = `${dir}/summary-release${tag}.md`;
    it.runIf(fs.existsSync(results) && fs.existsSync(summary) && fs.existsSync(exclusions))(`${summary}: its counts are the stored answers of the importers of the release, sorted by the rule`, () => {
      const out = new Set(readExclusions(fs.readFileSync(exclusions, "utf8")).map((e) => e.pipeline));
      const stored = parseCsv(fs.readFileSync(results, "utf8")).filter((r) => !out.has(r.pipeline));
      const answers = stored.map((r) => ({ status: r.status === "" ? null : Number(r.status), final_host: r.final_host, url: r.url, title: r.title, outcome: r.outcome }));
      // Only a run that read the page has titles; a run that did not must not be sorted by any.
      expect("title" in (stored[0] ?? {})).toBe(kind === "get");
      const text = fs.readFileSync(summary, "utf8");
      const table = new Map([...text.matchAll(/^\| (resolve|bot-refused|gone|unreachable) \| (\d+) \|/gm)].map((m) => [m[1], Number(m[2])]));
      expect(Object.fromEntries(table)).toEqual(Object.fromEntries(BUCKETS.map((b) => [b, answers.filter((r) => bucket(r) === b).length])));
      expect(Number(text.match(/^\| \*\*Total\*\* \| \*\*(\d+)\*\* \|/m)?.[1])).toBe(answers.length);
      expect(text).toContain(categoryNote(kind));
      if (kind === "head") {
        // A summary that was sorted again after its run says so, and says how many answers changed place.
        const moved = answers.filter((r) => atBlockPage(r.final_host) && r.status !== null && r.status < 400 && r.status !== 202).length;
        if (moved) expect(text).toContain(`${moved} answers ended at a site's page for blocked clients with a status of success; the run's own summary counted them as resolve`);
      } else {
        // The run stored its own sorting of every answer; where the rule has changed since, the summary says for how many.
        expect(answers.every((r) => BUCKETS.includes(r.outcome as never))).toBe(true);
        const moved = answers.filter((r) => r.outcome !== bucket(r)).length;
        if (moved) expect(text).toContain(`${moved} ${moved === 1 ? "answer is" : "answers are"} sorted otherwise than in the summary written at the end of the run`);
        // The sample of sources named by later history rows carries no share weighted by claims (owner, 2026-12-25).
        expect(text.includes("% weighted by pipeline claim count")).toBe(tag === "");
        if (tag) expect(text).toContain("No share weighted by claims is given for this sample (owner, 2026-12-25)");
      }
    });
  }
});
