/**
 * liveness-fetch.ts — the one request of the link check (scripts/paper/url-liveness.ts): GET an address, follow
 * its redirects, and keep the final status, the final address, the media type the answer states and, of an HTML
 * answer, the title of the page. Nothing else of a page is read, and the body of an answer that is not HTML is
 * not read at all.
 *
 * tests/unit/paper-liveness-fetch.test.ts runs it against a server on this machine; no test asks another host.
 */
import { decodeEntities } from "./fetch-lib";
import { titleOf } from "./liveness-lib";

export type Answer = {
  /** The final status after redirects; null where no answer came. */
  status: number | null;
  finalUrl: string;
  redirected: boolean;
  /** Why no answer came: "timeout", or the code of the network or TLS error. */
  error: string;
  /** The media type the answer states, lower case, without its parameters; "" where it states none. */
  content_type: string;
  title: string;
  /** Why there is no title: "not html", "no body", "empty body", "no title in what was read", or "body: …". */
  title_note: string;
};
export type Limits = {
  userAgent: string;
  /** How long the answer may take to begin. */
  timeoutMs: number;
  /** How long the reading of an HTML answer may take once it has begun. */
  bodyMs: number;
  /** How much of an HTML answer is read. */
  titleBytes: number;
};

/** The title of an HTML answer, from at most `titleBytes` of its body; the reading stops at the end of the title. */
async function readTitle(res: Response, o: Limits): Promise<Pick<Answer, "content_type" | "title" | "title_note">> {
  const header = res.headers.get("content-type") ?? "";
  const content_type = header.split(";")[0].trim().toLowerCase();
  if (!res.body) return { content_type, title: "", title_note: "no body" };
  // An answer that states another media type is not read. One that states none is read like HTML.
  if (content_type && !/html/.test(content_type)) { await res.body.cancel().catch(() => {}); return { content_type, title: "", title_note: "not html" }; }
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let n = 0, note = "";
  const timer = setTimeout(() => { note = "body: timeout"; reader.cancel().catch(() => {}); }, o.bodyMs);
  try {
    while (n < o.titleBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      n += value.byteLength;
      if (/<\/title\s*>/i.test(Buffer.concat(chunks).toString("latin1"))) break;
    }
  } catch (e) {
    const err = e as { cause?: { code?: string }; message?: string };
    note = note || `body: ${(err.cause?.code ?? err.message ?? String(e)).slice(0, 60)}`;
  } finally {
    clearTimeout(timer);
    await reader.cancel().catch(() => {});
  }
  const bytes = Buffer.concat(chunks).subarray(0, o.titleBytes);
  // The character set: the one the header states, else the one a meta tag states, else UTF-8.
  const charset = header.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] ?? bytes.toString("latin1").match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i)?.[1] ?? "utf-8";
  let html: string;
  try { html = new TextDecoder(charset).decode(bytes); } catch { html = bytes.toString("utf8"); }
  const title = titleOf(html, decodeEntities);
  return { content_type, title, title_note: title ? "" : note || (bytes.length ? "no title in what was read" : "empty body") };
}

/** One GET. The time limit is for the answer to begin; the reading of a page for its title has a limit of its own. */
export async function request(url: string, o: Limits): Promise<Answer> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: ctl.signal, headers: { "User-Agent": o.userAgent, Accept: "*/*" } });
    clearTimeout(timer);
    const page = await readTitle(res, o);
    return { status: res.status, finalUrl: res.url, redirected: res.redirected, error: "", ...page };
  } catch (e) {
    const err = e as { name?: string; cause?: { code?: string }; message?: string };
    return { status: null, finalUrl: url, redirected: false, error: err.name === "AbortError" ? "timeout" : (err.cause?.code ?? err.message ?? String(e)).slice(0, 80), content_type: "", title: "", title_note: "" };
  } finally {
    clearTimeout(timer);
    // Whatever is still open of the answer is closed: nothing more of it is wanted.
    ctl.abort();
  }
}
