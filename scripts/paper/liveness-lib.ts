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
 *   - it says of itself that the page checks or refuses the client, and is not a title a document could carry, and
 *   - a committed record of this project shows a server sending it to this client with a status of success.
 * The whole title is compared, case and spaces apart; a title is never matched in part. An answer without a
 * title (a run that kept none, a PDF file, a page with no title) is sorted by its status and its host alone.
 * A title is never added to change a share: every entry names its record.
 */
export type Bucket = "resolve" | "bot-refused" | "gone" | "unreachable";
export const BUCKETS: Bucket[] = ["resolve", "bot-refused", "gone", "unreachable"];

/** Hosts that serve nothing but a site's page for blocked clients (see the header for the rule of entry). */
export const BLOCK_PAGE_HOSTS: readonly string[] = ["unblock.federalregister.gov"];

/**
 * Titles of pages for blocked clients, each with the committed record that shows it (see the header for the
 * rule of entry). The first two were on record before the run of 2026-12-25 was made.
 */
export const BLOCK_PAGE_TITLES: readonly { title: string; record: string; shows: string }[] = [
  { title: "Federal Register :: Request Access", record: "docs/paper/references-check.csv", shows: "src_federal_register, 2026-12-24: status 200 at unblock.federalregister.gov" },
  { title: "Checking your browser - reCAPTCHA", record: "docs/paper/figures/fig2-examples-selection.csv", shows: "two answers of status 200, at pmc.ncbi.nlm.nih.gov and www.ncbi.nlm.nih.gov, 2026-12-25" },
];

const bare = (host: string | null | undefined) => (host ?? "").toLowerCase().replace(/^www\./, "");
const plain = (title: string | null | undefined) => (title ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** The entry of BLOCK_PAGE_TITLES that a page's title is, or undefined. */
export const blockPageTitle = (title: string | null | undefined) => (plain(title) ? BLOCK_PAGE_TITLES.find((t) => plain(t.title) === plain(title)) : undefined);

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
 * PubMed answers this client with 203, which counts as resolve.
 */
export function bucket(r: { status: number | null; final_host?: string | null; title?: string | null }): Bucket {
  if (r.status === null || r.status >= 500) return "unreachable";
  if (r.status === 202) return "bot-refused";
  if (r.status < 400) return atBlockPage(r.final_host) || blockPageTitle(r.title) ? "bot-refused" : "resolve";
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
    `or the page carries the title of such a page (${BLOCK_PAGE_TITLES.map((t) => `"${t.title}"`).join(", ")}); ` + rest +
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
