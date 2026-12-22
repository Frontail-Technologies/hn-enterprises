import type { Workbook, Worksheet } from "exceljs";
import type { Project } from "@/features/projects/types/project.types";
import { logoImage } from "@/features/report-templates/layout/gi-excel";
import { projectValues } from "@/features/report-templates/layout/resolve";

/**
 * What the client's measurement sheets share (LAYING / COMMISNING, MARKER SUMMARY...): the logo |
 * header lines | logo block, the sheet title, the RA bill no. | MEASUREMENT SHEET line, Calibri cells
 * with thin borders, the green TOTAL row, and the download.
 */

const thin = { style: "thin" as const };
export const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
export const GREEN = "FF92D050";

type Logo = { base64: string; extension: "png" | "jpeg"; width: number; height: number };
export type SheetHeader = { lines: string[]; left?: Logo; right?: Logo };

/** Excel column width (characters) in pixels. */
const columnPx = (width: number) => Math.round(width * 7 + 5);

/** yyyy-mm-dd or dd.mm.yyyy -> dd.mm.yyyy */
const headerDate = (value: string | undefined) => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d && y.length === 4 ? `${d}.${m}.${y}` : value;
};

/** yyyy-mm-dd -> dd.mm.yy, as the client's measurement sheets. */
export const sheetDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y.slice(2)}` : iso;
};

/** The logo with its pixel size (to keep its shape in the sheet). */
async function withSize(image: { base64: string; extension: "png" | "jpeg" } | undefined): Promise<Logo | undefined> {
  if (!image) return undefined;
  const size = await new Promise<{ width: number; height: number }>((resolve) => {
    const element = new Image();
    element.onload = () => resolve({ width: element.naturalWidth || 1, height: element.naturalHeight || 1 });
    element.onerror = () => resolve({ width: 1, height: 1 });
    element.src = `data:image/${image.extension};base64,${image.base64}`;
  });
  return { ...image, ...size };
}

/** The project's header lines (client, consultant, contractor, RO / LOA from Project → Reports) and logos. */
export async function loadSheetHeader(project?: Project): Promise<SheetHeader> {
  const settings = project?.reportSettings?.values ?? {};
  const images = projectValues(project).images;
  const [left, right] = await Promise.all([withSize(await logoImage(images.consultantLogo ?? "/report-logos/mecon.png")), withSize(await logoImage(images.clientLogo ?? "/report-logos/pbgpl.png"))]);
  return {
    left,
    right,
    lines: [
      `CLIENT              : ${project?.client ?? ""}`,
      `CONSULTANT   : ${project?.consultant ?? ""}`,
      `CONTRACTOR   : ${project?.contractor ?? ""}`,
      `RO NO/ DATE   : ${[settings.roNumber, headerDate(settings.roDate)].filter(Boolean).join(", ")}`,
      `LOA NO/DATE  : ${[settings.loaNumber, headerDate(settings.loaDate)].filter(Boolean).join(", ")}`,
      "",
    ],
  };
}

/** Calibri cell with a thin border (and its font / alignment). */
export function styler(sheet: Worksheet) {
  return (row: number, col: number, font: { bold?: boolean; size?: number } = {}, align: "left" | "center" = "center") => {
    const cell = sheet.getCell(row, col);
    cell.font = { name: "Calibri", size: font.size ?? 10, bold: font.bold };
    cell.alignment = { horizontal: align, vertical: "middle", wrapText: true };
    cell.border = BORDER;
    return cell;
  };
}

/**
 * Rows 1-8 of a measurement sheet: logo (A:B) | header lines | logo (last column) over rows 1-6, the
 * title (row 7) and RA bill no. (A..raSpan) | MEASUREMENT SHEET (row 8). `widths` are the columns'.
 */
export function writeSheetTop(workbook: Workbook, sheet: Worksheet, header: SheetHeader, options: { widths: number[]; title: string; raNo: string; sheetNo: string; raSpan: number; rightText?: string }) {
  const last = options.widths.length;
  const style = styler(sheet);
  header.lines.forEach((text, index) => {
    const r = index + 1;
    sheet.getRow(r).height = 17;
    sheet.mergeCells(r, 3, r, last - 1);
    style(r, 3, { bold: true, size: 11 }, "left").value = text;
    for (let c = 3; c <= last - 1; c++) sheet.getCell(r, c).border = BORDER;
  });
  sheet.mergeCells(1, 1, 6, 2);
  style(1, 1);
  sheet.mergeCells(1, last, 6, last);
  style(1, last);
  // Each logo keeps its shape, fitted in its box and centred.
  type ImageRange = Parameters<typeof sheet.addImage>[1];
  const rowPx = 17 * (96 / 72);
  const place = (logo: Logo | undefined, firstCol: number, columns: number[]) => {
    if (!logo) return;
    const boxWidth = columns.reduce((sum, width) => sum + columnPx(width), 0);
    const boxHeight = 6 * rowPx - 8;
    const scale = Math.min((boxWidth - 8) / logo.width, boxHeight / logo.height);
    const width = Math.round(logo.width * scale);
    const height = Math.round(logo.height * scale);
    sheet.addImage(workbook.addImage(logo), {
      tl: { col: firstCol + (boxWidth - width) / 2 / (boxWidth / columns.length), row: (boxHeight + 8 - height) / 2 / rowPx },
      ext: { width, height },
      editAs: "oneCell",
    } as unknown as ImageRange);
  };
  place(header.left, 0, options.widths.slice(0, 2));
  place(header.right, last - 1, options.widths.slice(last - 1));

  sheet.getRow(7).height = 19;
  sheet.mergeCells(7, 1, 7, last);
  style(7, 1, { bold: true, size: 11 }).value = options.title;
  sheet.getRow(8).height = 19;
  sheet.mergeCells(8, 1, 8, options.raSpan);
  style(8, 1, { bold: true, size: 12 }).value = options.raNo;
  sheet.mergeCells(8, options.raSpan + 1, 8, last);
  style(8, options.raSpan + 1, { bold: true, size: 12 }).value = options.rightText ?? `MEASUREMENT SHEET - ${options.sheetNo}`;
  for (const col of [1, options.raSpan + 1]) sheet.getCell(8, col).alignment = { horizontal: "center", vertical: "middle", wrapText: false };
}

export async function saveWorkbook(workbook: Workbook, fileName: string) {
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

export async function newWorkbook() {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  return new ExcelJS.Workbook();
}
