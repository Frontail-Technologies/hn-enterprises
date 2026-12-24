import type { CellValue, Workbook, Worksheet } from "exceljs";
import { MARKER_KEYS, SIV_MATERIALS, type MarkerKey, type SivMaterial } from "../types";
import type { LayingRow, RaBillView } from "../ra-bill";
import { plainValue } from "./recalc";
import { layingSheetNames } from "./sheet-names";

/**
 * The client's row sheets filled with the bill: laying / commissioning, the route marker summary, the
 * final measurement summary, the SIV summary and the FIM. Each keeps the client's own layout (header,
 * styles, TOTAL row); its rows are the bill's, with rows added or taken out above TOTAL to fit, and
 * the TOTAL sums rewritten over them.
 */

type Value = string | number | null;

const norm = (value: string) => value.replace(/\s+/g, "").toUpperCase();
const sheetNamed = (workbook: Workbook, ...names: string[]) => {
  const wanted = names.map(norm);
  return workbook.worksheets.find((sheet) => wanted.includes(norm(sheet.name)));
};
const text = (sheet: Worksheet, row: number, col: number) => String(plainValue(sheet.getCell(row, col).value as CellValue) ?? "").replace(/\s+/g, " ").trim();
const colName = (col: number) => {
  let name = "";
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};
const colIndex = (name: string) => name.split("").reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0);
const dash = (value: number) => (value ? value : "-");

/** "2026-10-16" as the client writes it: 16.10.26 (short) or 16.10.2026; other text stays. */
const sheetDate = (date: string, long = false) => {
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${long ? match[1] : match[1].slice(2)}` : date;
};

const findRow = (sheet: Worksheet, from: number, to: number, col: number, pattern: RegExp) => {
  for (let row = from; row <= Math.min(to, sheet.rowCount); row++) if (pattern.test(text(sheet, row, col))) return row;
  return 0;
};

/** Merges that start at or below a row, taken off before rows move and put back after (ExcelJS doesn't move them). */
function moveMergesBelow(sheet: Worksheet, row: number, shift: number, work: () => void) {
  const merges = ((sheet.model as { merges?: string[] }).merges ?? []).filter((range) => Number(range.split(":")[0].replace(/^\D+/, "")) >= row);
  for (const range of merges) sheet.unMergeCells(range);
  work();
  for (const range of merges) sheet.mergeCells(range.replace(/(\d+)/g, (rowNo) => String(Number(rowNo) + shift)));
}

/** Moves the print area's bottom with the rows. */
function shiftPrintArea(sheet: Worksheet, from: number, shift: number) {
  const area = sheet.pageSetup.printArea?.match(/^(\$?[A-Z]+\$?)(\d+):(\$?[A-Z]+\$?)(\d+)$/);
  if (area && Number(area[4]) >= from) sheet.pageSetup.printArea = `${area[1]}${area[2]}:${area[3]}${Number(area[4]) + shift}`;
}

/**
 * Writes `rows` into the block from `start` to just above `total` (columns 1..values length), adding
 * rows (styled as the first) when there are more, and taking out spare ones when `trim` (keeping at
 * least `keep`). TOTAL then sums each of `sumCols` over the rows. Returns the TOTAL row.
 */
function fillBlock(sheet: Worksheet, start: number, total: number, rows: Value[][], options: { width: number; sumCols: number[]; trim?: boolean; keep?: number }) {
  const slots = total - start;
  // New and kept rows take the block's tallest row height (its first row may be a short one).
  const height = Math.max(0, ...Array.from({ length: slots }, (_, index) => sheet.getRow(start + index).height ?? 0)) || undefined;
  const wanted = options.trim ? Math.max(rows.length, options.keep ?? 1) : Math.max(rows.length, slots);
  const extra = wanted - slots;
  if (extra > 0) {
    moveMergesBelow(sheet, total, extra, () => sheet.spliceRows(total, 0, ...Array.from({ length: extra }, () => [])));
    const model = sheet.getRow(start);
    for (let row = total; row < total + extra; row++) {
      sheet.getRow(row).height = model.height;
      for (let col = 1; col <= options.width; col++) sheet.getCell(row, col).style = { ...model.getCell(col).style };
    }
    shiftPrintArea(sheet, total, extra);
  } else if (extra < 0) {
    moveMergesBelow(sheet, total, extra, () => sheet.spliceRows(start + wanted, -extra));
    shiftPrintArea(sheet, total, extra);
  }
  const end = start + wanted;
  for (let row = start; row < end; row++) {
    if (height) sheet.getRow(row).height = height;
    sheet.getRow(row).hidden = false;
    const values = rows[row - start] ?? Array(options.width).fill(null);
    for (let col = 1; col <= options.width; col++) sheet.getCell(row, col).value = values[col - 1] ?? null;
  }
  for (const col of options.sumCols) sheet.getCell(end, col).value = { formula: `SUM(${colName(col)}${start}:${colName(col)}${end - 1})` } as never;
  return end;
}

/** Links to another workbook ("='[2]MOP '!A4") read this workbook's own sheet of that name. */
export function fixExternalLinks(workbook: Workbook) {
  const names = new Set(workbook.worksheets.map((sheet) => sheet.name));
  const local = (formula: string) =>
    formula.replace(/'\[\d+\]([^']+)'!/g, (whole, name: string) => (names.has(name) ? `'${name}'!` : whole)).replace(/\[\d+\]([A-Za-z0-9_.]+)!/g, (whole, name: string) => (names.has(name) ? `'${name}'!` : whole));
  for (const sheet of workbook.worksheets)
    sheet.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (cell) => {
        const value = cell.value as { formula?: string; result?: unknown } | null;
        if (value && typeof value === "object" && typeof value.formula === "string" && value.formula.includes("[")) cell.value = { ...value, formula: local(value.formula) } as never;
      }),
    );
}

// ---------------------------------------------------------------- laying / commissioning

function fillLayingSheet(sheet: Worksheet, rows: LayingRow[]) {
  const header = findRow(sheet, 1, 30, 1, /^S\.?\s*NO/i);
  const total = header ? findRow(sheet, header + 1, sheet.rowCount, 1, /^TOTAL$/i) : 0;
  if (!total) return;
  const values = rows.map((row, index): Value[] => [index + 1, sheetDate(row.date), row.location, row.reportNo, dash(row.openCut), dash(row.hdd), dash(row.coupler), dash(row.tee), dash(row.saddle), dash(row.endcap), dash(row.pcc)]);
  fillBlock(sheet, header + 2, total, values, { width: 11, sumCols: [5, 6, 7, 8, 9, 10, 11] });
}

export function fillLaying(workbook: Workbook, view: RaBillView) {
  for (const kind of ["laying", "commissioning"] as const)
    for (const sheet of view[kind]) {
      const target = sheetNamed(workbook, ...layingSheetNames(sheet.size, kind));
      if (target) fillLayingSheet(target, sheet.rows);
    }
}

// ---------------------------------------------------------------- route marker summary

/** The route marker summary sheet (the visible one first; the client's file may only have a hidden copy). */
export function markerSheet(workbook: Workbook) {
  const all = workbook.worksheets.filter((sheet) => norm(sheet.name).startsWith("ROUTEMARKER"));
  return all.find((sheet) => sheet.state !== "hidden") ?? all[0];
}

const MARKER_HEADINGS: [RegExp, MarkerKey][] = [
  [/ROUTE\s*MARKER/i, "routeMarker"],
  [/POLE\s*MARKER/i, "poleMarker"],
  [/600/, "chamber600"],
  [/1000/, "chamber1000"],
  [/VALVE.*32/i, "valve32"],
  [/VALVE.*63/i, "valve63"],
  [/VALVE.*90/i, "valve90"],
  [/VALVE.*125/i, "valve125"],
];

export function fillMarkers(workbook: Workbook, view: RaBillView) {
  const sheet = markerSheet(workbook);
  if (!sheet) return;
  const header = findRow(sheet, 1, 30, 1, /^S\.?\s*NO/i);
  const total = header ? findRow(sheet, header + 1, sheet.rowCount, 1, /^TOTAL$/i) : 0;
  if (!total) return;
  // Columns by their headings: S.NO, DATE, LOCATION, then the markers / chambers / valves, then remarks.
  let width = 3;
  const keyAt = new Map<number, MarkerKey>();
  for (let col = 4; col <= 20; col++) {
    const heading = text(sheet, header, col);
    if (!heading) break;
    width = col;
    const match = MARKER_HEADINGS.find(([pattern]) => pattern.test(heading));
    if (match) keyAt.set(col, match[1]);
  }
  const values = view.markers.rows.map((row, index): Value[] => {
    const line: Value[] = [index + 1, sheetDate(row.date, true), row.location];
    for (let col = 4; col <= width; col++) line.push(keyAt.has(col) ? (row.counts[keyAt.get(col)!] ?? 0) : null);
    return line;
  });
  fillBlock(sheet, header + 2, total, values, { width, sumCols: [...keyAt.keys()], trim: true });
}

// ---------------------------------------------------------------- final measurement summary

export function fillFinal(workbook: Workbook, view: RaBillView) {
  const sheet = sheetNamed(workbook, "FINAL MESUREMENT SUMMARY", "FINAL MEASUREMENT SUMMARY");
  if (!sheet) return;
  const header = findRow(sheet, 1, 30, 1, /^LOCATION/i);
  const total = header ? findRow(sheet, header + 1, sheet.rowCount, 1, /^TOTAL$/i) : 0;
  if (!total) return;
  const labels = header + 2;
  // What each column holds, from its headings: the size over it (e.g. "32mm") and LAYING / TESTING below.
  type Column = { marker?: MarkerKey; size?: string; kind?: "laying" | "commissioning"; pcc?: boolean };
  const columns = new Map<number, Column>();
  let width = 2;
  for (let col = 3; col <= 30; col++) {
    const top = text(sheet, header, col);
    const bottom = text(sheet, labels, col);
    if (!top && !bottom) break;
    width = col;
    const size = top.match(/(\d{2,3})\s*mm/i)?.[1];
    const valveSize = /VALVE/i.test(top) ? (bottom.match(/(\d{2,3})\s*mm/i)?.[1] ?? size) : undefined;
    if (/PCC/i.test(bottom) || /PCC/i.test(top)) columns.set(col, { pcc: true });
    else if (valveSize && ["32", "63", "90", "125"].includes(valveSize)) columns.set(col, { marker: `valve${valveSize}` as MarkerKey });
    else if (size && /TEST|COMMIS/i.test(bottom)) columns.set(col, { size, kind: "commissioning" });
    else if (size) columns.set(col, { size, kind: "laying" });
    else if (/600/.test(bottom)) columns.set(col, { marker: "chamber600" });
    else if (/1000/.test(bottom)) columns.set(col, { marker: "chamber1000" });
    else if (/ROUTE/i.test(bottom) || /ROUTE/i.test(top)) columns.set(col, { marker: "routeMarker" });
    else if (/POLE/i.test(bottom) || /POLE/i.test(top)) columns.set(col, { marker: "poleMarker" });
  }
  const rows: Value[][] = [];
  const markerTotal = view.markers.total;
  if (MARKER_KEYS.some((key) => markerTotal[key])) {
    const locations = [...new Set(view.markers.rows.map((row) => row.location).filter(Boolean))];
    const line: Value[] = [locations.join(" / "), "-"];
    for (let col = 3; col <= width; col++) {
      const column = columns.get(col);
      line.push(column?.marker ? markerTotal[column.marker] : column?.pcc ? dash(view.markers.pcc) : "-");
    }
    rows.push(line);
  }
  for (const item of view.finalSummary) {
    const pcc = view.laying.find((sheet) => sheet.size === item.size)?.total.pcc ?? 0;
    const line: Value[] = [item.location, item.reportRange || "-"];
    for (let col = 3; col <= width; col++) {
      const column = columns.get(col);
      line.push(column?.size === item.size ? dash(column.kind === "laying" ? item.laying : item.commissioning) : column?.pcc ? dash(pcc) : column?.marker ? null : "-");
    }
    rows.push(line);
  }
  fillBlock(sheet, labels + 1, total, rows, { width, sumCols: [...columns.keys()], trim: true });
}

// ---------------------------------------------------------------- SIV summary

const materialKey = (heading: string): SivMaterial | undefined => {
  const value = norm(heading).replace(/A{2,}/g, "A").replace(/[^A-Z0-9/"]/g, "");
  return SIV_MATERIALS.find((material) => norm(material.short).replace(/[^A-Z0-9/"]/g, "") === value)?.key;
};

export function fillSiv(workbook: Workbook, view: RaBillView) {
  const sheet = sheetNamed(workbook, "SIV SUMMARY");
  if (!sheet) return;
  const header = findRow(sheet, 1, 30, 1, /^DATE/i);
  const total = header ? findRow(sheet, header + 1, sheet.rowCount, 1, /^TOTAL$/i) : 0;
  if (!total) return;
  const keys = new Map<number, SivMaterial>();
  let width = 2;
  for (let col = 3; col <= 30; col++) {
    const heading = text(sheet, header + 1, col);
    if (!heading) break;
    width = col;
    const key = materialKey(heading);
    if (key) keys.set(col, key);
  }
  const rows = [...view.siv.rows]
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
    .map((row): Value[] => {
      const line: Value[] = [sheetDate(row.date ?? "", true), row.sivNo];
      for (let col = 3; col <= width; col++) line.push(keys.has(col) ? (row.quantities[keys.get(col)!] ?? 0) : null);
      return line;
    });
  fillBlock(sheet, header + 2, total, rows, { width, sumCols: [...keys.keys()], trim: true });
}

// ---------------------------------------------------------------- FIM

const fimKey = (description: string): SivMaterial | undefined => {
  const value = norm(description);
  const size = value.match(/(\d{2,3})MM/)?.[1];
  if (/MDPE/.test(value) && size) return SIV_MATERIALS.find((material) => material.key === `mdpe${size}`)?.key;
  if (/GI/.test(value)) return value.includes('1/2"') || value.includes("1/2") ? "giHalf" : value.includes("3/4") ? "giThreeQuarter" : /1"|1INCH/.test(value) ? "giOne" : undefined;
  if (/REG/.test(value)) return /100.*21/.test(value) ? "reg100to21" : /6.*21/.test(value) ? "reg6to21" : /6.*100/.test(value) ? "reg6to100" : undefined;
  if (/CLAMP/.test(value)) return "meterClamps";
  if (/METER/.test(value)) return /L\/?H/.test(value) ? "meterLH" : /R\/?H/.test(value) ? "meterRH" : undefined;
  return undefined;
};

/**
 * FIM: one column per earlier RA bill and one for this bill (columns added or taken out to fit), the
 * total consumed and balance (issued - consumed) worked out by formula, as the client's sheet does.
 */
export function fillFim(workbook: Workbook, view: RaBillView) {
  const sheet = sheetNamed(workbook, "FIM");
  if (!sheet) return;
  const header = findRow(sheet, 1, 30, 2, /^Description/i);
  if (!header) return;
  // The bill columns run from the first "RO-.. OF RA-.." heading to the column before "Total Qty".
  let first = 0;
  let totalCol = 0;
  for (let col = 3; col <= 40; col++) {
    const heading = text(sheet, header, col);
    if (!first && /\bRA[-\s]?\d+/i.test(heading)) first = col;
    if (/^Total Qty/i.test(heading)) {
      totalCol = col;
      break;
    }
  }
  if (!first || !totalCol) return;
  // The title names the bill ("... REPORT RO-01-RA-08"): this bill's.
  for (let row = 1; row < header; row++) {
    const title = text(sheet, row, 1);
    if (/RO-?\s*\d+\s*(OF)?\s*-?\s*RA-?\s*\d+/i.test(title)) sheet.getCell(row, 1).value = title.replace(/RO-?\s*\d+\s*(OF)?\s*-?\s*RA-?\s*\d+/i, view.header.raNo);
  }
  const history = view.fim[0]?.history.map((entry) => entry.raNo) ?? [];
  const wanted = history.length + 1;
  const sub = header + 1;
  const shift = wanted - (totalCol - first);
  // Merges reaching the bill columns are taken off and put back moved ("PREVIOUS BILL" is redone below).
  const merges = ((sheet.model as { merges?: string[] }).merges ?? []).filter((range) => colIndex(range.split(":")[1].replace(/\d+/g, "")) >= first);
  for (const range of merges) sheet.unMergeCells(range);
  if (shift !== 0) {
    // Columns added / taken out just before this bill's column (the template's last bill column).
    const at = totalCol - 1;
    const widths = Array.from({ length: 80 }, (_, index) => sheet.getColumn(index + 1).width);
    if (shift > 0) {
      sheet.spliceColumns(at, 0, ...Array.from({ length: shift }, () => []));
      for (let col = at; col < at + shift; col++) {
        sheet.getColumn(col).width = widths[at - 2];
        for (let row = 1; row <= sheet.rowCount; row++) sheet.getCell(row, col).style = { ...sheet.getCell(row, at - 1).style };
      }
      for (let col = at + shift; col <= 80; col++) sheet.getColumn(col).width = widths[col - shift - 1];
    } else {
      sheet.spliceColumns(at + shift, -shift);
      for (let col = at + shift; col <= 80 + shift; col++) sheet.getColumn(col).width = widths[col - shift - 1];
    }
    // ExcelJS keeps the column definitions as one entry per column; moving them can go past Excel's last column (XFD).
    const defs = (sheet as unknown as { _columns?: unknown[] })._columns;
    if (defs && defs.length > 16384) defs.length = 16384;
    const area = sheet.pageSetup.printArea?.match(/^(\$?[A-Z]+\$?\d+):\$?([A-Z]+)\$?(\d+)$/);
    if (area) sheet.pageSetup.printArea = `${area[1]}:${colName(colIndex(area[2]) + shift)}${area[3]}`;
  }
  const moved = (col: number) => (col < totalCol - 1 + Math.min(shift, 0) ? col : col >= totalCol - 1 ? col + shift : totalCol - 1 + shift);
  for (const range of merges) {
    const [a, b] = range.split(":").map((ref) => ({ col: colIndex(ref.replace(/\d+/g, "")), row: Number(ref.replace(/\D+/g, "")) }));
    if (a.row === sub && b.row === sub && a.col === first) continue;
    const left = moved(a.col);
    const right = moved(b.col);
    if (right > left || b.row > a.row) sheet.mergeCells(a.row, left, b.row, right);
  }
  const thisCol = first + wanted - 1;
  const total = thisCol + 1;
  // Headings: each earlier bill, then this bill; "PREVIOUS BILL" over the earlier ones, "IN THIS BILL" over this one.
  history.forEach((raNo, index) => (sheet.getCell(header, first + index).value = raNo));
  sheet.getCell(header, thisCol).value = view.header.raNo;
  for (let col = first; col <= thisCol; col++) sheet.getCell(sub, col).value = null;
  sheet.getCell(sub, first).value = "PREVIOUS BILL";
  if (thisCol - 1 > first) sheet.mergeCells(sub, first, sub, thisCol - 1);
  sheet.getCell(sub, thisCol).value = "IN THIS BILL";
  // Material rows.
  const byKey = new Map(view.fim.map((row) => [row.key, row]));
  for (let row = sub + 1; row <= sheet.rowCount; row++) {
    const key = fimKey(text(sheet, row, 2));
    if (!key) continue;
    const data = byKey.get(key);
    const at = (col: number) => sheet.getCell(row, col);
    at(4).value = data?.issued ?? 0;
    history.forEach((raNo, index) => (at(first + index).value = data?.history.find((entry) => entry.raNo === raNo)?.qty ?? 0));
    at(thisCol).value = data?.thisBill ?? 0;
    at(total).value = { formula: `SUM(${colName(first)}${row}:${colName(thisCol)}${row})` } as never;
    at(total + 1).value = data?.returned ?? 0;
    // As the client's sheet: balance = issued - consumed.
    at(total + 2).value = { formula: `D${row}-${colName(total)}${row}` } as never;
    const rate = plainValue(at(total + 3).value as CellValue);
    at(total + 4).value = { formula: `${colName(total + 2)}${row}*${colName(total + 3)}${row}` } as never;
    if (typeof rate !== "number") at(total + 3).value = 0;
  }
}
