import type { Customer } from "@/features/customers/types/customer.types";
import type { Project } from "@/features/projects/types/project.types";
import { GC_DEFAULT_PCC, gcRow } from "./gc";
import { paperDate } from "./resolve";

/**
 * The client's "GC & Laying details" sheet for a GC report's customers, as their workbook: the same
 * columns, widths and formulas (TOTAL 20MM = K + L, RCC = TF, HARD ROCK = PCC x 1 x 0.4, TOTAL row
 * with SUM / SUBTOTAL), A4 landscape.
 */
const HEADERS = [
  "REPORT NO", "TR. NO.", "COSTOMER NAME", "LOCALITY", "ADDRESS", "METER NO", "MOBILE NO", "INSTALLATION DATE", "TESTING/PURGING DATE", "COMISSNING DATE",
  "4MTR UNDER GC", "4MTR ABOUVE GC", "TOTAL 20MM LAYING", "32MM", "63MM", 'TF (1/2" 1" )', "PCC", "RCC/NALA CROSSING", "PAVER BLOCKS", "HARD ROCK",
  // Ours, after the client's columns: the customer's GPS.
  "LAT", "LONG",
];
/** The client's column numbers in row 1 (ADDRESS has none). */
const NUMBERS = ["1", "2", "3", "4", "", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21"];
const WIDTHS = [15, 12.6, 39.9, 66.7, 13, 17.4, 25.4, 12.3, 12, 11.1, 14.4, 13.1, 14, 11.6, 8.3, 9.9, 11.6, 11.6, 9.9, 10.4, 11, 11];

export async function downloadGcSheet(options: { reportNo: string; lane: string; customers: Customer[]; project?: Project; fileName: string }) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("GC & Laying details", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = WIDTHS.map((width) => ({ width }));
  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  sheet.addRow(NUMBERS.map((value) => (value ? Number(value) : null)));
  sheet.addRow(HEADERS);
  for (const index of [1, 2]) {
    sheet.getRow(index).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", bold: true, size: 10 };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = border;
    });
  }
  const defaultPcc = Number(options.project?.reportSettings?.values?.gcPcc) || GC_DEFAULT_PCC;
  const first = 3;
  options.customers.forEach((customer, index) => {
    const row = gcRow(customer, { locality: options.lane, defaultPcc, paperDate });
    const r = first + index;
    sheet.addRow([
      options.reportNo, row.bpNo, row.name, row.locality, row.address, row.meterNo, row.mobile, row.installationDate, row.testingDate, row.commissioningDate,
      row.underGc, row.aboveGc, { formula: `K${r}+L${r}` }, row.pipe32, row.pipe63, row.tf, row.pcc,
      // The sheet's formulas, unless the value was typed in GC Work.
      row.rccTyped ? row.rcc : { formula: `P${r}` }, row.paver, row.hardRockTyped ? row.hardRock : { formula: `Q${r}*1*0.4` },
      row.lat, row.lng,
    ]);
  });
  const last = first + options.customers.length - 1;
  const total = sheet.addRow([
    "TOTAL", null, null, null, null, null, null, null, null, null,
    { formula: `SUM(K${first}:K${last})` },
    ...["L", "M", "N", "O", "P", "Q", "R", "S", "T"].map((column) => ({ formula: `SUBTOTAL(9,${column}${first}:${column}${last})` })),
  ]);
  for (let r = first; r <= total.number; r++) {
    sheet.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", size: 10, bold: r === total.number };
      cell.alignment = { vertical: "middle", horizontal: typeof cell.value === "number" || (cell.value && typeof cell.value === "object") ? "center" : "left", wrapText: true };
      cell.border = border;
    });
  }
  sheet.pageSetup.printArea = `A1:V${total.number}`;
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = options.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
