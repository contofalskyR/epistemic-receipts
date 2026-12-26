/**
 * render-prep.ts — the command line of scripts/paper/render-lib.ts.
 *
 *   npx tsx scripts/paper/render-prep.ts prepare <markdown> <out> [--comments]
 *       Write the text that pandoc is given (render-lib.ts says how it differs from the source). With --comments,
 *       for the copy the author reviews in Word: every marker carries a Word comment (scripts/paper/review-packet.sh).
 *   npx tsx scripts/paper/render-prep.ts references <bib file> <out.json>
 *       Write the reference list as CSL items (references-lib.ts, cslItems, says why pandoc is not given the .bib).
 *   npx tsx scripts/paper/render-prep.ts record <style file> <tool versions> <rendered file>...
 *       Write docs/paper/rendered.json: what each rendered file was made from.
 *   npx tsx scripts/paper/render-prep.ts clean <rendered file>...
 *       Stop if a rendered file holds a path of this machine or the name of its user (render-lib.ts, localTraces).
 *   npx tsx scripts/paper/render-prep.ts state
 *       Say whether each rendered file is still what its sources give; exit status 1 if one is stale.
 *
 * No network, no database. Called by scripts/paper/build-manuscript.sh.
 */
import * as fs from "fs";
import { cslItems, parseBib } from "./references-lib";
import * as os from "os";
import { RECORD, forRendering, localTraces, picture, renderRecord, renderedState } from "./render-lib";

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "prepare") {
    const comments = rest.includes("--comments");
    const [from, to] = rest.filter((a) => a !== "--comments");
    if (!from || !to) throw new Error("usage: render-prep.ts prepare <markdown> <out> [--comments]");
    // The comments carry the time of the release's snapshot, so that the same text gives the same file.
    const date = comments ? (JSON.parse(fs.readFileSync("docs/paper/release-figures.json", "utf8")) as { snapshot: string }).snapshot.replace(/\.\d+Z$/, "Z") : "";
    fs.writeFileSync(to, forRendering(fs.readFileSync(from, "utf8"), { picture, ...(comments ? { comments: { author: "Claude Code (review packet)", date } } : {}) }));
  } else if (cmd === "references") {
    const [from, to] = rest;
    if (!from || !to) throw new Error("usage: render-prep.ts references <bib file> <out.json>");
    fs.writeFileSync(to, JSON.stringify(cslItems(parseBib(fs.readFileSync(from, "utf8"))), null, 2) + "\n");
  } else if (cmd === "record") {
    const [style, tools, ...files] = rest;
    if (!style || !tools || !files.length) throw new Error("usage: render-prep.ts record <style file> <tool versions> <rendered file>...");
    fs.writeFileSync(RECORD, JSON.stringify(renderRecord(style, tools, files), null, 2) + "\n");
  } else if (cmd === "clean") {
    if (!rest.length) throw new Error("usage: render-prep.ts clean <rendered file>...");
    // The needles are read from the machine and are never printed: a finding names the file and the kind of trace.
    const needles = { "the home folder": os.homedir(), "the user's name": os.userInfo().username, "the temporary folder": os.tmpdir() };
    const found = rest.flatMap((file) => localTraces(fs.readFileSync(file), needles).map((what) => `${file} holds ${what}`));
    if (found.length) throw new Error(`${found.join("\n")}\nThe rendered files were written but must not be committed as they are.`);
  } else if (cmd === "state") {
    const s = renderedState();
    console.log(s.lines.join("\n"));
    if (s.stale.length) process.exit(1);
  } else throw new Error("usage: render-prep.ts prepare|references|clean|record|state …");
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
