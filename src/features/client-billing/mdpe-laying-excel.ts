import type { Project } from "@/features/projects/types/project.types";
import { logoImage } from "@/features/report-templates/layout/gi-excel";
import { projectValues } from "@/features/report-templates/layout/resolve";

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
const GREEN = "FF92D050";
const thin = { style: "thin" as const };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };

/** yyyy-mm-dd -> dd.mm.yy, as the client's laying sheets. */
const shortDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y.slice(2)}` : iso;
};
/** yyyy-mm-dd or dd.mm.yyyy -> dd.mm.yyyy */
const headerDate = (value: string | undefined) => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d && y.length === 4 ? `${d}.${m}.${y}` : value;
};

/** Excel column width (characters) in pixels. */
const columnPx = (width: number) => Math.round(width * 7 + 5);

type Logo = { base64: string; extension: "png" | "jpeg"; width: number; height: number };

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

/**
 * The client's "32MM LAYING" / "32MM COMMISNING" sheets in one workbook, one sheet per size and stage:
 * logos and the project header, the sheet title, RA bill no. / measurement sheet no., their two-row
 * heading (OPEN CUT / HDD over the size, SUMMARY OF FITTINGS, RESTORATION PCC), one row per HDD shot
 * and the green TOTAL row of SUM formulas.
 */
export async function downloadLayingSheets(options: { sheets: LayingSheet[]; project?: Project; raNo: string; sheetNo: string; fileName: string }) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const project = options.project;
  const settings = project?.reportSettings?.values ?? {};
  const images = projectValues(project).images;
  const [left, right] = await Promise.all([withSize(await logoImage(images.consultantLogo ?? "/report-logos/mecon.png")), withSize(await logoImage(images.clientLogo ?? "/report-logos/pbgpl.png"))]);
  const headerLines = [
    `CLIENT              : ${project?.client ?? ""}`,
    `CONSULTANT   : ${project?.consultant ?? ""}`,
    `CONTRACTOR   : ${project?.contractor ?? ""}`,
    `RO NO/ DATE   : ${[settings.roNumber, headerDate(settings.roDate)].filter(Boolean).join(", ")}`,
    `LOA NO/DATE  : ${[settings.loaNumber, headerDate(settings.loaDate)].filter(Boolean).join(", ")}`,
    "",
  ];

  for (const data of options.sheets) {
    const commissioning = data.stage === "commissioning";
    const sheet = workbook.addWorksheet(`${data.size}MM ${commissioning ? "COMMISNING" : "LAYING"}`, {
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.columns = WIDTHS.map((width) => ({ width }));
    const style = (row: number, col: number, font: { bold?: boolean; size?: number } = {}, align: "left" | "center" = "center") => {
      const cell = sheet.getCell(row, col);
      cell.font = { name: "Calibri", size: font.size ?? 10, bold: font.bold };
      cell.alignment = { horizontal: align, vertical: "middle", wrapText: true };
      cell.border = BORDER;
      return cell;
    };

    // Rows 1-6: logo | header lines | logo
    headerLines.forEach((text, index) => {
      const r = index + 1;
      sheet.getRow(r).height = 17;
      sheet.mergeCells(r, 3, r, 10);
      style(r, 3, { bold: true, size: 11 }, "left").value = text;
      for (let c = 3; c <= 10; c++) sheet.getCell(r, c).border = BORDER;
    });
    sheet.mergeCells(1, 1, 6, 2);
    style(1, 1);
    sheet.mergeCells(1, 11, 6, 11);
    style(1, 11);
    // Each logo keeps its shape, fitted in its box (A:B and K over rows 1-6) and centred.
    type ImageRange = Parameters<typeof sheet.addImage>[1];
    const place = (logo: Logo | undefined, firstCol: number, boxWidth: number) => {
      if (!logo) return;
      const boxHeight = 6 * 17 * (96 / 72) - 8;
      const scale = Math.min((boxWidth - 8) / logo.width, boxHeight / logo.height);
      const width = Math.round(logo.width * scale);
      const height = Math.round(logo.height * scale);
      const pxPerCol = boxWidth / (firstCol === 0 ? 2 : 1);
      sheet.addImage(workbook.addImage(logo), {
        tl: { col: firstCol + (boxWidth - width) / 2 / pxPerCol, row: (boxHeight + 8 - height) / 2 / (17 * (96 / 72)) },
        ext: { width, height },
        editAs: "oneCell",
      } as unknown as ImageRange);
    };
    place(left, 0, columnPx(WIDTHS[0]) + columnPx(WIDTHS[1]));
    place(right, 10, columnPx(WIDTHS[10]));

    // Row 7: title; row 8: RA bill no. | measurement sheet
    sheet.getRow(7).height = 19;
    sheet.mergeCells(7, 1, 7, 11);
    style(7, 1, { bold: true, size: 11 }).value = `SUMMARY OF LAYING/TESTING/COMMISNING - ${data.size}MM PE PIPE LINE`;
    sheet.getRow(8).height = 19;
    sheet.mergeCells(8, 1, 8, 4);
    style(8, 1, { bold: true, size: 12 }).value = options.raNo;
    sheet.mergeCells(8, 5, 8, 11);
    style(8, 5, { bold: true, size: 12 }).value = `MEASUREMENT SHEET - ${options.sheetNo}`;

    // Rows 9-10: the two-row heading
    // Row 10 holds Excel's filter buttons (bottom-right of each cell): it is taller and its text sits
    // at the top, so the buttons never cover "32 MM", CUPLER, SADDLE...
    sheet.getRow(9).height = 18;
    sheet.getRow(10).height = 32;
    const both = (col: number, text: string) => {
      sheet.mergeCells(9, col, 10, col);
      style(9, col, { bold: true }).value = text;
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
    for (let c = 1; c <= 4; c++) sheet.getCell(9, c).alignment = { horizontal: "center", vertical: "top", wrapText: true };

    // One row per shot
    const first = 11;
    data.rows.forEach((item, index) => {
      const r = first + index;
      const values = [index + 1, shortDate(item.date), item.location, item.reportNo, item.openCut, item.hdd, item.coupler, item.tee, item.saddle, item.endcap, item.pcc];
      values.forEach((value, c) => {
        const cell = style(r, c + 1, {}, c === 2 ? "left" : c >= 4 ? "center" : "left");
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
