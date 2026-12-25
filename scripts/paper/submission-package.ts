/**
 * submission-package.ts — the files of docs/paper/submission/ that are copies: the rendered manuscript and the
 * figure files, each copied from the place where its script writes it, and the list of them in that folder's
 * README (name, source, size, checksum).
 *
 *   npx tsx scripts/paper/submission-package.ts            copy what changed and write the list
 *   npx tsx scripts/paper/submission-package.ts --check    exit 1 if a copy is not its source or the list is not current
 *
 * scripts/paper/build-manuscript.sh and scripts/paper/figures/make-all.sh run it as their last step, so that a
 * render or a redrawn figure cannot leave an older copy in the folder; a unit test fails if one is left anyway.
 * No network, no database. The other documents of the folder are written by hand and are not touched.
 */
import { FOLDER, copiesProblems, writeCopies } from "./submission-lib";

if (process.argv.includes("--check")) {
  const problems = copiesProblems();
  console.log(problems.length ? problems.join("\n") : `${FOLDER}: every copy is its source, and the list is current`);
  if (problems.length) process.exit(1);
} else {
  const written = writeCopies();
  console.log(written.length ? `${FOLDER}: wrote ${written.join(", ")}` : `${FOLDER}: nothing to write, every copy is its source`);
}
