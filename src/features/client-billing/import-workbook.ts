import { guessMeasure } from "./ra-bill";
import type { MdpePipeSize } from "@/features/mdpe/types";
import type { BillTotals } from "./client-billing.api";
import type { BillSnapshot, MopFigures, SheetLayingRow, SivMaterial, SorBreakup, SorItem, SivInput } from "./types";

/**
 * Reads the client's last RA bill workbook (SAP BILL format): the schedule of rates with its stage
 * break-ups and rates (AOP), and the bill itself as an opening bill: its cumulative quantities (AOP),
 * MOP figures and the material consumed per bill (FIM), so the app's next bill carries on from it.
 */

export type ImportedWorkbook = {
  items: SorItem[];
  /** The SIV SUMMARY's rows (material issued by the client), to add to the project's SIVs. */
  sivs: SivInput[];
  opening: {
    raNo: string;
    sequence: number;
    periodFrom: string;
    periodTo: string;
    invoiceNo: string;
    invoiceDate: string;
    snapshot: BillSnapshot;
    totals: BillTotals;
  } | null;
  warnings: string[];
};

type Cell = { value: unknown; text?: string; isMerged?: boolean; address?: string; master?: { address?: string } };
type Sheet = { getCell: (row: number, col: number) => Cell; rowCount: number; name: string };

/** A cell's value as the file shows it (formula results, rich text). */
function plain(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("result" in record) return plain(record.result);
    if ("richText" in record && Array.isArray(record.richText)) return (record.richText as { text: string }[]).map((part) => part.text).join("");
    if ("text" in record) return record.text;
    if ("error" in record) return null;
    if (value instanceof Date) return value;
  }
  return value;
}
const str = (sheet: Sheet, row: number, col: number) => {
  const cell = sheet.getCell(row, col);
  // A merged range's other cells repeat its value: only its first cell counts.
  if (cell.isMerged && cell.master && cell.master.address !== cell.address) return "";
  const value = plain(cell.value);
  return value === null ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).replace(/\s+/g, " ").trim();
};
const num = (sheet: Sheet, row: number, col: number) => {
  const value = plain(sheet.getCell(row, col).value);
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const numOrNull = (sheet: Sheet, row: number, col: number) => {
  const value = plain(sheet.getCell(row, col).value);
  if (value === null || value === "" || value === "-") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};

/** "01.09.2026" -> "2026-09-01". */
function isoDate(text: string) {
  const match = text.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (!match) return "";
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  return `${year}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function findSheet(sheets: Sheet[], ...names: string[]) {
  const wanted = names.map((name) => name.replace(/\s+/g, "").toUpperCase());
  return sheets.find((sheet) => wanted.includes(sheet.name.replace(/\s+/g, "").toUpperCase()));
}

const FIM_NAMES: [RegExp, SivMaterial][] = [
  [/MDPE.*125/, "mdpe125"],
  [/MDPE.*90/, "mdpe90"],
  [/MDPE.*63/, "mdpe63"],
  [/MDPE.*32/, "mdpe32"],
  [/MDPE.*20/, "mdpe20"],
  [/GI.*(1\/2|½)/, "giHalf"],
  [/GI.*(3\/4|¾)/, "giThreeQuarter"],
  [/GI.*1"?\s*$|GI.*\b1\s*(INCH|")/, "giOne"],
  [/6\s*BAR.*100/, "reg6to100"],
  [/6\s*BAR.*21/, "reg6to21"],
  [/100\s*MBAR.*21/, "reg100to21"],
  [/R\/H/, "meterRH"],
  [/L\/H/, "meterLH"],
  [/CLAMP/, "meterClamps"],
];

export async function importBillWorkbook(buffer: ArrayBuffer): Promise<ImportedWorkbook> {
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheets: Sheet[] = workbook.worksheets.map((sheet) => ({ name: sheet.name, rowCount: sheet.rowCount, getCell: (row, col) => sheet.getCell(row, col) as Cell }));
  const warnings: string[] = [];

  // ---- AOP: items, rates, break-ups, previous + current quantities ----
  const aop = findSheet(sheets, "AOP");
  if (!aop) throw new Error("No AOP sheet in this workbook");
  let headerRow = 0;
  for (let row = 1; row <= Math.min(aop.rowCount, 30); row += 1) if (/item/i.test(str(aop, row, 1)) && /activity/i.test(str(aop, row, 2))) headerRow = row;
  if (!headerRow) throw new Error("Couldn't find the AOP header row (Item No. / Activity)");

  const items: SorItem[] = [];
  const cumulative: Record<string, number> = {};
  const previousQty: Record<string, number> = {};
  const currentQty: Record<string, number> = {};
  let current: SorItem | null = null;
  /** The numbered heading the item is under (e.g. 1.1 "Pipe laying in any type of surface"). */
  let section = "";
  let totalRow = 0;
  for (let row = headerRow + 1; row <= aop.rowCount; row += 1) {
    const code = str(aop, row, 1);
    const text = str(aop, row, 2);
    if (/^total price/i.test(text) || /^total price/i.test(code)) {
      totalRow = row;
      break;
    }
    const percent = numOrNull(aop, row, 7);
    const isBreakup = percent !== null && percent > 0 && percent <= 1;
    if (code && !isBreakup) {
      if (/^\d+(\.\d+)*$/.test(code)) section = text;
      current = { code, title: text, breakups: [] };
      items.push(current);
      continue;
    }
    if (!current) continue;
    if (isBreakup) {
      if (code) {
        current = { code, title: text, breakups: [] };
        items.push(current);
      }
      const unit = str(aop, row, 3);
      if (unit && !current.unit) current.unit = unit;
      if (current.sorQty == null) current.sorQty = numOrNull(aop, row, 4);
      if (current.roQty == null) current.roQty = numOrNull(aop, row, 5);
      if (current.rate == null) current.rate = numOrNull(aop, row, 6);
      const breakup: SorBreakup = { id: `R${row}`, label: text, percent: percent!, measure: guessMeasure(current, text, section) };
      current.breakups.push(breakup);
      previousQty[breakup.id] = num(aop, row, 9);
      currentQty[breakup.id] = num(aop, row, 10);
      cumulative[breakup.id] = previousQty[breakup.id] + currentQty[breakup.id];
      continue;
    }
    if (text) current.description = current.description ? `${current.description}\n${text}` : text;
  }
  // Items with no break-ups keep their title only when they head other items (codes like 1, 1.1).
  if (!items.some((item) => item.breakups.length)) throw new Error("No SOR break-up lines (G column %) found in AOP");

  // ---- Bill header (GST INVOICE) ----
  const invoice = findSheet(sheets, "GST INVOICE");
  let raNo = "";
  let period = "";
  let invoiceNo = "";
  let invoiceDate = "";
  if (invoice) {
    for (let row = 1; row <= Math.min(invoice.rowCount, 30); row += 1) {
      const label = str(invoice, row, 2).toUpperCase() || str(invoice, row, 1).toUpperCase();
      const value = str(invoice, row, 4) || str(invoice, row, 3);
      if (/RA BILL NO/.test(label)) raNo = value;
      else if (/MEASUREMENT PERIOD/.test(label)) period = value;
      else if (/INVOICE NO/.test(label)) invoiceNo = value;
      else if (/INVOICE DATE/.test(label)) invoiceDate = value;
    }
  } else warnings.push("No GST INVOICE sheet: the opening bill's number and period are blank.");
  const [fromText = "", toText = ""] = period.split(/\s+TO\s+/i);
  const sequence = Number(raNo.match(/RA[-\s]*0*(\d+)/i)?.[1] ?? 0);

  // ---- MOP (cumulative) ----
  const mop = findSheet(sheets, "MOP");
  const mopFigures: MopFigures = { workDone: 0, extraWork: 0, incomeTaxTds: 0, gstTds: 0, retention: 0, retentionRelease: 0 };
  const mopPrevious: MopFigures = { ...mopFigures };
  let netPayable = 0;
  if (mop) {
    for (let row = 1; row <= mop.rowCount; row += 1) {
      const label = str(mop, row, 2).toUpperCase();
      // Columns: D = up to the previous bill, E = this bill, F = cumulative.
      const previousValue = num(mop, row, 4);
      const cumulativeValue = num(mop, row, 6);
      const set = (key: keyof MopFigures) => {
        mopFigures[key] = cumulativeValue;
        mopPrevious[key] = previousValue;
      };
      if (/^VALUE OF WORK DONE/.test(label)) set("workDone");
      else if (/^VALUE OF EXTRA WORK/.test(label)) set("extraWork");
      else if (/INCOME TAX TDS/.test(label)) set("incomeTaxTds");
      else if (/GST TDS/.test(label)) set("gstTds");
      else if (/^TOTAL RETENTION/.test(label)) set("retention");
      else if (/^RETENTION RELEASE-BOCW/.test(label)) set("retentionRelease");
      else if (/^NET PAYABLE/.test(label)) netPayable = num(mop, row, 5);
    }
  } else warnings.push("No MOP sheet: previous MOP figures start at 0.");

  // ---- FIM (material consumed per bill) ----
  const fim = findSheet(sheets, "FIM");
  const fimHistory: BillSnapshot["fim"] = [];
  const fimReturned: Partial<Record<SivMaterial, number>> = {};
  if (fim) {
    let header = 0;
    for (let row = 1; row <= Math.min(fim.rowCount, 20); row += 1) if (/description/i.test(str(fim, row, 2))) header = row;
    if (header) {
      const billCols: { col: number; raNo: string }[] = [];
      let returnedCol = 0;
      for (let col = 5; col <= 30; col += 1) {
        const title = str(fim, header, col);
        if (/consumed/i.test(title)) continue;
        if (/returned/i.test(title)) returnedCol = col;
        else if (/RA[-\s]*\d+/i.test(title) || /this bill/i.test(str(fim, header + 1, col))) billCols.push({ col, raNo: title });
        if (/balance/i.test(title)) break;
      }
      // The last bill column is this bill when its header names no earlier bill (often a copy of the
      // one before, or just "IN THIS BILL").
      const last = billCols[billCols.length - 1];
      const lastNo = Number(last?.raNo.match(/RA[-\s]*0*(\d+)/i)?.[1] ?? 0);
      if (last && raNo && (!lastNo || lastNo === sequence || billCols.filter((bill) => bill.raNo === last.raNo).length > 1)) last.raNo = raNo;
      for (const bill of billCols) fimHistory.push({ raNo: bill.raNo, qty: {} });
      for (let row = header + 2; row <= fim.rowCount; row += 1) {
        const name = str(fim, row, 2).toUpperCase();
        const key = FIM_NAMES.find(([pattern]) => pattern.test(name))?.[1];
        if (!key) continue;
        billCols.forEach(({ col }, index) => {
          const value = num(fim, row, col);
          if (value) fimHistory[index].qty[key] = value;
        });
        if (returnedCol && num(fim, row, returnedCol)) fimReturned[key] = num(fim, row, returnedCol);
      }
    }
  }

  // Columns of later bills (the client's file was used again for the next bill): not this bill's history.
  const later = fimHistory.filter((entry) => sequence && Number(entry.raNo.match(/RA[-\s]*0*(\d+)/i)?.[1] ?? 0) > sequence);
  if (later.length) {
    fimHistory.splice(0, fimHistory.length, ...fimHistory.filter((entry) => !later.includes(entry)));
    warnings.push(`FIM has columns for later bills (${later.map((entry) => entry.raNo).join(", ")}): left out.`);
  }

  // FIM without a column for this bill (the client's sheet stopped at an earlier bill): this bill's
  // pipe use from its AOP laying quantities, so the next bill's FIM carries on right.
  if (raNo && fimHistory.length && !fimHistory.some((entry) => entry.raNo === raNo)) {
    const qty: Partial<Record<SivMaterial, number>> = {};
    for (const item of items)
      for (const breakup of item.breakups) {
        const size = breakup.measure?.match(/^pe(\d+)\.laying$/)?.[1];
        if (size && currentQty[breakup.id]) qty[`mdpe${size}` as SivMaterial] = (qty[`mdpe${size}` as SivMaterial] ?? 0) + currentQty[breakup.id];
      }
    fimHistory.push({ raNo, qty });
    warnings.push(`FIM has no column for ${raNo}: its pipe use was taken from the AOP's current quantities.`);
  }

  // ---- SIV SUMMARY: the client's issue vouchers (date, SIV no, quantity per material) ----
  const sivs: SivInput[] = [];
  const sivSheet = findSheet(sheets, "SIV SUMMARY", "SIV");
  if (sivSheet) {
    let header = 0;
    for (let row = 1; row <= Math.min(sivSheet.rowCount, 20); row += 1) if (/^DATE/i.test(str(sivSheet, row, 1)) && /SIV/i.test(str(sivSheet, row, 2))) header = row;
    if (header) {
      // Column -> material, from the group heading (MDPE PIPE / GI PIPE / REGULATOR / METER) and the size under it.
      const columns: { col: number; key: SivMaterial }[] = [];
      let group = "";
      for (let col = 3; col <= 30; col += 1) {
        const heading = str(sivSheet, header, col).toUpperCase();
        if (heading) group = heading;
        const size = str(sivSheet, header + 1, col).toUpperCase();
        if (!size) continue;
        const name = `${group} ${size}`;
        const key = FIM_NAMES.find(([pattern]) => pattern.test(name))?.[1] ?? (/^(20|32|63|90|125)\s*MM/.test(size) && /MDPE/.test(group) ? (`mdpe${size.match(/\d+/)![0]}` as SivMaterial) : undefined);
        if (key) columns.push({ col, key });
      }
      for (let row = header + 2; row <= sivSheet.rowCount; row += 1) {
        const sivNo = str(sivSheet, row, 2);
        const dateText = str(sivSheet, row, 1);
        if (/^TOTAL/i.test(dateText) || (!sivNo && !dateText)) break;
        if (!sivNo) continue;
        const quantities: Partial<Record<SivMaterial, number>> = {};
        for (const { col, key } of columns) {
          const value = num(sivSheet, row, col);
          if (value) quantities[key] = (quantities[key] ?? 0) + value;
        }
        sivs.push({ date: isoDate(dateText) || dateText.slice(0, 10), sivNo, quantities });
      }
    }
  }

  // ---- 20..125MM LAYING / COMMISNING: the bill's own measurement rows (shown on its sheets) ----
  const sheetRows: NonNullable<BillSnapshot["sheetRows"]> = { laying: {}, commissioning: {} };
  for (const sheet of sheets) {
    const match = sheet.name.replace(/\s+/g, " ").trim().toUpperCase().match(/^(20|32|63|90|125)\s*MM\s*(LAYING|COMMIS)/);
    if (!match) continue;
    let header = 0;
    for (let row = 1; row <= Math.min(sheet.rowCount, 25) && !header; row += 1) if (/^S\.?\s*NO/i.test(str(sheet, row, 1))) header = row;
    if (!header) continue;
    const rows: SheetLayingRow[] = [];
    for (let row = header + 1; row <= sheet.rowCount; row += 1) {
      if (/^TOTAL/i.test(str(sheet, row, 1))) break;
      const [openCut, hdd, coupler, tee, saddle, endcap, pcc] = [5, 6, 7, 8, 9, 10, 11].map((col) => num(sheet, row, col));
      const dateText = str(sheet, row, 2);
      const location = str(sheet, row, 3).toUpperCase();
      const reportNo = str(sheet, row, 4);
      // The sub-heading row (32 MM / CUPLER / TEE…) and blank rows carry no figures.
      if (!(openCut || hdd || coupler || tee || saddle || endcap || pcc)) continue;
      rows.push({ date: isoDate(dateText) || dateText, location, reportNo, openCut, hdd, coupler, tee, saddle, endcap, pcc });
    }
    sheetRows[match[2] === "LAYING" ? "laying" : "commissioning"][match[1] as MdpePipeSize] = rows;
  }
  const markerSheet = sheets.find((sheet) => /MARKER/i.test(sheet.name));
  if (markerSheet) {
    const label = [6, 7, 8, 9].map((row) => str(markerSheet, row, 1)).find((text) => /RA-?\s*\d+/i.test(text));
    if (label && raNo && label.replace(/\s+/g, "").toUpperCase() !== raNo.replace(/\s+/g, "").toUpperCase())
      warnings.push(`The marker sheet is from ${label}, not ${raNo}: its rows are not shown on this bill.`);
  }

  const totalExclGst = totalRow ? num(aop, totalRow, 13) : 0;
  const gst = totalRow ? num(aop, totalRow + 1, 13) + num(aop, totalRow + 2, 13) : 0;
  return {
    items,
    sivs,
    opening: raNo
      ? {
          raNo,
          sequence: sequence || 1,
          periodFrom: isoDate(fromText),
          periodTo: isoDate(toText),
          invoiceNo,
          invoiceDate: isoDate(invoiceDate),
          snapshot: { version: 1, imported: true, cumulative, previousQty, currentQty, mop: mopFigures, mopPrevious, fim: fimHistory, fimReturned, sheetRows },
          totals: {
            totalExclGst,
            gst,
            totalInclGst: totalExclGst + gst,
            netPayable,
            // This bill's deductions = MOP cumulative less "upto previous bill".
            incomeTaxTds: mopFigures.incomeTaxTds - (mopPrevious?.incomeTaxTds ?? 0),
            gstTds: mopFigures.gstTds - (mopPrevious?.gstTds ?? 0),
            retention: mopFigures.retention - (mopPrevious?.retention ?? 0) - (mopFigures.retentionRelease - (mopPrevious?.retentionRelease ?? 0)),
          },
        }
      : null,
    warnings,
  };
}
