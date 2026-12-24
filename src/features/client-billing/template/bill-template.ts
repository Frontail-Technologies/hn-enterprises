import type { Workbook, Worksheet } from "exceljs";
import { apiRequestBytes } from "@/lib/api-client";
import { resolveFileUrl } from "@/lib/upload";
import type { LayingRow, RaBillView } from "../ra-bill";
import { rasterizeEmf } from "./emf";
import { layingSheetNames } from "./sheet-names";
import { fixedKey, plainValue, recalcWorkbook } from "./recalc";

/**
 * The client's own Excel bill (saved when it was imported) used as the template every RA bill is
 * printed from: the app writes this bill's figures into the template's own cells, then every formula
 * is worked out again, so each sheet is the client's sheet with this bill in it.
 */

const files = new Map<string, Promise<ArrayBuffer>>();

/**
 * A fresh copy of the template workbook (the file is fetched once). A file on the storage host is read
 * through the API (that host sends no CORS headers); an upload served by the API itself directly.
 */
export async function loadTemplate(projectId: string, url: string): Promise<Workbook> {
  if (!files.has(url)) {
    const bytes = /^https?:\/\//i.test(url)
      ? apiRequestBytes(`/client-billing/projects/${projectId}/bill-template`)
      : fetch(resolveFileUrl(url) ?? url).then((response) => {
          if (!response.ok) throw new Error("Couldn't load the bill template (the client's Excel)");
          return response.arrayBuffer();
        });
    files.set(url, bytes);
    bytes.catch(() => files.delete(url));
  }
  const buffer = await files.get(url)!;
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer.slice(0));
  await rasterizeEmf(workbook, url);
  return workbook;
}

export function findSheet(workbook: Workbook, ...names: string[]): Worksheet | undefined {
  const wanted = names.map((name) => name.replace(/\s+/g, "").toUpperCase());
  return workbook.worksheets.find((sheet) => wanted.includes(sheet.name.replace(/\s+/g, "").toUpperCase()));
}

const text = (sheet: Worksheet, row: number, col: number) => String(plainValue(sheet.getCell(row, col).value) ?? "").replace(/\s+/g, " ").trim();

/** The merge (if any) a cell is in, as its last column. */
function mergeEnd(sheet: Worksheet, row: number, col: number) {
  for (const range of (sheet.model as { merges?: string[] }).merges ?? []) {
    const cell = sheet.getCell(range.split(":")[0]);
    const end = sheet.getCell(range.split(":")[1]);
    if (Number(cell.row) <= row && row <= Number(end.row) && Number(cell.col) <= col && col <= Number(end.col)) return Number(end.col);
  }
  return col;
}

/** The row whose label (in the first few columns) matches, and the column its value goes in. */
function labelled(sheet: Worksheet, pattern: RegExp, maxRow = 60): { row: number; valueCol: number } | null {
  for (let row = 1; row <= Math.min(sheet.rowCount, maxRow); row++)
    for (let col = 1; col <= 4; col++)
      if (pattern.test(text(sheet, row, col))) {
        let valueCol = mergeEnd(sheet, row, col) + 1;
        // Skip a ":" column.
        if (text(sheet, row, valueCol) === ":") valueCol++;
        return { row, valueCol };
      }
  return null;
}

/** "Rupees Forty-One Lakh ... Paise Only" written as the client writes it: " Rupees Forty-one lakh ... paise only". */
export function clientWords(words: string) {
  const body = words.replace(/^\s*rupees\s+/i, "").replace(/\s*only\s*$/i, "").toLowerCase();
  return ` Rupees ${body.charAt(0).toUpperCase()}${body.slice(1)} only`;
}

/**
 * GST INVOICE (the header every other sheet reads): this bill's period, RA no., invoice no. / date,
 * its amount and the amount in words. Everything else (LOA, RO, PAN, the client's address, the
 * description) stays as the client wrote it.
 */
function fillInvoice(workbook: Workbook, view: RaBillView) {
  const sheet = findSheet(workbook, "GST INVOICE");
  if (!sheet) return;
  const h = view.header;
  const set = (pattern: RegExp, value: string) => {
    const at = labelled(sheet, pattern);
    if (at) sheet.getCell(at.row, at.valueCol).value = value;
  };
  set(/^MEASUREMENT PERIOD/i, h.periodText);
  set(/^RA BILL NO/i, h.raNo);
  set(/^INVOICE NO/i, h.invoiceNo);
  set(/^INVOICE DATE/i, h.invoiceDate);
  set(/^NET AMOUNT IN WORDS/i, clientWords(view.gst.words));
}

const setFixed = (sheet: Worksheet, row: number, col: number, value: number | string, fixed: Set<string>) => {
  const cell = sheet.getCell(row, col);
  // A formula cell keeps its formula (so the file still reads as the client's) but shows this bill's value.
  cell.value = cell.formula ? ({ formula: cell.formula, result: value } as never) : value;
  fixed.add(fixedKey(sheet.name, row, col));
};

/** The AOM row an AOP cell reads ("=AOM!I45" → 45). */
const aomRow = (sheet: Worksheet, row: number, col: number) => {
  const formula = sheet.getCell(row, col).formula ?? "";
  const match = formula.match(/^\+?AOM!\$?[A-Z]+\$?(\d+)$/i);
  return match ? Number(match[1]) : null;
};

/**
 * AOP (and the AOM rows it reads): each break-up line's previous and current quantity, at the row the
 * line was imported from (its id "R<row>"). Amounts, totals, GST, the MOP, the GST invoice and the
 * covering letter are then the sheets' own formulas. Returns how many lines were placed.
 */
function fillAop(workbook: Workbook, view: RaBillView, fixed: Set<string>) {
  const aop = findSheet(workbook, "AOP");
  const aom = findSheet(workbook, "AOM");
  if (!aop) return 0;
  let placed = 0;
  const done = new Set<number>();
  for (const item of view.aom)
    for (const line of item.lines) {
      const row = Number(line.breakup.id.match(/^R(\d+)$/)?.[1]);
      if (!row) continue;
      // The row must still be this break-up (same %), else the template is from another schedule.
      const percent = plainValue(aop.getCell(row, 7).value);
      if (typeof percent !== "number" || Math.abs(percent - line.breakup.percent) > 1e-6) continue;
      const previousAt = aomRow(aop, row, 9);
      const currentAt = aomRow(aop, row, 10);
      setFixed(aop, row, 9, line.previous, fixed);
      setFixed(aop, row, 10, line.current, fixed);
      if (aom && previousAt) setFixed(aom, previousAt, 9, line.previous, fixed);
      if (aom && currentAt) setFixed(aom, currentAt, 10, line.current, fixed);
      done.add(row);
      placed++;
    }
  // Break-up rows the bill has no line for: nothing done in this bill (the template's own bill had its quantities there).
  for (let row = 1; row <= aop.rowCount; row++) {
    if (done.has(row)) continue;
    const percent = plainValue(aop.getCell(row, 7).value);
    if (typeof percent !== "number" || percent <= 0 || percent > 1) continue;
    if (!plainValue(aop.getCell(row, 10).value)) continue;
    const currentAt = aomRow(aop, row, 10);
    setFixed(aop, row, 10, 0, fixed);
    if (aom && currentAt) setFixed(aom, currentAt, 10, 0, fixed);
  }
  return placed;
}

/** GST INVOICE row "A" (work done): fixed to this bill's amount when the AOP couldn't be filled to match. */
function fixInvoiceAmount(workbook: Workbook, view: RaBillView, fixed: Set<string>) {
  const sheet = findSheet(workbook, "GST INVOICE");
  if (!sheet) return;
  for (let row = 1; row <= Math.min(sheet.rowCount, 60); row++) {
    if (text(sheet, row, 2) !== "A") continue;
    for (let col = sheet.columnCount; col >= 3; col--) {
      const cell = sheet.getCell(row, col);
      if (typeof plainValue(cell.value) === "number" || cell.formula) {
        setFixed(sheet, row, col, view.gst.taxable, fixed);
        return;
      }
    }
  }
}

/** MOP: the net payable in words (typed in the client's file). */
function fillMop(workbook: Workbook, view: RaBillView) {
  const sheet = findSheet(workbook, "MOP");
  if (!sheet) return;
  const at = labelled(sheet, /^NET AMOUNT PAYABLE \(IN WORDS\)/i);
  if (at) sheet.getCell(at.row, at.valueCol).value = clientWords(view.netWords);
}

const colName = (col: number) => {
  let name = "";
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

/** "2026-10-16" as the client writes it (16.10.26); other text stays as it is. */
const sheetDate = (date: string) => {
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1].slice(2)}` : date;
};

/**
 * One laying / commissioning sheet: the bill's rows in place of the template bill's (S.No., date,
 * location, report no., open cut, HDD, coupler, tee, saddle, endcap, PCC; "-" for none, as the client
 * writes it). More rows than the sheet has get rows added above TOTAL, whose sums then cover them.
 */
function fillLayingSheet(sheet: Worksheet, rows: LayingRow[]) {
  let header = 0;
  for (let row = 1; row <= Math.min(sheet.rowCount, 30) && !header; row++) if (/^S\.?\s*NO/i.test(text(sheet, row, 1))) header = row;
  if (!header) return;
  let total = 0;
  for (let row = header + 1; row <= sheet.rowCount && !total; row++) if (/^TOTAL$/i.test(text(sheet, row, 1))) total = row;
  if (!total) return;
  const start = header + 2;
  const lastCol = 11;
  const extra = rows.length - (total - start);
  if (extra > 0) {
    // Insert rows above TOTAL, styled as the first data row; merges at / below TOTAL move down with it.
    const merges = ((sheet.model as { merges?: string[] }).merges ?? []).filter((range) => Number(range.split(":")[0].replace(/^\D+/, "")) >= total);
    for (const range of merges) sheet.unMergeCells(range);
    sheet.spliceRows(total, 0, ...Array.from({ length: extra }, () => []));
    const model = sheet.getRow(start);
    for (let row = total; row < total + extra; row++) {
      sheet.getRow(row).height = model.height;
      for (let col = 1; col <= lastCol; col++) sheet.getCell(row, col).style = { ...model.getCell(col).style };
    }
    for (const range of merges)
      sheet.mergeCells(range.replace(/(\d+)/g, (rowNo) => String(Number(rowNo) + extra)));
    total += extra;
    const area = sheet.pageSetup.printArea?.match(/^(\$?[A-Z]+\$?)(\d+):(\$?[A-Z]+\$?)(\d+)$/);
    if (area && Number(area[4]) >= total - extra) sheet.pageSetup.printArea = `${area[1]}${area[2]}:${area[3]}${Number(area[4]) + extra}`;
  }
  const dash = (value: number) => (value ? value : "-");
  for (let row = start; row < total; row++) {
    const data = rows[row - start];
    const values: (string | number | null)[] = data
      ? [row - start + 1, sheetDate(data.date), data.location, data.reportNo, dash(data.openCut), dash(data.hdd), dash(data.coupler), dash(data.tee), dash(data.saddle), dash(data.endcap), dash(data.pcc)]
      : Array(lastCol).fill(null);
    values.forEach((value, index) => (sheet.getCell(row, index + 1).value = value));
  }
  // TOTAL: each column's sum over the rows.
  for (let col = 5; col <= lastCol; col++) sheet.getCell(total, col).value = { formula: `SUM(${colName(col)}${start}:${colName(col)}${total - 1})` } as never;
}

function fillLaying(workbook: Workbook, view: RaBillView) {
  for (const kind of ["laying", "commissioning"] as const)
    for (const sheet of view[kind]) {
      const target = findSheet(workbook, ...layingSheetNames(sheet.size, kind));
      if (target) fillLayingSheet(target, sheet.rows);
    }
}

/** The template filled with this bill and worked out again. */
export async function filledWorkbook(projectId: string, templateUrl: string, view: RaBillView) {
  const workbook = await loadTemplate(projectId, templateUrl);
  const fixed = new Set<string>();
  fillInvoice(workbook, view);
  fillAop(workbook, view, fixed);
  fillMop(workbook, view);
  fillLaying(workbook, view);
  recalcWorkbook(workbook, fixed);
  // If the sheets' total isn't this bill's (lines the template doesn't have), the invoice still prints the bill's amount.
  const invoice = findSheet(workbook, "GST INVOICE");
  const total = invoice ? labelledAmount(invoice) : null;
  if (total === null || Math.abs(total - view.gst.taxable) > 0.5) {
    fixInvoiceAmount(workbook, view, fixed);
    recalcWorkbook(workbook, fixed);
  }
  return workbook;
}

/** The amount on GST INVOICE row "A". */
function labelledAmount(sheet: Worksheet) {
  for (let row = 1; row <= Math.min(sheet.rowCount, 60); row++) {
    if (text(sheet, row, 2) !== "A") continue;
    for (let col = sheet.columnCount; col >= 3; col--) {
      const value = plainValue(sheet.getCell(row, col).value);
      if (typeof value === "number") return value;
    }
  }
  return null;
}
