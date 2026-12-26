/**
 * zenodo-version.ts — prepare (and, only on --execute, create) version 2.0.0 of
 * Zenodo concept record 10.5281/zenodo.23049991 from a finished export.
 *
 *   npx tsx scripts/paper/zenodo-version.ts --export ~/er-export/2026-10-28
 *       Dry run, NO network: prints the metadata diff (current record, saved in
 *       docs/paper/zenodo/record-23049992-2026-10-24.json, vs
 *       docs/paper/zenodo/proposed-metadata.json + description.html filled from the
 *       export's MANIFEST.json) and the exact file list with sizes. The list ends with the
 *       supplement to the paper, docs/paper/Supplement.pdf: a document of the record that is not
 *       a file of the export (scripts/paper/build-manuscript.sh renders it from supplement.md).
 *       It also prints what changes in the two documents of the export, DATA_DICTIONARY.md and
 *       README_DATA.md, when they are rendered again from their templates as committed (line by line).
 *
 *   ZENODO_TOKEN=… npx tsx scripts/paper/zenodo-version.ts --export <dir> --execute
 *       Creates the new-version DRAFT (POST actions/newversion on 23049992), renders the two
 *       documents of the export again from their templates (the counts are the export's own,
 *       MANIFEST.json → profile; the data files are not touched), writes the
 *       version number and the DOI Zenodo reserves for the draft into the citation line
 *       of the export's README_DATA.md (and the documents' size and checksum, plus a "zenodo"
 *       block, into MANIFEST.json), deletes the files the draft inherits from v1.0.0 (the
 *       database dump), uploads every export file and the supplement through the bucket API,
 *       and writes the metadata. It stops before any request if the supplement is not rendered
 *       or a template of the documents has uncommitted changes. It does NOT publish: review the draft on zenodo.org, then rerun with
 *       --publish (POST actions/publish; permanent). Only after the owner's yes.
 *       Add --draft <id> to continue in a draft that already exists (no second
 *       newversion call): its files are replaced and the citation refilled.
 *
 * The citation line ships as "(version <VERSION>). Zenodo. https://doi.org/<VERSION DOI>"
 * until then. The DOI is taken from the draft Zenodo returns and must equal
 * 10.5281/zenodo.<draft id>; if the draft reports no DOI, or another one, the script
 * stops before changing or uploading any file.
 *
 * Endpoints per https://developers.zenodo.org/ (checked 2026-10-24): newversion,
 * GET deposition, GET/DELETE files, PUT {links.bucket}/{name}, PUT deposition,
 * POST actions/publish. Limits: 50 GB per record, 100 files.
 * The token is read from the environment (ZENODO_TOKEN, e.g. from .env.local) and
 * never printed.
 */
import { execFileSync } from "child_process";
import { config as loadEnv } from "dotenv";
import * as fs from "fs";
import * as path from "path";
import { renderedState } from "./render-lib";
import { README, TEMPLATES, citationLine, documentOf, fillCitation, recordDescription, renderedDocuments, reservedDoi, type RecordCounts } from "./zenodo-citation";

loadEnv({ path: ".env.local", quiet: true });

const argv = process.argv.slice(2);
const opt = (k: string) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : undefined);
const EXPORT = opt("export");
const EXECUTE = argv.includes("--execute");
const PUBLISH = argv.includes("--publish");
const DRAFT_ID = opt("draft");
const RECORD_ID = "23049992"; // latest published version (v1.0.0) of concept 23049991
const API = "https://zenodo.org/api";
const CURRENT = "docs/paper/zenodo/record-23049992-2026-10-24.json";
const PROPOSED = "docs/paper/zenodo/proposed-metadata.json";
// The supplement to the Data Descriptor (owner's decision of 2026-12-24: a document of the Zenodo record, cited from
// Methods). Rendered from docs/paper/supplement.md by scripts/paper/build-manuscript.sh, after the export.
const SUPPLEMENT = "docs/paper/Supplement.pdf";

type Manifest = { files: { path: string; bytes: number; sha256: string; rows: number; table: string; format: string }[]; sample: number | null };

function proposedMetadata(manifest: Manifest | null, counts: RecordCounts) {
  const p = JSON.parse(fs.readFileSync(PROPOSED, "utf8"));
  const description = recordDescription(fs.readFileSync(p.description_template, "utf8"), counts);
  delete p.description_template;
  return { ...p, description, ...(manifest?.sample ? { title: `[SAMPLE — do not publish] ${p.title}` } : {}) };
}

/** The counts the description of the record states, from the Parquet files of the export. */
async function claimCounts(dir: string): Promise<RecordCounts> {
  const { DuckDBInstance } = await import("@duckdb/node-api");
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  const file = (name: string) => path.join(dir, name).replace(/'/g, "''");
  const r = (await c.runAndReadAll(
    `SELECT count(*), count(*) FILTER (WHERE trajectoryT1), count(*) FILTER (WHERE trajectoryT2), count(*) FILTER (WHERE epistemicAxis IS NULL) FROM read_parquet('${file("claims.parquet")}')`,
  )).getRows()[0];
  // claims linked to at least one source: a claim of the edges file that is a claim of the claims file
  const linked = (await c.runAndReadAll(
    `SELECT count(*) FROM read_parquet('${file("claims.parquet")}') WHERE id IN (SELECT claimId FROM read_parquet('${file("edges.parquet")}'))`,
  )).getRows()[0];
  return { total: Number(r[0]), t1: Number(r[1]), t2: Number(r[2]), unlabelled: Number(r[3]), linked: Number(linked[0]) };
}

/** The commit the templates of the two documents are read at, and the templates that differ from it in the working tree. */
function templatesAt(): { commit: string; uncommitted: string[] } {
  const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" });
  const uncommitted = git("status", "--porcelain", "--", ...TEMPLATES.map(([template]) => template)).split("\n").filter((l) => l.trim() !== "").map((l) => l.slice(3));
  return { commit: git("rev-parse", "HEAD").trim(), uncommitted };
}

function diff(current: Record<string, unknown>, proposed: Record<string, unknown>) {
  const keys = [...new Set([...Object.keys(current), ...Object.keys(proposed)])].filter((k) => !["doi", "prereserve_doi", "relations", "publication_date", "resource_type", "access_right_category"].includes(k));
  const show = (v: unknown) => (v === undefined ? "(absent)" : typeof v === "string" ? v : JSON.stringify(v));
  for (const k of keys.sort()) {
    const a = show(current[k]), b = show(proposed[k]);
    if (a === b) continue;
    console.log(`\n### ${k}\n- current:  ${a.length > 600 ? a.slice(0, 600) + " …" : a}\n- proposed: ${b.length > 600 ? b.slice(0, 600) + " …" : b}`);
  }
}

async function zenodo(method: string, url: string, body?: unknown, raw?: fs.ReadStream, size?: number) {
  const token = process.env.ZENODO_TOKEN;
  if (!token) throw new Error("ZENODO_TOKEN missing");
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (raw) { headers["Content-Type"] = "application/octet-stream"; headers["Content-Length"] = String(size); }
  const res = await fetch(url, {
    method, headers,
    body: body !== undefined ? JSON.stringify(body) : (raw as unknown as BodyInit | undefined),
    ...(raw ? { duplex: "half" } : {}),
  } as RequestInit);
  if (!res.ok) throw new Error(`${method} ${url.replace(API, "")} → ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? null : res.json();
}

async function main() {
  if (!EXPORT && !PUBLISH) throw new Error("--export <dir> is required");
  if (DRAFT_ID !== undefined && !/^\d+$/.test(DRAFT_ID)) throw new Error(`--draft takes the numeric id of a draft, not "${DRAFT_ID}"`);
  const current = JSON.parse(fs.readFileSync(CURRENT, "utf8"));

  if (PUBLISH) {
    if (!DRAFT_ID) throw new Error("--publish needs --draft <id> (printed by --execute)");
    const r = await zenodo("POST", `${API}/deposit/depositions/${DRAFT_ID}/actions/publish`);
    console.log(`published: ${r.doi} ${r.links?.html ?? ""}`);
    return;
  }

  const dir = path.resolve(EXPORT!.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(dir, "MANIFEST.json"), "utf8"));
  const proposed = proposedMetadata(manifest, await claimCounts(dir));
  const uploads = [...manifest.files.map((f) => f.path), "MANIFEST.json"].filter((p, i, a) => a.indexOf(p) === i);

  console.log(`# Zenodo new version — dry run${EXECUTE ? " (then EXECUTE)" : ""}`);
  console.log(`\nConcept DOI ${current.conceptdoi}; new version of record ${RECORD_ID} (${current.metadata.version}).`);
  if (manifest.sample) console.log(`\n**WARNING: ${dir} is a SAMPLE export (sample=${manifest.sample}). Do not upload it.**`);
  console.log(`\n## Metadata diff (current → proposed)`);
  diff(current.metadata, proposed);
  // The diff shortens a long value. What --execute writes to the draft is printed whole, so that the owner's yes is to the exact text.
  console.log(`\n## Proposed metadata in full\n\n\`\`\`json\n${JSON.stringify(proposed, null, 2)}\n\`\`\``);
  console.log(`\n## Files`);
  console.log(`\nRemoved from the new version (inherited from ${current.metadata.version}):`);
  for (const f of current.files ?? []) console.log(`- ${f.key}  ${(f.size / 1e9).toFixed(2)} GB  ${f.checksum}`);
  console.log(`\nUploaded:`);
  let total = 0;
  for (const p of uploads) {
    const bytes = fs.statSync(path.join(dir, p)).size;
    total += bytes;
    const m = manifest.files.find((f) => f.path === p);
    console.log(`- ${p.padEnd(34)} ${(bytes / 1e6).toFixed(1).padStart(10)} MB${m?.rows ? `  ${m.rows.toLocaleString("en-US")} rows` : ""}${m ? `  sha256:${m.sha256.slice(0, 16)}…` : ""}`);
  }
  const supplement = fs.existsSync(SUPPLEMENT) ? documentOf(SUPPLEMENT, "the supplement to the Data Descriptor: Supplementary Notes and Supplementary Tables") : null;
  // A record is permanent: the supplement that goes into it has to be the rendering of the text as it stands.
  const state = renderedState();
  const staleSupplement = state.stale.includes(SUPPLEMENT) ? state.lines.find((l) => l.startsWith(`${SUPPLEMENT}:`)) ?? `${SUPPLEMENT}: stale` : null;
  if (supplement) {
    total += supplement.bytes;
    console.log(`- ${supplement.name.padEnd(34)} ${(supplement.bytes / 1e6).toFixed(1).padStart(10)} MB  sha256:${supplement.sha256.slice(0, 16)}…  (from ${SUPPLEMENT}; a document of the record, not a file of the export)`);
  } else console.log(`- ${path.basename(SUPPLEMENT).padEnd(34)} MISSING: render it with scripts/paper/build-manuscript.sh before --execute`);
  if (supplement && staleSupplement) console.log(`  **WARNING: ${staleSupplement}**`);
  console.log(`\n${uploads.length + (supplement ? 1 : 0)} files, ${(total / 1e9).toFixed(2)} GB (Zenodo limit: 100 files, 50 GB).`);

  // The two documents are renderings of templates of this repository. They are rendered again before upload, so
  // that what a template says now is what the record says; the lines that change are printed here, before any yes.
  const rendered = renderedDocuments(dir);
  const templates = templatesAt();
  console.log(`\n## Documents rendered again before upload`);
  console.log(`\n${TEMPLATES.map(([, name]) => name).join(" and ")} are renderings of ${TEMPLATES.map(([template]) => template).join(" and ")}, filled with the counts the export recorded of its own files (MANIFEST.json → profile). Before upload they are rendered again from the templates at commit ${templates.commit.slice(0, 7)}; the data files are not touched.\n`);
  for (const r of rendered) {
    console.log(`- ${r.name}: ${r.changes ? `changes, ${r.bytesNow.toLocaleString("en-US")} → ${Buffer.byteLength(r.text).toLocaleString("en-US")} bytes before the citation is filled (${r.removed.length} lines go, ${r.added.length} come)` : "no change"}`);
    for (const l of r.removed) console.log(`      - ${l}`);
    for (const l of r.added) console.log(`      + ${l}`);
  }
  if (templates.uncommitted.length) console.log(`\n**WARNING: uncommitted changes in ${templates.uncommitted.join(", ")}. --execute stops until they are committed: the manifest names the commit the documents were rendered at.**`);

  console.log(`\n## Citation line in ${README}`);
  console.log(`\n- now:       ${citationLine(fs.readFileSync(path.join(dir, README), "utf8"))}`);
  console.log(`- on upload: (version ${proposed.version}). Zenodo. https://doi.org/10.5281/zenodo.<id Zenodo gives the draft>`);
  console.log(`\n${README} and MANIFEST.json are rewritten before upload (the citation line, the "zenodo" block of the manifest, and any document that the section above says changes), so their size and checksum above change.`);
  if (!EXECUTE) { console.log(`\nDry run only: nothing was sent to Zenodo and no file was changed.`); return; }
  if (manifest.sample) throw new Error("refusing to upload a sample export");
  if (templates.uncommitted.length) throw new Error(`uncommitted changes in ${templates.uncommitted.join(", ")}: commit them first. Nothing was sent to Zenodo.`);
  if (!supplement) throw new Error(`${SUPPLEMENT} is missing: render it with scripts/paper/build-manuscript.sh. Nothing was sent to Zenodo.`);
  if (staleSupplement) throw new Error(`${staleSupplement}. Nothing was sent to Zenodo.`);

  // Execute: draft only, never publish here.
  let draftUrl: string;
  if (DRAFT_ID) {
    draftUrl = `${API}/deposit/depositions/${DRAFT_ID}`;
  } else {
    const nv = await zenodo("POST", `${API}/deposit/depositions/${RECORD_ID}/actions/newversion`);
    draftUrl = nv.links.latest_draft;
  }
  const draft = await zenodo("GET", draftUrl);
  console.log(`\ndraft ${draft.id}: ${draft.links.html}`);
  if (draft.submitted) throw new Error(`deposition ${draft.id} is already published; it is not a draft`);
  if (draft.conceptrecid !== undefined && String(draft.conceptrecid) !== String(current.conceptrecid)) {
    throw new Error(`deposition ${draft.id} belongs to concept ${draft.conceptrecid}, not ${current.conceptrecid}; nothing was changed`);
  }
  let doi: string;
  try {
    doi = reservedDoi(draft, [current.doi, current.conceptdoi]);
  } catch (e) {
    throw new Error(`${(e as Error).message}. No file was changed or uploaded; the draft is at ${draft.links.html} (continue with --execute --draft ${draft.id} once resolved, or discard it there).`);
  }
  fillCitation(dir, proposed.version, doi, current.conceptdoi, draft.links.html, [supplement], rendered, templates.commit);
  for (const r of rendered) console.log(`  ${r.name}: rendered again from ${r.template}${r.changes ? "" : " (no change)"}`);
  console.log(`  ${README}: (version ${proposed.version}). Zenodo. https://doi.org/${doi}`);
  for (const f of (await zenodo("GET", `${draftUrl}/files`)) as { id: string; filename: string }[]) {
    await zenodo("DELETE", `${draftUrl}/files/${f.id}`);
    console.log(`  removed inherited ${f.filename}`);
  }
  for (const p of uploads) {
    const file = path.join(dir, p);
    await zenodo("PUT", `${draft.links.bucket}/${encodeURIComponent(p)}`, undefined, fs.createReadStream(file), fs.statSync(file).size);
    console.log(`  uploaded ${p}`);
  }
  await zenodo("PUT", `${draft.links.bucket}/${encodeURIComponent(supplement.name)}`, undefined, fs.createReadStream(SUPPLEMENT), supplement.bytes);
  console.log(`  uploaded ${supplement.name}`);
  await zenodo("PUT", draftUrl, { metadata: proposed });
  console.log(`\nDraft ready, NOT published: ${draft.links.html}\nPublish after review: npx tsx scripts/paper/zenodo-version.ts --publish --draft ${draft.id}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
