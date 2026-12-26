/**
 * 2026-12-retracted-papers.undo.ts: removes what retracted-papers-2026-12 added: the RECORDED -> REVERSED row
 * of each claim that carries the batch (only if it is still the claim's last row, as the batch left it), which
 * puts the label back to RECORDED, and the record in metadata.corrections. Sources the batch created stay.
 * Dry run without --apply.
 */
import { main } from "./retraction-batches-run";

main("papers", "undo").catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 2; });
