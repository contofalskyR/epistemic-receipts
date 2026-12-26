/**
 * The second draw of the examples of Figure 2 (scripts/paper/figures/figure2-lib.ts and figure2-candidates.ts):
 * the order of the candidates, the verdict on an address, where a date stands in a text, what a quoted passage
 * must hold; and the committed record of the draw against itself. No test asks a host for anything.
 *
 * The addresses, texts and claims of the first part are made up for the tests. To drop this file, delete it.
 */
import * as fs from "fs";
import { describe, expect, it } from "vitest";
import { dateInText } from "../../scripts/paper/enrichment-lib";
import { parseCsv } from "../../scripts/paper/list-lib";
import { SEED, addressVerdict, dateContexts, isoDay, notRequested, orderKey, quoteProblems, tryOrder } from "../../scripts/paper/figures/figure2-lib";

describe("tryOrder", () => {
  const scripts = [{ ingestedBy: "small", curated: 8 }, { ingestedBy: "large", curated: 3000 }, { ingestedBy: "middle", curated: 200 }, { ingestedBy: "empty", curated: 60 }];
  const cands = [...["l1", "l2", "l3", "l4"].map((id) => ({ id, ingestedBy: "large" })), ...["m1", "m2"].map((id) => ({ id, ingestedBy: "middle" })), { id: "s1", ingestedBy: "small" }];
  const order = tryOrder(cands, scripts);
  it("takes one candidate of every seed script in turn, the scripts by size", () => {
    expect(order.map((c) => `${c.ingestedBy}#${c.inScript}`)).toEqual(["large#1", "middle#1", "small#1", "large#2", "middle#2", "large#3", "large#4"]);
    expect(order.map((c) => c.script)).toEqual([1, 2, 4, 1, 2, 1, 1]);
    expect(new Set(order.map((c) => c.id)).size).toBe(cands.length);
  });
  it("puts the candidates of a script in the order of a hash of the seed and the id, whatever order they come in", () => {
    const large = order.filter((c) => c.ingestedBy === "large").map((c) => c.id);
    expect(large).toEqual(["l1", "l2", "l3", "l4"].sort((a, b) => orderKey(a).localeCompare(orderKey(b))));
    expect(tryOrder([...cands].reverse(), [...scripts].reverse()).map((c) => c.id)).toEqual(order.map((c) => c.id));
    // Another seed is another draw.
    expect(orderKey("l1", "er-figure-2")).not.toBe(orderKey("l1"));
    expect(SEED).not.toBe("er-figure-2");
  });
  it("refuses a candidate of a seed script that is not ranked", () => {
    expect(() => tryOrder([{ id: "x", ingestedBy: "unknown" }], scripts)).toThrow(/not ranked/);
  });
});

describe("addressVerdict", () => {
  const ok = { url: "https://example.org/doc", finalUrl: "https://example.org/doc", status: 200, error: "", contentType: "text/html", title: "The document", isPdf: false, hasText: true };
  it("takes the link check's rule for what resolves", () => {
    expect(addressVerdict(ok)).toBe("resolves");
    expect(addressVerdict({ ...ok, status: 203 })).toBe("resolves");
    expect(addressVerdict({ ...ok, status: 403 })).toBe("bot-refused: status 403");
    expect(addressVerdict({ ...ok, status: 202 })).toBe("bot-refused: status 202");
    expect(addressVerdict({ ...ok, status: 404 })).toBe("gone: status 404");
    expect(addressVerdict({ ...ok, status: 503 })).toBe("unreachable: status 503");
    expect(addressVerdict({ ...ok, status: null, error: "timeout" })).toBe("no answer (timeout)");
  });
  it("does not take a page for blocked clients for the document, though it is served with status 200", () => {
    expect(addressVerdict({ ...ok, title: "Checking your browser - reCAPTCHA" })).toBe("bot-refused: a page for blocked clients, served with status 200");
    expect(addressVerdict({ ...ok, finalUrl: "https://unblock.federalregister.gov/", title: "" })).toBe("bot-refused: a page for blocked clients, served with status 200");
  });
  it("wants a PDF file where the address names one, and a text that can be read", () => {
    expect(addressVerdict({ ...ok, url: "https://example.org/a.pdf" })).toBe("names a PDF file, answered with another kind of document");
    expect(addressVerdict({ ...ok, url: "https://example.org/a.pdf", contentType: "application/pdf", isPdf: true })).toBe("resolves");
    expect(addressVerdict({ ...ok, hasText: false })).toBe("resolves, but no text could be read from the answer");
  });
  it("does not ask for Zenodo, an archived copy, or a page of Wikipedia that is not an article", () => {
    expect(notRequested("https://zenodo.org/records/1")).toMatch(/Zenodo/);
    expect(notRequested("https://web.archive.org/web/2020/https://example.org/")).toMatch(/archived copy/);
    expect(notRequested("https://en.wikipedia.org/w/index.php?title=X")).toMatch(/not an article page/);
    expect(notRequested("https://en.wikipedia.org/wiki/X")).toBeNull();
    expect(notRequested("not an address")).toMatch(/not an address/);
    expect(addressVerdict({ ...ok, url: "https://web.archive.org/web/2020/https://example.org/" })).toMatch(/^not requested/);
  });
});

describe("dateContexts and quoteProblems", () => {
  const text = `Header. Retrieved 3 March 2020. ${"x ".repeat(400)} The court decided the case on June 26, 2015, by five votes to four. ${"y ".repeat(400)} Decided: 2015-06-26. Later, on 26th June 2015, the ruling took effect. Not this: June 26, 20155.`;
  it("finds the places where a text writes a date, in the forms a page may use", () => {
    const hits = dateContexts("2015-06-26", text, 40);
    expect(hits.length).toBe(2);  // the two numeric and ordinal forms stand within one passage of the first hit's reach
    expect(hits.some((h) => h.includes("on June 26, 2015, by five votes"))).toBe(true);
    expect(hits.some((h) => h.includes("2015-06-26"))).toBe(true);
    expect(hits.every((h) => !h.includes("20155"))).toBe(true);
    expect(dateContexts("2015-06-27", text)).toEqual([]);
    expect(dateContexts("2020-03-03", text, 20)[0]).toContain("Retrieved 3 March 2020");
  });
  it("accepts a passage that stands in the text and gives the date to the day", () => {
    expect(quoteProblems("The court decided the case on June 26, 2015, by five votes to four.", "2015-06-26", text)).toEqual([]);
    expect(quoteProblems("The court decided the case on June 26, 2015 […] the ruling took effect.", "2015-06-26", text)).toEqual([]);
  });
  it("refuses a passage that is not in the text, that gives no date or another date, or that is not there at all", () => {
    expect(quoteProblems("The court decided the case on June 26, 2015, unanimously.", "2015-06-26", text)).toEqual(["the passage does not stand in the text that was fetched"]);
    expect(quoteProblems("by five votes to four", "2015-06-26", text)).toEqual(["the passage does not give the date 2015-06-26 to the day"]);
    expect(quoteProblems("Retrieved 3 March 2020.", "2015-06-26", text)).toEqual(["the passage does not give the date 2015-06-26 to the day"]);
    // A month and a year are not a day.
    expect(quoteProblems("in June 2015", "2015-06-26", `${text} It happened in June 2015.`)).toEqual(["the passage does not give the date 2015-06-26 to the day"]);
    expect(quoteProblems(" ", "2015-06-26", text)).toEqual(["no passage is quoted"]);
    expect(quoteProblems("anything", "2015-06-26", null)).toEqual(["the text of the page is not in the cache"]);
  });
  it("reads a row's day from a stored time", () => {
    expect(isoDay("1963-05-13 00:00:00")).toBe("1963-05-13");
    expect(isoDay(new Date("1985-07-02T00:00:00Z"))).toBe("1985-07-02");
  });
});

describe("the record of the second draw as committed", () => {
  const J = "docs/paper/figures/fig2-candidates.json", E = "docs/paper/figures/fig2-examples.json", L = "docs/paper/figure2-candidates.md", LOG = "docs/paper/figures/fig2-candidates-log.csv", P = "docs/paper/figures/fig2-pick.json";
  type Rec = {
    seed: string; pool: number; requested: number; limits: { wanted: number }; steps: { test: string; left: number }[];
    byCode: { failsA: number; failsB: number; passBoth: number };
    read: { candidates: number; lastRead: number; failsC: number; listed: number; notRead: { tried: number; claimId: string }[] };
    failsAByHost: { candidates: number }[]; failsAByKind: { candidates: number }[]; failsBByHost: { candidates: number }[];
    candidates: { number: number; tried: number; claimId: string; rows: { row: number; date: string; url: string; status: number; quote: string; note?: string }[] }[];
    rejectedByTheReader: { tried: number; claimId: string }[];
    pick: { by: string; provisional: boolean; claims: string[] };
  };
  const sum = (xs: { candidates: number }[]) => xs.reduce((a, x) => a + x.candidates, 0);
  it.runIf(fs.existsSync(J))("lists at most six candidates, each row with a passage that gives the row's date to the day", () => {
    const rec = JSON.parse(fs.readFileSync(J, "utf8")) as Rec;
    expect(rec.seed).toBe(SEED);
    expect(rec.candidates.length).toBeLessThanOrEqual(rec.limits.wanted);
    expect(rec.candidates.length).toBe(rec.read.listed);
    expect(rec.steps.at(-1)!.left).toBe(rec.pool);
    const list = fs.readFileSync(L, "utf8");
    for (const c of rec.candidates) {
      expect(c.rows.length).toBeGreaterThanOrEqual(3);
      expect(list).toContain(`\`${c.claimId}\``);
      for (const r of c.rows) {
        expect(dateInText(r.date, r.quote), `${c.claimId} row ${r.row}: "${r.quote}" gives ${r.date}`).toBe(true);
        expect(r.status).toBeLessThan(400);
        expect(r.quote.length).toBeLessThanOrEqual(600);
      }
    }
    // In the order they were tried.
    expect(rec.candidates.map((c) => c.tried)).toEqual([...rec.candidates.map((c) => c.tried)].sort((a, b) => a - b));
  });
  it.runIf(fs.existsSync(J))("says what was asked for, what the code sorted, and where the reading stopped", () => {
    const rec = JSON.parse(fs.readFileSync(J, "utf8")) as Rec;
    expect(rec.requested).toBeLessThanOrEqual(rec.pool);
    // Every candidate asked for fails A, fails B, or passes both; the tallies by host and by kind are of the same candidates.
    expect(rec.byCode.failsA + rec.byCode.failsB + rec.byCode.passBoth).toBe(rec.requested);
    expect(sum(rec.failsAByHost)).toBe(rec.byCode.failsA);
    expect(sum(rec.failsAByKind)).toBe(rec.byCode.failsA);
    expect(sum(rec.failsBByHost)).toBe(rec.byCode.failsB);
    // Every candidate that passes both was read or is named as not read; a read one is listed or was set aside by the reader.
    expect(rec.read.candidates + rec.read.notRead.length).toBe(rec.byCode.passBoth);
    expect(rec.read.failsC + rec.read.listed).toBe(rec.read.candidates);
    expect(rec.rejectedByTheReader.length).toBe(rec.read.failsC);
    // The reading goes in the order of the list and stops at the last candidate listed: nothing after it was read,
    // and candidates are left unread only when the list is full.
    const last = Math.max(0, ...rec.candidates.map((c) => c.tried), ...rec.rejectedByTheReader.map((c) => c.tried));
    expect(rec.read.lastRead).toBe(last);
    for (const c of rec.read.notRead) expect(c.tried).toBeGreaterThan(rec.read.lastRead);
    if (rec.read.notRead.length) expect(rec.read.listed).toBe(rec.limits.wanted);
    // The list says the same in words, and names every candidate left unread.
    const list = fs.readFileSync(L, "utf8");
    expect(list).toContain(`${rec.byCode.failsA} candidates fail A, ${rec.byCode.failsB} fail B and ${rec.byCode.passBoth} pass both`);
    expect(list).toContain(`${rec.read.candidates} read, ${rec.read.failsC} of them fail C, ${rec.read.listed} are listed`);
    for (const c of rec.read.notRead) expect(list).toContain(`| ${c.tried} | \`${c.claimId}\``);
    // A reader's note stands under its passage.
    for (const c of rec.candidates) for (const r of c.rows) if (r.note) expect(list).toContain(`- Reader's note: `);
    expect((list.match(/^- Reader's note: /gm) ?? []).length).toBe(rec.candidates.flatMap((c) => c.rows).filter((r) => r.note).length);
  });
  it.runIf(fs.existsSync(J) && fs.existsSync(E))("draws the figure from claims of the list: the owner's pick, or the first three while there is none", () => {
    const rec = JSON.parse(fs.readFileSync(J, "utf8")) as Rec;
    const ex = JSON.parse(fs.readFileSync(E, "utf8")) as { provisional: boolean; pickedBy: string; chosen: { claimId: string }[] };
    const pick = JSON.parse(fs.readFileSync(P, "utf8")) as { claims: string[]; by: string };
    expect(ex.chosen.map((c) => c.claimId)).toEqual(rec.pick.claims);
    expect(ex.chosen.every((c) => rec.candidates.some((k) => k.claimId === c.claimId))).toBe(true);
    if (pick.claims.length) {
      expect(pick.by).toBe("owner");
      expect([ex.provisional, ex.pickedBy]).toEqual([false, "owner"]);
      expect(ex.chosen.map((c) => c.claimId)).toEqual(pick.claims);
    } else {
      expect([ex.provisional, ex.pickedBy]).toEqual([true, ""]);
      expect(ex.chosen.map((c) => c.claimId)).toEqual(rec.candidates.slice(0, 3).map((c) => c.claimId));
    }
    // The legend says that the choice is pending for as long as it is, and no longer.
    const legend = fs.readFileSync("docs/paper/manuscript.md", "utf8").split("\n").find((l) => l.startsWith("**Figure 2.")) ?? "";
    expect(/\[PENDING: the owner's choice/.test(legend)).toBe(ex.provisional);
    // What the legend says of the rows shown holds for the claims drawn: "every later row shown is a counted
    // change" only while the figures table counts no later row that is not one (FIG-2R), and the legend names
    // the script of the draw and no longer that of the first one.
    const shown = (JSON.parse(fs.readFileSync("docs/paper/release-figures.json", "utf8")) as { figures: Record<string, string> }).figures["FIG-2R"] ?? "";
    expect(shown).toMatch(/later rows that are not counted \d+/);
    expect(legend.includes("every later row shown is a counted change")).toBe(/later rows that are not counted 0\b/.test(shown));
    expect(legend).toContain("`scripts/paper/figures/figure2-candidates.ts`");
    expect(legend).not.toContain("choose-examples.ts");
    for (const c of ex.chosen) expect(shown).toContain(c.claimId);
  });
  it.runIf(fs.existsSync(LOG) && fs.existsSync(J))("keeps a log of every address asked for, which accounts for every candidate", () => {
    const rec = JSON.parse(fs.readFileSync(J, "utf8")) as Rec;
    const rows = parseCsv(fs.readFileSync(LOG, "utf8"));
    expect(Object.keys(rows[0]).slice(0, 5)).toEqual(["tried", "seedScript", "orderInScript", "claimId", "row"]);
    const verdict = new Map<number, string>();
    for (const r of rows) verdict.set(Number(r.tried), r.candidate);
    for (let n = 1; n <= rec.requested; n++) expect(verdict.has(n), `candidate ${n} in the log`).toBe(true);
    expect(verdict.size).toBe(rec.requested);
    const count = (v: string) => [...verdict.values()].filter((x) => x === v).length;
    expect(count("fails A")).toBe(rec.byCode.failsA);
    expect(count("fails B")).toBe(rec.byCode.failsB);
    expect(count("passes")).toBe(rec.read.listed);
    expect(count("fails C")).toBe(rec.read.failsC);
    expect(count("passes the tests by code; not read")).toBe(rec.read.notRead.length);
    // The fetched pages are kept outside the repository; the log keeps what a reader needs to see what answered.
    expect(Object.keys(rows[0])).toEqual(expect.arrayContaining(["status", "pageTitle", "textStart", "fetchedAt", "address", "dateByCode", "candidate"]));
  });
});
