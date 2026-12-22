import type { Customer } from "@/features/customers/types/customer.types";
import type { Project } from "@/features/projects/types/project.types";
import { GI_HEADERS, GI_NUMBER_KEYS, giRow, type GiRow } from "./gi";
import { paperDate, projectValues } from "./resolve";

/** Column widths of the client's INDIVIDUAL sheet (A:R). */
const WIDTHS = [20.6, 17.9, 25.7, 56.1, 11.0, 12.4, 11.9, 12.4, 12.4, 11.9, 11.6, 8.4, 13.0, 9.3, 9.7, 13.1, 11.4, 11.0];

/** A logo as base64 PNG / JPEG for exceljs (data URL or fetched); undefined when it can't be read. */
export async function logoImage(url: string | undefined): Promise<{ base64: string; extension: "png" | "jpeg" } | undefined> {
  if (!url) return undefined;
  try {
    const dataUrl = url.startsWith("data:")
      ? url
      : await fetch(url)
          .then((response) => (response.ok ? response.blob() : Promise.reject(new Error("logo"))))
          .then((blob) => new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          }));
    const match = dataUrl.match(/^data:image\/(png|jpe?g);base64,(.*)$/);
    return match ? { base64: match[2], extension: match[1] === "png" ? "png" : "jpeg" } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The client's "INDIVIDUAL SUMMARY SHEET" as an Excel workbook, laid out as their sheet: MECON logo
 * (A1:B6) | header lines (C1:M6) | client logo (N1:R6), the title line, the columns, one row per
 * customer and a TOTAL row of SUM formulas (TOTAL= over A:G). A4 landscape.
 */
export async function downloadGiSheet(options: { sheetNo: string; customers: Customer[]; project?: Project; fileName: string }) {
  return downloadGiSheetRows({ ...options, rows: options.customers.map((customer) => giRow(customer, { paperDate })) });
}

/** The same sheet from rows already worked out (Client Billing → GI & Laying). */
export async function downloadGiSheetRows(options: { sheetNo: string; rows: GiRow[]; project?: Project; fileName: string }) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("INDIVIDUAL", { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = WIDTHS.map((width) => ({ width }));
  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const settings = options.project?.reportSettings?.values ?? {};
  const dated = (date?: string) => (date ? ` DATED ${date}` : "");
  const lines = [
    `CLIENT               : ${options.project?.client ?? ""}`,
    `CONSULTANT   : ${options.project?.consultant ?? ""}`,
    `CONTRACTOR   : ${options.project?.contractor ?? ""}`,
    `LOA NO & DATE ${settings.loaNumber ?? ""}${dated(settings.loaDate)}`,
    `RO NO & DATE ${settings.roNumber ?? ""}${dated(settings.roDate)}`,
    `INDIVIDUAL SUMMARY SHEET-${options.sheetNo}`,
  ];
  lines.forEach((text, index) => {
    const r = index + 1;
    sheet.getRow(r).height = r === 6 ? 19.5 : 16.5;
    sheet.mergeCells(r, 3, r, 13);
    const cell = sheet.getCell(r, 3);
    cell.value = text;
    cell.font = { name: "Calibri", bold: true, size: r === 6 ? 13 : 11 };
    cell.alignment = { horizontal: r === 6 ? "center" : "left", vertical: "middle" };
    for (let c = 3; c <= 13; c++) sheet.getCell(r, c).border = border;
  });
  sheet.mergeCells(1, 1, 6, 2);
  sheet.mergeCells(1, 14, 6, 18);
  // The logo boxes are framed, as on the client's sheet.
  for (let r = 1; r <= 6; r++) for (const c of [1, 2, 14, 15, 16, 17, 18]) sheet.getCell(r, c).border = border;
  const images = projectValues(options.project).images;
  const [left, right] = await Promise.all([logoImage(images.consultantLogo ?? "/report-logos/mecon.png"), logoImage(images.clientLogo ?? "/report-logos/pbgpl.png")]);
  // exceljs takes fractional cell anchors at runtime; its types only list full Anchor objects.
  type ImageRange = Parameters<typeof sheet.addImage>[1];
  if (left) sheet.addImage(workbook.addImage(left), { tl: { col: 0.1, row: 0.1 }, br: { col: 1.9, row: 5.9 }, editAs: "oneCell" } as unknown as ImageRange);
  if (right) sheet.addImage(workbook.addImage(right), { tl: { col: 13.3, row: 0.3 }, br: { col: 17.7, row: 5.7 }, editAs: "oneCell" } as unknown as ImageRange);

  sheet.getRow(7).height = 16.2;
  sheet.mergeCells(7, 1, 7, 18);
  const title = sheet.getCell(7, 1);
  title.value = `SUMMARY OF LAYING & GI  - 1/2"/3/4"/1" GI PIPE LINE`;
  title.font = { name: "Calibri", bold: true, size: 11 };
  title.alignment = { horizontal: "center", vertical: "middle" };
  title.border = border;

  const head = sheet.getRow(8);
  head.values = [...GI_HEADERS];
  head.height = 96;
  head.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: "Calibri", bold: true, size: 10 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = border;
  });

  const first = 9;
  options.rows.forEach((row, index) => {
    const excelRow = sheet.getRow(first + index);
    // A meter / TR no. of digits only goes in as a number (no "number stored as text" marks).
    const digits = (value: string) => (/^\d{1,15}$/.test(value.trim()) ? Number(value.trim()) : value);
    excelRow.values = [row.reportNo, digits(row.bpNo), row.name, row.locality, digits(row.meterNo), row.installationDate, row.commissioningDate, ...GI_NUMBER_KEYS.map((key) => row[key])];
    excelRow.height = 15;
    excelRow.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = { name: "Calibri", size: 10 };
      // One line per customer as the client's sheet (no wrapping into the rows below);
      // quantities with two decimals (0.10, 3.00), left-aligned as theirs.
      const quantity = column >= 8;
      cell.alignment = { horizontal: "left", vertical: "middle", wrapText: false };
      if (quantity) cell.numFmt = "0.00";
      cell.border = border;
    });
  });
  const last = first + options.rows.length - 1;
  const totalRow = sheet.getRow(last + 1);
  const letters = ["H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R"];
  totalRow.values = ["TOTAL=", null, null, null, null, null, null, ...letters.map((column) => (options.rows.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0))];
  totalRow.height = 41.25;
  sheet.mergeCells(totalRow.number, 1, totalRow.number, 7);
  totalRow.eachCell({ includeEmpty: true }, (cell, column) => {
    cell.font = { name: "Calibri", bold: true, size: 14 };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    if (column >= 8) cell.numFmt = "0.00";
    cell.border = border;
  });
  // As the client's sheet: the commissioning date column (G) is kept but hidden, the header row has
  // Excel's filter buttons, and the TOTAL row is shaded.
  sheet.getColumn(7).hidden = true;
  sheet.autoFilter = { from: { row: 8, column: 1 }, to: { row: 8, column: 18 } };
  totalRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F1" } };
  });
  sheet.pageSetup.printArea = `A1:R${totalRow.number}`;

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
