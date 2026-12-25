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
import { BLOCK_PAGE_HOSTS, BLOCK_PAGE_TITLES, BUCKETS, CATEGORY_NOTE, answersOf, atBlockPage, blockPageTitle, bucket, categoryNote, compareRuns, mediaKind, overallOf, refusedWithSuccess, renderComparison, resolvedHosts, resolvedTitles, titleOf, unreachableKinds, type Answered } from "../../scripts/paper/liveness-lib";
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
    for (const t of BLOCK_PAGE_TITLES) { expect(categoryNote("get")).toContain(`"${t.title}"`); if (t.host) expect(categoryNote("get")).toContain(`"${t.title}" at ${t.host}`); }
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
      const at = t.host ?? "example.org";
      expect(bucket({ status: 200, final_host: at, title: t.title })).toBe("bot-refused");
      expect(bucket({ status: 203, final_host: `www.${at}`, title: `  ${t.title.toUpperCase()}  ` })).toBe("bot-refused");
      expect(refusedWithSuccess({ status: 200, final_host: at, title: t.title })).toBe(true);
      // The whole title is compared: a document whose title only holds the words stays resolved.
      expect(bucket({ status: 200, final_host: at, title: `${t.title} and other essays` })).toBe("resolve");
      // The status still decides where it is not one of success.
      expect(bucket({ status: 404, final_host: at, title: t.title })).toBe("gone");
      expect(bucket({ status: 503, final_host: at, title: t.title })).toBe("unreachable");
      expect(refusedWithSuccess({ status: 403, final_host: at, title: t.title })).toBe(false);
      // A title that is a host's own name counts at that host alone.
      expect(bucket({ status: 200, final_host: "example.org", title: t.title })).toBe(t.host ? "resolve" : "bot-refused");
    }
    // PubMed's page that asks a program for cookies comes with status 203 and the host's name for a title.
    expect(bucket({ status: 203, final_host: "pubmed.ncbi.nlm.nih.gov", title: "pubmed.ncbi.nlm.nih.gov" })).toBe("bot-refused");
    expect(bucket({ status: 203, final_host: "pubmed.ncbi.nlm.nih.gov", title: "Unidentified curved bacilli in the stomach - PubMed" })).toBe("resolve");
    expect(bucket({ status: 203, final_host: "pubmed.ncbi.nlm.nih.gov" })).toBe("resolve");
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
      // A title that does not say of itself what the page is needs the words of the page on record beside it.
      if (t.host) expect(t.says, `the words of the page titled "${t.title}"`).toBeTruthy();
      if (t.says) {
        const lines = fs.readFileSync(t.record, "utf8").split("\n").filter((l) => l.includes(t.title) && l.includes(t.says!));
        expect(lines.length, `a line of ${t.record} with the title "${t.title}" and the words "${t.says}"`).toBeGreaterThan(0);
      }
    }
    // What the enrichment check had already said of PubMed's page (the header of liveness-lib.ts cites it).
    expect(fs.readFileSync("docs/paper/enrichment-check/README.md", "utf8")).toContain("that ask a program for cookies (HTTP 203)");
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

describe("what the answers of a run that kept titles show", () => {
  const a = (source_id: string, o: Partial<Answered>): Answered => ({ source_id, url: `https://example.org/${source_id}`, status: 200, final_host: "example.org", content_type: "text/html", title: "", ...o });
  const run: Answered[] = [
    a("1", { title: "Act of 1850" }), a("2", { title: "Act of 1851" }),
    a("3", { final_host: "linkinghub.example", title: "Redirecting" }), a("4", { final_host: "linkinghub.example", title: "Redirecting" }), a("5", { final_host: "linkinghub.example", title: " redirecting " }),
    a("6", { final_host: "other.example", title: "Redirecting" }),
    a("7", { title: "", title_note: "no title in what was read" }), a("8", { content_type: "application/pdf", title: "", title_note: "not html" }), a("9", { content_type: "", title: "A page", title_note: "" }),
    a("10", { status: 503, final_host: "publisher.example", title: "Security Check" }), a("11", { status: 503, final_host: "publisher.example", title: "Security Check" }), a("12", { status: null, final_host: "", error: "timeout" }),
    a("13", { status: 403, title: "Just a moment..." }), a("14", { final_host: "unblock.federalregister.gov", title: "Federal Register :: Request Access" }),
    // Two sources that carry one address: one address is no sign of a title shared between documents.
    a("15", { url: "https://same.example/x", final_host: "same.example", title: "One document" }), a("16", { url: "https://same.example/x", final_host: "same.example", title: "One document" }),
  ];
  it("names the kind of answer by its media type", () => {
    expect(["text/html", "application/xhtml+xml", "application/pdf", "application/json", "text/xml", "text/plain", "image/png", "", undefined].map(mediaKind))
      .toEqual(["HTML", "HTML", "PDF", "JSON", "XML", "other text", "other", "no media type stated", "no media type stated"]);
  });
  it("counts the resolved answers by kind, and the titled ones by whether another address of the host carries the title", () => {
    const t = resolvedTitles(run);
    expect(t.resolved).toBe(11);
    expect(t.kinds).toEqual([["HTML", 9], ["no media type stated", 1], ["PDF", 1]]);
    expect([t.pages, t.titled, t.untitled]).toEqual([10, 9, 1]);
    expect(t.untitledWhy).toEqual([["no title in what was read", 1]]);
    // The three at one host share a title at three addresses; the one at another host does not share it; one address twice is not shared.
    expect(t.shared).toEqual([{ host: "linkinghub.example", title: "Redirecting", answers: 3, addresses: 3 }]);
    expect([t.sharedAnswers, t.titleOfItsOwn]).toEqual([3, 6]);
  });
  it("lists the unreachable answers by what came back, with the titles of their pages", () => {
    expect(unreachableKinds(run)).toEqual([
      { kind: "status 503", n: 2, hosts: [["publisher.example", 2]], titles: [["Security Check", 2]] },
      { kind: "timeout", n: 1, hosts: [["example.org", 1]], titles: [] },
    ]);
  });
});

describe("compareRuns", () => {
  const b = (source_id: string, o: Partial<Answered>): Answered => ({ source_id, url: `https://example.org/${source_id}`, status: 200, final_host: "example.org", method: "HEAD", ...o });
  const before = [b("same", {}), b("springer", { final_host: "link.example" }), b("pubmed", { status: 203, final_host: "pubmed.ncbi.nlm.nih.gov" }), b("eurlex", { status: 202, final_host: "eur.example" }), b("getbefore", { status: null, final_host: "", error: "timeout", method: "HEAD→GET" }), b("left", {})];
  const after = [b("same", { method: "GET", title: "A" }), b("springer", { status: 503, final_host: "link.example", method: "GET", title: "Publisher" }), b("pubmed", { status: 203, final_host: "pubmed.ncbi.nlm.nih.gov", method: "GET", title: "pubmed.ncbi.nlm.nih.gov" }), b("eurlex", { final_host: "eur.example", method: "GET", title: "A law" }), b("getbefore", { method: "GET", title: "B" }), b("new", { method: "GET" })];
  const c = compareRuns(before, after);
  it("sets the answers of two runs side by side by the id of the source row", () => {
    expect([c.both, c.same, c.changed, c.beforeOnly.map((r) => r.source_id), c.afterOnly.map((r) => r.source_id)]).toEqual([5, 1, 4, ["left"], ["new"]]);
    expect(c.outcomesOfBoth).toEqual([{ outcome: "resolve", before: 3, after: 3 }, { outcome: "bot-refused", before: 1, after: 1 }, { outcome: "gone", before: 0, after: 0 }, { outcome: "unreachable", before: 1, after: 1 }]);
    expect(c.matrix).toEqual([[1, 1, 0, 1], [1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0]]);
  });
  it("gives every move with its hosts, its statuses and how many earlier answers were to HEAD", () => {
    const move = (name: string) => c.moves.find((m) => m.move === name)!;
    expect(move("resolve → unreachable")).toMatchObject({ n: 1, hosts: [["link.example", 1]], statuses: [["200 → 503", 1]], answeredToHeadBefore: 1 });
    // The same status on both days: the later run's title shows the page that asks for cookies.
    expect(move("resolve → bot-refused")).toMatchObject({ n: 1, hosts: [["pubmed.ncbi.nlm.nih.gov", 1]], statuses: [["203 → 203", 1]] });
    expect(move("bot-refused → resolve")).toMatchObject({ n: 1, statuses: [["202 → 200", 1]] });
    expect(move("unreachable → resolve")).toMatchObject({ n: 1, statuses: [["timeout → 200", 1]], answeredToHeadBefore: 0 });
  });
  it("refuses a run that holds a source row twice", () => {
    expect(() => compareRuns([b("x", {}), b("x", {})], [])).toThrow(/twice/);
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

describe("the comparison of the two runs as committed", () => {
  const before = "docs/paper/url-liveness/run-2026-12-24", after = "docs/paper/url-liveness", doc = `${after}/compare-2026-12-24.md`;
  const run = (dir: string, tag: string) => ({ results: answersOf(parseCsv(fs.readFileSync(`${dir}/results-release${tag}.csv`, "utf8"))), summary: fs.readFileSync(`${dir}/summary-release${tag}.md`, "utf8"), file: `${dir}/results-release${tag}.csv` });
  it.runIf(fs.existsSync(doc) && fs.existsSync(`${after}/results-release-markers.csv`))("is what the stored answers and the two summaries give", () => {
    const leftOut = new Set(readExclusions(fs.readFileSync("docs/paper/release-exclusions.csv", "utf8")).map((e) => e.pipeline));
    const text = renderComparison([
      { name: "A", what: "sources linked to claims", before: run(before, ""), after: run(after, "") },
      { name: "B", what: "sources that history rows after a claim's first name", before: run(before, "-markers"), after: run(after, "-markers") },
    ], leftOut, "npx tsx scripts/paper/liveness-compare.ts");
    expect(fs.readFileSync(doc, "utf8")).toBe(text);
  });
  it("reads an Overall table with and without a share weighted by claims", () => {
    expect(overallOf("| resolve | 681 | 68.3 | 74.7 |\n| gone | 13 | 1.3 | 0.3 |").get("resolve")).toEqual([681, "68.3", "74.7"]);
    expect(overallOf("| resolve | 202 | 67.3 |\n").get("resolve")).toEqual([202, "67.3", null]);
  });
});
