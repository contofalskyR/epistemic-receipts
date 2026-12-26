/**
 * 2026-12-retraction-dates.undo.ts: puts back what retraction-dates-2026-12 changed, from the record each
 * claim carries in metadata.corrections: the text, claimEmergedAt, and the date, precision and source of the
 * REVERSED row. It then removes the record. Sources the batch created for notices stay (nothing points to
 * them afterwards). Dry run without --apply.
 */
import { main } from "./retraction-batches-run";

main("dates", "undo").catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 2; });
