/**
 * liveness-lib.ts — how the link check sorts an answer into one of four outcomes.
 *
 * Used by scripts/paper/url-liveness.ts (the summary) and scripts/paper/release-figures.ts (what the resolved
 * answers are made of). Tested by tests/unit/paper-liveness.test.ts. No request is made here.
 *
 * The check records the final status after redirects and the host that gave it. Until 2026-12-25 it read no
 * page; since then it keeps the title of an HTML answer and reads nothing else. So "resolve" says that a server
 * answered without an error, not that the document was served: a publisher's page that forwards a browser to
 * the article is an answer of status 200 like any other.
 *
 * A site's page for blocked clients is told from the document in two ways, each by a list in this file.
 *
 * By the host that served it, because the host has no other purpose. An answer that ends at such a host is a
 * refusal, like the empty page with status 202 that other sites send. The list below holds a host only when
 *   - its name is that of a page for blocked clients, and
 *   - a committed record of this project shows what it served to this client.
 * A host is never added to change a share. The one entry:
 *   unblock.federalregister.gov — federalregister.gov and ecfr.gov send an automated client there; the page
 *   is titled "Federal Register :: Request Access" and comes with status 200
 *   (docs/paper/references-check.csv, src_federal_register, 2026-12-24: the title of the page and the address
 *   it came from; docs/paper/enrichment-check/results.csv: 16 rows ended there with status 200 and were read
 *   in another way, and the notes of 8 say that the site sends automated clients to a request-access page).
 * The entry was added on 2026-12-25, after the run of 2026-12-24: until then such an answer counted as
 * resolve (12 answers of the two samples of the release; docs/paper/figures-for-paper.md, corrections log 69).
 *
 * By the title of the page, where the run kept titles (BLOCK_PAGE_TITLES). A title is on that list only when
 *   - it is not a title a document could carry: it says of itself that the page checks or refuses the client,
 *     or it is the bare name of the host and a committed record holds the words of the page, which say so; and
 *   - a committed record of this project shows a server sending it to this client with a status of success.
 * The whole title is compared, case and spaces apart; a title is never matched in part. A title that is a
 * host's name counts at that host alone. An answer without a title (a run that kept none, a PDF file, a page
 * with no title) is sorted by its status and its host alone. A title is never added to change a share: every
 * entry names its record.
 *
 * The third entry was added on 2026-12-25, after the run of that day: PubMed answers this client with status
 * 203 and a page whose title is the host's name and whose text asks for cookies ("Cookies must be enabled").
 * Until then the rule took 203 for resolve, though the check of the enrichment rows had already read such
 * pages in another way because they are not the article (docs/paper/enrichment-check/README.md, rule 11).
 * 16 answers of the two samples of that run (docs/paper/figures-for-paper.md, corrections log 72).
 */
export type Bucket = "resolve" | "bot-refused" | "gone" | "unreachable";
export const BUCKETS: Bucket[] = ["resolve", "bot-refused", "gone", "unreachable"];

/** Hosts that serve nothing but a site's page for blocked clients (see the header for the rule of entry). */
export const BLOCK_PAGE_HOSTS: readonly string[] = ["unblock.federalregister.gov"];

/**
 * Titles of pages for blocked clients, each with the committed record that shows it (see the header for the
 * rule of entry). The first two were on record before the run of 2026-12-25 was made. `host`: the title
 * counts at that final host alone. `says`: words of the page that the record holds beside the title.
 */
export const BLOCK_PAGE_TITLES: readonly { title: string; host?: string; record: string; says?: string; shows: string }[] = [
  { title: "Federal Register :: Request Access", record: "docs/paper/references-check.csv", shows: "src_federal_register, 2026-12-24: status 200 at unblock.federalregister.gov" },
  { title: "Checking your browser - reCAPTCHA", record: "docs/paper/figures/first-draw/fig2-examples-selection.csv", shows: "two answers of status 200, at pmc.ncbi.nlm.nih.gov and www.ncbi.nlm.nih.gov, 2026-12-25" },
  {
    title: "pubmed.ncbi.nlm.nih.gov", host: "pubmed.ncbi.nlm.nih.gov", record: "docs/paper/figures/fig2-candidates-log.csv", says: "Cookies must be enabled",
    shows: "answers of status 203 at pubmed.ncbi.nlm.nih.gov, 2026-12-25, each with this title and a text that asks for cookies; docs/paper/enrichment-check/README.md, rule 11, said on 2026-12-24 that such pages are not the article",
  },
];

const bare = (host: string | null | undefined) => (host ?? "").toLowerCase().replace(/^www\./, "");
const plain = (title: string | null | undefined) => (title ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** The entry of BLOCK_PAGE_TITLES that a page's title is, or undefined. An entry with a host counts at that final host alone. */
export const blockPageTitle = (title: string | null | undefined, finalHost?: string | null) =>
  plain(title) ? BLOCK_PAGE_TITLES.find((t) => plain(t.title) === plain(title) && (!t.host || bare(finalHost) === t.host)) : undefined;

/**
 * The title of an HTML page: the content of its first title element, tags out, entities decoded by `decode`,
 * spaces collapsed, cut at 200 characters. "" where there is none.
 */
export function titleOf(html: string, decode: (s: string) => string = (s) => s): string {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
  if (!m) return "";
  const t = decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return t.length > 200 ? `${t.slice(0, 200)}…` : t;
}

/** True where the answer ended at a site's page for blocked clients. */
export const atBlockPage = (finalHost: string | null | undefined) => BLOCK_PAGE_HOSTS.includes(bare(finalHost));

/**
 * The outcome of one address: its final status after redirects, or null when there was none (a timeout, a
 * network or TLS error), the host that gave the final answer and, where the run kept it, the title of the page.
 *   resolve      2xx/3xx, except 202 and except an answer that is a page for blocked clients
 *   bot-refused  403, 429, 405, another 4xx except 404/410; 202 (the hosts that answer 202 serve an empty
 *                bot-challenge page with that status, not the document: checked by hand, 2026-10-24); and an
 *                answer of any status under 400 that is a page for blocked clients, by its host or by its title
 *   gone         404, 410
 *   unreachable  no answer, or 5xx
 * A status of 203 alone counts as resolve. PubMed is the one host that answers this client so, and where the
 * run kept titles its answer is told by its title as a page that asks for cookies, and sorted as a refusal.
 */
export function bucket(r: { status: number | null; final_host?: string | null; title?: string | null }): Bucket {
  if (r.status === null || r.status >= 500) return "unreachable";
  if (r.status === 202) return "bot-refused";
  if (r.status < 400) return atBlockPage(r.final_host) || blockPageTitle(r.title, r.final_host) ? "bot-refused" : "resolve";
  if (r.status === 404 || r.status === 410) return "gone";
  return "bot-refused";
}

/** True where an answer with a status of success is sorted as a refusal: it is a site's page for blocked clients. */
export const refusedWithSuccess = (r: { status: number | null; final_host?: string | null; title?: string | null }) =>
  r.status !== null && r.status < 400 && r.status !== 202 && bucket(r) === "bot-refused";

/**
 * The note that a summary prints above its first table. "head": a run that sent HEAD, fell back to GET and read
 * no page (the runs of 2026-10-24 and 2026-12-24; their summaries carry this text). "get": a run that sent GET
 * and kept the title of an HTML answer (2026-12-25 on).
 */
export function categoryNote(run: "head" | "get"): string {
  const start = "Statuses are final statuses after redirects. Categories: ";
  const refused = "**bot-refused** = 403, 429, 405, another 4xx except 404/410, or 202 (an empty bot-challenge page; the server refused this automated client, and the document may well open in a browser), ";
  const rest = "**gone** = 404/410; **unreachable** = timeout, network or TLS error, or 5xx. ";
  if (run === "head") return start + "**resolve** = 2xx/3xx except 202 and except an answer at a site's page for blocked clients; " + refused +
    `or an answer that ended at a site's page for blocked clients (${BLOCK_PAGE_HOSTS.join(", ")}; served with status 200); ` + rest +
    "HEAD was retried as GET on 400/403/405/501 or a network error. " +
    "The page that answers is not read: resolve says that a server answered without an error, not that the document was served.";
  return start + "**resolve** = 2xx/3xx except 202 and except an answer that is a site's page for blocked clients; " + refused +
    `or an answer with a status of success that is a site's page for blocked clients: it ended at a host that serves nothing else (${BLOCK_PAGE_HOSTS.join(", ")}), ` +
    `or the page carries the title of such a page (${BLOCK_PAGE_TITLES.map((t) => `"${t.title}"${t.host ? ` at ${t.host}, the host's own name, on its page that says "${t.says}"` : ""}`).join(", ")}); ` + rest +
    "Each address was requested once with GET, and once more where no answer came. " +
    "Of an HTML answer the title is read and nothing else: resolve says that a server answered without an error and that the page is not one of those named here, not that the document was served.";
}
/** The note of the runs that read no page, under the name the earlier code gave it. */
export const CATEGORY_NOTE = categoryNote("head");

/**
 * What the resolved answers of a sample are made of, by the host that gave the final answer: the hosts with at
 * least `least` answers, largest first, and the number of answers at all other hosts.
 */
export function resolvedHosts(results: { status: number | null; final_host?: string | null; title?: string | null; url: string }[], least = 5): { hosts: [string, number][]; others: number; resolved: number } {
  const m = new Map<string, number>();
  const ok = results.filter((r) => bucket(r) === "resolve");
  for (const r of ok) {
    const h = bare(r.final_host) || bare(r.url.replace(/^https?:\/\//, "").split(/[/?#:]/)[0]);
    m.set(h, (m.get(h) ?? 0) + 1);
  }
  const hosts = [...m].filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { hosts, others: ok.length - hosts.reduce((t, [, n]) => t + n, 0), resolved: ok.length };
}

/** One stored answer of a run, as far as the functions below read it. content_type, title and title_note are those of a run that read the page. */
export type Answered = { source_id: string; url: string; pipeline?: string; method?: string; status: number | null; final_host?: string | null; error?: string; content_type?: string; title?: string; title_note?: string; checked_at?: string };

const answeredAt = (r: { final_host?: string | null; url: string }) => bare(r.final_host) || bare(r.url.replace(/^https?:\/\//, "").split(/[/?#:]/)[0]);
const count = <T,>(items: T[], keyOf: (x: T) => string): [string, number][] => {
  const m = new Map<string, number>();
  for (const x of items) m.set(keyOf(x), (m.get(keyOf(x)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/** The kind of answer that a media type names. */
export const mediaKind = (contentType: string | null | undefined) => (!contentType ? "no media type stated" : /html/.test(contentType) ? "HTML" : /pdf/.test(contentType) ? "PDF" : /json/.test(contentType) ? "JSON" : /xml/.test(contentType) ? "XML" : /^text\//.test(contentType) ? "other text" : "other");

/**
 * What the resolved answers of a run that kept titles show of themselves: their media types; of the HTML
 * answers (and those that state no media type, which are read like HTML), how many carry a title; and of the
 * titled ones, how many carry a title that another sampled source of the same final host also carries at
 * another address. Such a title is the site's or the application's, not the document's, so it does not show
 * which document was served. A title that no other sampled address carries shows no more than that: one
 * address is no test of whether a site gives every page the same title.
 */
export function resolvedTitles(results: Answered[]) {
  const ok = results.filter((r) => bucket(r) === "resolve");
  const pages = ok.filter((r) => ["HTML", "no media type stated"].includes(mediaKind(r.content_type)));
  const titled = pages.filter((r) => plain(r.title));
  const groups = new Map<string, Answered[]>();
  for (const r of titled) { const k = `${answeredAt(r)}\t${plain(r.title)}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const shared = [...groups.values()].map((g) => ({ host: answeredAt(g[0]), title: g[0].title ?? "", answers: g.length, addresses: new Set(g.map((r) => r.url)).size }))
    .filter((g) => g.addresses > 1).sort((a, b) => b.answers - a.answers || a.host.localeCompare(b.host) || a.title.localeCompare(b.title));
  const sharedAnswers = shared.reduce((t, g) => t + g.answers, 0);
  return {
    resolved: ok.length, kinds: count(ok, (r) => mediaKind(r.content_type)), pages: pages.length,
    titled: titled.length, untitled: pages.length - titled.length, untitledWhy: count(pages.filter((r) => !plain(r.title)), (r) => r.title_note || "no note"),
    shared, sharedAnswers, titleOfItsOwn: titled.length - sharedAnswers,
  };
}

/** The answers that are not resolved and came with a status of 500 or more, or with none: by status or error, each with its hosts and the titles of the pages. */
export function unreachableKinds(results: Answered[]) {
  const un = results.filter((r) => bucket(r) === "unreachable");
  return count(un, (r) => (r.status === null ? r.error || "no answer" : `status ${r.status}`)).map(([kind, n]) => {
    const mine = un.filter((r) => (r.status === null ? r.error || "no answer" : `status ${r.status}`) === kind);
    return { kind, n, hosts: count(mine, answeredAt), titles: count(mine.filter((r) => plain(r.title)), (r) => r.title ?? "") };
  });
}

/**
 * Two runs of the check on the same sources, set side by side by the id of the source row. Each answer is
 * sorted by the rule as it stands (bucket); an answer of a run that kept no title is sorted by its status and
 * its host alone. For every change of outcome: how many, at which final hosts (those of the later run), with
 * which statuses before and after, and how many of the earlier answers were answers to HEAD.
 */
export function compareRuns(before: Answered[], after: Answered[]) {
  const b = new Map(before.map((r) => [r.source_id, r])), a = new Map(after.map((r) => [r.source_id, r]));
  if (b.size !== before.length || a.size !== after.length) throw new Error("a source row stands twice in a run");
  const pairs = after.filter((r) => b.has(r.source_id)).map((r) => ({ before: b.get(r.source_id)!, after: r, from: bucket(b.get(r.source_id)!), to: bucket(r) }));
  const changed = pairs.filter((p) => p.from !== p.to);
  const said = (r: Answered) => (r.status === null ? r.error || "no answer" : String(r.status));
  const moves = count(changed, (p) => `${p.from} → ${p.to}`).map(([move, n]) => {
    const mine = changed.filter((p) => `${p.from} → ${p.to}` === move);
    return { move, from: mine[0].from, to: mine[0].to, n, hosts: count(mine, (p) => answeredAt(p.after)), statuses: count(mine, (p) => `${said(p.before)} → ${said(p.after)}`), answeredToHeadBefore: mine.filter((p) => p.before.method === "HEAD").length };
  });
  return {
    both: pairs.length, beforeOnly: before.filter((r) => !a.has(r.source_id)), afterOnly: after.filter((r) => !b.has(r.source_id)),
    same: pairs.length - changed.length, changed: changed.length, moves,
    matrix: BUCKETS.map((from) => BUCKETS.map((to) => pairs.filter((p) => p.from === from && p.to === to).length)),
    outcomesOfBoth: BUCKETS.map((k) => ({ outcome: k, before: pairs.filter((p) => p.from === k).length, after: pairs.filter((p) => p.to === k).length })),
    otherAddress: pairs.filter((p) => p.before.url !== p.after.url).length,
  };
}

/** The "## Overall" table of a summary: outcome → [sources, % unweighted, % weighted by claims or null where the summary gives none]. */
export function overallOf(summary: string): Map<Bucket, [number, string, string | null]> {
  const m = new Map<Bucket, [number, string, string | null]>();
  for (const x of summary.matchAll(/^\| (resolve|bot-refused|gone|unreachable) \| (\d+) \| ([\d.]+) \|(?: ([\d.]+) \|)?$/gm)) m.set(x[1] as Bucket, [Number(x[2]), x[3], x[4] ?? null]);
  return m;
}

/** The stored answers of a run, from the rows of its results file (parsed CSV: every value a string). */
export const answersOf = (rows: Record<string, string>[]): Answered[] => rows.map((r) => ({
  source_id: r.source_id, url: r.url, pipeline: r.pipeline, method: r.method, status: r.status === "" ? null : Number(r.status), final_host: r.final_host,
  error: r.error, content_type: r.content_type, title: r.title, title_note: r.title_note, checked_at: r.checked_at,
}));

export type RunOfSample = { results: Answered[]; summary: string; file: string };
/**
 * The comparison of two runs as a document (docs/paper/url-liveness/compare-*.md), from the stored answers and
 * the two summaries; scripts/paper/liveness-compare.ts writes it and a test holds the committed file to it.
 * `leftOut`: importers that the release leaves out; their rows of the earlier run are not of the release.
 */
export function renderComparison(samples: { name: string; what: string; before: RunOfSample; after: RunOfSample }[], leftOut: Set<string>, command: string): string {
  const day = (rs: Answered[]) => [...new Set(rs.map((r) => (r.checked_at ?? "").slice(0, 10)).filter(Boolean))].sort().join(" and ") || "day not recorded";
  const share = (n: number, of: number) => (of ? ((100 * n) / of).toFixed(1) : "0.0");
  const top = (pairs: [string, number][], most: number) => pairs.slice(0, most).map(([k, n]) => `${k} ${n}`).join(", ") + (pairs.length > most ? `, and ${pairs.length - most} more` : "");
  const out: string[] = [
    "# The link check of the release: the run that kept page titles against the run before it",
    "",
    `Written by \`${command}\` from the stored answers of the two runs. No request is made. Do not edit: run it again.`,
    "",
    "Three things differ between the runs, and a difference of outcome cannot be put down to one of them alone.",
    "",
    "- **The request.** The earlier run sent HEAD and asked again with GET only after 400, 403, 405, 501 or a network error; it read no page. The later run sent one GET per address, and one more where no answer came, and kept the title of an HTML answer. A source whose earlier answer was an answer to HEAD was asked in another way on the second day; a source whose earlier answer already came from GET was asked in the same way.",
    "- **The day.** The runs are a day apart.",
    "- **The files.** The earlier run drew its samples from the export of the day before, the later one from the release. The draw is by a hash of the source's id, so the samples hold the same sources except those of an importer that left the release.",
    "",
    "Both runs are sorted here by the rule as the code has it now (`scripts/paper/liveness-lib.ts`). The earlier run kept no title, so its answers are sorted by status and host alone.",
    "",
  ];
  for (const s of samples) {
    const before = s.before.results.filter((r) => !leftOut.has(r.pipeline ?? "")), gone = s.before.results.filter((r) => leftOut.has(r.pipeline ?? ""));
    const c = compareRuns(before, s.after.results);
    const ob = overallOf(s.before.summary), oa = overallOf(s.after.summary);
    const n = (rs: Answered[], k: Bucket) => rs.filter((r) => bucket(r) === k).length;
    for (const k of BUCKETS) {
      if (ob.get(k)?.[0] !== n(before, k)) throw new Error(`${s.before.file}: its summary gives ${ob.get(k)?.[0]} for ${k}; the stored answers sort to ${n(before, k)} (rebuild the summary)`);
      if (oa.get(k)?.[0] !== n(s.after.results, k)) throw new Error(`${s.after.file}: its summary gives ${oa.get(k)?.[0]} for ${k}; the stored answers sort to ${n(s.after.results, k)} (rebuild the summary)`);
    }
    const heads = before.filter((r) => r.method === "HEAD").length;
    const weighted = BUCKETS.every((k) => ob.get(k)![2] !== null && oa.get(k)![2] !== null);
    out.push(
      `## Sample ${s.name}: ${s.what}`,
      "",
      `Run of ${day(s.before.results)}: ${s.before.results.length} sources asked for${gone.length ? `, ${gone.length} of them of an importer the release leaves out (${top([...new Set(gone.map((r) => r.pipeline ?? ""))].map((p) => [p, gone.filter((r) => r.pipeline === p).length] as [string, number]), 5)}) and not counted here` : ""}; ${heads} of the ${before.length} answers counted are answers to HEAD and ${before.length - heads} to GET (\`${s.before.file}\`). Run of ${day(s.after.results)}: ${s.after.results.length} sources, every answer an answer to GET (\`${s.after.file}\`).`,
      "",
      `| Outcome | Run of ${day(s.before.results)} | % |${weighted ? " % weighted by claims |" : ""} Run of ${day(s.after.results)} | % |${weighted ? " % weighted by claims |" : ""}`,
      `|---|---:|---:|${weighted ? "---:|" : ""}---:|---:|${weighted ? "---:|" : ""}`,
      ...BUCKETS.map((k) => `| ${k} | ${n(before, k)} | ${share(n(before, k), before.length)} |${weighted ? ` ${ob.get(k)![2]} |` : ""} ${n(s.after.results, k)} | ${share(n(s.after.results, k), s.after.results.length)} |${weighted ? ` ${oa.get(k)![2]} |` : ""}`),
      `| **Sources** | **${before.length}** | 100 |${weighted ? " |" : ""} **${s.after.results.length}** | 100 |${weighted ? " |" : ""}`,
      "",
      ...(weighted ? [] : ["No share weighted by claims is given for this sample in the later run (owner, 2026-12-25); the summary of the earlier run has one.", ""]),
      `**Sources in both runs: ${c.both}** (${c.beforeOnly.length} only in the earlier run, ${c.afterOnly.length} only in the later one${c.afterOnly.length ? `: ${top([...new Set(c.afterOnly.map((r) => r.pipeline ?? ""))].map((p) => [p, c.afterOnly.filter((r) => r.pipeline === p).length] as [string, number]), 6)}` : ""}). ${c.same} have the same outcome in both and ${c.changed} another${c.otherAddress ? `; ${c.otherAddress} carry another address` : ""}.`,
      "",
      "| Earlier outcome ↓ / later outcome → | " + BUCKETS.join(" | ") + " | all |",
      "|---|" + BUCKETS.map(() => "---:").join("|") + "|---:|",
      ...BUCKETS.map((from, i) => `| ${from} | ${c.matrix[i].join(" | ")} | ${c.outcomesOfBoth.find((o) => o.outcome === from)!.before} |`),
      `| all | ${BUCKETS.map((k) => c.outcomesOfBoth.find((o) => o.outcome === k)!.after).join(" | ")} | ${c.both} |`,
      "",
      ...(c.moves.length ? [
        "The sources whose outcome differs, by the move, with the host of the later answer and the status (or the error) of both answers:",
        "",
        "| Earlier → later | Sources | Of which the earlier answer was to HEAD | Hosts of the later answer | Earlier status → later status |",
        "|---|---:|---:|---|---|",
        ...c.moves.map((m) => `| ${m.move} | ${m.n} | ${m.answeredToHeadBefore} | ${top(m.hosts, 8)} | ${top(m.statuses, 6)} |`),
        "",
      ] : []),
    );
    // What stands behind the larger moves, said only where the stored answers show it.
    const sameStatus = c.moves.flatMap((m) => m.statuses.filter(([k]) => { const [x, y] = k.split(" → "); return x === y; }).map(([k, k2]) => ({ move: m.move, status: k.split(" → ")[0], n: k2 })));
    if (sameStatus.length) out.push(`Same status on both days and another outcome: ${sameStatus.map((x) => `${x.n} with status ${x.status} (${x.move})`).join(", ")}. These answers are sorted otherwise because the later run kept the title of the page, which shows a page for blocked clients; the earlier answer is sorted by its status alone.`, "");
  }
  return out.join("\n");
}
