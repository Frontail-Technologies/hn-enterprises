import { shotFigures, profileRows } from "@/features/mdpe/hdd";
import type { MdpePipeSize } from "@/features/mdpe/types";
import { hasMarkers, markerCounts } from "./shot-markers";
import { rupeesInWords } from "./words";
import {
  MARKER_KEYS,
  SIV_MATERIALS,
  type BillData,
  type BillShot,
  type BillSnapshot,
  type MarkerKey,
  type MopFigures,
  type SivMaterial,
  type SorBreakup,
  type SorItem,
} from "./types";

/**
 * The client's RA bill worked out from the app's data: the LAYING / COMMISSIONING sheets (one row per
 * HDD shot), MARKER SUMMARY, FINAL MEASUREMENT SUMMARY, AOM (quantities), AOP (amounts), MOP, GST
 * invoice, SIV and FIM. Pure: the same data always gives the same bill (the screens, the Excel file and
 * the frozen snapshot all use it).
 */

export const PIPE_SIZES: MdpePipeSize[] = ["20", "32", "63", "90", "125"];

/** Where a break-up line's current quantity can come from. */
export const MEASURES: { key: string; label: string }[] = [
  ...PIPE_SIZES.flatMap((size) => [
    { key: `pe${size}.laying`, label: `${size} mm laid (open cut + HDD)` },
    { key: `pe${size}.commissioning`, label: `${size} mm tested / commissioned` },
  ]),
  { key: "restoration.pcc", label: "Restoration PCC" },
  ...MARKER_KEYS.map((key) => ({ key: `marker.${key}`, label: markerMeasureLabel(key) })),
];

function markerMeasureLabel(key: MarkerKey) {
  return {
    routeMarker: "Route markers",
    poleMarker: "Pole markers",
    chamber1000: "Valve chambers 1000×1000 (Type-I)",
    chamber600: "Valve chambers 600×600 (Type-II)",
    valve32: "PE valves 32 mm",
    valve63: "PE valves 63 mm",
    valve90: "PE valves 90 mm",
    valve125: "PE valves 125 mm",
  }[key];
}

const toNumber = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const inPeriod = (date: string | null | undefined, from: string, to: string) => Boolean(date) && date!.slice(0, 10) >= from && date!.slice(0, 10) <= to;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** dd.mm.yy, as the laying sheets print dates. */
export function shortDate(value: string | null | undefined) {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y.slice(2)}` : value;
}
/** dd.mm.yyyy, as the header prints dates. */
export function longDate(value: string | null | undefined) {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y}` : value;
}

/** HDD metres of a shot (typed drilling length, else where the last rod ends). */
export function shotHddMetres(shot: Pick<BillShot, "params" | "rods" | "rodLengthMetres">) {
  const typed = toNumber(shot.params?.drillingLength);
  if (typed > 0) return typed;
  return shotFigures(profileRows(shot.rods ?? [], toNumber(shot.rodLengthMetres) || 3)).drillingLength;
}

export const shotSizeOf = (shot: BillShot) => (shot.pipeSize || shot.linePipeSize || "") as MdpePipeSize | "";

export type LayingRow = {
  shotId: string;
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
export type LayingSheet = { size: MdpePipeSize; rows: LayingRow[]; total: Omit<LayingRow, "shotId" | "date" | "location" | "reportNo"> };

function layingRow(shot: BillShot, date: string | null | undefined): LayingRow {
  const laying = shot.laying ?? {};
  // An open cut shot is a trench, not a bore: its length is open cut (unless typed), no HDD.
  const openCutShot = shot.params?.method === "open_cut";
  return {
    shotId: shot.id,
    date: date ?? "",
    location: (shot.lineName || shot.lineLocation || "").toUpperCase(),
    reportNo: laying.reportNo?.trim() || "",
    openCut: openCutShot ? toNumber(laying.openCutMetres) || shotHddMetres(shot) : toNumber(laying.openCutMetres),
    hdd: openCutShot ? 0 : shotHddMetres(shot),
    coupler: toNumber(laying.coupler),
    tee: toNumber(laying.tee),
    saddle: toNumber(laying.saddle),
    endcap: toNumber(laying.endcap),
    pcc: toNumber(laying.pcc),
  };
}

function sheetOf(size: MdpePipeSize, rows: LayingRow[]): LayingSheet {
  const total = (key: keyof LayingSheet["total"]) => sum(rows.map((row) => row[key]));
  return { size, rows, total: { openCut: total("openCut"), hdd: total("hdd"), coupler: total("coupler"), tee: total("tee"), saddle: total("saddle"), endcap: total("endcap"), pcc: total("pcc") } };
}

export type MarkerRow = { id: string; date: string; location: string; latLng: string; counts: Record<MarkerKey, number>; pcc: number };

export type AomLine = {
  itemId: string;
  breakup: SorBreakup;
  breakupRate: number;
  previous: number;
  current: number;
  cumulative: number;
  /** Where the current quantity came from: a measure, typed on the bill, or nothing. */
  currentFrom: "measure" | "typed" | "none";
  previousAmount: number;
  currentAmount: number;
  cumulativeAmount: number;
};
export type AomItem = {
  item: SorItem & { id: string };
  rate: number;
  lines: AomLine[];
};

export type MopRow = { previous: number; current: number; cumulative: number };
export type MopView = {
  contractValue: number;
  workDonePercent: number;
  workDone: MopRow;
  extraWork: MopRow;
  totalWork: MopRow;
  sgst: MopRow;
  cgst: MopRow;
  totalInclGst: MopRow;
  incomeTaxTds: MopRow;
  gstTds: MopRow;
  totalDeduction: MopRow;
  retention: MopRow;
  retentionRelease: MopRow;
  netPayable: MopRow;
};

export type FimRow = {
  key: SivMaterial;
  label: string;
  unit: string;
  issued: number;
  history: { raNo: string; qty: number }[];
  thisBill: number;
  consumed: number;
  returned: number;
  balance: number;
};

export type RaBillView = {
  header: {
    raNo: string;
    periodText: string;
    invoiceNo: string;
    invoiceDate: string;
    projectName: string;
    client: string;
    consultant: string;
    contractor: string;
    loa: string;
    ro: string;
    natureOfWork: string;
    workLocation: string;
    clientAddress: string;
    clientPan: string;
    clientGstin: string;
    companyPan: string;
    companyGstin: string;
    companyAddress: string;
    signatory: string;
    gstPercent: number;
  };
  laying: LayingSheet[];
  commissioning: LayingSheet[];
  markers: { rows: MarkerRow[]; total: Record<MarkerKey, number>; pcc: number };
  finalSummary: { size: MdpePipeSize; location: string; reportRange: string; laying: number; commissioning: number }[];
  measures: Record<string, number>;
  aom: AomItem[];
  totals: { previous: number; current: number; cumulative: number };
  mop: MopView;
  gst: { taxable: number; cgst: number; sgst: number; total: number; words: string };
  netWords: string;
  siv: { rows: { id: string; date: string; sivNo: string; quantities: Partial<Record<SivMaterial, number>>; source?: "typed" | "inventory" }[]; total: Record<SivMaterial, number> };
  fim: FimRow[];
  /** Break-up ids whose current quantity is not worked out (typed or blank) — for the screen to flag. */
  notes: string[];
};

const emptyMop = (): MopFigures => ({ workDone: 0, extraWork: 0, incomeTaxTds: 0, gstTds: 0, retention: 0, retentionRelease: 0 });

/** The bill's whole view. `previous` = the last submitted bill before this one (its snapshot). */
export function buildRaBill(
  data: BillData,
  options: { fimThisBill?: Partial<Record<SivMaterial, number>>; sheetRows?: BillSnapshot["sheetRows"] } = {},
): RaBillView {
  const { bill, project, company, sor, shots, sivs } = data;
  const from = bill.periodFrom.slice(0, 10);
  const to = bill.periodTo.slice(0, 10);
  const contract = project.contract ?? {};
  const settings = project.reportSettings?.values ?? {};
  const overrides = bill.overrides ?? {};
  const previous: BillSnapshot | null = data.previous?.snapshot ?? null;

  // ---- LAYING / COMMISSIONING sheets: one row per HDD shot ----
  const sizes = (pick: (shot: BillShot) => string | null | undefined) =>
    PIPE_SIZES.map((size) =>
      sheetOf(
        size,
        shots
          .filter((shot) => shotSizeOf(shot) === size && inPeriod(pick(shot), from, to))
          .sort((a, b) => (pick(a) ?? "").localeCompare(pick(b) ?? "") || a.shotNo.localeCompare(b.shotNo, undefined, { numeric: true }))
          .map((shot) => layingRow(shot, pick(shot))),
      ),
    );
  // An imported bill shows its own workbook's rows instead of the app's shots.
  // In date order (then report no.), as the app's own shots are; the client's sheets are not always sorted.
  const byDate = (a: { date: string; reportNo: string }, b: { date: string; reportNo: string }) =>
    a.date.localeCompare(b.date) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true });
  const fromWorkbook = (kind: "laying" | "commissioning") =>
    PIPE_SIZES.map((size) =>
      sheetOf(
        size,
        (options.sheetRows?.[kind][size] ?? []).map((row, index) => ({ ...row, shotId: `xl-${kind}-${size}-${index}` })).sort(byDate),
      ),
    );
  const laying = options.sheetRows ? fromWorkbook("laying") : sizes((shot) => shot.date);
  const commissioning = options.sheetRows ? fromWorkbook("commissioning") : sizes((shot) => shot.laying?.commissioningDate);

  // ---- MARKER SUMMARY: the markers, chambers and valves marked on the period's shots ----
  const markerRows: MarkerRow[] = shots
    .filter((shot) => inPeriod(shot.date, from, to))
    .map((shot) => ({ shot, counts: markerCounts(shot.marks ?? [], shotSizeOf(shot)) }))
    .filter(({ counts }) => hasMarkers(counts))
    .map(({ shot, counts }) => ({
      id: shot.id,
      date: shot.date ?? "",
      location: (shot.lineName || "").toUpperCase(),
      latLng: shot.entryLat && shot.entryLng ? `${Number(shot.entryLat).toFixed(6)}, ${Number(shot.entryLng).toFixed(6)}` : "",
      counts,
      pcc: 0,
    }));
  const markerTotal = Object.fromEntries(MARKER_KEYS.map((key) => [key, sum(markerRows.map((row) => row.counts[key]))])) as Record<MarkerKey, number>;
  const markerPcc = sum(markerRows.map((row) => row.pcc));

  // ---- Measures (what the period's work comes to) ----
  const measures: Record<string, number> = {};
  for (const sheet of laying) measures[`pe${sheet.size}.laying`] = sheet.total.openCut + sheet.total.hdd;
  // Testing / pre-commissioning as the client's AOM links them: 32 mm from its commissioning sheet's open-cut
  // column ('32MM COMMISNING'!E), every other size from its laying sheet total (open cut + HDD).
  for (const sheet of commissioning) {
    const lay = laying.find((item) => item.size === sheet.size)!;
    measures[`pe${sheet.size}.commissioning`] = sheet.size === "32" ? sheet.total.openCut : lay.total.openCut + lay.total.hdd;
  }
  measures["restoration.pcc"] = sum(laying.map((sheet) => sheet.total.pcc)) + markerPcc;
  for (const key of MARKER_KEYS) measures[`marker.${key}`] = markerTotal[key];

  // ---- FINAL MEASUREMENT SUMMARY: one row per size laid or commissioned ----
  const finalSummary = PIPE_SIZES.flatMap((size) => {
    const lay = laying.find((sheet) => sheet.size === size)!;
    const com = commissioning.find((sheet) => sheet.size === size)!;
    const rows = [...lay.rows, ...com.rows];
    if (!rows.length) return [];
    const locations = [...new Set(rows.map((row) => row.location).filter(Boolean))];
    const reports = rows.map((row) => row.reportNo).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return [
      {
        size,
        location: locations.join(" / "),
        reportRange: reports.length ? (reports.length > 1 ? `${reports[0]}-${reports.at(-1)}` : reports[0]) : "",
        laying: measures[`pe${size}.laying`],
        commissioning: measures[`pe${size}.commissioning`],
      },
    ];
  });

  // ---- AOM / AOP ----
  const notes: string[] = [];
  const aom: AomItem[] = sor.map((item) => {
    const rate = toNumber(item.rate);
    const lines = (item.breakups ?? []).map((breakup): AomLine => {
      // As the client's AOM: testing / pre-commissioning (other than 32 mm) follow the item's laying line,
      // so a laying quantity typed on the bill is their quantity too, unless typed on them as well.
      const size = breakup.measure?.match(/^pe(\d+)\.commissioning$/)?.[1];
      const layingLine = size && size !== "32" ? item.breakups.find((other) => other.measure === `pe${size}.laying`) : undefined;
      const typed = overrides.currentQty?.[breakup.id] ?? (layingLine ? overrides.currentQty?.[layingLine.id] : undefined);
      const measured = breakup.measure ? measures[breakup.measure] : undefined;
      const current = typed !== undefined ? typed : measured ?? 0;
      const prev = previous ? toNumber(previous.cumulative?.[breakup.id]) : toNumber(breakup.openingQty);
      const breakupRate = rate * breakup.percent;
      if (typed === undefined && measured === undefined && !breakup.measure) notes.push(breakup.id);
      return {
        itemId: item.id,
        breakup,
        breakupRate,
        previous: prev,
        current,
        cumulative: prev + current,
        currentFrom: typed !== undefined ? "typed" : measured !== undefined ? "measure" : "none",
        previousAmount: prev * breakupRate,
        currentAmount: current * breakupRate,
        cumulativeAmount: (prev + current) * breakupRate,
      };
    });
    return { item, rate, lines };
  });
  const allLines = aom.flatMap((item) => item.lines);
  const totals = {
    previous: sum(allLines.map((line) => line.previousAmount)),
    current: sum(allLines.map((line) => line.currentAmount)),
    cumulative: sum(allLines.map((line) => line.cumulativeAmount)),
  };

  // ---- MOP ----
  const gstPercent = contract.gstPercent ?? 9;
  const itPercent = contract.incomeTaxTdsPercent ?? 1;
  const gstTdsPercent = contract.gstTdsPercent ?? 2;
  const prevMop = previous?.mop ?? emptyMop();
  const row = (previousValue: number, current: number): MopRow => ({ previous: previousValue, current, cumulative: previousValue + current });
  // The MOP worked out as the client's sheet does (its formulas, kept as they are):
  //  - extra work (row 17) is typed in "In this bill" only; its previous / cumulative cells hold "…",
  //    so the cumulative total (F18 = F16 + F17) leaves it out;
  //  - GST and income tax TDS: previous = D18 × %, this bill = E18 × %, cumulative = D + E;
  //  - GST TDS cumulative = F18 × 2%.
  const workDone = row(totals.previous, totals.current);
  const extraWork: MopRow = { previous: 0, current: overrides.extraWork ?? 0, cumulative: 0 };
  const totalWork: MopRow = { previous: workDone.previous, current: workDone.current + extraWork.current, cumulative: workDone.cumulative };
  const tax = (base: MopRow, percent: number) => row((base.previous * percent) / 100, (base.current * percent) / 100);
  const sgst = tax(totalWork, gstPercent);
  const cgst = tax(totalWork, gstPercent);
  const totalInclGst: MopRow = {
    previous: totalWork.previous + sgst.previous + cgst.previous,
    current: totalWork.current + sgst.current + cgst.current,
    cumulative: totalWork.cumulative + sgst.cumulative + cgst.cumulative,
  };
  const incomeTaxTds = tax(totalWork, itPercent);
  const gstTds: MopRow = { previous: (totalWork.previous * gstTdsPercent) / 100, current: (totalWork.current * gstTdsPercent) / 100, cumulative: (totalWork.cumulative * gstTdsPercent) / 100 };
  const totalDeduction = row(incomeTaxTds.previous + gstTds.previous, incomeTaxTds.current + gstTds.current);
  totalDeduction.cumulative = incomeTaxTds.cumulative + gstTds.cumulative;
  const retentionCurrent = overrides.retention ?? (contract.retentionPercent ? (totalWork.current * contract.retentionPercent) / 100 : 0);
  // Retention (rows 27 / 28): typed in "In this bill" only, not added up (its other cells hold "…").
  const retention: MopRow = { previous: 0, current: retentionCurrent, cumulative: 0 };
  const retentionRelease = row(prevMop.retentionRelease, overrides.retentionRelease ?? 0);
  // Exactly as the client's MOP sheet works it out (its own formulas, kept as they are):
  //   Upto previous bill  = D21 - D25 - D31   (total incl. GST - deductions - retention release)
  //   In this bill        = E21 - E25         (total incl. GST - deductions)
  //   Cumulative          = F21 - F25 - F31
  // The retention rows (27 / 28) are shown but not taken off.
  const netPayable: MopRow = {
    previous: totalInclGst.previous - totalDeduction.previous - retentionRelease.previous,
    current: totalInclGst.current - totalDeduction.current,
    cumulative: totalInclGst.cumulative - totalDeduction.cumulative - retentionRelease.cumulative,
  };
  const contractValue = contract.contractValueInclGst ?? toNumber(project.contractValue);
  const mop: MopView = {
    contractValue,
    workDonePercent: contractValue ? totalInclGst.cumulative / contractValue : 0,
    workDone,
    extraWork,
    totalWork,
    sgst,
    cgst,
    totalInclGst,
    incomeTaxTds,
    gstTds,
    totalDeduction,
    retention,
    retentionRelease,
    netPayable,
  };

  // ---- SIV / FIM ----
  const sivRows = sivs
    .filter((siv) => !siv.date || siv.date.slice(0, 10) <= to)
    .map((siv) => ({ id: siv.id, date: siv.date ?? "", sivNo: siv.sivNo, quantities: siv.quantities ?? {}, source: siv.source }));
  const sivTotal = Object.fromEntries(SIV_MATERIALS.map(({ key }) => [key, sum(sivRows.map((siv) => toNumber(siv.quantities[key])))])) as Record<SivMaterial, number>;
  const history = previous?.fim ?? [];
  // An imported bill keeps the material use its FIM (or AOP) gave it.
  // Pipe used in this bill = the laying quantity billed (the AOP laying line, typed or worked out), as the
  // client's FIM "IN THIS BILL" column has it.
  const laidBilled = (size: string) => Math.max(0, ...allLines.filter((line) => line.breakup.measure === `pe${size}.laying`).map((line) => line.current));
  const thisBill: Partial<Record<SivMaterial, number>> = options.fimThisBill ?? Object.fromEntries(PIPE_SIZES.map((size) => [`mdpe${size}`, laidBilled(size)]));
  const fim: FimRow[] = SIV_MATERIALS.filter(({ key }) => sivTotal[key] || history.some((entry) => toNumber(entry.qty[key])) || toNumber(thisBill[key])).map(({ key, label, unit }) => {
    const past = history.map((entry) => ({ raNo: entry.raNo, qty: toNumber(entry.qty[key]) }));
    const current = toNumber(thisBill[key]);
    const consumed = sum(past.map((entry) => entry.qty)) + current;
    const returned = toNumber(previous?.fimReturned?.[key]);
    // As the client's FIM: balance = issued - consumed (=D-O; the returned column isn't taken off).
    return { key, label: label.toUpperCase(), unit, issued: sivTotal[key], history: past, thisBill: current, consumed, returned, balance: sivTotal[key] - consumed };
  });

  // The GST invoice reads the AOP total ('GST INVOICE'!F23 = AOP!M384): extra work isn't on it.
  // Amounts in words as the client writes them: of the amount as shown, to one decimal (₹41,43,141.6).
  const toTenth = (value: number) => Math.round(value * 10) / 10;
  const taxable = totals.current;
  const gstView = {
    taxable,
    cgst: (taxable * gstPercent) / 100,
    sgst: (taxable * gstPercent) / 100,
    total: taxable * (1 + (2 * gstPercent) / 100),
    words: rupeesInWords(toTenth(taxable * (1 + (2 * gstPercent) / 100))),
  };

  return {
    header: {
      raNo: bill.raNo,
      periodText: `${longDate(from)} TO ${longDate(to)}`,
      invoiceNo: bill.invoiceNo ?? "",
      invoiceDate: longDate(bill.invoiceDate),
      projectName: project.name,
      client: project.client ?? "",
      consultant: project.consultant ?? "",
      contractor: company.name || project.contractor || "",
      // LOA / RO as the project's reports have them (Project → Reports), else the contract details.
      loa: [settings.loaNumber || contract.loaNo, settings.loaDate ? `DATED ${settings.loaDate}` : contract.loaDate ? `DATED ${longDate(contract.loaDate)}` : ""].filter(Boolean).join(" "),
      ro: [settings.roNumber || contract.roNo, settings.roDate ? `DATED ${settings.roDate}` : contract.roDate ? `DATED ${longDate(contract.roDate)}` : ""].filter(Boolean).join(" "),
      natureOfWork: contract.natureOfWork ?? "",
      workLocation: contract.workLocation ?? project.city ?? "",
      clientAddress: contract.clientAddress ?? "",
      clientPan: contract.clientPan ?? "",
      clientGstin: contract.clientGstin ?? "",
      companyPan: company.pan ?? "",
      companyGstin: company.gstin ?? "",
      companyAddress: company.address ?? "",
      signatory: company.signatory ?? "",
      gstPercent,
    },
    laying,
    commissioning,
    markers: { rows: markerRows, total: markerTotal, pcc: markerPcc },
    finalSummary,
    measures,
    aom,
    totals,
    mop,
    gst: gstView,
    netWords: rupeesInWords(toTenth(netPayable.current)),
    siv: { rows: sivRows, total: sivTotal },
    fim,
    notes,
  };
}

/** What submitting the bill freezes (the next bill's "previous"). */
export function snapshotOf(view: RaBillView, data: BillData): BillSnapshot {
  const previous = data.previous?.snapshot ?? null;
  const thisBill = Object.fromEntries(view.fim.map((row) => [row.key, row.thisBill]));
  return {
    version: 1,
    cumulative: Object.fromEntries(view.aom.flatMap((item) => item.lines.map((line) => [line.breakup.id, line.cumulative]))),
    mop: {
      workDone: view.mop.workDone.cumulative,
      extraWork: view.mop.extraWork.cumulative,
      incomeTaxTds: view.mop.incomeTaxTds.cumulative,
      gstTds: view.mop.gstTds.cumulative,
      retention: view.mop.retention.cumulative,
      retentionRelease: view.mop.retentionRelease.cumulative,
    },
    fim: [...(previous?.fim ?? []), { raNo: data.bill.raNo, qty: thisBill }],
    fimReturned: previous?.fimReturned,
    view,
  };
}

/** Guesses where a break-up line's quantity comes from, from the item and stage wording (import). */
export function guessMeasure(item: Pick<SorItem, "title" | "code">, label: string, section = ""): string | undefined {
  const title = item.title.toLowerCase();
  const stage = label.toLowerCase();
  if (/submission of (all )?document|final bill|completion of all activities/.test(stage)) return undefined;
  const pipe = title.match(/^(20|32|63|90|125|180)\s*mm pe 100 pipe\s*$/);
  // Only the road laying item (1.1); laying inside private property / buildings is billed apart.
  if (pipe && section && !/any type of surface/i.test(section)) return undefined;
  if (pipe) {
    if (/continuous|laying|installation of pipe/.test(stage)) return `pe${pipe[1]}.laying`;
    if (/testing|pre-?commission/.test(stage)) return `pe${pipe[1]}.commissioning`;
    return undefined;
  }
  if (/cement concrete/.test(title) && /after complete|noc/.test(stage)) return "restoration.pcc";
  const valve = title.match(/pe valve\s*(32|63|90|125)/);
  if (valve) return `marker.valve${valve[1]}`;
  if (/type-?i\b|1000\s*x\s*1000/.test(title) && /chamber|pit|type/.test(title + stage)) return "marker.chamber1000";
  if (/type-?ii\b|600\s*x\s*600/.test(title)) return "marker.chamber600";
  if (/route marker/.test(title)) return "marker.routeMarker";
  if (/pole marker/.test(title)) return "marker.poleMarker";
  return undefined;
}
