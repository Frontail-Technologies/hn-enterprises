import { newWorkbook, saveWorkbook } from "@/features/client-billing/client-sheet";
import { apiRequest } from "@/lib/api-client";
import { customersApi } from "../api/customers.api";
import type { Customer } from "../types/customer.types";
import { cellText, headerKey, toIsoDate, type GcImportResult } from "./gc-import";

/**
 * Project → GI & Laying → Import. Reads the client's INDIVIDUAL SUMMARY SHEET (summary of laying &
 * GI) or our template (headers found by name, in any order), one row per customer by TR / BP no.; a
 * blank cell leaves the value as it is.
 */
export type GiImportRow = {
  row: number;
  bpNo: string;
  name?: string;
  reportNo?: string;
  meterNo?: string;
  installationDate?: string;
  commissioningDate?: string;
  giHalf?: string;
  giThreeQuarter?: string;
  giOne?: string;
  isolationHalf?: string;
  isolationThreeQuarter?: string;
  isolationOne?: string;
  applianceHalf?: string;
  reg6to100?: string;
  reg6to21?: string;
  reg100to21?: string;
  warningPlate?: string;
};
type Field = Exclude<keyof GiImportRow, "row">;
export type GiImportResult = GcImportResult;

/** The template's columns, as the client's sheet names them. */
const COLUMNS: { field: Field; header: string; width: number; date?: boolean }[] = [
  { field: "reportNo", header: "REPORT NO", width: 18 },
  { field: "bpNo", header: "TR. NO.", width: 16 },
  { field: "name", header: "COSTOMER NAME", width: 26 },
  { field: "meterNo", header: "METER NO", width: 13 },
  { field: "installationDate", header: "INSTALLATION DATE", width: 13, date: true },
  { field: "commissioningDate", header: "COMMISNING DATE", width: 13, date: true },
  { field: "giHalf", header: "TOTAL GI PIPE 1/2''", width: 10 },
  { field: "giThreeQuarter", header: "GI PIPE 3/4''", width: 10 },
  { field: "giOne", header: "GI PIPE 1''", width: 10 },
  { field: "isolationHalf", header: "ISOLATION VALVE 1/2''", width: 11 },
  { field: "isolationThreeQuarter", header: "ISOLATION VALVE 3/4''", width: 11 },
  { field: "isolationOne", header: "ISOLATION VALVE 1''", width: 11 },
  { field: "applianceHalf", header: "APPLIANCE VALVE 1/2", width: 11 },
  { field: "reg6to100", header: "REGULATOR 6BAR-100MBAR", width: 12 },
  { field: "reg6to21", header: "REGULATOR 6BAR-21MBAR", width: 12 },
  { field: "reg100to21", header: "REGULATOR 100MBAR-21MBAR", width: 12 },
  { field: "warningPlate", header: "WARNING PLATE", width: 10 },
];

/** Header names (letters and digits only) for each field: ours, the client's and their spellings. */
const ALIASES: Record<string, Field> = {
  TRNO: "bpNo", TRBPNO: "bpNo", BPNO: "bpNo", TRBPNUMBER: "bpNo", TRNUMBER: "bpNo",
  COSTOMERNAME: "name", CUSTOMERNAME: "name", NAME: "name",
  REPORTNO: "reportNo", GIREPORTNO: "reportNo", REPORTNOGI: "reportNo",
  METERNO: "meterNo", METERNUMBER: "meterNo",
  INSTALLATIONDATE: "installationDate",
  COMMISNINGDATE: "commissioningDate", COMMISSIONINGDATE: "commissioningDate", COMISSNINGDATE: "commissioningDate", COMISSIONINGDATE: "commissioningDate",
  TOTALGIPIPE12: "giHalf", GIPIPE12: "giHalf", TOTALGIPIPEHALFINCH: "giHalf",
  GIPIPE34: "giThreeQuarter", GIPIPE1: "giOne",
  ISOLATIONVALVE12: "isolationHalf", ISOLATIONVALVE34: "isolationThreeQuarter", ISOLATIONVALVE1: "isolationOne",
  APPLIANCEVALVE12: "applianceHalf",
  REGULATOR6BAR100MBAR: "reg6to100", REGULATOR6BAR21MBAR: "reg6to21", REGULATOR100MBAR21MBAR: "reg100to21",
  WARNINGPLATE: "warningPlate",
};

export type GiReadResult = { sheet: string; rows: GiImportRow[]; skipped: number };

/** Reads the first sheet whose header (within its first 15 rows) has TR no. and a GI pipe column. */
export async function readGiWorkbook(file: File): Promise<GiReadResult> {
  const workbook = await newWorkbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  for (const sheet of workbook.worksheets) {
    for (let headerRow = 1; headerRow <= Math.min(15, sheet.rowCount); headerRow += 1) {
      const map = new Map<number, Field>();
      sheet.getRow(headerRow).eachCell((cell, col) => {
        const field = ALIASES[headerKey(cellText(cell.value))];
        if (field && ![...map.values()].includes(field)) map.set(col, field);
      });
      const fields = [...map.values()];
      if (!fields.includes("bpNo") || !fields.some((field) => field.startsWith("gi"))) continue;
      const rows: GiImportRow[] = [];
      let skipped = 0;
      for (let index = headerRow + 1; index <= sheet.rowCount; index += 1) {
        const excel = sheet.getRow(index);
        const row: GiImportRow = { row: index, bpNo: "" };
        let any = false;
        for (const [col, field] of map) {
          const text = cellText(excel.getCell(col).value);
          if (!text) continue;
          any = true;
          row[field] = field.endsWith("Date") ? toIsoDate(text) : text;
        }
        if (!any) continue;
        // Header repeats, serial-number rows, totals: no BP no.
        if (!row.bpNo || /^\d{1,3}$/.test(row.bpNo) || /TOTAL/i.test(row.bpNo)) {
          skipped += 1;
          continue;
        }
        rows.push(row);
      }
      return { sheet: sheet.name, rows, skipped };
    }
  }
  throw new Error("No sheet with TR. NO. and GI pipe columns was found");
}

export const giImportApi = {
  run: (projectId: string, rows: GiImportRow[], dryRun: boolean) =>
    apiRequest<{ applied: number; rows: GiImportResult[] }>(`/customers/gi-import/${projectId}`, {
      method: "POST",
      // The name is only for reading in the file.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- rest-destructure is the omit
      body: JSON.stringify({ dryRun, rows: rows.map(({ name, ...row }) => row) }),
    }),
};

/** The template, filled with the project's customers and their GI data today (edit, then import). */
export async function downloadGiTemplate(projectId: string, projectName: string) {
  const { ids } = await customersApi.listMatchingIds({ projectId });
  const list: Customer[] = [];
  for (let start = 0; start < ids.length; start += 100) list.push(...(await customersApi.getByIds(ids.slice(start, start + 100))));
  const workbook = await newWorkbook();
  const sheet = workbook.addWorksheet("GI DATA", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  sheet.columns = COLUMNS.map((column) => ({ header: column.header, key: column.field, width: column.width }));
  const header = sheet.getRow(1);
  header.height = 42;
  header.eachCell((cell) => {
    cell.font = { bold: true, size: 10 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCE4D6" } };
    cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
  });
  const toDate = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : null);
  const number = (value?: string | number) => (value === "" || value == null ? null : Number.isFinite(Number(value)) ? Number(value) : value);
  for (const customer of list) {
    const gi = customer.giMeasurements;
    const valves = customer.valvesRegulators;
    const meter = customer.commissioningConversion as unknown as Record<string, string | undefined>;
    sheet.addRow({
      reportNo: customer.customerConnection.reportNoGi ?? "",
      bpNo: customer.customerConnection.trBpNo ?? "",
      name: customer.customerConnection.customerName ?? "",
      meterNo: meter.meterNo ?? "",
      installationDate: toDate(meter.installationDate),
      commissioningDate: toDate(meter.commissioningDate),
      giHalf: number(gi?.totalGiPipeHalfInch),
      giThreeQuarter: number(gi?.giPipeThreeQuarterInch),
      giOne: number(gi?.giPipeOneInch),
      isolationHalf: number(valves?.isolationValveHalfInch),
      isolationThreeQuarter: number(valves?.isolationValveThreeQuarterInch),
      isolationOne: number(valves?.isolationValveOneInch),
      applianceHalf: number(valves?.applianceValveHalfInch),
      reg6to100: number(valves?.regulator6BarTo100Mbar),
      reg6to21: number(valves?.regulator6BarTo21Mbar),
      reg100to21: number(valves?.regulator100MbarTo21Mbar),
      warningPlate: number(valves?.warningPlate),
    });
  }
  COLUMNS.forEach((column, index) => {
    if (column.date) sheet.getColumn(index + 1).numFmt = "dd.mm.yyyy";
  });
  sheet.getColumn(2).numFmt = "@";
  const help = workbook.addWorksheet("HOW TO FILL");
  help.getColumn(1).width = 110;
  [
    "GI DATA: one row per customer, found by TR. NO. (the TR / BP no.). Customer name is only for reading; it isn't imported.",
    "A blank cell leaves the customer's value as it is; a filled cell replaces it.",
    "Dates as dd.mm.yyyy (e.g. 10.03.2026). Quantities as numbers (GI pipe in metres, valves / regulators / plates as counts).",
    "The client's own INDIVIDUAL SUMMARY SHEET can be imported as it is too.",
  ].forEach((line, index) => {
    help.getCell(index + 1, 1).value = line;
  });
  await saveWorkbook(workbook, `${projectName.replace(/[^\w.-]+/g, "_")}-gi-data.xlsx`);
  return list.length;
}
