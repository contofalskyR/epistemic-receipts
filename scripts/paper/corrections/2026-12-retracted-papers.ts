/**
 * 2026-12-retracted-papers.ts: correction batch "retracted-papers-2026-12" (owner decision 2026-12-25,
 * docs/paper/decisions.md §1i). An OpenAlex paper labelled RECORDED that the retraction check puts in group
 * A or B gets one RECORDED -> REVERSED row, with the check's date and source, through emitTransition.
 * Resumable. See retraction-batches-run.ts and README.md.
 *
 *   dry run (app_ro, read-only):  scripts/paper/corrections/dry-run-ts.sh 2026-12-retracted-papers
 *   the write (owner, role app):  npx tsx scripts/paper/corrections/2026-12-retracted-papers.ts --apply
 */
import { main } from "./retraction-batches-run";

main("papers", "do").catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 2; });
