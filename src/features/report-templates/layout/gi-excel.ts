import type { Customer } from "@/features/customers/types/customer.types";
import type { Project } from "@/features/projects/types/project.types";
import { GI_HEADERS, GI_NUMBER_KEYS, giRow } from "./gi";
import { paperDate } from "./resolve";

/** Column widths of the client's INDIVIDUAL sheet (A:R). */
const WIDTHS = [17, 13, 24, 36, 11, 13, 13, 10, 9, 9, 10, 10, 10, 10, 11, 11, 12, 10];

/**
 * The client's "INDIVIDUAL SUMMARY SHEET" as an Excel workbook: the header lines, the sheet's
 * columns and a TOTAL row of SUM formulas, A4 landscape.
 */
export async function downloadGiSheet(options: { sheetNo: string; customers: Customer[]; project?: Project; fileName: string }) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("INDIVIDUAL", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = WIDTHS.map((width) => ({ width }));
  const settings = options.project?.reportSettings?.values ?? {};
  const dated = (no?: string, date?: string) => [no, date ? `DATED ${date}` : ""].filter(Boolean).join(" ");
  const lines = [
    `CLIENT               : ${options.project?.client ?? ""}`,
    `CONSULTANT   : ${options.project?.consultant ?? ""}`,
    `CONTRACTOR   : ${options.project?.contractor ?? ""}`,
    `LOA NO & DATE : ${dated(settings.loaNumber, settings.loaDate)}`,
    `RO NO & DATE : ${dated(settings.roNumber, settings.roDate)}`,
    `INDIVIDUAL SUMMARY SHEET-${options.sheetNo}`,
  ];
  for (const text of lines) {
    const row = sheet.addRow([null, null, text]);
    row.getCell(3).font = { name: "Arial", bold: true, size: 10 };
  }
  const title = sheet.addRow([`SUMMARY OF LAYING & GI  - 1/2"/3/4"/1" GI PIPE`]);
  sheet.mergeCells(title.number, 1, title.number, WIDTHS.length);
  title.getCell(1).font = { name: "Arial", bold: true, size: 11 };
  title.getCell(1).alignment = { horizontal: "center" };

  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const head = sheet.addRow([...GI_HEADERS]);
  head.height = 42;
  head.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: "Arial", bold: true, size: 9 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = border;
  });
  const first = head.number + 1;
  for (const customer of options.customers) {
    const row = giRow(customer, { paperDate });
    sheet.addRow([
      row.reportNo, row.bpNo, row.name, row.locality, row.meterNo, row.installationDate, row.commissioningDate,
      ...GI_NUMBER_KEYS.map((key) => row[key]),
    ]);
  }
  const last = first + options.customers.length - 1;
  const letters = ["H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R"];
  const total = sheet.addRow(["TOTAL=", null, null, null, null, null, null, ...letters.map((column) => (options.customers.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0))]);
  for (let r = first; r <= total.number; r++) {
    sheet.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", size: 9, bold: r === total.number };
      cell.alignment = { vertical: "middle", horizontal: typeof cell.value === "number" || (cell.value && typeof cell.value === "object") ? "center" : "left", wrapText: true };
      cell.border = border;
    });
  }
  sheet.pageSetup.printArea = `A1:R${total.number}`;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = options.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
