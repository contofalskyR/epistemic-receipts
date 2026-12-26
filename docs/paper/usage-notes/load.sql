-- Run in the folder that holds the release files (DuckDB reads Parquet in place).

-- The trajectory layer: report both counts.
SELECT count(*)                             AS claims,
       count(*) FILTER (WHERE trajectoryT2) AS t2,
       count(*) FILTER (WHERE trajectoryT1) AS t1
FROM 'claims.parquet';

-- T1 claims by the origin of the change.
SELECT CASE WHEN curatedTrajectory  THEN 'LLM-drafted curated trajectory'
            WHEN enrichedTrajectory THEN 'LLM-drafted enrichment script'
            ELSE 'upstream record' END AS origin,
       count(*) AS t1
FROM 'claims.parquet'
WHERE trajectoryT1
GROUP BY 1
ORDER BY 2 DESC;

-- The history of one claim, in order, with the source each row names for itself.
SELECT strftime(h.occurredAt, '%Y-%m-%d') AS day, h.fromAxis, h.toAxis,
       h.rowKind, h.trajectoryChange, s.url
FROM 'status_history.parquet' h
LEFT JOIN 'sources.parquet' s ON s.id = h.sourceId
WHERE h.claimId = 'cmq5l0zit5oyfsal83wd26glu'
ORDER BY h.seq NULLS LAST, h.occurredAt, h.createdAt;

-- Rows written by an enrichment script whose source was checked, by result.
-- A flagged row stays in the file and is not counted as a change.
SELECT sourceCheck, count(*) AS checked,
       count(*) FILTER (WHERE unverifiedEnrichment) AS flagged
FROM 'status_history.parquet'
WHERE sourceCheck IS NOT NULL
GROUP BY 1
ORDER BY 2 DESC, 1;
