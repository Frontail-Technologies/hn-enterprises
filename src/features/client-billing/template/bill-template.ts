import type { Workbook, Worksheet } from "exceljs";
import { apiRequestBytes } from "@/lib/api-client";
import { resolveFileUrl } from "@/lib/upload";
import type { RaBillView } from "../ra-bill";
import { rasterizeEmf } from "./emf";
import { fillFim, fillFinal, fillLaying, fillMarkers, fillSiv, fixExternalLinks } from "./fill-sheets";
import { cellPlain, fixedKey, formulaText, plainValue, recalcWorkbook } from "./recalc";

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
    const bytes = url.startsWith("/templates/")
      ? fetch(url).then((response) => {
          if (!response.ok) throw new Error("Couldn't load the bill format");
          return response.arrayBuffer();
        })
      : /^https?:\/\//i.test(url)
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
  projectValues(workbook, view);
  renameBill(workbook, view);
}

/** The number part of "PBGPL/.../05, 14.10.2025" or "PBGPL/.../05 DATED 14.10.2025". */
const refNumber = (value: string) => value.split(/,|\s+DATED\s+/i)[0].replace(/\s+/g, "").toUpperCase();

/**
 * The fixed format carries the contract it was made from (LOA, RO, our PAN / GSTIN, contractor). For
 * another contract, its own values go in wherever the format's values stand, on every sheet.
 */
function projectValues(workbook: Workbook, view: RaBillView) {
  const sheet = findSheet(workbook, "GST INVOICE");
  if (!sheet) return;
  const h = view.header;
  const valueOf = (pattern: RegExp) => {
    const at = labelled(sheet, pattern);
    return at ? text(sheet, at.row, at.valueCol) : "";
  };
  const swaps: [string, string][] = [];
  // The project's own LOA / RO and our PAN / GSTIN; not set in the app = left blank (never the format's).
  const swapRef = (old: string, next: string) => {
    if (old && (!next.trim() || refNumber(old) !== refNumber(next))) swaps.push([old, next.trim()]);
  };
  swapRef(valueOf(/^LOA NO/i), h.loa);
  swapRef(valueOf(/^RO NO/i), h.ro);
  const swapPlain = (old: string, next: string) => {
    if (old && old.trim().toUpperCase() !== next.trim().toUpperCase()) swaps.push([old.trim(), next.trim()]);
  };
  swapPlain(valueOf(/^PAN NO/i), h.companyPan);
  swapPlain(valueOf(/^GSTIN NO/i), h.companyGstin);
  const contractor = text(sheet, labelled(sheet, /^FOR\s/i)?.row ?? 0, 2).replace(/^FOR\s+/i, "");
  if (h.contractor.trim()) swapPlain(contractor, h.contractor.toUpperCase());
  // Longer values first (our GSTIN holds our PAN).
  swaps.sort((a, b) => b[0].length - a[0].length);
  if (swaps.length)
    for (const target of workbook.worksheets)
      target.eachRow({ includeEmpty: false }, (row) =>
        row.eachCell({ includeEmpty: false }, (cell) => {
          if (typeof cell.value !== "string") return;
          let next = cell.value;
          for (const [old, value] of swaps) next = next.split(old).join(value);
          if (next !== cell.value) cell.value = next;
        }),
      );
  // MOP: the contract value (incl. GST) the % of work done is worked out from.
  const mop = findSheet(workbook, "MOP");
  const at = mop ? labelled(mop, /^Total ARC Contract Value/i) : null;
  if (mop && at && view.mop.contractValue > 0) mop.getCell(at.row, at.valueCol).value = view.mop.contractValue;
}

/**
 * Typed text that names the template's own bill ("... UNDER PBGPL. RO-01 OF RA BILL NO-12" in the invoice
 * description, "RO-01 OF RA-12") names this bill instead, on the invoice, covering letter, MOP, AOP and AOM.
 */
function renameBill(workbook: Workbook, view: RaBillView) {
  const raNo = view.header.raNo;
  const number = raNo.match(/RA[-\s]*0*(\d+)/i)?.[1];
  if (!number) return;
  for (const name of ["GST INVOICE", "COVERING LETTER", "MOP", "AOP", "AOM"]) {
    const sheet = findSheet(workbook, name);
    if (!sheet) continue;
    sheet.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (typeof cell.value !== "string") return;
        const next = cell.value.replace(/(RA\s*BILL\s*NO[.\-\s]*)0*\d+/gi, `$1${number}`).replace(/RO-\d+\s+OF\s+RA-\d+/gi, raNo);
        if (next !== cell.value) cell.value = next;
      }),
    );
  }
}

const setFixed = (sheet: Worksheet, row: number, col: number, value: number | string, fixed: Set<string>) => {
  const cell = sheet.getCell(row, col);
  // A formula cell keeps its formula (so the file still reads as the client's) but shows this bill's value.
  const formula = formulaText(cell);
  cell.value = formula ? ({ formula, result: value } as never) : value;
  fixed.add(fixedKey(sheet.name, row, col));
};

/** The AOM row an AOP cell reads ("=AOM!I45" → 45). */
const aomRow = (sheet: Worksheet, row: number, col: number) => {
  const formula = formulaText(sheet.getCell(row, col));
  const match = formula.match(/^\+?AOM!\$?[A-Z]+\$?(\d+)$/i);
  return match ? Number(match[1]) : null;
};

/** The amounts of an AOP line (L-N) are its rate x quantities: put back where a figure was typed over the formula. */
function amountFormulas(sheet: Worksheet, row: number) {
  const formulas: [number, string][] = [
    [12, `+H${row}*I${row}`],
    [13, `+H${row}*J${row}`],
    [14, `+L${row}+M${row}`],
  ];
  const cells = formulas.map(([col]) => sheet.getCell(row, col));
  // Only on a line that has them: a stage the client leaves blank stays blank.
  if (!cells.some((cell) => formulaText(cell))) return;
  formulas.forEach(([, formula], index) => {
    if (!formulaText(cells[index])) cells[index].value = { formula, result: 0 } as never;
  });
}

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
  /** AOP row -> the AOM row its quantities are on. */
  const aomRows = new Map<number, number>();
  const done = new Set<number>();
  for (const item of view.aom)
    for (const line of item.lines) {
      const row = Number(line.breakup.id.match(/^R(\d+)$/)?.[1]);
      if (!row) continue;
      // The row must still be this break-up (same %), else the template is from another schedule.
      const percent = plainValue(aop.getCell(row, 7).value);
      if (typeof percent !== "number" || Math.abs(percent - line.breakup.percent) > 1e-6) continue;
      let previousAt = aomRow(aop, row, 9);
      // Pre-commissioning reads the AOP line above it, not AOM; its own AOM row is the next one there.
      if (aom && !previousAt && aomRows.has(row - 1)) {
        const next = aomRows.get(row - 1)! + 1;
        if (text(aom, next, 2) && text(aom, next, 2) === text(aop, row, 2)) previousAt = next;
      }
      if (previousAt) aomRows.set(row, previousAt);
      const currentAt = aomRow(aop, row, 10);
      setFixed(aop, row, 9, line.previous, fixed);
      setFixed(aop, row, 10, line.current, fixed);
      if (aom && previousAt) setFixed(aom, previousAt, 9, line.previous, fixed);
      if (aom && currentAt) setFixed(aom, currentAt, 10, line.current, fixed);
      amountFormulas(aop, row);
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
      if (typeof plainValue(cell.value) === "number" || formulaText(cell)) {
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

/** The template filled with this bill and worked out again. */
export async function filledWorkbook(projectId: string, templateUrl: string, view: RaBillView) {
  return fillWorkbook(await loadTemplate(projectId, templateUrl), view).workbook;
}

/**
 * Writes the bill into a template workbook and works every formula out again. `fixed` = the cells the
 * app sets over a formula (their value stands; saved as plain values for Excel).
 */
export function fillWorkbook(workbook: Workbook, view: RaBillView) {
  const fixed = new Set<string>();
  plainFormulas(workbook);
  fillInvoice(workbook, view);
  fillAop(workbook, view, fixed);
  fillMop(workbook, view);
  fixExternalLinks(workbook);
  fillLaying(workbook, view);
  fillMarkers(workbook, view);
  fillFinal(workbook, view);
  fillSiv(workbook, view);
  fillFim(workbook, view);
  recalcWorkbook(workbook, fixed);
  // If the sheets' total isn't this bill's (lines the template doesn't have), the invoice still prints the bill's amount.
  const invoice = findSheet(workbook, "GST INVOICE");
  const total = invoice ? labelledAmount(invoice) : null;
  if (total === null || Math.abs(total - view.gst.taxable) > 0.5) {
    fixInvoiceAmount(workbook, view, fixed);
    recalcWorkbook(workbook, fixed);
  }
  return { workbook, fixed };
}

/** Shared formulas as each cell's own (one is lost when the app writes over the cell that holds it). */
function plainFormulas(workbook: Workbook) {
  for (const sheet of workbook.worksheets) {
    const formulas: { cell: ReturnType<Worksheet["getCell"]>; formula: string; result: unknown }[] = [];
    sheet.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (cell) => {
        const formula = formulaText(cell);
        if (formula) formulas.push({ cell, formula, result: cellPlain(cell) });
      }),
    );
    for (const { cell, formula, result } of formulas) cell.value = { formula, result } as never;
  }
}

/**
 * The bill as the client's own Excel file. Its formulas stay live wherever they give this bill's
 * figures; a cell whose formula wouldn't is saved as the figure, so Excel shows what the app billed.
 */
export async function clientWorkbookFile(projectId: string, templateUrl: string, view: RaBillView) {
  const { workbook, fixed } = fillWorkbook(await loadTemplate(projectId, templateUrl), view);
  return workbookFile(workbook, fixed);
}

export async function workbookFile(workbook: Workbook, fixed: Set<string>) {
  const cells = [...fixed].map((id) => {
    const [name, row, col] = id.split("!");
    const cell = workbook.getWorksheet(name)!.getCell(Number(row), Number(col));
    return { cell, value: cellPlain(cell) };
  });
  for (const sheet of workbook.worksheets)
    sheet.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (cell) => {
        // A link to a file that isn't here can't be saved as a formula.
        if (/\[\d+\]/.test(formulaText(cell))) cell.value = cellPlain(cell) as never;
      }),
    );
  recalcWorkbook(workbook);
  for (const { cell, value } of cells) if (!same(cellPlain(cell), value)) cell.value = value as never;
  recalcWorkbook(workbook);
  workbook.calcProperties = { ...workbook.calcProperties, fullCalcOnLoad: true };
  return workbook.xlsx.writeBuffer();
}

const same = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-6 : (a ?? "") === (b ?? ""));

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
