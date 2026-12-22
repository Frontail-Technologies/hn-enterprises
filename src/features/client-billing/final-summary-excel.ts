import type { Project } from "@/features/projects/types/project.types";
import { BORDER, loadSheetHeader, newWorkbook, saveWorkbook, styler, writeSheetTop } from "./client-sheet";
import type { FinalColumn, FinalRow } from "./final-summary";

const PEACH = "FFFCE4D6";
const YELLOW = "FFFFF2CC";
/** 0 shows as "-", as on the client's sheet. */
const DASH = '0.00;-0.00;"-"';

/**
 * The client's FINAL SUMMARY sheet: logos and project header, "FINAL SUMMARY", RA bill no. | MEASUREMENT
 * PERIOD, a three-row heading (size / group, the SOR stage, LAYING / TESTING / item), one row per line
 * and size, and the TOTAL row of SUM formulas; pipe columns peach, marker / chamber / valve columns yellow.
 */
export async function downloadFinalSummary(options: { columns: FinalColumn[]; rows: FinalRow[]; project?: Project; raNo: string; period: string; fileName: string }) {
  const workbook = await newWorkbook();
  const header = await loadSheetHeader(options.project);
  const sheet = workbook.addWorksheet("FINAL MESUREMENT SUMMARY", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const widths = [24, 22, ...options.columns.map(() => 12)];
  sheet.columns = widths.map((width) => ({ width }));
  const style = styler(sheet);
  const last = widths.length;
  writeSheetTop(workbook, sheet, header, { widths, title: "FINAL SUMMARY", raNo: options.raNo, sheetNo: "", raSpan: Math.max(2, last - 6), rightText: `MEASUREMENT PERIOD. ${options.period}` });

  // Rows 9-11: LOCATION / REPORT NO over all three; each column: group, SOR stage, label
  [9, 10, 11].forEach((row) => (sheet.getRow(row).height = row === 11 ? 34 : 24));
  for (const [col, text] of [
    [1, "LOCATION"],
    [2, "REPORT NO"],
  ] as const) {
    sheet.mergeCells(9, col, 11, col);
    const cell = style(9, col, { bold: true });
    cell.value = text;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PEACH } };
  }
  options.columns.forEach((column, index) => {
    const col = 3 + index;
    const fill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: column.kind === "pipe" ? PEACH : YELLOW } };
    const cells = [style(9, col, { bold: true }), style(10, col, { bold: true, size: 9 }), style(11, col, { bold: true })];
    cells[0].value = column.group;
    cells[1].value = column.sor;
    cells[2].value = column.label;
    cells.forEach((cell) => (cell.fill = fill));
  });
  // One top heading over neighbouring item columns of the same group (MARKER, VALVE CHAMBER, PE VALVE).
  for (let start = 0; start < options.columns.length; ) {
    let end = start;
    while (options.columns[start].kind === "item" && options.columns[end + 1]?.group === options.columns[start].group) end += 1;
    if (end > start) sheet.mergeCells(9, 3 + start, 9, 3 + end);
    start = end + 1;
  }

  const first = 12;
  options.rows.forEach((row, index) => {
    const r = first + index;
    sheet.getRow(r).height = 30;
    style(r, 1, { bold: true, size: 9 }).value = row.location;
    style(r, 2, { bold: true, size: 9 }).value = row.reportNo;
    options.columns.forEach((column, c) => {
      const cell = style(r, 3 + c, { size: 9 });
      cell.value = row.values[column.key] ?? 0;
      cell.numFmt = DASH;
    });
  });
  const lastRow = first + options.rows.length - 1;
  const total = lastRow + 1;
  sheet.getRow(total).height = 30;
  sheet.mergeCells(total, 1, total, 2);
  style(total, 1, { bold: true, size: 13 }).value = "TOTAL";
  options.columns.forEach((column, c) => {
    const letter = sheet.getColumn(3 + c).letter;
    const cell = style(total, 3 + c, { bold: true, size: 13 });
    cell.value = options.rows.length ? { formula: `SUM(${letter}${first}:${letter}${lastRow})` } : 0;
    cell.numFmt = "0.00";
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: column.kind === "pipe" ? PEACH : YELLOW } };
  });
  for (let c = 1; c <= 2; c++) sheet.getCell(total, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: PEACH } };
  for (let c = 1; c <= last; c++) sheet.getCell(total, c).border = BORDER;
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(last).letter}${total}`;

  await saveWorkbook(workbook, options.fileName);
}
