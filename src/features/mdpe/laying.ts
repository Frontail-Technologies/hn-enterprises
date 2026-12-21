import type { Project } from "@/features/projects/types/project.types";
import type { ReportData, ReportLayout } from "@/features/report-templates/layout/types";
import { paperDate, projectValues } from "@/features/report-templates/layout/resolve";
import { profileRows, shotFigures } from "./hdd";
import type { HddShot, MdpeLine, MdpeLineWithShots, MdpePipeSize } from "./types";

/**
 * The client's mm-wise measurement sheets ("32MM LAYING", "63MM COMMISNING"... in the SAP BILL
 * workbook): one row per HDD shot of that pipe size laid in the period, with the fittings
 * counted from the shot's stations, and a TOTAL row. The COMMISNING sheet is the same table
 * under the testing / commissioning title.
 */
export type LayingKind = "laying" | "commissioning";

export type LayingRow = {
  date: string;
  sortDate: string;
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

export type LayingOptions = { size: MdpePipeSize; kind: LayingKind; from?: string; to?: string; sheetNo: string; billNo: string };

const round = (value: number) => Math.round(value * 100) / 100;

function shotRow(line: MdpeLine, shot: HddShot): LayingRow {
  const rows = profileRows(shot.rods ?? [], Number(shot.rodLengthMetres) || 3);
  const typed = Number(shot.params?.drillingLength);
  const hdd = Number.isFinite(typed) && typed > 0 ? typed : shotFigures(rows).drillingLength;
  const stations = shot.plan?.stations ?? [];
  const count = (mark: string) => stations.filter((station) => station.mark === mark).length;
  return {
    date: paperDate(shot.date),
    sortDate: shot.date ?? "",
    location: [line.name, line.area || line.location].filter(Boolean).join(","),
    reportNo: shot.sheet?.reportNo || shot.sheet?.drawingNo || `${line.name} / ${shot.shotNo}`,
    openCut: 0,
    hdd: round(hdd),
    coupler: count("coupler"),
    tee: count("tee"),
    saddle: count("saddle"),
    endcap: count("endcap"),
    pcc: 0,
  };
}

/** The shots of `size` (the shot's size, else its line's) dated inside the period, oldest first. */
export function layingRows(lines: MdpeLineWithShots[], options: Pick<LayingOptions, "size" | "from" | "to">): LayingRow[] {
  const rows: LayingRow[] = [];
  for (const line of lines) {
    for (const shot of line.shots ?? []) {
      const size = shot.pipeSize || line.pipeSize;
      if (size !== options.size) continue;
      const date = (shot.date ?? "").slice(0, 10);
      if (options.from && date && date < options.from) continue;
      if (options.to && date && date > options.to) continue;
      rows.push(shotRow(line, shot));
    }
  }
  return rows.sort((a, b) => a.sortDate.localeCompare(b.sortDate) || a.reportNo.localeCompare(b.reportNo));
}

export const LAYING_NUMBER_KEYS = ["openCut", "hdd", "coupler", "tee", "saddle", "endcap", "pcc"] as const;

export function layingTotals(rows: LayingRow[]) {
  return Object.fromEntries(LAYING_NUMBER_KEYS.map((key) => [key, round(rows.reduce((acc, row) => acc + row[key], 0))])) as Record<(typeof LAYING_NUMBER_KEYS)[number], number>;
}

export const layingTitle = (options: Pick<LayingOptions, "size" | "kind">) =>
  options.kind === "laying" ? `SUMMARY OF LAYING/TESTING/COMMISNING - ${options.size}MM PE PIPE` : `SUMMARY OF TESTING/COMMISNING - ${options.size}MM PE PIPE`;

const cell = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));

/** Widths (% of the page) of the sheet's columns A:K. */
const W = { sno: 5, date: 10, location: 25, reportNo: 16, openCut: 8, hdd: 8, fitting: 5, pcc: 8 };

/** The printed sheet: header lines, the two-row column header, the rows, TOTAL. A4 landscape. */
export function layingLayout(rows: LayingRow[], options: LayingOptions): ReportLayout {
  const totals = layingTotals(rows);
  const head = (w: number, text: string) => ({ w, text, bold: true, align: "center" as const });
  const body = rows.map((row, index) => ({
    h: 15,
    cells: [
      { w: W.sno, text: String(index + 1), align: "center" as const },
      { w: W.date, text: row.date, align: "center" as const },
      { w: W.location, text: row.location },
      { w: W.reportNo, text: row.reportNo, align: "center" as const },
      ...LAYING_NUMBER_KEYS.map((key) => ({ w: key === "openCut" || key === "hdd" ? W.openCut : key === "pcc" ? W.pcc : W.fitting, text: cell(row[key]), align: "center" as const })),
    ],
  }));
  return {
    pages: [
      {
        landscape: true,
        fontSize: 8,
        rowH: 14,
        blocks: [
          {
            type: "grid",
            plain: true,
            rows: [
              { h: 13, cells: [{ w: 100, text: "CLIENT                : {{project.client}}", bold: true }] },
              { h: 13, cells: [{ w: 100, text: "CONSULTANT   : {{project.consultant}}", bold: true }] },
              { h: 13, cells: [{ w: 100, text: "CONTRACTOR   : {{project.contractor}}", bold: true }] },
              { h: 13, cells: [{ w: 100, text: "RO NO/ DATE   : {{settings.roNumber}}  {{settings.roDated}}", bold: true }] },
              { h: 13, cells: [{ w: 100, text: "LOA NO/DATE  : {{settings.loaNumber}}  {{settings.loaDated}}", bold: true }] },
              { h: 16, cells: [{ w: 100, text: layingTitle(options), bold: true, align: "center", size: 9.5 }] },
              { h: 14, cells: [{ w: 50, text: options.billNo, bold: true }, { w: 50, text: `MEASUREMENT SHEET - ${options.sheetNo}`, bold: true }] },
            ],
          },
          {
            type: "grid",
            rows: [
              {
                h: 15,
                cells: [
                  { w: W.sno, stack: [{ cells: [head(100, "S.NO")] }], bold: true },
                  { w: W.date, stack: [{ cells: [head(100, "LAYING DATE")] }] },
                  { w: W.location, stack: [{ cells: [head(100, "LOCATION")] }] },
                  { w: W.reportNo, stack: [{ cells: [head(100, "REPORT NO")] }] },
                  { w: W.openCut, stack: [{ cells: [head(100, "OPEN CUT")] }, { cells: [head(100, `${options.size} MM`)] }] },
                  { w: W.hdd, stack: [{ cells: [head(100, "HDD")] }] },
                  {
                    w: W.fitting * 4,
                    stack: [
                      { cells: [head(100, `SUMMARY OF FITTINGS ${options.size}MM`)] },
                      { cells: [head(25, "CUPLER"), head(25, "TEE"), head(25, "SADDLE"), head(25, "ENDCAP")] },
                    ],
                  },
                  { w: W.pcc, stack: [{ cells: [head(100, "RESTORATION")] }, { cells: [head(100, "PCC")] }] },
                ],
              },
              ...body,
              {
                h: 15,
                cells: [
                  { w: W.sno + W.date + W.location + W.reportNo, text: "TOTAL", bold: true },
                  ...LAYING_NUMBER_KEYS.map((key) => ({ w: key === "openCut" || key === "hdd" ? W.openCut : key === "pcc" ? W.pcc : W.fitting, text: cell(totals[key]), bold: true, align: "center" as const })),
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

export function layingData(project: Project | undefined): ReportData {
  const base = projectValues(project);
  return { values: base.values, lists: {}, images: base.images };
}

/** The same sheet as an Excel workbook, with SUM formulas in the TOTAL row. */
export async function downloadLayingSheet(rows: LayingRow[], options: LayingOptions & { project?: Project; fileName: string }) {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const name = `${options.size}MM ${options.kind === "laying" ? "LAYING" : "COMMISNING"}`;
  const sheet = workbook.addWorksheet(name, { pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = [6, 12, 34, 18, 10, 10, 9, 9, 9, 9, 9].map((width) => ({ width }));
  const settings = options.project?.reportSettings?.values ?? {};
  const dated = (no?: string, date?: string) => [no, date ? `DATED ${date}` : ""].filter(Boolean).join(" ");
  const lines = [
    `CLIENT                : ${options.project?.client ?? ""}`,
    `CONSULTANT   : ${options.project?.consultant ?? ""}`,
    `CONTRACTOR   : ${options.project?.contractor ?? ""}`,
    `RO NO/ DATE   : ${dated(settings.roNumber, settings.roDate)}`,
    `LOA NO/DATE  : ${dated(settings.loaNumber, settings.loaDate)}`,
  ];
  for (const text of lines) {
    const row = sheet.addRow([null, null, text]);
    row.getCell(3).font = { name: "Arial", bold: true, size: 10 };
  }
  sheet.addRow([]);
  const title = sheet.addRow([layingTitle(options)]);
  sheet.mergeCells(title.number, 1, title.number, 11);
  title.getCell(1).font = { name: "Arial", bold: true, size: 11 };
  title.getCell(1).alignment = { horizontal: "center" };
  const bill = sheet.addRow([options.billNo, null, null, `MEASUREMENT SHEET - ${options.sheetNo}`]);
  bill.getCell(1).font = { name: "Arial", bold: true, size: 10 };
  bill.getCell(4).font = { name: "Arial", bold: true, size: 10 };

  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const h1 = sheet.addRow(["S.NO", "LAYING DATE", "LOCATION", "REPORT NO", "OPEN CUT ", "HDD", `SUMMARY OF FITTINGS ${options.size}MM `, null, null, null, "RESTORATION"]);
  const h2 = sheet.addRow([null, null, null, null, `${options.size} MM`, null, "CUPLER", "TEE", "SADDLE", "ENDCAP", "PCC"]);
  for (const [a, b] of [[1, 1], [2, 2], [3, 3], [4, 4], [6, 6]]) sheet.mergeCells(h1.number, a, h2.number, b);
  sheet.mergeCells(h1.number, 7, h1.number, 10);
  for (const row of [h1, h2]) {
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", bold: true, size: 9 };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = border;
    });
  }
  const first = h2.number + 1;
  rows.forEach((row, index) => {
    sheet.addRow([index + 1, row.date, row.location, row.reportNo, ...LAYING_NUMBER_KEYS.map((key) => row[key])]);
  });
  const last = first + rows.length - 1;
  const total = sheet.addRow(["TOTAL", null, null, null, ...["E", "F", "G", "H", "I", "J", "K"].map((column) => (rows.length ? { formula: `SUM(${column}${first}:${column}${last})` } : 0))]);
  for (let r = first; r <= total.number; r++) {
    sheet.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Arial", size: 9, bold: r === total.number };
      cell.alignment = { vertical: "middle", horizontal: typeof cell.value === "string" && cell.value !== "TOTAL" && /[A-Za-z]/.test(cell.value) && !/^\d/.test(cell.value) ? "left" : "center", wrapText: true };
      cell.border = border;
    });
  }
  sheet.pageSetup.printArea = `A1:K${total.number}`;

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
