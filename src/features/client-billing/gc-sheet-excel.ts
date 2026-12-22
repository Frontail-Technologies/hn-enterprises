import type { GcSummaryRow } from "./GcLayingPanel";

/**
 * The client's "GC & Laying details" sheet: their columns from row 1 (peach header with filter
 * buttons), one row per customer, the TOTAL= row; with their formulas: TOTAL 20MM = 4MTR UNDER +
 * ABOVE GC, PCC = TOTAL 20MM + 32MM and HARD ROCK = 1.2 x 0.5 x TOTAL 20MM where not typed.
 */

export const GC_SHEET_HEADERS = [
  "REPORT NO",
  "TR. NO.",
  "COSTOMER NAME",
  "LOCALITY",
  "INSTALLATION DATE",
  "TESTING/PURGING/COMMISNING DATE",
  "4MTR UNDER GC",
  "4MTR ABOUVE GC",
  "TOTAL 20MM LAYING",
  "32MM",
  'TF (1/2" 1" )',
  "PCC",
  "RCC/NALA CROSSING",
  "PAVER BLOCKS",
  "HARD ROCK",
] as const;
const WIDTHS = [17, 11, 26, 44, 10.5, 12.5, 10.5, 15, 10.5, 9.5, 10, 8.5, 10.5, 10.5, 9.5];
const PEACH = "FFF8CBAD";

/** dd.mm.yyyy */
const paper = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y}` : iso;
};

export async function downloadGcSummarySheet(rows: GcSummaryRow[], fileName: string) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("GC & Laying details", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = WIDTHS.map((width) => ({ width }));
  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };

  const head = sheet.getRow(1);
  head.values = [...GC_SHEET_HEADERS];
  head.height = 48;
  head.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: "Calibri", bold: true, size: 10 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PEACH } };
    cell.border = border;
  });

  const first = 2;
  rows.forEach((row, index) => {
    const r = first + index;
    const digits = (value: string) => (/^\d{1,15}$/.test(value.trim()) ? Number(value.trim()) : value);
    const total20 = row.underGc + row.aboveGc;
    const pcc = row.pcc ?? total20 + row.pipe32;
    const hardRock = row.hardRock ?? 1.2 * 0.5 * total20;
    const excelRow = sheet.getRow(r);
    excelRow.values = [
      row.reportNo,
      digits(row.trNo),
      row.name,
      row.locality,
      paper(row.installationDate),
      paper(row.testingDate),
      row.underGc,
      row.aboveGc,
      { formula: `G${r}+H${r}`, result: total20 },
      row.pipe32,
      row.tf,
      row.pcc ?? { formula: `I${r}+J${r}`, result: pcc },
      row.rcc ?? row.tf,
      row.paver ?? 0,
      row.hardRock ?? { formula: `1.2*0.5*I${r}`, result: hardRock },
    ];
    excelRow.height = 15;
    excelRow.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.alignment = { horizontal: "left", vertical: "middle", wrapText: false };
      if (column >= 7) cell.numFmt = "0.00";
      cell.border = border;
    });
  });

  const last = first + rows.length - 1;
  const total = sheet.getRow(last + 1);
  const letters = ["G", "H", "I", "J", "K", "L", "M", "N", "O"];
  total.values = [null, null, null, "TOTAL=", null, null, ...letters.map((column) => (rows.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0))];
  total.height = 36;
  sheet.mergeCells(total.number, 1, total.number, 3);
  sheet.mergeCells(total.number, 4, total.number, 6);
  total.eachCell({ includeEmpty: true }, (cell, column) => {
    cell.font = { name: "Calibri", bold: true, size: 13 };
    cell.alignment = { horizontal: column === 4 ? "left" : "center", vertical: "middle", indent: column === 4 ? 2 : 0 };
    if (column >= 7) cell.numFmt = "0.00";
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PEACH } };
    cell.border = border;
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: GC_SHEET_HEADERS.length } };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.pageSetup.printArea = `A1:O${total.number}`;

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
