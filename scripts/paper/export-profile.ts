/**
 * export-profile.ts — what the release files hold, counted from the Parquet files
 * themselves, and the filling of {{figures}} in the two documents that ship in the
 * archive (docs/paper/data-dictionary.md → DATA_DICTIONARY.md, docs/paper/README_DATA.md).
 *
 * Used by export.ts (writes MANIFEST.json → profile and renders the documents before
 * they are checksummed) and by validate-export.ts (recounts and compares). No database
 * access: every figure is a count over the exported files, so the documents describe
 * the release, never the census.
 *
 * Placeholders in the two documents:
 *   {{rows.<table>}}                      rows in the file
 *   {{nulls.<table>.<column>}}            null cells
 *   {{nonnull.<table>.<column>}}          non-null cells
 *   {{true.<table>.<column>}}             rows where a boolean column is true
 *   {{count.<table>.<column>.<value>}}    rows holding that value (categorical columns)
 *   {{values.<table>.<column>}}           the values present, most frequent first
 *   {{figure.<name>}}                     a named cross-column count (FIGURES below)
 *   {{metadataKeys}}                      the most common claims.metadata keys
 * A placeholder with no value stops the export: nothing ships half-filled.
 * A comment that opens with "<!-- template-note:" explains the template to readers of the
 * repository copy and is removed from the rendered document.
 */
import * as path from "path";
import type { DuckDBConnection } from "@duckdb/node-api";

export const TABLES = ["claims", "status_history", "sources", "edges", "claim_relations", "claim_relations_context", "pipelines"] as const;

/** Columns with a small closed vocabulary: the count of every value is recorded. */
const CATEGORICAL: Record<string, string[]> = {
  claims: ["epistemicAxis", "claimEmergedPrecision", "domain", "upstreamLicenceStatus", "verificationStatus", "claimType", "reviewedBy", "reviewConfidence", "legacy_currentStatus", "legacy_epistemicStatus", "listCheck", "listCheckOtherPage"],
  status_history: ["fromAxis", "toAxis", "datePrecision", "community", "rowKind", "trajectoryChange", "sourceCheck"],
  sources: ["methodologyType"],
  edges: ["type", "evidenceType"],
  claim_relations: ["relationType", "linkKind", "heuristic"],
  claim_relations_context: ["relationType", "linkKind", "heuristic"],
  pipelines: ["domain", "textForm", "upstreamLicenceStatus"],
};
const MAX_VALUES = 100; // a "categorical" column with more distinct values than this is a mistake in the list above
const METADATA_KEYS = 40;

const BOTH_RELATIONS = `(SELECT * FROM claim_relations UNION ALL SELECT * FROM claim_relations_context)`;

/**
 * The latest row of each claim's history, by date. Rows with a placeholder date are left out; on one date a row that
 * carries a fromAxis is later than a first row, then the higher seq. One row per claim: (claimId, toAxis,
 * unverifiedEnrichment). A row that the enrichment check did not support is a row of the file like any other here:
 * the label was stored with it, whether or not its source bears it out.
 */
export const LATEST_ROW_BY_DATE = `(SELECT claimId, toAxis, unverifiedEnrichment FROM (SELECT claimId, toAxis, unverifiedEnrichment, row_number() OVER (PARTITION BY claimId ORDER BY occurredAt DESC, (fromAxis IS NOT NULL) DESC, seq DESC NULLS LAST, createdAt DESC) AS rn FROM status_history WHERE NOT placeholderDate) WHERE rn = 1)`;
/** FROM … WHERE for the claims (alias c) whose label is not the toAxis of that row. release-figures.ts counts REC-18 with it. */
export const LABEL_DIFFERS = `claims c JOIN ${LATEST_ROW_BY_DATE} d ON d.claimId = c.id WHERE c.epistemicAxis IS NOT NULL AND c.epistemicAxis <> d.toAxis`;

/** Named counts that span columns or files. Each query returns one number. */
const FIGURES: Record<string, string> = {
  // A claim has no history row when it has no date, or was written after the last run of the script that writes first rows.
  "claims.withoutHistory": `SELECT count(*) FROM claims c ANTI JOIN status_history h ON h.claimId = c.id`,
  "claims.withoutHistory.undated": `SELECT count(*) FROM claims c ANTI JOIN status_history h ON h.claimId = c.id WHERE c.claimEmergedAt IS NULL`,
  "claims.withoutHistory.dated": `SELECT count(*) FROM claims c ANTI JOIN status_history h ON h.claimId = c.id WHERE c.claimEmergedAt IS NOT NULL`,
  // The database holds no BC timestamps: a claim about a BCE event carries that year as a CE year ("7 BCE" → 0007).
  // Counted where the text names a BC(E) year equal to the stored year.
  "claims.bceYearStoredAsCe": `SELECT count(*) FROM claims WHERE list_contains(regexp_extract_all(text, '(\\d{1,4})\\s*(?:BCE|BC)\\b', 1), CAST(year(claimEmergedAt) AS VARCHAR))`,
  // The label is a stored copy of the last history row and can disagree with it (README_DATA.md, Caveats).
  "claims.labelDiffersFromLatestRow": `SELECT count(*) FROM ${LABEL_DIFFERS}`,
  "claims.labelDiffersFromLatestRow.curated": `SELECT count(*) FROM ${LABEL_DIFFERS} AND c.curatedTrajectory`,
  // Claims of bulk importers whose history a per-claim script extended (claims.enrichedTrajectory) and that have a counted change.
  "claims.enriched.t1": `SELECT count(*) FROM claims WHERE enrichedTrajectory AND trajectoryT1`,
  "claims.enriched.t2": `SELECT count(*) FROM claims WHERE enrichedTrajectory AND trajectoryT2`,
  // The enrichment check: claims with a history row that the check did not support (status_history.unverifiedEnrichment),
  // and those among them that keep a counted change on another row.
  "claims.withUnverifiedEnrichmentRow": `SELECT count(DISTINCT claimId) FROM status_history WHERE unverifiedEnrichment`,
  "claims.withUnverifiedEnrichmentRow.t1": `SELECT count(*) FROM claims WHERE trajectoryT1 AND id IN (SELECT claimId FROM status_history WHERE unverifiedEnrichment)`,
  // Claims whose label is the status that an unsupported row records: the latest dated row is such a row and the label is its toAxis.
  "claims.labelFromUnverifiedRow": `SELECT count(*) FROM claims c JOIN ${LATEST_ROW_BY_DATE} d ON d.claimId = c.id WHERE d.unverifiedEnrichment AND c.epistemicAxis = d.toAxis`,
  // Counted changes that directly follow an unsupported row: their stored fromAxis is the status that row recorded.
  "history.countedAfterUnverifiedRow": `SELECT count(*) FROM (SELECT trajectoryChange, lag(unverifiedEnrichment) OVER (PARTITION BY claimId ORDER BY seq ASC NULLS LAST, occurredAt, createdAt) AS follows FROM status_history) WHERE trajectoryChange IS NOT NULL AND follows`,
  // Claims whose metadata records a correction made after ingest (metadata.corrections, a list of entries).
  "claims.withCorrectionRecord": `SELECT count(*) FROM claims WHERE metadata IS NOT NULL AND json_valid(metadata) AND json_type(metadata, '$.corrections') = 'ARRAY'`,
  // Claims whose text was replaced by the stored title of the work: they carry an entry of the correction batch
  // openalex-title-2026-12, which holds the length of the former text and no text (scripts/paper/corrections/README.md).
  "claims.textReplacedByTitle": `SELECT count(*) FROM claims WHERE metadata IS NOT NULL AND json_valid(metadata) AND json_type(metadata, '$.corrections') = 'ARRAY' AND list_contains(json_extract_string(metadata, '$.corrections[*].batch'), 'openalex-title-2026-12')`,
  // Claims whose text is a publisher's cookie notice where the abstract should be. None since that correction, which
  // replaced those texts with titles; the count stays, so that a text of this kind written again would show.
  "claims.cookieNoticeText": `SELECT count(*) FROM claims WHERE starts_with(text, 'Our website uses cookies')`,
  // History rows without a sequence number, and the claims that have one.
  "history.claimsWithUnnumberedRows": `SELECT count(DISTINCT claimId) FROM status_history WHERE seq IS NULL`,
  // humanReviewed = true where the reviewer is a script tag (…_auto), not a person.
  "claims.humanReviewed.scriptTag": `SELECT count(*) FROM claims WHERE humanReviewed AND suffix(reviewedBy, '_auto')`,
  "relations.rows": `SELECT count(*) FROM ${BOTH_RELATIONS}`,
  "relations.types": `SELECT count(DISTINCT relationType) FROM ${BOTH_RELATIONS}`,
  "relations.withHeuristic": `SELECT count(*) FROM ${BOTH_RELATIONS} WHERE heuristic IS NOT NULL`,
  "relations.followUpContext.nulls": `SELECT count(*) FROM ${BOTH_RELATIONS} WHERE followUpContext IS NULL`,
  "sources.methodologyType.otherValues": `SELECT count(DISTINCT methodologyType) FROM sources WHERE methodologyType NOT IN ('primary', 'derivative', 'opinion')`,
};

export type TableProfile = {
  rows: number;
  nulls: Record<string, number>;
  true: Record<string, number>;
  values: Record<string, Record<string, number>>;
};
export type Profile = {
  tables: Record<string, TableProfile>;
  figures: Record<string, number>;
  metadataKeys: { key: string; claims: number; pipelines: number }[];
};

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Count the export in `dir`. Creates one temp view per table on `c` (claims, status_history, …). */
export async function profileExport(c: DuckDBConnection, dir: string): Promise<Profile> {
  const rowsOf = async (sql: string) => (await c.runAndReadAll(sql)).getRows();
  const tables: Record<string, TableProfile> = {};
  for (const t of TABLES) {
    await c.run(`CREATE OR REPLACE TEMP VIEW ${ident(t)} AS SELECT * FROM read_parquet(${lit(path.join(dir, `${t}.parquet`))})`);
    const cols = (await rowsOf(`DESCRIBE ${ident(t)}`)).map((r) => ({ name: String(r[0]), type: String(r[1]) }));
    const bools = cols.filter((col) => col.type === "BOOLEAN");
    const agg = await rowsOf(
      `SELECT count(*), ${cols.map((col) => `count(*) - count(${ident(col.name)})`).join(", ")}` +
        `${bools.map((col) => `, count(*) FILTER (WHERE ${ident(col.name)})`).join("")} FROM ${ident(t)}`,
    );
    const n = agg[0].map(Number);
    const p: TableProfile = { rows: n[0], nulls: {}, true: {}, values: {} };
    cols.forEach((col, i) => { p.nulls[col.name] = n[1 + i]; });
    bools.forEach((col, i) => { p.true[col.name] = n[1 + cols.length + i]; });
    for (const col of CATEGORICAL[t] ?? []) {
      if (!cols.some((x) => x.name === col)) throw new Error(`profile: ${t}.${col} is listed as categorical but is not in the file`);
      const vals = await rowsOf(`SELECT ${ident(col)}, count(*) FROM ${ident(t)} WHERE ${ident(col)} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${MAX_VALUES + 1}`);
      if (vals.length > MAX_VALUES) throw new Error(`profile: ${t}.${col} has more than ${MAX_VALUES} distinct values; it is not categorical`);
      p.values[col] = Object.fromEntries(vals.map((r) => [String(r[0]), Number(r[1])]));
    }
    tables[t] = p;
  }
  const figures: Record<string, number> = {};
  for (const [name, sql] of Object.entries(FIGURES)) figures[name] = Number((await rowsOf(sql))[0][0]);
  const keys = await rowsOf(
    `SELECT k, count(*), count(DISTINCT ingestedBy) FROM (
       SELECT ingestedBy, unnest(json_keys(metadata)) AS k FROM claims WHERE metadata IS NOT NULL AND json_type(metadata) = 'OBJECT')
     GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${METADATA_KEYS}`,
  );
  return { tables, figures, metadataKeys: keys.map((r) => ({ key: String(r[0]), claims: Number(r[1]), pipelines: Number(r[2]) })) };
}

const fmt = (n: number) => n.toLocaleString("en-US");

function resolve(token: string, p: Profile): string | number | undefined {
  if (token === "metadataKeys") {
    return p.metadataKeys.length ? p.metadataKeys.map((k) => `\`${k.key}\` ${fmt(k.claims)} / ${fmt(k.pipelines)}`).join(" · ") : undefined;
  }
  const [kind, ...rest] = token.split(".");
  if (kind === "figure") return p.figures[rest.join(".")];
  const t = p.tables[rest[0]];
  if (!t) return undefined;
  if (kind === "rows") return rest.length === 1 ? t.rows : undefined;
  const col = rest[1];
  if (col === undefined) return undefined;
  switch (kind) {
    case "nulls": return rest.length === 2 ? t.nulls[col] : undefined;
    case "nonnull": return rest.length === 2 && t.nulls[col] !== undefined ? t.rows - t.nulls[col] : undefined;
    case "true": return rest.length === 2 ? t.true[col] : undefined;
    case "count": return rest.length >= 3 ? t.values[col]?.[rest.slice(2).join(".")] : undefined;
    case "values": {
      const v = rest.length === 2 ? t.values[col] : undefined;
      return v && Object.keys(v).length ? Object.keys(v).join(", ") : undefined;
    }
    default: return undefined;
  }
}

const PLACEHOLDER = /\{\{\s*([A-Za-z][^{}]*?)\s*\}\}/g;
const TEMPLATE_NOTE = /<!--\s*template-note:[\s\S]*?-->\n*/g;

/** The placeholders a document still carries (empty for a rendered document). */
export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];
}

/**
 * Fill every {{placeholder}} from the profile. Throws, naming them, if any has no value,
 * unless `absent` is given: a sample export can lack a value the full release has, and
 * writes that text in its place.
 */
export function renderTemplate(text: string, p: Profile, name: string, absent?: string): string {
  const missing = new Set<string>();
  const out = text.replace(TEMPLATE_NOTE, "").replace(PLACEHOLDER, (whole, token: string) => {
    const v = resolve(token, p);
    if (v === undefined) { missing.add(token); return absent ?? whole; }
    return typeof v === "number" ? fmt(v) : v;
  });
  if (missing.size && absent === undefined) throw new Error(`${name}: no value in the export for {{${[...missing].join("}}, {{")}}}`);
  return out;
}

/** Key-order-independent JSON, for comparing a recount with the profile in MANIFEST.json. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}
