/**
 * figure2-lib.ts — the parts of the second draw of Figure 2 (figure2-candidates.ts) that need no network and no
 * file: the order in which candidates are tried, where a date stands in a text, what a reading must hold, and
 * the verdict on one address. tests/unit/paper-figure2.test.ts pins them.
 */
import * as crypto from "crypto";
import { dateForms, dateInText } from "../enrichment-lib";
import { spanInText } from "../fetch-lib";
import { bucket } from "../liveness-lib";

/** The seed of the second draw. The first draw (choose-examples.ts) used "er-figure-2". */
export const SEED = "er-figure-2-second-draw";
export const orderKey = (id: string, seed = SEED) => crypto.createHash("sha256").update(`${seed}:${id}`).digest("hex");

/**
 * The order in which candidates are tried, fixed by the files alone before any page is asked for. The seed
 * scripts are ranked by their number of curated trajectories, largest first (then by name); the candidates of a
 * script stand in the order of orderKey. The sequence takes the first candidate of every script in the order of
 * the scripts, then the second of every script, and so on: a small script is reached early, and no script can
 * fill the list before the others have been tried.
 */
export function tryOrder<T extends { id: string; ingestedBy: string }>(candidates: T[], scripts: { ingestedBy: string; curated: number }[], seed = SEED): (T & { script: number; inScript: number })[] {
  const rank = new Map([...scripts].sort((a, b) => b.curated - a.curated || a.ingestedBy.localeCompare(b.ingestedBy)).map((s, i) => [s.ingestedBy, i + 1]));
  const out: (T & { script: number; inScript: number })[] = [];
  for (const [by, script] of rank) {
    const mine = candidates.filter((c) => c.ingestedBy === by).sort((a, b) => orderKey(a.id, seed).localeCompare(orderKey(b.id, seed)));
    mine.forEach((c, i) => out.push({ ...c, script, inScript: i + 1 }));
  }
  const stray = candidates.filter((c) => !rank.has(c.ingestedBy));
  if (stray.length) throw new Error(`a candidate of a seed script that is not ranked: ${stray[0].ingestedBy}`);
  return out.sort((a, b) => a.inScript - b.inScript || a.script - b.script);
}

/**
 * An address this draw does not ask for, with the reason; null for every other address. The same three kinds
 * as in the first draw: an address at Zenodo, an archived copy of a page, and an address at Wikipedia or one of
 * its sister sites that is not an article page (/wiki/…).
 */
export function notRequested(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return "not requested: not an address"; }
  const host = u.host.replace(/^www\./, "");
  if (/(^|\.)zenodo\.org$/.test(host)) return "not requested: Zenodo";
  if (/(^|\.)(archive\.org|archive\.ph|archive\.today|archive\.is|webcitation\.org)$/.test(host)) return "not requested: an archived copy";
  if (/(^|\.)(wikipedia|wikimedia|wikidata|wikisource|wiktionary|wikiquote|wikibooks|wikinews|wikiversity|wikivoyage|mediawiki)\.org$/.test(host) && !u.pathname.startsWith("/wiki/")) return "not requested: not an article page";
  return null;
}

export type Answer = { url: string; finalUrl: string; status: number | null; error: string; contentType: string; title: string; isPdf: boolean; hasText: boolean };

/**
 * Does the row's source resolve for this client? The link check's own rule decides (liveness-lib.ts: a status
 * of success other than 202, and not a site's page for blocked clients, told by its host or its title), and two
 * conditions of the first draw are kept: an address that names a PDF file is answered with one, and the text
 * of the answer can be read. "resolves" or the reason why not.
 */
export function addressVerdict(a: Answer): string {
  const skipped = notRequested(a.url);
  if (skipped) return skipped;
  if (a.status === null) return `no answer (${a.error || "no status"})`;
  let finalHost = "";
  try { finalHost = new URL(a.finalUrl).host.replace(/^www\./, ""); } catch { /* keep empty */ }
  const sort = bucket({ status: a.status, final_host: finalHost, title: a.title });
  if (sort !== "resolve") return a.status < 400 && a.status !== 202 ? `${sort}: a page for blocked clients, served with status ${a.status}` : `${sort}: status ${a.status}`;
  let named = "";
  try { named = new URL(a.url).pathname; } catch { /* not an address: caught above */ }
  if (/\.pdf$/i.test(named) && !a.isPdf) return "names a PDF file, answered with another kind of document";
  if (!a.hasText) return "resolves, but no text could be read from the answer";
  return "resolves";
}

/** A row's date to the day, 2015-06-26, as the release stores it (UTC). */
export const isoDay = (at: string | Date) => (at instanceof Date ? at.toISOString() : String(at)).slice(0, 10);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Where a date stands in a text: up to `most` passages of `around` characters on each side of a place where the
 * text writes the date in one of the forms of dateForms (words apart by anything that is not a letter or a
 * digit, and "1st", "2nd" for a day). It is a finder for the reader: the test that counts is quoteProblems.
 */
export function dateContexts(day: string, text: string, around = 260, most = 8): string[] {
  const out: string[] = [];
  const seen: [number, number][] = [];
  for (const form of dateForms(day)) {
    const words = form.split(" ");
    const re = new RegExp(`(?<![A-Za-z0-9])${words.map(esc).join("[^A-Za-z0-9]{1,3}")}(?![A-Za-z0-9])`, "gi");
    for (const m of text.matchAll(re)) {
      const at = m.index ?? 0;
      if (seen.some(([a, b]) => at >= a && at <= b)) continue;
      seen.push([at - around, at + around]);
      out.push(text.slice(Math.max(0, at - around), at + m[0].length + around).replace(/\s+/g, " ").trim());
      if (out.length >= most) return out;
    }
  }
  return out;
}

/**
 * One reading of one row, by the reader of the page. Either a passage quoted word for word from the text that
 * was fetched from the row's address (parts may be joined by " […] "), or a verdict that the page does not give
 * the row's date for the row's event, with a note that says what the date on the page is the date of.
 */
export type Reading = { claimId: string; row: number; quote?: string; verdict?: "other_event" | "not_stated"; note?: string };

/** What is wrong with a quoted passage: it must stand in the fetched text, and it must itself give the row's date to the day. */
export function quoteProblems(quote: string, day: string, text: string | null): string[] {
  const problems: string[] = [];
  if (!quote.trim()) return ["no passage is quoted"];
  if (text === null) return ["the text of the page is not in the cache"];
  if (!spanInText(quote, text)) problems.push("the passage does not stand in the text that was fetched");
  if (!dateInText(day, quote)) problems.push(`the passage does not give the date ${day} to the day`);
  if (quote.length > 600) problems.push("the passage is longer than 600 characters");
  return problems;
}
