/**
 * 2026-12-retraction-dates.ts: correction batch "retraction-dates-2026-12" (owner decision 2026-12-25,
 * docs/paper/decisions.md §1i). Claims already labelled REVERSED because of a retraction get the
 * retraction date that Crossref and Retraction Watch support, wherever the date is stored; in group A the
 * REVERSED row's source becomes the notice; in group C a retraction record's text says the date is not known.
 * It adds and deletes no history row. See retraction-batches-run.ts and README.md.
 *
 *   dry run (app_ro, read-only):  scripts/paper/corrections/dry-run-ts.sh 2026-12-retraction-dates
 *   the write (owner, role app):  npx tsx scripts/paper/corrections/2026-12-retraction-dates.ts --apply
 */
import { main } from "./retraction-batches-run";

main("dates", "do").catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 2; });
