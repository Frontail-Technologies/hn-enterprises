import type { Project } from "@/features/projects/types/project.types";
import { GREEN, loadSheetHeader, newWorkbook, saveWorkbook, sheetDate, styler, writeSheetTop } from "./client-sheet";

/** One row of a LAYING / COMMISNING sheet (one HDD shot). */
export type LayingSheetRow = {
  date: string;
  location: string;
  reportNo: string;
  openCut: number;
  hdd: number;
  coupler: number;
  tee: number;
  saddle: number;
  endcap: number;
  pcc: number;
};

export type LayingSheet = { size: string; stage: "laying" | "commissioning"; rows: LayingSheetRow[] };

const WIDTHS = [7, 13, 38, 17, 11.5, 11.5, 11, 11, 11, 11, 15];

/**
 * The client's "32MM LAYING" / "32MM COMMISNING" sheets in one workbook, one sheet per size and stage:
 * logos and the project header, the sheet title, RA bill no. / measurement sheet no., their two-row
 * heading (OPEN CUT / HDD over the size, SUMMARY OF FITTINGS, RESTORATION PCC), one row per HDD shot
 * and the green TOTAL row of SUM formulas.
 */
export async function downloadLayingSheets(options: { sheets: LayingSheet[]; project?: Project; raNo: string; sheetNo: string; fileName: string }) {
  const workbook = await newWorkbook();
  const header = await loadSheetHeader(options.project);

  for (const data of options.sheets) {
    const commissioning = data.stage === "commissioning";
    const sheet = workbook.addWorksheet(`${data.size}MM ${commissioning ? "COMMISNING" : "LAYING"}`, {
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.columns = WIDTHS.map((width) => ({ width }));
    const style = styler(sheet);
    writeSheetTop(workbook, sheet, header, { widths: WIDTHS, title: `SUMMARY OF LAYING/TESTING/COMMISNING - ${data.size}MM PE PIPE LINE`, raNo: options.raNo, sheetNo: options.sheetNo, raSpan: 4 });

    // Rows 9-10: the two-row heading. Row 10 holds Excel's filter buttons (bottom-right of each
    // cell): it is taller and its text sits at the top, so the buttons never cover the text.
    sheet.getRow(9).height = 18;
    sheet.getRow(10).height = 32;
    const both = (col: number, text: string) => {
      sheet.mergeCells(9, col, 10, col);
      style(9, col, { bold: true }).value = text;
      sheet.getCell(9, col).alignment = { horizontal: "center", vertical: "top", wrapText: true };
    };
    both(1, "S.NO");
    both(2, commissioning ? "COMMISNING DATE" : "LAYING DATE");
    both(3, "LOCATION");
    both(4, "REPORT NO");
    style(9, 5, { bold: true }).value = "OPEN CUT";
    style(9, 6, { bold: true }).value = "HDD";
    sheet.mergeCells(10, 5, 10, 6);
    style(10, 5, { bold: true }).value = `${data.size} MM`;
    sheet.mergeCells(9, 7, 9, 10);
    style(9, 7, { bold: true }).value = `SUMMARY OF FITTINGS ${data.size}MM`;
    ["CUPLER", "TEE", "SADDLE", "ENDCAP"].forEach((text, index) => (style(10, 7 + index, { bold: true }).value = text));
    style(9, 11, { bold: true }).value = "RESTORATION";
    style(10, 11, { bold: true }).value = "PCC";
    for (let c = 5; c <= 11; c++) sheet.getCell(10, c).alignment = { horizontal: "center", vertical: "top", wrapText: true };

    // One row per shot
    const first = 11;
    data.rows.forEach((item, index) => {
      const r = first + index;
      const values = [index + 1, sheetDate(item.date), item.location, item.reportNo, item.openCut, item.hdd, item.coupler, item.tee, item.saddle, item.endcap, item.pcc];
      values.forEach((value, c) => {
        const cell = style(r, c + 1, {}, c >= 4 ? "center" : "left");
        cell.value = value;
        if (c >= 4) cell.numFmt = "0.00";
        cell.alignment = { ...cell.alignment, wrapText: false };
      });
    });

    // TOTAL row (green)
    const last = first + data.rows.length - 1;
    const total = last + 1;
    sheet.getRow(total).height = 21;
    sheet.mergeCells(total, 1, total, 4);
    for (let c = 1; c <= 11; c++) {
      const cell = style(total, c, { bold: true, size: 13 });
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
      if (c >= 5) {
        const column = String.fromCharCode(64 + c);
        cell.value = data.rows.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0;
        cell.numFmt = "0.00";
      }
    }
    sheet.getCell(total, 1).value = "TOTAL";
    sheet.autoFilter = { from: { row: 10, column: 1 }, to: { row: 10, column: 11 } };
    sheet.pageSetup.printArea = `A1:K${total}`;
  }

  await saveWorkbook(workbook, options.fileName);
}
