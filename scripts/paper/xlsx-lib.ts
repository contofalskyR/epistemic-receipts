/**
 * xlsx-lib.ts — a zip container and a small Excel workbook, written without a library, and read back with the
 * one the repository already has (the package "xlsx", which scripts/ingest-sipri-milex.ts uses).
 *
 * The workbook writer exists because the review packet needs three things that the package cannot write: cells
 * with a drop-down list (data validation), a frozen header, and cell styles (scripts/paper/review-packet.ts;
 * the owner's review format, docs/paper/decisions.md §1f). It writes only what those sheets need: text and number
 * cells, links, widths, a filter. The same input gives the same bytes: the zip entries carry a fixed date.
 * The zip writer also packs the folder for Overleaf. No network, no database. Tested in
 * tests/unit/paper-review.test.ts, where the package reads what this file writes and this file's own zip reader
 * unpacks it.
 */
import * as zlib from "zlib";
import * as XLSX from "xlsx";

// ── The zip container ─────────────────────────────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { name: string; data: Buffer };
/** The date every entry carries (25 December 2026, the day of the release), so that a file does not change from run to run. */
const ZIP_DATE = ((2026 - 1980) << 9) | (12 << 5) | 25;

/** A zip file of the entries, in the order given, each deflated. Names are UTF-8; no entry may reach 4 GB. */
export function zip(entries: readonly ZipEntry[]): Buffer {
  const names = new Set<string>();
  const locals: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    if (names.has(e.name)) throw new Error(`zip: the name ${e.name} is given twice`);
    if (e.name.startsWith("/") || e.name.split("/").includes("..")) throw new Error(`zip: ${e.name} is not a path inside the archive`);
    names.add(e.name);
    const name = Buffer.from(e.name, "utf8"), packed = zlib.deflateRawSync(e.data, { level: 9 }), crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(ZIP_DATE, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(e.data.length, 22); local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(0x0800, 8); head.writeUInt16LE(8, 10);
    head.writeUInt16LE(0, 12); head.writeUInt16LE(ZIP_DATE, 14); head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(packed.length, 20); head.writeUInt32LE(e.data.length, 24); head.writeUInt16LE(name.length, 28); head.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    central.push(head, name);
    offset += 30 + name.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

/** The entries of a zip file, by name. Reads the directory at the end of the file; stored and deflated entries only. */
export function unzip(file: Buffer): Map<string, Buffer> {
  let end = file.length - 22;
  while (end >= 0 && file.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file: it has no end record");
  const count = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    if (file.readUInt32LE(at) !== 0x02014b50) throw new Error("zip: the directory is damaged");
    const method = file.readUInt16LE(at + 10), packed = file.readUInt32LE(at + 20), nameLength = file.readUInt16LE(at + 28);
    const local = file.readUInt32LE(at + 42), name = file.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    if (packed === 0xffffffff || local === 0xffffffff) throw new Error(`zip: ${name} needs the 64-bit format, which this reader does not know`);
    if (method !== 0 && method !== 8) throw new Error(`zip: ${name} is packed by a method this reader does not know (${method})`);
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + packed);
    out.set(name, method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data));
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  return out;
}

// ── The workbook writer ───────────────────────────────────────────────────────────────────────────────────────

/** How a cell looks: plain, a header (bold on grey), wrapped text, a link, a bold line, or a cell to fill in (tinted). */
export type Look = "plain" | "header" | "wrap" | "link" | "bold" | "entry";
export type Cell = string | number | null | { text: string | number; look?: Look; link?: string };
export type ChoiceList = { column: number; fromRow: number; toRow: number; values: readonly string[]; title: string; message: string };
export type Sheet = {
  name: string;
  rows: readonly (readonly Cell[])[];
  /** Column widths in characters, from the first column on. */
  widths?: readonly number[];
  /** Rows and columns that stay in place when the sheet is scrolled. */
  freeze?: { rows: number; columns: number };
  /** Columns (from 0) whose cells take one of a list of values, chosen from a drop-down. Rows are counted from 1. */
  choices?: readonly ChoiceList[];
  /** A filter on the first row. */
  filter?: boolean;
};

const LOOKS: Look[] = ["plain", "header", "wrap", "link", "bold", "entry"];
const FONT = '<sz val="11"/><name val="Calibri"/>';
const TOP = '<alignment vertical="top"/>', TOP_WRAP = '<alignment vertical="top" wrapText="1"/>';
const xf = (font: number, fill: number, alignment: string) =>
  `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0"${font ? ' applyFont="1"' : ""}${fill ? ' applyFill="1"' : ""} applyAlignment="1">${alignment}</xf>`;
const solid = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
/** One cell format for each look, in the order of LOOKS. The first two fills are the ones Excel expects in every file. */
const STYLES = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
  `<fonts count="3"><font>${FONT}</font><font><b/>${FONT}</font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts>`,
  `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${solid("FFD9D9D9")}${solid("FFFFF2CC")}</fills>`,
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  `<cellXfs count="6">${xf(0, 0, TOP)}${xf(1, 2, TOP_WRAP)}${xf(0, 0, TOP_WRAP)}${xf(2, 0, TOP)}${xf(1, 0, TOP_WRAP)}${xf(0, 3, TOP_WRAP)}</cellXfs>`,
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
].join("");

/** Text as XML content. Characters that XML 1.0 does not allow are left out; a carriage return is written the way Excel writes one. */
export function xmlText(s: string): string {
  return s.replace(/_x([0-9A-Fa-f]{4})_/g, "_x005F_x$1_")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\u{FFFE}\u{FFFF}]/gu, "")
    .replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string)
    .replace(/\r/g, "_x000D_");
}

/** An address as a link target that Excel accepts: nothing outside the characters of a URI, a lone % written out. */
export function linkTarget(url: string): string {
  return url.trim().replace(/%(?![0-9A-Fa-f]{2})/g, "%25")
    .replace(/[^\x21-\x7E]|["<>\\^`{|}]/gu, (ch) => [...Buffer.from(ch, "utf8")].map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`).join(""));
}

/** "A", "B", … "Z", "AA", … for a column counted from 0. */
export function columnName(index: number): string {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const SHEET_NAME = /^[^\\/?*:[\]]{1,31}$/;

function sheetXml(sheet: Sheet): { xml: string; links: string[] } {
  const links: string[] = [], linkRefs: string[] = [];
  const rows = sheet.rows.map((row, r) => {
    const cells = row.map((cell, c) => {
      if (cell === null || cell === "") return "";
      const ref = `${columnName(c)}${r + 1}`;
      const value = typeof cell === "object" ? cell.text : cell, look = typeof cell === "object" ? cell.look ?? (cell.link ? "link" : "plain") : "plain";
      const style = LOOKS.indexOf(look) > 0 ? ` s="${LOOKS.indexOf(look)}"` : "";
      if (typeof cell === "object" && cell.link) { links.push(linkTarget(cell.link)); linkRefs.push(ref); }
      if (typeof value === "number") {
        if (!Number.isFinite(value)) throw new Error(`${sheet.name}!${ref}: not a finite number`);
        return `<c r="${ref}"${style}><v>${value}</v></c>`;
      }
      return value === "" ? `<c r="${ref}"${style}/>` : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
    }).join("");
    return cells ? `<row r="${r + 1}">${cells}</row>` : "";
  }).join("");
  const columns = Math.max(1, ...sheet.rows.map((r) => r.length)), last = `${columnName(columns - 1)}${Math.max(1, sheet.rows.length)}`;
  const f = sheet.freeze;
  const pane = f && (f.rows || f.columns)
    ? `<pane${f.columns ? ` xSplit="${f.columns}"` : ""}${f.rows ? ` ySplit="${f.rows}"` : ""} topLeftCell="${columnName(f.columns)}${f.rows + 1}" activePane="${f.rows && f.columns ? "bottomRight" : f.rows ? "bottomLeft" : "topRight"}" state="frozen"/>` : "";
  const cols = sheet.widths?.length ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
  const choices = (sheet.choices ?? []).map((c) => {
    const list = c.values.join(",");
    if (c.values.some((v) => /[",]/.test(v)) || list.length > 255) throw new Error(`${sheet.name}: a list of choices must stay within 255 characters and hold no comma or quotation mark`);
    const range = `${columnName(c.column)}${c.fromRow}:${columnName(c.column)}${c.toRow}`;
    return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="${xmlText(c.title)}" error="${xmlText(c.message)}" sqref="${range}"><formula1>"${xmlText(list)}"</formula1></dataValidation>`;
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows}</sheetData>`,
    sheet.filter ? `<autoFilter ref="A1:${last}"/>` : "",
    choices.length ? `<dataValidations count="${choices.length}">${choices.join("")}</dataValidations>` : "",
    linkRefs.length ? `<hyperlinks>${linkRefs.map((ref, i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join("")}</hyperlinks>` : "",
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>',
  ].join("");
  return { xml, links };
}

/** The workbook as the bytes of an .xlsx file. */
export function writeWorkbook(sheets: readonly Sheet[]): Buffer {
  if (!sheets.length) throw new Error("a workbook needs a sheet");
  const names = sheets.map((s) => s.name);
  for (const n of names) if (!SHEET_NAME.test(n)) throw new Error(`"${n}" cannot be the name of a sheet (1 to 31 characters, none of \\ / ? * : [ ])`);
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new Error("two sheets have the same name");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006";
  const SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const made = sheets.map(sheetXml);
  const part = (name: string, xml: string): ZipEntry => ({ name, data: Buffer.from(head + xml, "utf8") });
  const entries: ZipEntry[] = [
    part("[Content_Types].xml", [
      `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`,
      `<Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>`,
      ...sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`),
      "</Types>",
    ].join("")),
    part("_rels/.rels", `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    part("xl/workbook.xml", [
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000"/></bookViews><sheets>`,
      ...sheets.map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`),
      "</sheets></workbook>",
    ].join("")),
    part("xl/_rels/workbook.xml.rels", [
      `<Relationships xmlns="${PKG}/relationships">`,
      ...sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`),
      `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ].join("")),
    { name: "xl/styles.xml", data: Buffer.from(STYLES, "utf8") },
  ];
  made.forEach((m, i) => {
    entries.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(m.xml, "utf8") });
    if (m.links.length) entries.push(part(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
      `<Relationships xmlns="${PKG}/relationships">${m.links.map((t, k) => `<Relationship Id="rId${k + 1}" Type="${REL}/hyperlink" Target="${xmlText(t)}" TargetMode="External"/>`).join("")}</Relationships>`));
  });
  return zip(entries);
}

// ── Reading a workbook back ───────────────────────────────────────────────────────────────────────────────────

/**
 * The sheets of a workbook as rows of text, as the cells show them (a number as its digits, an empty cell as "").
 * Read with the package "xlsx", so that a file saved by Excel, Numbers or LibreOffice is read as well as one this
 * file wrote. A formula is not evaluated: the value stored with it is taken.
 */
export function readWorkbook(file: Buffer): { name: string; rows: string[][] }[] {
  const book = XLSX.read(file, { type: "buffer", cellFormula: false, cellHTML: false, cellStyles: false });
  return book.SheetNames.map((name) => ({
    name,
    rows: (XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: false, defval: "", blankrows: false }) as unknown[][])
      .map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c)))),
  }));
}

/** The first sheet whose first row names every required column, as records by column name; null if there is none. */
export function recordsOf(file: Buffer, required: readonly string[]): { sheet: string; records: Record<string, string>[] } | null {
  for (const s of readWorkbook(file)) {
    const header = (s.rows[0] ?? []).map((h) => h.trim());
    if (!required.every((r) => header.includes(r))) continue;
    const records = s.rows.slice(1).filter((r) => r.some((c) => c.trim() !== ""))
      .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""] as [string, string]).filter(([h]) => h !== "")));
    return { sheet: s.name, records };
  }
  return null;
}
