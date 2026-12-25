/**
 * The one request of the link check (scripts/paper/liveness-fetch.ts), run against a server that this test
 * starts on the machine it runs on. No other host is asked. To drop this file, delete it.
 */
import * as http from "http";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { request } from "../../scripts/paper/liveness-fetch";
import { bucket } from "../../scripts/paper/liveness-lib";

const NAME = "link-check-test/0 (a test on this machine)";
const limits = { userAgent: NAME, timeoutMs: 2000, bodyMs: 2000, titleBytes: 4096 };
const seen: { method?: string; agent?: string; url?: string }[] = [];
let server: http.Server, base = "";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    seen.push({ method: req.method, agent: req.headers["user-agent"], url: req.url });
    const html = { "content-type": "text/html; charset=utf-8" };
    switch (req.url) {
      case "/page": res.writeHead(200, html); res.end("<html><head><title> A &amp; B\n   page </title></head><body>text</body></html>"); break;
      case "/moved": res.writeHead(302, { location: "/page" }); res.end(); break;
      case "/blocked": res.writeHead(200, html); res.end("<title>Checking your browser - reCAPTCHA</title>"); break;
      case "/pdf": res.writeHead(200, { "content-type": "application/pdf" }); res.end("%PDF-1.4 <title>not a page</title>"); break;
      case "/no-title": res.writeHead(200, html); res.end(`<html><body>${"x".repeat(500)}</body></html>`); break;
      case "/title-too-far": res.writeHead(200, html); res.end(`<html><body>${"x".repeat(20000)}</body><title>too far</title></html>`); break;
      case "/latin1": res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" }); res.end(Buffer.from("<title>Loi n\xb0 7 de l'\xe9t\xe9</title>", "latin1")); break;
      case "/forbidden": res.writeHead(403, html); res.end("<title>Access denied</title>"); break;
      case "/gone": res.writeHead(404); res.end(); break;
      case "/empty": res.writeHead(200, html); res.end(); break;
      case "/no-media-type": res.writeHead(200); res.end("<title>No media type</title>"); break;
      case "/never-answers": break;
      case "/body-never-ends": res.writeHead(200, html); res.write("<html><head>"); break;
      default: res.writeHead(500); res.end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.closeAllConnections(); server.close(); });

describe("request", () => {
  it("asks once with GET under the client's name and keeps the title of an HTML answer, entities decoded and spaces collapsed", async () => {
    const before = seen.length;
    const a = await request(`${base}/page`, limits);
    expect(a).toEqual({ status: 200, finalUrl: `${base}/page`, redirected: false, error: "", content_type: "text/html", title: "A & B page", title_note: "" });
    expect(seen.slice(before)).toEqual([{ method: "GET", agent: NAME, url: "/page" }]);
  });
  it("follows a redirect and reports the final address", async () => {
    const a = await request(`${base}/moved`, limits);
    expect([a.status, a.finalUrl, a.redirected, a.title]).toEqual([200, `${base}/page`, true, "A & B page"]);
  });
  it("does not read an answer that is not HTML", async () => {
    const a = await request(`${base}/pdf`, limits);
    expect([a.status, a.content_type, a.title, a.title_note]).toEqual([200, "application/pdf", "", "not html"]);
  });
  it("says why an HTML answer has no title", async () => {
    expect((await request(`${base}/no-title`, limits)).title_note).toBe("no title in what was read");
    expect((await request(`${base}/empty`, limits)).title_note).toBe("empty body");
    // The title stands beyond the part of the page that is read.
    const far = await request(`${base}/title-too-far`, limits);
    expect([far.status, far.title, far.title_note]).toEqual([200, "", "no title in what was read"]);
  });
  it("reads the title in the character set the answer states, and reads an answer that states no media type", async () => {
    expect((await request(`${base}/latin1`, limits)).title).toBe("Loi n° 7 de l'été");
    const bare = await request(`${base}/no-media-type`, limits);
    expect([bare.content_type, bare.title]).toEqual(["", "No media type"]);
  });
  it("keeps the status of a refusal and of a missing page", async () => {
    const no = await request(`${base}/forbidden`, limits);
    expect([no.status, no.title]).toEqual([403, "Access denied"]);
    expect((await request(`${base}/gone`, limits)).status).toBe(404);
  });
  it("reports no status where no answer begins in time, and keeps the status where only the page's body does not end", async () => {
    const none = await request(`${base}/never-answers`, { ...limits, timeoutMs: 150 });
    expect([none.status, none.error]).toEqual([null, "timeout"]);
    const half = await request(`${base}/body-never-ends`, { ...limits, bodyMs: 150 });
    expect([half.status, half.error, half.title, half.title_note]).toEqual([200, "", "", "body: timeout"]);
  });
  it("reports no status for an address where nothing listens", async () => {
    const dead = await request("http://127.0.0.1:9/", { ...limits, timeoutMs: 1000 });
    expect(dead.status).toBeNull();
    expect(dead.error).not.toBe("");
  });
  it("gives the sorting rule what it needs: a page for blocked clients served with status 200 is a refusal", async () => {
    const a = await request(`${base}/blocked`, limits);
    expect(bucket({ status: a.status, final_host: new URL(a.finalUrl).host, title: a.title })).toBe("bot-refused");
    const b = await request(`${base}/page`, limits);
    expect(bucket({ status: b.status, final_host: new URL(b.finalUrl).host, title: b.title })).toBe("resolve");
  });
});
