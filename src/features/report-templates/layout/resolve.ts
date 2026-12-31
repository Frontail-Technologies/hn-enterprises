import { giHalfFromParts } from "@/features/customers/utils/gi-total";
import type { Customer, CustomerSignature, FittingsAccessories } from "@/features/customers/types/customer.types";
import { LEGACY_FITTING_NAMES, legacyFittingFields, materialKey as materialKeyOf, materialQty, mdpeQty, sortMaterials } from "@/features/customers/fittings/fittings";
import type { Project } from "@/features/projects/types/project.types";
import { resolveFileUrl } from "@/lib/upload";
import { countElbows, drawingMaterials, type IsometricDrawing } from "@/features/customers/isometric/isometric";
import { JC_OTHER_SLOTS, PBG_DEFAULTS } from "./builtin";
import { MDPE_SIZES } from "./fields";
import { GC_DEFAULT_PCC, gcRow, gcTotals } from "./gc";
import { GI_HEADERS, giRow, giTableRows } from "./gi";
import { valveQty } from "@/features/customers/fittings/valves";
import { drawsLaneSketch, laneSketchView, type LaneSketch } from "../lane-sketch/lane-sketch";
import type { ReportData, ReportTableRow } from "./types";

/** Paper dates: 2026-05-16 -> 16.05.2026 (anything else as it is). */
export function paperDate(value: string | null | undefined) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
}

const num = (value: unknown) => {
  // Older sheet imports kept a quantity of 1 as true (and 0 as false).
  if (String(value) === "true") return 1;
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
/** A total, or "" when there is nothing to add (blank on paper rather than 0). */
const sum = (values: unknown[]) => {
  const filled = values.filter((value) => String(value ?? "").trim() !== "");
  if (!filled.length) return "";
  const total = filled.reduce<number>((acc, value) => acc + num(value), 0);
  return String(Math.round(total * 100) / 100);
};
const money = (value: number) => (value ? value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

/** Project values every report can print (header, parties, RO, settings, logos). */
export function projectValues(project: Project | undefined) {
  const settings = project?.reportSettings ?? {};
  const values: Record<string, string> = {
    "project.name": project?.name ?? "",
    "project.client": project?.client ?? "",
    "project.consultant": project?.consultant ?? "",
    "project.contractor": project?.contractor ?? "",
    "project.area": project?.area || project?.city || "",
    "project.city": project?.city ?? "",
  };
  for (const [key, value] of Object.entries(settings.values ?? {})) values[`settings.${key}`] = value;
  // Short party names for signature boxes fall back to the full names.
  values["settings.consultantShort"] ||= values["project.consultant"];
  // "DATED 01.06.2026" after an RO / LOA number on the summary sheets, blank without a date.
  values["settings.roDated"] = values["settings.roDate"] ? `DATED ${values["settings.roDate"]}` : "";
  values["settings.loaDated"] = values["settings.loaDate"] ? `DATED ${values["settings.loaDate"]}` : "";
  values["settings.clientShort"] ||= values["project.client"];
  const logo = (url?: string) => (!url ? undefined : url.startsWith("data:") ? url : resolveFileUrl(url));
  return {
    values,
    images: {
      consultantLogo: logo(settings.logos?.consultant),
      clientLogo: logo(settings.logos?.client),
      contractorLogo: logo(settings.logos?.contractor),
    },
  };
}

/**
 * A section with its blank quantities taken from the isometric drawing (pipe per size, elbows,
 * tees, reducers, valves): what was typed always wins, the drawing only fills what is empty.
 */
function withDrawing<T extends object>(section: string, data: T, drawing: IsometricDrawing | null): T {
  if (!drawing?.steps.length) return data;
  const out = { ...data } as Record<string, unknown>;
  for (const material of drawingMaterials(drawing.steps)) {
    if (!material.field?.startsWith(`${section}.`) || !material.qty) continue;
    const key = material.field.slice(section.length + 1);
    // 1/2" elbows typed as M/F elbows count as typed too.
    const typed = [key, ...(key === "elbowHalfInch" ? ["mfElbowHalfInch"] : [])].some((name) => String(out[name] ?? "").trim());
    if (!typed) out[key] = String(Math.round(material.qty * 100) / 100);
  }
  return out as T;
}

/** Fitting slots on the job card (two columns). */
/** Fittings slots on the job card (builtin.ts); the last shows "+ N MORE" when the list is longer. */
export const FITTING_SLOTS = JC_OTHER_SLOTS;

/** Fittings the job card has a row of its own for (sap.xlsx); M/F elbows count with the elbows. */
const JOB_CARD_FITTINGS = [
  "elbowHalfInch", "elbowThreeQuarterInch", "elbowOneInch", "mfElbowHalfInch", "mfElbowThreeQuarterInch",
  "teeHalfInch", "teeThreeQuarterInch", "teeOneInch", "socketHalfInch", "socketThreeQuarterInch", "socketOneInch",
  "plugHalfInch", "plugThreeQuarterInch", "plugOneInch", "clampHalfInch", "clampThreeQuarterInch", "clampOneInch",
  "clamp3InchToHalfInch", "heightClampHalfBy4Inch", "heightClampHalfBy6Inch", "meterAdapterSet",
  "unionHalfInch", "unionThreeQuarterInch", "unionOneInch",
  "nipple2Inch", "nipple3Inch", "nipple4Inch", "nippleThreeQuarterBy2Inch", "nippleThreeQuarterBy3Inch", "nippleThreeQuarterBy4Inch",
  "nippleOneBy2Inch", "nippleOneBy3Inch", "nippleOneBy4Inch",
  "reducerElbowOneToHalfInch", "reducerElbowThreeQuarterToHalfInch", "reducerTeeThreeQuarterToOneInch", "reducerTeeThreeQuarterToHalfInch",
  "reducerSocketOneToThreeQuarterInch", "reducerSocketOneToHalfInch", "meterClamp",
];

/** How many of the materials whose name matches `match` (and not `except`), "" when none. */
function countOf(materials: Record<string, string>, match: RegExp, except?: RegExp) {
  return sum(Object.entries(materials).filter(([name]) => match.test(name.toUpperCase()) && !except?.test(name.toUpperCase())).map(([, qty]) => qty));
}

/** The fittings list with the drawing's fittings added where the list has none of that material. */
function fittingsWithDrawing(fittings: FittingsAccessories, drawing: IsometricDrawing | null): FittingsAccessories {
  const materials = { ...fittings.materials };
  if (drawing?.steps.length) {
    for (const material of drawingMaterials(drawing.steps)) {
      if (!material.field?.startsWith("fittingsAccessories.") || !material.qty) continue;
      const name = material.field.slice("fittingsAccessories.".length);
      if (!materialQty(materials, name)) materials[name] = String(Math.round(material.qty * 100) / 100);
    }
  }
  return { ...fittings, ...legacyFittingFields(materials), materials };
}

/** The lane a customer's GC drawing names (site area, else the address up to its first comma). */
export function customerLane(customer: Customer) {
  const connection = customer.customerConnection;
  return customer.lmcPipelineWork?.gcRoadName?.trim() || customer.siteArea || connection.fullAddress.split(",")[0] || connection.customerName;
}

/** One customer's report data (`gcDrawing`: the customer's GC drawing as edited, else drawn from the data). */
export function resolveCustomerReportData(customer: Customer, project?: Project, extras: { gcDrawing?: LaneSketch } = {}): ReportData {
  const base = projectValues(project);
  const connection = customer.customerConnection;
  const meter = customer.commissioningConversion;
  const drawing = customer.isometricDrawing ?? null;
  const giTyped = customer.giMeasurements;
  // As the client's MASTER SHEET: total 1/2" GI = TF to regulator + inlet + outlet.
  // (less the other sizes, which inlet / outlet count too); with none of them typed, the drawing's.
  const giDrawn = withDrawing("giMeasurements", giTyped, drawing);
  const partTyped = [giTyped.tfToRegulator, giTyped.inlet, giTyped.outlet].some((value) => String(value ?? "").trim());
  const giParts = partTyped ? giHalfFromParts(giDrawn as unknown as Record<string, unknown>) : null;
  const gi = { ...giDrawn, totalGiPipeHalfInch: giTyped.totalGiPipeHalfInch || (giParts === null ? giDrawn.totalGiPipeHalfInch : String(giParts)) };
  const valves = withDrawing("valvesRegulators", customer.valvesRegulators, drawing);
  const fittings = fittingsWithDrawing(customer.fittingsAccessories, drawing);
  const billing = customer.billingCompletion;
  const audit = customer.completionAudit;

  const extraGi = num(fittings.extraGiAbove10Metres);
  // The project's rate, else the one the form prints by default (so the amount isn't blank under a printed rate).
  const rate = num(base.values["settings.extraGiRate"] || PBG_DEFAULTS["settings.extraGiRate"]);

  const values: Record<string, string> = {
    ...base.values,
    "customer.name": connection.customerName,
    "customer.bpNo": connection.trBpNo,
    "customer.mobile": connection.mobileNo,
    "customer.address": connection.fullAddress,
    "customer.area": customer.city || base.values["project.area"] || "",
    "customer.connectionType": connection.connectionType,
    "customer.houseType": connection.houseType,
    "customer.scheme": connection.scheme,
    "customer.plumber": drawing?.plumber || connection.plumberName,
    "customer.supervisor": drawing?.supervisor || audit?.giCompletedBy || audit?.fittingsCompletedBy || "",
    "customer.reportNoGi": connection.reportNoGi,
    "customer.reportNoGc": connection.reportNoGc,
    "customer.reportNoConversion": connection.reportNoConversion,
    "customer.meterNo": meter.meterNo,
    "customer.meterType": meter.meterType,
    "customer.meterReading": meter.meterReading,
    "customer.regulatorNo": meter.regulatorNo,
    "customer.regulatorPressure": meter.regulatorPressure,
    "customer.nonConversionRemark": meter.nonConversionRemark,
    "customer.remark": billing.remark,
    "dates.installation": paperDate(meter.installationDate),
    "dates.commissioning": paperDate(meter.commissioningDate),
    "dates.conversion": paperDate(meter.conversionDate),
    "dates.giTesting": paperDate(gi.giTestingDate),
    // RFC visit falls back to the conversion date (most visits convert the same day).
    "dates.rfcVisit": paperDate(meter.rfcVisitDate || meter.conversionDate),
    "gi.test1Time": gi.giTestTime1,
    "gi.test1Pressure": gi.giTestPressure1,
    "gi.test2Time": gi.giTestTime2,
    "gi.test2Pressure": gi.giTestPressure2,
    "gi.test3Time": gi.giTestTime3,
    "gi.test3Pressure": gi.giTestPressure3,
    "gi.test4Time": gi.giTestTime4,
    "gi.test4Pressure": gi.giTestPressure4,
    "gi.commonRiser": gi.commonRiserLength,
    "gi.commonRiserHouses": gi.commonRiserHouses,
    "gi.commonRiserPerHouse": gi.commonRiserPerHouse,
    "check.leakTest": meter.checkLeakTest,
    "check.meterFixed": meter.checkMeterFixed,
    "check.applianceHose": meter.checkApplianceHose,
    "check.flame": meter.checkFlame,
    "check.briefed": meter.checkBriefed,
    "check.emergencyNo": meter.checkEmergencyNo,
    // Warning plate fixed: as answered, else Yes when GI Material counts a warning plate.
    "check.warningPlate": meter.checkWarningPlate || (Number(valveQty(valves.warningPlate)) > 0 ? "Yes" : ""),
    "gi.tfToRegulator": gi.tfToRegulator,
    "gi.lateral": gi.inlet,
    "gi.outlet": gi.outlet,
    "gi.half": gi.totalGiPipeHalfInch,
    "gi.threeQuarter": gi.giPipeThreeQuarterInch,
    "gi.one": gi.giPipeOneInch,
    // ½" + ¾" (the job card's "TOTAL GI PIPE 1/2" + 3/4"" row).
    "gi.total": sum([gi.totalGiPipeHalfInch, gi.giPipeThreeQuarterInch]),
    "gi.extra": fittings.extraGiAbove10Metres,
    "gi.extraAmount": extraGi && rate ? money(extraGi * rate) : "",
    "valves.half": valves.isolationValveHalfInch,
    "valves.threeQuarter": valves.isolationValveThreeQuarterInch,
    "valves.appliance": valves.applianceValveHalfInch,
    "valves.regulator6to21": valves.regulator6BarTo21Mbar,
    "valves.regulator100to21": valves.regulator100MbarTo21Mbar,
    "valves.regulator6to100": valves.regulator6BarTo100Mbar,
    "valves.warningPlate": valves.warningPlate,
    "iso.elbow": drawing?.elbow || (drawing?.steps.length ? String(countElbows(drawing.steps)) : "") || countOf(fittings.materials, /ELBOW/),
    "iso.clamp": drawing?.clamp || countOf(fittings.materials, /CLAMP/, /METER CLAMP/),
    "iso.nipple": drawing?.nipple || countOf(fittings.materials, /NIPPLE/),
  };

  // Every fitting by its own key (fit.elbowOneInch, fit.nipple2Inch, ...) for the full material table.
  for (const [key, value] of Object.entries(fittings)) if (typeof value === "string") values[`fit.${key}`] = value;
  // 1/2" elbows: plain and M/F together.
  values["fit.elbowHalfAll"] = sum([fittings.elbowHalfInch, fittings.mfElbowHalfInch]);
  values["valves.one"] = valves.isolationValveOneInch;
  values["fit.elbowThreeQuarterAll"] = sum([fittings.elbowThreeQuarterInch, fittings.mfElbowThreeQuarterInch]);
  // The job card's own rows (sap.xlsx) take these materials; any other fitting goes in its spare rows.
  const onCard = new Set(JOB_CARD_FITTINGS.map((key) => materialKeyOf(LEGACY_FITTING_NAMES[key] ?? "")));
  const list = sortMaterials(Object.entries(fittings.materials).filter(([name, qty]) => qty && !onCard.has(materialKeyOf(name))).map(([name, qty]) => ({ name, qty })));
  const shown = list.length > FITTING_SLOTS ? [...list.slice(0, FITTING_SLOTS - 1), { name: `+ ${list.length - FITTING_SLOTS + 1} MORE`, qty: "" }] : list;
  shown.forEach((item, index) => {
    values[`fitlist.${index + 1}.name`] = item.name;
    values[`fitlist.${index + 1}.qty`] = item.qty;
  });
  // The MASTER SHEET's "3/4''-3''" column is the 3/4" x 3" nipple.
  values["fit.nippleThreeQuarterBy3Inch"] ||= fittings.threeQuarterInchTo3Inch ?? "";

  const signature = (meter as { customerSignature?: CustomerSignature | null }).customerSignature ?? null;
  // GC report and GI summary sheet are made per customer: the same data as a one-customer group report
  // (GC sheet formulas, lane sketch, the GI row + TOTAL), its report nos. from the customer.
  const single = resolveBatchReportData(
    { name: customerLane(customer), inputs: { reportNo: connection.reportNoGc || connection.reportNoGi || "", sheetNo: "01", mainPipe: customer.lmcPipelineWork?.gcMainPipeSize ?? "", ...(extras.gcDrawing ? { laneSketch: extras.gcDrawing } : {}) } },
    [customer],
    project,
  );
  const own = Object.fromEntries(Object.entries(single.values).filter(([key]) => /^(gc|totals|batch)\./.test(key)));
  return { values: { ...own, ...values }, lists: { gi: single.lists.gi ?? [] }, images: base.images, drawing: drawing?.hidden ? null : drawing, signature, laneSketch: single.laneSketch };
}

export type ReportBatchRecord = {
  id: string;
  projectId: string;
  templateId: string;
  kind: string;
  name: string;
  customerIds: string[];
  inputs: Record<string, unknown>;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PressureReading = { date?: string; time?: string; reading?: string };

/** A group report's data: typed inputs, plus totals over its customers' LMC / MDPE / civil work. */
export function resolveBatchReportData(batch: Pick<ReportBatchRecord, "name" | "inputs">, customers: Customer[], project?: Project): ReportData {
  const base = projectValues(project);
  const values: Record<string, string> = { ...base.values, "batch.name": batch.name };
  for (const [key, value] of Object.entries(batch.inputs ?? {})) {
    if (typeof value === "string" || typeof value === "number") values[`batch.${key}`] = String(value);
  }
  // Dates typed as yyyy-mm-dd print the paper way.
  for (const key of Object.keys(values)) {
    if (key.startsWith("batch.") && /^\d{4}-\d{2}-\d{2}$/.test(values[key])) values[key] = paperDate(values[key]);
  }

  const pipes = customers.flatMap((customer) => customer.lmcPipelineWork.pipeRecords);
  // Dates left blank come from the customers' LMC pipe records (latest one).
  const latest = (pick: (pipe: (typeof pipes)[number]) => string) =>
    pipes.map(pick).filter((date) => /^\d{4}-\d{2}-\d{2}/.test(date ?? "")).sort().at(-1) ?? "";
  values["batch.purgingDate"] ||= paperDate(latest((pipe) => pipe.purgingDate));
  values["batch.testingDate"] ||= paperDate(latest((pipe) => pipe.testingDate));
  let total = 0;
  for (const size of MDPE_SIZES) {
    const length = pipes.filter((pipe) => pipe.pipeSize === size.pipeSize).reduce((acc, pipe) => acc + num(pipe.lengthMetres), 0);
    total += length;
    values[`totals.pipe${size.key}`] = length ? length.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00";
  }
  values["totals.pipeAll"] = total.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const lmc = customers.map((customer) => customer.lmcPipelineWork);
  // MDPE fittings by kind and size, whatever the stock master calls them.
  const mdpe = customers.map((customer) => customer.mdpeFittings.materials ?? {});
  const total2 = (pick: (row: (typeof lmc)[number]) => unknown) => sum(lmc.map(pick)) || "0.00";
  const totalM = (name: string) => sum(mdpe.map((materials) => mdpeQty(materials, name))) || "0.00";
  Object.assign(values, {
    "totals.tf": sum(lmc.flatMap((row) => [row.tfHalfInch, row.tfOneInch])) || "0.00",
    "totals.pcc": total2((row) => row.pcc),
    "totals.rcc": total2((row) => row.rccNalaCrossing),
    "totals.paver": total2((row) => row.paverBlocks),
    "totals.hardRock": total2((row) => row.hardRock),
    "totals.malua": total2((row) => row.malua),
    "totals.coupler32to20": totalM("REDUCER COUPLER 32X20"),
    "totals.saddle32to20": totalM("SADDLE 32X20"),
    "totals.saddle63to32": totalM("SADDLE 63X32"),
    "totals.saddle63to20": totalM("SADDLE 63X20"),
    "totals.tee32": totalM("TEE 32"),
    "totals.tee20": totalM("TEE 20"),
    "totals.tee32to20": totalM("TEE 32X20"),
    "totals.customers": String(customers.length),
  });

  // The GC report (client's GC sheet): its own formulas per customer, then the totals; the
  // header's customer cells show the customer when the report has one, else the lane.
  const defaultPcc = Number(base.values["settings.gcPcc"]) || GC_DEFAULT_PCC;
  const gcRows = customers.map((customer) => gcRow(customer, { locality: batch.name, defaultPcc, paperDate }));
  const gc = gcTotals(gcRows);
  const two = (value: number) => value.toFixed(2);
  const only = gcRows.length === 1 ? gcRows[0] : undefined;
  Object.assign(values, {
    "gc.bpNo": only?.bpNo || values["batch.layingType"] || "",
    "gc.name": only?.name || batch.name,
    // One customer: its address with its GPS under it (LAT / LONG).
    "gc.address": only ? [only.address || values["batch.location"] || batch.name, only.lat ? `LAT ${only.lat}   LONG ${only.lng}` : ""].filter(Boolean).join("\n") : values["batch.location"] || batch.name,
    "gc.date": values["batch.date"] || only?.installationDate || "",
    "gc.meterNo": values["batch.meterNo"] || only?.meterNo || "",
    "gc.pipe20": two(gc.pipe20),
    "gc.pipe32": two(gc.pipe32),
    "gc.pipe63": gc.pipe63 ? two(gc.pipe63) : "-",
    "gc.tf": two(gc.tf),
    "gc.pcc": two(gc.pcc),
    "gc.rcc": two(gc.rcc),
    "gc.paver": two(gc.paver),
    "gc.hardRock": two(gc.hardRock),
    "gc.malwa": gc.malwa ? two(gc.malwa) : "-",
    "gc.coupler32to20": values["totals.coupler32to20"] !== "0.00" ? values["totals.coupler32to20"] : "-",
    "gc.saddle32to20": values["totals.saddle32to20"] !== "0.00" ? values["totals.saddle32to20"] : "-",
    "gc.saddle63to20": values["totals.saddle63to20"] !== "0.00" ? values["totals.saddle63to20"] : "-",
    "gc.tee32to20": values["totals.tee32to20"] !== "0.00" ? values["totals.tee32to20"] : "-",
  });

  const readings = Array.isArray(batch.inputs?.readings) ? (batch.inputs.readings as PressureReading[]) : [];
  const readingRows: ReportTableRow[] = readings
    .filter((row) => row && (row.date || row.time || row.reading))
    .map((row, index) => [String(index + 1), paperDate(row.date), row.time ?? "", row.reading ?? ""]);
  const customerRows: ReportTableRow[] = customers.map((customer, index) => [
    String(index + 1),
    customer.customerConnection.trBpNo,
    customer.customerConnection.customerName,
    customer.customerConnection.fullAddress,
  ]);

  const raw = typeof batch.inputs?.sketch === "string" ? batch.inputs.sketch : "";
  const sketch = !raw ? undefined : raw.startsWith("data:") ? raw : resolveFileUrl(raw);
  // The lane sketch: drawn from the customers unless the report uses an uploaded picture.
  // The main pipe: the biggest size the customers laid other than the 20 mm services.
  // The main pipe: typed on the report, else the customers' MAIN PIPE SIZE (GC Work), else the biggest size laid (not 20).
  const typedMain = customers.map((customer) => customer.lmcPipelineWork?.gcMainPipeSize?.replace(/\D/g, "")).find(Boolean) ?? "";
  const biggestPipe = typedMain || (MDPE_SIZES.find((size) => size.key !== "20" && values[`totals.pipe${size.key}`] !== "0.00")?.key ?? "");
  const laneSketch = drawsLaneSketch(batch.inputs) ? laneSketchView(batch.inputs?.laneSketch as LaneSketch | undefined, customers, { laneName: batch.name, pipeSize: String(batch.inputs?.mainPipe ?? "").replace(/\D/g, "") || biggestPipe }) : undefined;
  const giRows = giTableRows(customers.map((customer) => giRow(customer, { paperDate })));
  return { values, lists: { readings: readingRows, customers: customerRows, gi: giRows }, images: { ...base.images, sketch: laneSketch ? undefined : sketch }, laneSketch };
}

/** Blank paper form: same layout, every value empty. */
export function blankReportData(project?: Project): ReportData {
  const base = projectValues(project);
  // The GI summary sheet as the client's blank form: 13 empty customer rows, then TOTAL.
  const giBlank = [...Array.from({ length: 13 }, () => GI_HEADERS.map(() => "")), ["TOTAL=", ...GI_HEADERS.slice(1).map(() => "")]];
  return { values: base.values, lists: { gi: giBlank }, images: base.images };
}
