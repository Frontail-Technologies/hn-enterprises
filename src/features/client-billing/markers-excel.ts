import type { Project } from "@/features/projects/types/project.types";
import { GREEN, loadSheetHeader, newWorkbook, saveWorkbook, sheetDate, styler, writeSheetTop } from "./client-sheet";
import type { MarkerKey } from "./types";

/** One row of the marker sheet (a shot with markers, chambers or valves). */
export type MarkerSheetRow = { date: string; location: string; latLng: string; counts: Record<MarkerKey, number>; pcc: number };

/** The client's columns after S.NO / DATE / LOCATION, in their order. */
const CHAMBERS_VALVES = [
  { key: "chamber1000", label: "1000X1000" },
  { key: "chamber600", label: "600X600" },
  { key: "valve32", label: "32VALVE" },
  { key: "valve63", label: "63VALVE" },
  { key: "valve90", label: "90VALVE" },
  { key: "valve125", label: "125VALVE" },
] as const;
const WIDTHS = [7, 12, 27, 11, 11, 10, 10, 10, 10, 18, 13, 13, 15];

/**
 * The client's "SUMMARY OF POLE MARKER & ROUTE MARKER VALVE CHAMBER" sheet: logos and project header,
 * RA bill no. / measurement sheet, the grouped heading (VALVE CHAMBER & PE VALVE, MARKER SUMMARY,
 * RESTORATION), one row per entry and the green TOTAL row of SUM formulas.
 */
export async function downloadMarkerSheet(options: { markers: MarkerSheetRow[]; project?: Project; raNo: string; sheetNo: string; fileName: string }) {
  const workbook = await newWorkbook();
  const header = await loadSheetHeader(options.project);
  const sheet = workbook.addWorksheet("POLE&ROUTE MARKER SUMMARY", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = WIDTHS.map((width) => ({ width }));
  const style = styler(sheet);
  writeSheetTop(workbook, sheet, header, { widths: WIDTHS, title: "SUMMARY OF POLE MARKER & ROUTE MARKER VALVE CHAMBER", raNo: options.raNo, sheetNo: options.sheetNo, raSpan: 3 });

  // Rows 9-10: grouped heading (row 10 is taller, text at the top, for the filter buttons)
  sheet.getRow(9).height = 18;
  sheet.getRow(10).height = 40;
  const both = (col: number, text: string) => {
    sheet.mergeCells(9, col, 10, col);
    style(9, col, { bold: true }).value = text;
  };
  both(1, "S.NO");
  both(2, "DATE");
  both(3, "LOCATION");
  sheet.mergeCells(9, 4, 9, 9);
  style(9, 4, { bold: true }).value = "VALVE CHAMBER & PE VALVE";
  CHAMBERS_VALVES.forEach(({ label }, index) => (style(10, 4 + index, { bold: true }).value = label));
  sheet.mergeCells(9, 10, 9, 12);
  style(9, 10, { bold: true }).value = "MARKER SUMMARY";
  style(10, 10, { bold: true }).value = "LATITUDE AND LONGITUDE";
  style(10, 11, { bold: true }).value = "POLE MARKER";
  style(10, 12, { bold: true }).value = "ROUTE MARKER";
  style(9, 13, { bold: true }).value = "RESTORATION";
  style(10, 13, { bold: true }).value = "PCC";
  for (let c = 1; c <= 13; c++) sheet.getCell(10, c).alignment = { horizontal: "center", vertical: "top", wrapText: true };
  for (let c = 1; c <= 3; c++) sheet.getCell(9, c).alignment = { horizontal: "center", vertical: "top", wrapText: true };

  const first = 11;
  options.markers.forEach((marker, index) => {
    const r = first + index;
    const values: (string | number)[] = [
      index + 1,
      sheetDate(marker.date),
      marker.location,
      ...CHAMBERS_VALVES.map(({ key }) => marker.counts[key]),
      marker.latLng,
      marker.counts.poleMarker,
      marker.counts.routeMarker,
      marker.pcc,
    ];
    values.forEach((value, c) => {
      const cell = style(r, c + 1, {}, c === 2 ? "left" : "center");
      cell.value = value;
      if (typeof value === "number" && c >= 3) cell.numFmt = "0.00";
      cell.alignment = { ...cell.alignment, wrapText: false };
    });
  });

  const last = first + options.markers.length - 1;
  const total = last + 1;
  sheet.getRow(total).height = 21;
  sheet.mergeCells(total, 1, total, 3);
  for (let c = 1; c <= 13; c++) {
    const cell = style(total, c, { bold: true, size: 13 });
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
    if (c >= 4 && c !== 10) {
      const column = String.fromCharCode(64 + c);
      cell.value = options.markers.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0;
      cell.numFmt = "0.00";
    }
  }
  sheet.getCell(total, 1).value = "TOTAL";
  sheet.getCell(total, 10).value = "-";
  sheet.autoFilter = { from: { row: 10, column: 1 }, to: { row: 10, column: 13 } };
  sheet.pageSetup.printArea = `A1:M${total}`;

  await saveWorkbook(workbook, options.fileName);
}
