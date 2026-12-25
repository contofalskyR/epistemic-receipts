/**
 * liveness-lib.ts — how the link check sorts an answer into one of four outcomes.
 *
 * Used by scripts/paper/url-liveness.ts (the summary) and scripts/paper/release-figures.ts (what the resolved
 * answers are made of). Tested by tests/unit/paper-liveness.test.ts. No request is made here.
 *
 * The check records the final status after redirects and the host that gave it. It does not read the page.
 * So "resolve" says that a server answered without an error, not that the document was served: a publisher's
 * page that forwards a browser to the article, or a page asking the client to prove that it is a browser, is
 * an answer of status 200 like any other.
 *
 * One kind of such page can be told from the results alone, because the host that serves it has no other
 * purpose: a site's page for blocked clients. An answer that ends at such a host is a refusal, like the empty
 * page with status 202 that other sites send. The list below holds a host only when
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
 */
export type Bucket = "resolve" | "bot-refused" | "gone" | "unreachable";
export const BUCKETS: Bucket[] = ["resolve", "bot-refused", "gone", "unreachable"];

/** Hosts that serve nothing but a site's page for blocked clients (see the header for the rule of entry). */
export const BLOCK_PAGE_HOSTS: readonly string[] = ["unblock.federalregister.gov"];

const bare = (host: string | null | undefined) => (host ?? "").toLowerCase().replace(/^www\./, "");

/** True where the answer ended at a site's page for blocked clients. */
export const atBlockPage = (finalHost: string | null | undefined) => BLOCK_PAGE_HOSTS.includes(bare(finalHost));

/**
 * The outcome of one address: its final status after redirects, or null when there was none (a timeout, a
 * network or TLS error), and the host that gave the final answer.
 *   resolve      2xx/3xx, except 202 and except an answer at a page for blocked clients
 *   bot-refused  403, 429, 405, another 4xx except 404/410; 202 (the hosts that answer 202 serve an empty
 *                bot-challenge page with that status, not the document: checked by hand, 2026-10-24); and an
 *                answer of any status under 400 at a page for blocked clients
 *   gone         404, 410
 *   unreachable  no answer, or 5xx
 * PubMed answers this client with 203, which counts as resolve.
 */
export function bucket(r: { status: number | null; final_host?: string | null }): Bucket {
  if (r.status === null || r.status >= 500) return "unreachable";
  if (r.status === 202) return "bot-refused";
  if (r.status < 400) return atBlockPage(r.final_host) ? "bot-refused" : "resolve";
  if (r.status === 404 || r.status === 410) return "gone";
  return "bot-refused";
}

/** The note that every summary prints above its first table. */
export const CATEGORY_NOTE =
  "Statuses are final statuses after redirects. Categories: **resolve** = 2xx/3xx except 202 and except an answer at a site's page for blocked clients; " +
  "**bot-refused** = 403, 429, 405, another 4xx except 404/410, or 202 (an empty bot-challenge page; the server refused this automated client, and the document may well open in a browser), " +
  `or an answer that ended at a site's page for blocked clients (${BLOCK_PAGE_HOSTS.join(", ")}; served with status 200); ` +
  "**gone** = 404/410; **unreachable** = timeout, network or TLS error, or 5xx. HEAD was retried as GET on 400/403/405/501 or a network error. " +
  "The page that answers is not read: resolve says that a server answered without an error, not that the document was served.";

/**
 * What the resolved answers of a sample are made of, by the host that gave the final answer: the hosts with at
 * least `least` answers, largest first, and the number of answers at all other hosts.
 */
export function resolvedHosts(results: { status: number | null; final_host?: string | null; url: string }[], least = 5): { hosts: [string, number][]; others: number; resolved: number } {
  const m = new Map<string, number>();
  const ok = results.filter((r) => bucket(r) === "resolve");
  for (const r of ok) {
    const h = bare(r.final_host) || bare(r.url.replace(/^https?:\/\//, "").split(/[/?#:]/)[0]);
    m.set(h, (m.get(h) ?? 0) + 1);
  }
  const hosts = [...m].filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { hosts, others: ok.length - hosts.reduce((t, [, n]) => t + n, 0), resolved: ok.length };
}
