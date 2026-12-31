import { giHalfMetres } from "@/features/customers/utils/gi-total";
import type { Customer } from "@/features/customers/types/customer.types";

/**
 * The client's "INDIVIDUAL SUMMARY SHEET" (SAP BILL workbook, sheet INDIVIDUAL): one row per
 * customer with the GI pipe, valves, regulators and warning plate, then a TOTAL row. Columns and
 * their order are the client's.
 */
export const GI_HEADERS = [
  "REPORT NO", "TR. NO.", "COSTOMER NAME", "LOCALITY", "METER NO", "INSTALLATION DATE", "COMMISNING DATE",
  "TOTAL GI PIPE 1/2''", "GI PIPE 3/4''", "GI PIPE 1''", "ISOLATION VALVE 1/2''", "ISOLATION VALVE 3/4''", "ISOLATION VALVE 1''",
  "APPLIANCE VALVE 1/2", "REGULATOR 6BAR-100MBAR", "REGULATOR 6BAR-21MBAR", "REGULATOR 100MBAR-21MBAR", "WARNING PLATE",
] as const;

export type GiRow = {
  reportNo: string;
  bpNo: string;
  name: string;
  locality: string;
  meterNo: string;
  installationDate: string;
  commissioningDate: string;
  gi12: number;
  gi34: number;
  gi1: number;
  iv12: number;
  iv34: number;
  iv1: number;
  av12: number;
  reg6to100: number;
  reg6to21: number;
  reg100to21: number;
  warningPlate: number;
};

export const GI_NUMBER_KEYS = ["gi12", "gi34", "gi1", "iv12", "iv34", "iv1", "av12", "reg6to100", "reg6to21", "reg100to21", "warningPlate"] as const;

const num = (value: unknown) => {
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
const round = (value: number) => Math.round(value * 100) / 100;
/** Valves / regulators / plate: typed counts ("1", "3") or the app's yes / no ("true" = 1). */
const count = (value: unknown) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (text === "true" || text === "yes") return 1;
  if (text === "false" || text === "no") return 0;
  return num(text);
};

export function giRow(customer: Customer, options: { paperDate: (value: string) => string }): GiRow {
  const gi = customer.giMeasurements;
  const valves = customer.valvesRegulators;
  const meter = customer.commissioningConversion as unknown as Record<string, string>;
  const connection = customer.customerConnection;
  return {
    reportNo: connection.reportNoGi ?? "",
    bpNo: connection.trBpNo ?? "",
    name: connection.customerName ?? "",
    locality: connection.fullAddress ?? "",
    meterNo: meter.meterNo ?? "",
    installationDate: options.paperDate(meter.installationDate ?? ""),
    commissioningDate: options.paperDate(meter.commissioningDate ?? ""),
    gi12: round(giHalfMetres(gi as unknown as Record<string, unknown>)),
    gi34: round(num(gi.giPipeThreeQuarterInch)),
    gi1: round(num(gi.giPipeOneInch)),
    iv12: count(valves.isolationValveHalfInch),
    iv34: count(valves.isolationValveThreeQuarterInch),
    iv1: count(valves.isolationValveOneInch),
    av12: count(valves.applianceValveHalfInch),
    reg6to100: count(valves.regulator6BarTo100Mbar),
    reg6to21: count(valves.regulator6BarTo21Mbar),
    reg100to21: count(valves.regulator100MbarTo21Mbar),
    warningPlate: count(valves.warningPlate),
  };
}

export function giTotals(rows: GiRow[]) {
  return Object.fromEntries(GI_NUMBER_KEYS.map((key) => [key, round(rows.reduce((acc, row) => acc + row[key], 0))])) as Record<(typeof GI_NUMBER_KEYS)[number], number>;
}

/** The sheet's cells as printed: numbers plain ("14.5", "0"), the TOTAL row last. */
export function giTableRows(rows: GiRow[]): string[][] {
  const cell = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));
  const body = rows.map((row) => [
    row.reportNo, row.bpNo, row.name, row.locality, row.meterNo, row.installationDate, row.commissioningDate,
    ...GI_NUMBER_KEYS.map((key) => cell(row[key])),
  ]);
  const totals = giTotals(rows);
  body.push(["TOTAL=", "", "", "", "", "", "", ...GI_NUMBER_KEYS.map((key) => cell(totals[key]))]);
  return body;
}
