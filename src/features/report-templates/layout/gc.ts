import type { Customer } from "@/features/customers/types/customer.types";
import { customerGps } from "../lane-sketch/lane-sketch";

/**
 * The client's GC sheet ("GC & Laying details", references: JYADUL GC workbook), one row per
 * customer, with its formulas kept as they are:
 *   TOTAL 20MM LAYING = 4MTR UNDER GC + 4MTR ABOVE GC
 *   RCC / NALA CROSSING = TF (1/2" 1")      (unless typed in GC Work)
 *   HARD ROCK = PCC x 1 x 0.4                (unless typed in GC Work)
 * PCC is typed per connection (10 on the client's sheet): the project's "PCC per connection (GC)"
 * setting, else 10, fills a customer whose PCC is blank.
 */
export type GcRow = {
  bpNo: string;
  name: string;
  locality: string;
  address: string;
  meterNo: string;
  mobile: string;
  installationDate: string;
  testingDate: string;
  commissioningDate: string;
  underGc: number;
  aboveGc: number;
  pipe20: number;
  pipe32: number;
  pipe63: number;
  tf: number;
  pcc: number;
  rcc: number;
  paver: number;
  hardRock: number;
  /** RCC / hard rock typed in GC Work (else worked out by the sheet's formulas). */
  rccTyped: boolean;
  hardRockTyped: boolean;
  malwa: number;
  /** The customer's survey GPS, as printed ("26.16877" / "91.78650"). */
  lat: string;
  lng: string;
};

export const GC_DEFAULT_PCC = 10;

const num = (value: unknown) => {
  // Older sheet imports kept a quantity of 1 as true (and 0 as false).
  if (String(value) === "true") return 1;
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
/** A number was typed (blank, or text that isn't a number, counts as not typed). */
const typed = (value: unknown) => String(value ?? "").trim() !== "" && (/^(true|false)$/.test(String(value)) || Number.isFinite(Number(String(value).replace(/,/g, "").trim())));
const round = (value: number) => Math.round(value * 100) / 100;

export function gcRow(customer: Customer, options: { locality?: string; defaultPcc?: number; paperDate: (value: string) => string }): GcRow {
  const lmc = customer.lmcPipelineWork;
  const meter = customer.commissioningConversion as unknown as Record<string, string>;
  const records = lmc.pipeRecords ?? [];
  const bySize = (size: string) => records.filter((record) => record.pipeSize === size).reduce((acc, record) => acc + num(record.lengthMetres), 0);
  const underGc = num(lmc.fourMetresUnderGc);
  const aboveGc = num(lmc.fourMetresAboveGc);
  const tf = num(lmc.tfHalfInch) + num(lmc.tfOneInch);
  const fallback = options.defaultPcc != null && Number.isFinite(options.defaultPcc) ? options.defaultPcc : GC_DEFAULT_PCC;
  const pcc = typed(lmc.pcc) ? num(lmc.pcc) : fallback;
  const gps = customerGps(customer);
  const date = (records.map((record) => record.testingDate || record.purgingDate).filter(Boolean).sort().at(-1) as string | undefined) ?? "";
  return {
    bpNo: customer.customerConnection.trBpNo ?? "",
    name: customer.customerConnection.customerName ?? "",
    locality: options.locality ?? "",
    address: customer.customerConnection.fullAddress ?? "",
    meterNo: meter.meterNo ?? "",
    mobile: customer.customerConnection.mobileNo ?? "",
    installationDate: options.paperDate(meter.installationDate ?? ""),
    testingDate: options.paperDate(date),
    commissioningDate: options.paperDate(meter.commissioningDate ?? ""),
    underGc,
    aboveGc,
    pipe20: round(underGc + aboveGc),
    pipe32: round(bySize("32 mm")),
    pipe63: round(bySize("63 mm")),
    tf: round(tf),
    pcc: round(pcc),
    rcc: round(typed(lmc.rccNalaCrossing) ? num(lmc.rccNalaCrossing) : tf),
    paver: round(num(lmc.paverBlocks)),
    hardRock: round(typed(lmc.hardRock) ? num(lmc.hardRock) : pcc * 1 * 0.4),
    rccTyped: typed(lmc.rccNalaCrossing),
    hardRockTyped: typed(lmc.hardRock),
    malwa: round(num(lmc.malua)),
    lat: gps ? gps.lat.toFixed(5) : "",
    lng: gps ? gps.lng.toFixed(5) : "",
  };
}

/** The TOTAL row (sums of the numbers). */
export function gcTotals(rows: GcRow[]) {
  const keys = ["underGc", "aboveGc", "pipe20", "pipe32", "pipe63", "tf", "pcc", "rcc", "paver", "hardRock", "malwa"] as const;
  return Object.fromEntries(keys.map((key) => [key, round(rows.reduce((acc, row) => acc + row[key], 0))])) as Record<(typeof keys)[number], number>;
}
