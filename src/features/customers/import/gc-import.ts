import type { CellValue } from "exceljs";
import { newWorkbook, saveWorkbook } from "@/features/client-billing/client-sheet";
import { apiRequest } from "@/lib/api-client";
import { customersApi } from "../api/customers.api";
import type { Customer } from "../types/customer.types";

/**
 * Project → Import GC data. Reads the client's "GC & Laying details" sheet or our template (headers
 * found by name, in any order), one row per customer by TR / BP no.; a blank cell leaves the value
 * as it is.
 */
export type GcImportRow = {
  row: number;
  bpNo: string;
  name?: string;
  reportNo?: string;
  meterNo?: string;
  mobile?: string;
  installationDate?: string;
  testingDate?: string;
  commissioningDate?: string;
  roadName?: string;
  mainPipeSize?: string;
  houseSide?: string;
  underGc?: string;
  aboveGc?: string;
  pipe32?: string;
  pipe63?: string;
  pipe90?: string;
  pipe125?: string;
  tfHalfInch?: string;
  tfOneInch?: string;
  pcc?: string;
  rcc?: string;
  paver?: string;
  malwa?: string;
  hardRock?: string;
};
type Field = Exclude<keyof GcImportRow, "row"> | "tfTotal";

export type GcImportResult = {
  row: number;
  bpNo: string;
  status: "update" | "no_changes" | "not_found" | "other_project" | "locked" | "duplicate";
  customerId?: string;
  customerName?: string;
  changes: string[];
};

/** The template's columns (the client's names where they have one) and what each fills. */
const COLUMNS: { field: Field; header: string; width: number; date?: boolean }[] = [
  { field: "bpNo", header: "TR. NO.", width: 16 },
  { field: "name", header: "COSTOMER NAME", width: 26 },
  { field: "reportNo", header: "REPORT NO", width: 12 },
  { field: "roadName", header: "LOCALITY", width: 24 },
  { field: "meterNo", header: "METER NO", width: 13 },
  { field: "mobile", header: "MOBILE NO", width: 14 },
  { field: "installationDate", header: "INSTALLATION DATE", width: 13, date: true },
  { field: "testingDate", header: "TESTING/PURGING DATE", width: 13, date: true },
  { field: "commissioningDate", header: "COMISSNING DATE", width: 13, date: true },
  { field: "underGc", header: "4MTR UNDER GC", width: 10 },
  { field: "aboveGc", header: "4MTR ABOUVE GC", width: 10 },
  { field: "pipe32", header: "32MM", width: 8 },
  { field: "pipe63", header: "63MM", width: 8 },
  { field: "pipe90", header: "90MM", width: 8 },
  { field: "pipe125", header: "125MM", width: 8 },
  { field: "tfHalfInch", header: 'TF 1/2"', width: 8 },
  { field: "tfOneInch", header: 'TF 1"', width: 8 },
  { field: "pcc", header: "PCC", width: 8 },
  { field: "rcc", header: "RCC/NALA CROSSING", width: 11 },
  { field: "paver", header: "PAVER BLOCKS", width: 10 },
  { field: "malwa", header: "MALWA", width: 8 },
  { field: "hardRock", header: "HARD ROCK", width: 9 },
  { field: "mainPipeSize", header: "MAIN PIPE SIZE (MM)", width: 11 },
  { field: "houseSide", header: "HOUSE SIDE", width: 16 },
];

/** Header names (letters and digits only) for each field: ours, the client's and their spellings. */
const ALIASES: Record<string, Field> = {
  TRNO: "bpNo", TRBPNO: "bpNo", BPNO: "bpNo", TRBPNUMBER: "bpNo", BPNUMBER: "bpNo", TRNUMBER: "bpNo", TRBP: "bpNo",
  COSTOMERNAME: "name", CUSTOMERNAME: "name", NAME: "name",
  REPORTNO: "reportNo", GCREPORTNO: "reportNo", REPORTNOGC: "reportNo",
  LOCALITY: "roadName", ROADLANENAME: "roadName", ROADNAME: "roadName", LANENAME: "roadName",
  METERNO: "meterNo", METERNUMBER: "meterNo",
  MOBILENO: "mobile", MOBILE: "mobile", MOBILENUMBER: "mobile",
  INSTALLATIONDATE: "installationDate",
  TESTINGPURGINGDATE: "testingDate", TESTINGPURGINGDA: "testingDate", TESTINGDATE: "testingDate", PURGINGDATE: "testingDate",
  COMISSNINGDATE: "commissioningDate", COMMISSIONINGDATE: "commissioningDate", COMISSIONINGDATE: "commissioningDate",
  "4MTRUNDERGC": "underGc", "4MUNDERGC": "underGc",
  "4MTRABOUVEGC": "aboveGc", "4MTRABOVEGC": "aboveGc", "4MABOVEGC": "aboveGc",
  "32MM": "pipe32", "63MM": "pipe63", "90MM": "pipe90", "125MM": "pipe125",
  TF12: "tfHalfInch", TFHALFINCH: "tfHalfInch", TF1: "tfOneInch", TFONEINCH: "tfOneInch", TF121: "tfTotal", TF: "tfTotal",
  PCC: "pcc",
  RCCNALACROSSING: "rcc", RCCNALACROSSHING: "rcc", RCC: "rcc",
  PAVERBLOCKS: "paver", PAVERBLOCK: "paver",
  MALWA: "malwa", MALUA: "malwa",
  HARDROCK: "hardRock", HARDROCKCUM: "hardRock",
  MAINPIPESIZE: "mainPipeSize", MAINPIPESIZEMM: "mainPipeSize",
  HOUSESIDE: "houseSide", HOUSESIDEONTHEDRAWING: "houseSide",
};
export const headerKey = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");

const iso = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
/** A cell as text: formulas give their result, rich text its words. */
export function cellText(value: CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) return iso(value);
  if (typeof value === "object") {
    if ("result" in value) return cellText((value as { result: CellValue }).result);
    if ("richText" in value) return (value as { richText: { text: string }[] }).richText.map((part) => part.text).join("");
    if ("text" in value) return String((value as { text: unknown }).text ?? "");
    if ("error" in value) return "";
  }
  return String(value).trim();
}
/** dd.mm.yyyy, dd/mm/yyyy, dd-mm-yyyy (or yyyy-mm-dd) → yyyy-mm-dd; anything else → "". */
export function toIsoDate(text: string) {
  const value = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (!match) return "";
  const [, d, m, y] = match;
  const year = y.length === 2 ? `20${y}` : y;
  if (Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31) return "";
  return `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

export type GcReadResult = { sheet: string; rows: GcImportRow[]; skipped: number; columns: string[] };

/** Reads the first sheet that has a TR / BP no. column within its first 15 rows. */
export async function readGcWorkbook(file: File): Promise<GcReadResult> {
  const workbook = await newWorkbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  for (const sheet of workbook.worksheets) {
    for (let headerRow = 1; headerRow <= Math.min(15, sheet.rowCount); headerRow += 1) {
      const map = new Map<number, Field>();
      sheet.getRow(headerRow).eachCell((cell, col) => {
        const field = ALIASES[headerKey(cellText(cell.value))];
        if (field && ![...map.values()].includes(field)) map.set(col, field);
      });
      if (![...map.values()].includes("bpNo")) continue;
      const rows: GcImportRow[] = [];
      let skipped = 0;
      for (let index = headerRow + 1; index <= sheet.rowCount; index += 1) {
        const excel = sheet.getRow(index);
        const row: GcImportRow = { row: index, bpNo: "" };
        let any = false;
        for (const [col, field] of map) {
          const text = cellText(excel.getCell(col).value);
          if (!text) continue;
          any = true;
          const value = field.endsWith("Date") ? toIsoDate(text) : text;
          // The client's REPORT NO is a running 1, 2, 3 (not the GC report no.): left out.
          if (field === "reportNo" && /^\d{1,3}$/.test(value)) continue;
          if (field === "tfTotal") {
            // The client's one TF column (1/2" and 1" together) goes in as TF 1/2".
            row.tfHalfInch ??= value;
            if (![...map.values()].includes("tfOneInch")) row.tfOneInch = "0";
          } else row[field] = value;
        }
        if (!any) continue;
        // Header repeats, the serial-number row under the header, totals: no BP no.
        if (!row.bpNo || /^\d{1,3}$/.test(row.bpNo)) {
          skipped += 1;
          continue;
        }
        rows.push(row);
      }
      return { sheet: sheet.name, rows, skipped, columns: [...map.values()] };
    }
  }
  throw new Error("No sheet with a TR / BP no. column (TR. NO.) was found");
}

export const gcImportApi = {
  run: (projectId: string, rows: GcImportRow[], dryRun: boolean) =>
    apiRequest<{ applied: number; rows: GcImportResult[] }>(`/customers/gc-import/${projectId}`, {
      method: "POST",
      // The name is only for reading in the file.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- rest-destructure is the omit
      body: JSON.stringify({ dryRun, rows: rows.map(({ name, ...row }) => row) }),
    }),
};

/** The template, filled with the project's customers and their GC data today (edit, then import). */
export async function downloadGcTemplate(projectId: string, projectName: string) {
  const { ids } = await customersApi.listMatchingIds({ projectId });
  const list: Customer[] = [];
  for (let start = 0; start < ids.length; start += 100) list.push(...(await customersApi.getByIds(ids.slice(start, start + 100))));
  const workbook = await newWorkbook();
  const sheet = workbook.addWorksheet("GC DATA", { views: [{ state: "frozen", ySplit: 1, xSplit: 2 }] });
  sheet.columns = COLUMNS.map((column) => ({ header: column.header, key: column.field, width: column.width }));
  const header = sheet.getRow(1);
  header.height = 32;
  header.eachCell((cell) => {
    cell.font = { bold: true, size: 10 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCE4D6" } };
    cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
  });
  const len = (customer: Customer, size: string) => customer.lmcPipelineWork.pipeRecords?.find((record) => record.pipeSize === size)?.lengthMetres ?? "";
  for (const customer of list) {
    const lmc = customer.lmcPipelineWork as unknown as Record<string, string | undefined>;
    const meter = customer.commissioningConversion as unknown as Record<string, string | undefined>;
    const records = customer.lmcPipelineWork.pipeRecords ?? [];
    const testing = records.map((record) => record.testingDate || record.purgingDate).filter(Boolean).sort().at(-1) ?? "";
    const toDate = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : null);
    const number = (value?: string | number) => (value === "" || value == null ? null : Number.isFinite(Number(value)) ? Number(value) : value);
    sheet.addRow({
      bpNo: customer.customerConnection.trBpNo ?? "",
      name: customer.customerConnection.customerName ?? "",
      reportNo: customer.customerConnection.reportNoGc ?? "",
      roadName: lmc.gcRoadName ?? "",
      meterNo: meter.meterNo ?? "",
      mobile: customer.customerConnection.mobileNo ?? "",
      installationDate: toDate(meter.installationDate),
      testingDate: toDate(testing),
      commissioningDate: toDate(meter.commissioningDate),
      underGc: number(lmc.fourMetresUnderGc),
      aboveGc: number(lmc.fourMetresAboveGc),
      pipe32: number(len(customer, "32 mm")),
      pipe63: number(len(customer, "63 mm")),
      pipe90: number(len(customer, "90 mm")),
      pipe125: number(len(customer, "125 mm")),
      tfHalfInch: number(lmc.tfHalfInch),
      tfOneInch: number(lmc.tfOneInch),
      pcc: number(lmc.pcc),
      rcc: number(lmc.rccNalaCrossing),
      paver: number(lmc.paverBlocks),
      malwa: number(lmc.malua),
      hardRock: number(lmc.hardRock),
      mainPipeSize: lmc.gcMainPipeSize ?? "",
      houseSide: lmc.gcHouseSide ?? "",
    });
  }
  COLUMNS.forEach((column, index) => {
    if (column.date) sheet.getColumn(index + 1).numFmt = "dd.mm.yyyy";
  });
  sheet.getColumn(1).numFmt = "@";
  // Guidance under the table's header, in a sheet of its own so the import ignores it.
  const help = workbook.addWorksheet("HOW TO FILL");
  help.getColumn(1).width = 110;
  [
    "GC DATA: one row per customer, found by TR. NO. (the TR / BP no.). Customer name is only for reading; it isn't imported.",
    "A blank cell leaves the customer's value as it is; a filled cell replaces it.",
    "Dates as dd.mm.yyyy (e.g. 10.03.2026). TESTING/PURGING DATE goes on the 32 / 63 / 90 / 125 mm pipes laid.",
    "4MTR UNDER GC + 4MTR ABOUVE GC = the 20 mm service; filling them marks GC done.",
    "HOUSE SIDE: Above the road / Below the road (for the GC drawing). MAIN PIPE SIZE: 32 / 63 / 90 / 125.",
    "The client's own GC sheet (GC & Laying details) can be imported as it is too.",
  ].forEach((line, index) => {
    help.getCell(index + 1, 1).value = line;
  });
  await saveWorkbook(workbook, `${projectName.replace(/[^\w.-]+/g, "_")}-gc-data.xlsx`);
  return list.length;
}
