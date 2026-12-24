/**
 * fetch-lib.ts — what the two source checks of the paper share (enrichment-check.ts, list-check.ts): a polite
 * GET that keeps every hop of a redirect on record, the text of an HTML page, and the test that a quoted span
 * stands in a text.
 *
 * Requests: one at a time per host, at least HOST_GAP_MS apart, with a client name that says what the client is
 * and names no project (the same name the link check of Technical Validation sent). No request goes to Zenodo
 * (owner's rule: no Zenodo call without his yes). Pages are saved under a cache folder outside the repository.
 */
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

export const UA = "link-check/1.0 (research link-rot audit; one request per host at a time)";
export const TIMEOUT_MS = 25_000;
export const HOST_GAP_MS = 1_500;
export const MAX_BYTES = 12_000_000;

export const home = (p: string) => path.resolve(p.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
export const key = (url: string) => crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);
export const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, ""); } catch { return ""; } };

/** Text for matching a quoted span: case, accents, punctuation and spaces removed. */
export function squash(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}
/** A span may be given in parts joined by " […] "; every part must stand in the text, in that order. */
export function spanInText(quote: string, text: string): boolean {
  const hay = squash(text);
  let at = 0, parts = 0;
  for (const part of quote.split(/\s*\[…\]\s*/).map(squash).filter(Boolean)) {
    const i = hay.indexOf(part, at);
    if (i < 0) return false;
    at = i + part.length;
    parts++;
  }
  return parts > 0;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", reg: "®", copy: "©", trade: "™", deg: "°", micro: "µ", beta: "β", alpha: "α", ge: "≥", le: "≤", times: "×", minus: "−" };
export function decodeEntities(s: string): string {
  return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
/** The text of an HTML or XML document: scripts, styles and tags out, entities decoded, spaces collapsed. */
export function textOf(html: string): string {
  return decodeEntities(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
/** The title and the bibliographic meta tags of an HTML page. */
export function metaOf(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (title) out.title = textOf(title).slice(0, 300);
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const name = m[0].match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = m[0].match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? m[0].match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (!name || !content) continue;
    if (/^(citation_title|citation_journal_title|citation_publication_date|citation_online_date|citation_date|citation_doi|dc\.date|dc\.title|dcterms\.issued|dcterms\.modified|article:published_time|article:modified_time|description|og:title|og:description)$/.test(name) && !out[name]) out[name] = decodeEntities(content).replace(/\s+/g, " ").slice(0, 700);
  }
  return out;
}

export type Hop = { url: string; status: number | null; error?: string };
export type PageMeta = { url: string; chain: Hop[]; finalUrl: string; status: number | null; error: string; contentType: string; bytes: number; fetchedAt: string; meta: Record<string, string> };

const lastHit = new Map<string, number>();
const hostQueue = new Map<string, Promise<unknown>>();
/** One request at a time per host, HOST_GAP_MS apart. */
function polite<T>(url: string, fn: () => Promise<T>): Promise<T> {
  const host = hostOf(url);
  if (/(^|\.)zenodo\.org$/.test(host)) return Promise.reject(new Error("no request goes to Zenodo from the paper's scripts"));
  const run = async () => {
    const wait = (lastHit.get(host) ?? 0) + HOST_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try { return await fn(); } finally { lastHit.set(host, Date.now()); }
  };
  const next = (hostQueue.get(host) ?? Promise.resolve()).then(run, run);
  hostQueue.set(host, next.catch(() => undefined));
  return next;
}
async function get(url: string, accept: string): Promise<{ status: number | null; headers: Headers | null; body: Buffer; error: string }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en" } });
    const chunks: Buffer[] = [];
    let n = 0;
    if (res.body && res.status < 300) {
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) { chunks.push(Buffer.from(chunk)); n += chunk.length; if (n > MAX_BYTES) { ctl.abort(); break; } }
    } else await res.body?.cancel().catch(() => undefined);
    return { status: res.status, headers: res.headers, body: Buffer.concat(chunks), error: "" };
  } catch (e) {
    const err = e as { name?: string; cause?: { code?: string }; message?: string };
    return { status: null, headers: null, body: Buffer.alloc(0), error: err.name === "AbortError" ? "timeout" : (err.cause?.code ?? err.message ?? String(e)).slice(0, 80) };
  } finally { clearTimeout(timer); }
}
/** GET with the redirects followed by hand, so that every hop is on record. */
export async function follow(url: string, accept = "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.8,*/*;q=0.5") {
  const chain: Hop[] = [];
  let cur = url;
  for (let i = 0; i < 10; i++) {
    const r = await polite(cur, () => get(cur, accept));
    chain.push({ url: cur, status: r.status, ...(r.error ? { error: r.error } : {}) });
    const loc = r.status && r.status >= 300 && r.status < 400 ? r.headers?.get("location") : null;
    if (!loc) return { chain, finalUrl: cur, status: r.status, error: r.error, contentType: r.headers?.get("content-type") ?? "", body: r.body };
    cur = new URL(loc, cur).toString();
  }
  return { chain, finalUrl: cur, status: null, error: "too many redirects", contentType: "", body: Buffer.alloc(0) };
}

/** A cache folder with one sub-folder per kind of record; <key>.json is what was asked and answered, <key>.txt the text. */
export class Cache {
  constructor(readonly dir: string) {}
  save(kind: string, k: string, meta: object, body: Buffer | null, text: string | null) {
    const d = path.join(this.dir, kind);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, `${k}.json`), JSON.stringify(meta, null, 1));
    if (body) fs.writeFileSync(path.join(d, `${k}.body`), body);
    if (text !== null) fs.writeFileSync(path.join(d, `${k}.txt`), text);
  }
  has(kind: string, k: string) { return fs.existsSync(path.join(this.dir, kind, `${k}.json`)); }
  json<T = Record<string, unknown>>(kind: string, k: string): T | null { const f = path.join(this.dir, kind, `${k}.json`); return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as T) : null; }
  text(kind: string, k: string): string | null { const f = path.join(this.dir, kind, `${k}.txt`); return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null; }
  body(kind: string, k: string): Buffer | null { const f = path.join(this.dir, kind, `${k}.body`); return fs.existsSync(f) ? fs.readFileSync(f) : null; }
  list(kind: string, prefix: string): string[] { const d = path.join(this.dir, kind); return fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.startsWith(prefix) && x.endsWith(".json")).map((x) => x.slice(0, -5)) : []; }
}

/** The text of a PDF file (pdf-parse, already a dependency of the repository), spaces collapsed; null if it cannot be read. */
export async function pdfText(body: Buffer): Promise<string | null> {
  try {
    // @ts-expect-error the lib entry ships no type declarations
    const parse = ((await import("pdf-parse/lib/pdf-parse.js")) as unknown as { default: (b: Buffer) => Promise<{ text: string }> }).default;
    return (await parse(body)).text.replace(/\s+/g, " ").trim();
  } catch { return null; }
}

/** Fetch a page into the cache: the hops, the final status, the bibliographic meta tags and the text. A timeout or a 5xx answer is tried once more. */
export async function fetchPage(cache: Cache, url: string, kind = "pages", k = key(url)): Promise<PageMeta> {
  let r = await follow(url);
  if (r.status === null || r.status >= 500) { await new Promise((x) => setTimeout(x, 4000)); const again = await follow(url); if (again.status !== null && (r.status === null || again.status < r.status)) r = again; }
  const isPdf = r.body.subarray(0, 5).toString() === "%PDF-";
  const isText = !isPdf && (/html|xml|text|json/i.test(r.contentType) || (!r.contentType && r.body.length > 0));
  const html = isText ? r.body.toString("utf8") : "";
  const meta: PageMeta = { url, chain: r.chain, finalUrl: r.finalUrl, status: r.status, error: r.error, contentType: r.contentType, bytes: r.body.length, fetchedAt: new Date().toISOString(), meta: html ? metaOf(html) : {} };
  cache.save(kind, k, meta, r.body.length ? r.body : null, isText ? textOf(html) : isPdf ? await pdfText(r.body) : null);
  return meta;
}
