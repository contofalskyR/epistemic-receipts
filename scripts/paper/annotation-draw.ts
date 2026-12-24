/**
 * annotation-draw.ts — draws the annotation sample from the Parquet files of an export (DuckDB; no database access).
 * Kept apart from the command-line script so that the unit tests can call it on a small fixture.
 *
 * Frame: claims of the export that carry a status label. Two parts, sampled separately:
 *   curated  LLM-drafted, source-linked curated trajectories (curatedTrajectory), strata = seed script × label
 *   bulk     every other claim, strata = domain × label
 * Left out of the frame: claims with no label (nothing to check), claims a person has already reviewed
 * (reviewedBy is a name, not a script tag), and the claims shown as examples in the guidelines.
 * Claims marked enrichedTrajectory (claims of bulk importers whose later status rows a language model drafted) stay
 * in the bulk part and are not strata of their own (owner, 2026-12-23): the key marks them and gives their number
 * in each stratum, so that kappa.ts can report the bulk part with and without them.
 * Within a stratum the claims are ordered by md5(id | seed) and the first n are taken, so the same export, seed and
 * options give the same sample.
 *
 * Allocation (owner, 2026-12-23): within each part proportional to the square root of the stratum size, at least
 * `floor` items per stratum (or the whole stratum), and for each of the rare status values (RARE_AXES) at least
 * `rareMin` items in the sample as a whole, or every claim that carries the value if there are fewer.
 */
import * as path from "path";
import { DuckDBInstance } from "@duckdb/node-api";
import { allocateParts, RARE_AXES, type GroupMinimum, type KeyRow } from "./annotation-lib";

export type DrawOptions = {
  n: number;                      // items in all
  curated: number;                // of which curated trajectories
  seed: string;
  power: number;                  // allocation: 0 equal with a cap … 1 proportional (see allocate)
  floor: number;                  // at least this many per stratum (or the whole stratum if smaller)
  rareMin: number;                // at least this many items of each rare status value (or all there are); 0 = no such minimum
  rareScope: "sample" | "part";   // the minimum holds for the sample as a whole, or for each part on its own
  excludeIds: readonly string[];  // guideline examples
  includeHumanReviewed: boolean;
  maxSources: number;             // source URL columns in the annotator file
};
export type SampleRow = { item: number; claimId: string; claimDate: string; text: string; sources: string[]; sourcesTotal: number; pipeline: string };
/** `enriched`: the claims of the stratum marked enrichedTrajectory. */
export type PlanRow = { frame: string; stratum: string; group: string; axis: string; size: number; enriched: number; n: number };
export type Draw = {
  sample: SampleRow[]; key: KeyRow[]; plan: PlanRow[]; rare: GroupMinimum[];
  frame: { claims: number; labelled: number; inFrame: number; curated: number; bulk: number; enriched: number };
  excluded: { noLabel: number; reviewedByPerson: number; guidelineExamples: number };
};

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

export async function drawSample(dir: string, o: DrawOptions): Promise<Draw> {
  if (o.curated > o.n) throw new Error(`--curated ${o.curated} is more than --n ${o.n}`);
  const c = await (await DuckDBInstance.create(":memory:")).connect();
  for (const t of ["claims", "status_history", "sources", "edges"]) await c.run(`CREATE VIEW ${t} AS SELECT * FROM read_parquet(${lit(path.join(dir, `${t}.parquet`))})`);
  const all = async (sql: string) => (await c.runAndReadAll(sql)).getRows();
  const one = async (sql: string) => Number((await all(sql))[0][0]);

  if (!(await all(`DESCRIBE claims`)).some((r) => String(r[0]) === "enrichedTrajectory")) throw new Error(`${dir}: claims.parquet has no enrichedTrajectory column (an export from before 2026-12-24); export again`);
  await c.run(`CREATE TEMP TABLE example(id VARCHAR)`);
  for (let i = 0; i < o.excludeIds.length; i += 500) await c.run(`INSERT INTO example VALUES ${o.excludeIds.slice(i, i + 500).map((id) => `(${lit(id)})`).join(", ")}`);
  const PERSON = `(reviewedBy IS NOT NULL AND NOT suffix(reviewedBy, '_auto'))`;
  const pad = (expr: string, n: number) => `lpad(CAST(${expr} AS VARCHAR), ${n}, '0')`;
  await c.run(`
    CREATE TEMP TABLE frame AS
    SELECT id, text, epistemicAxis AS axis, domain, ingestedBy AS pipeline, enrichedTrajectory AS enriched,
           CASE WHEN curatedTrajectory THEN 'curated' ELSE 'bulk' END AS frame,
           CASE WHEN curatedTrajectory THEN ingestedBy ELSE domain END AS grp,
           CASE WHEN claimEmergedAt IS NULL OR claimEmergedPlaceholder THEN ''
                WHEN claimEmergedPrecision = 'YEAR' THEN ${pad("year(claimEmergedAt)", 4)}
                WHEN claimEmergedPrecision IN ('MONTH', 'QUARTER') THEN ${pad("year(claimEmergedAt)", 4)} || '-' || ${pad("month(claimEmergedAt)", 2)}
                ELSE ${pad("year(claimEmergedAt)", 4)} || '-' || ${pad("month(claimEmergedAt)", 2)} || '-' || ${pad("day(claimEmergedAt)", 2)} END AS claimDate,
           md5(id || '|' || ${lit(o.seed)}) AS rk
    FROM claims
    WHERE epistemicAxis IS NOT NULL ${o.includeHumanReviewed ? "" : `AND NOT ${PERSON}`} AND id NOT IN (SELECT id FROM example)`);
  await c.run(`ALTER TABLE frame ADD COLUMN stratum VARCHAR`);
  await c.run(`UPDATE frame SET stratum = frame || ': ' || grp || ' × ' || axis`);

  const claims = await one(`SELECT count(*) FROM claims`);
  const labelled = await one(`SELECT count(*) FROM claims WHERE epistemicAxis IS NOT NULL`);
  const excluded = {
    noLabel: claims - labelled,
    reviewedByPerson: o.includeHumanReviewed ? 0 : await one(`SELECT count(*) FROM claims WHERE epistemicAxis IS NOT NULL AND ${PERSON}`),
    guidelineExamples: await one(`SELECT count(*) FROM claims WHERE epistemicAxis IS NOT NULL ${o.includeHumanReviewed ? "" : `AND NOT ${PERSON}`} AND id IN (SELECT id FROM example)`),
  };

  const cells = (await all(`SELECT frame, stratum, grp, axis, count(*), count(*) FILTER (WHERE enriched) FROM frame GROUP BY ALL ORDER BY 1, 2`)).map(([frame, stratum, group, axis, size, enriched]) => ({ frame: String(frame), stratum: String(stratum), group: String(group), axis: String(axis), size: Number(size), enriched: Number(enriched) }));
  if (cells.some((x) => x.frame !== "bulk" && x.enriched > 0)) throw new Error("a curated trajectory is marked enrichedTrajectory");
  const want: Record<string, number> = { curated: o.curated, bulk: o.n - o.curated };
  const group = (x: { frame: string; axis: string }) => (o.rareMin > 0 && RARE_AXES.includes(x.axis) ? (o.rareScope === "part" ? `${x.frame}: ${x.axis}` : x.axis) : null);
  const got = allocateParts(cells.map((x) => ({ part: x.frame, key: x.stratum, size: x.size, group: group(x) })), want, o.power, o.floor, o.rareMin);
  const plan: PlanRow[] = ["bulk", "curated"].flatMap((frame) => cells.filter((x) => x.frame === frame).map((x) => ({ ...x, n: got.n.get(x.stratum) ?? 0 })));

  await c.run(`CREATE TEMP TABLE alloc(stratum VARCHAR, n INTEGER, size INTEGER, enrichedClaims INTEGER)`);
  const drawn = plan.filter((p) => p.n > 0);
  if (drawn.length) await c.run(`INSERT INTO alloc VALUES ${drawn.map((p) => `(${lit(p.stratum)}, ${p.n}, ${p.size}, ${p.enriched})`).join(", ")}`);
  await c.run(`
    CREATE TEMP TABLE picked AS
    SELECT row_number() OVER (ORDER BY md5(${lit(o.seed)} || '|order|' || id), id) AS item, *
    FROM (SELECT f.*, a.n AS stratumSample, a.size AS stratumSize, a.enrichedClaims AS stratumEnriched, row_number() OVER (PARTITION BY f.stratum ORDER BY f.rk, f.id) AS rn FROM frame f JOIN alloc a USING (stratum))
    WHERE rn <= stratumSample`);

  const urls = new Map<string, string[]>();
  for (const [claimId, url] of await all(`
    SELECT l.claimId, s.url, min(l.kind) AS kind
    FROM (SELECT claimId, sourceId, 0 AS kind FROM edges UNION ALL SELECT claimId, sourceId, 1 FROM status_history WHERE sourceId IS NOT NULL) l
    JOIN picked p ON p.id = l.claimId JOIN sources s ON s.id = l.sourceId
    WHERE regexp_matches(s.url, '^https?://', 'i') GROUP BY 1, 2 ORDER BY 1, 3, 2`)) {
    if (!urls.has(String(claimId))) urls.set(String(claimId), []);
    urls.get(String(claimId))!.push(String(url));
  }

  const sample: SampleRow[] = [], key: KeyRow[] = [];
  for (const r of await all(`SELECT item, id, claimDate, text, pipeline, frame, stratum, stratumSize, stratumSample, axis, domain, enriched, stratumEnriched FROM picked ORDER BY item`)) {
    const [item, id, claimDate, text, pipeline, frame, stratum, stratumSize, stratumSample, axis, domain, enriched, stratumEnriched] = r;
    const mine = urls.get(String(id)) ?? [];
    sample.push({ item: Number(item), claimId: String(id), claimDate: String(claimDate ?? ""), text: String(text ?? "").replace(/\s+/g, " ").trim(), sources: mine.slice(0, o.maxSources), sourcesTotal: mine.length, pipeline: String(pipeline) });
    key.push({ item: Number(item), claimId: String(id), frame: String(frame), stratum: String(stratum), stratumSize: Number(stratumSize), stratumSample: Number(stratumSample), modelLabel: String(axis), pipeline: String(pipeline), domain: String(domain), sourcesTotal: mine.length, enriched: enriched === true, stratumEnriched: Number(stratumEnriched) });
  }
  const inFrame = cells.reduce((s, x) => s + x.size, 0);
  return { sample, key, plan, rare: got.groups, frame: { claims, labelled, inFrame, curated: cells.filter((x) => x.frame === "curated").reduce((s, x) => s + x.size, 0), bulk: cells.filter((x) => x.frame === "bulk").reduce((s, x) => s + x.size, 0), enriched: cells.reduce((s, x) => s + x.enriched, 0) }, excluded };
}
