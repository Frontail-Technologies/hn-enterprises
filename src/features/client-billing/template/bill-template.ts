import type { Workbook, Worksheet } from "exceljs";
import { apiRequestBytes } from "@/lib/api-client";
import { resolveFileUrl } from "@/lib/upload";
import type { RaBillView } from "../ra-bill";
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
function fillInvoice(workbook: Workbook, view: RaBillView, fixed: Set<string>) {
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
  // The amount table: row "A" is the work done; B / C / D are worked out from it by the sheet.
  for (let row = 1; row <= Math.min(sheet.rowCount, 60); row++) {
    if (text(sheet, row, 2) !== "A") continue;
    for (let col = sheet.columnCount; col >= 3; col--) {
      const cell = sheet.getCell(row, col);
      const value = plainValue(cell.value);
      if (typeof value === "number" || cell.formula) {
        cell.value = cell.formula ? { formula: cell.formula, result: view.gst.taxable } : view.gst.taxable;
        fixed.add(fixedKey(sheet.name, row, col));
        break;
      }
    }
    break;
  }
  set(/^NET AMOUNT IN WORDS/i, clientWords(view.gst.words));
}

/** The template filled with this bill and worked out again. */
export async function filledWorkbook(projectId: string, templateUrl: string, view: RaBillView) {
  const workbook = await loadTemplate(projectId, templateUrl);
  const fixed = new Set<string>();
  fillInvoice(workbook, view, fixed);
  recalcWorkbook(workbook, fixed);
  return workbook;
}
