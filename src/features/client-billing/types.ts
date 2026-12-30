import type { HddRod, HddShotParams, MdpePipeSize } from "@/features/mdpe/types";

/** Contract details on the project that the RA bill header shows. */
export type ProjectContract = {
  loaNo?: string;
  loaDate?: string;
  roNo?: string;
  roDate?: string;
  natureOfWork?: string;
  workLocation?: string;
  clientAddress?: string;
  clientPan?: string;
  clientGstin?: string;
  contractValueInclGst?: number;
  invoicePrefix?: string;
  billKind?: "pe" | "lmc";
  gstPercent?: number;
  incomeTaxTdsPercent?: number;
  gstTdsPercent?: number;
  retentionPercent?: number;
  /** The client's own Excel bill (the last one imported): the template every RA bill is printed from. */
  billTemplate?: { url: string; fileName?: string; raNo?: string; savedAt?: string };
};

export type CompanyDetails = { name?: string; address?: string; pan?: string; gstin?: string; signatory?: string };

/** The project as the bill needs it (raw API row). */
export type BillProject = {
  id: string;
  name: string;
  code: string;
  city: string | null;
  client: string | null;
  consultant: string | null;
  contractor: string | null;
  contractValue: string | null;
  contract: ProjectContract | null;
  /** Project → Reports: LOA / RO numbers and dates (loaNumber, loaDate, roNumber, roDate) used on every report. */
  reportSettings?: { values?: Record<string, string> } | null;
};

export type HddShotLaying = {
  reportNo?: string;
  openCutMetres?: number;
  coupler?: number;
  tee?: number;
  saddle?: number;
  endcap?: number;
  pcc?: number;
  commissioningDate?: string;
};

export type BillShot = {
  id: string;
  lineId: string;
  lineName: string;
  lineLocation: string | null;
  lineArea: string | null;
  linePipeSize: MdpePipeSize | null;
  shotNo: string;
  date: string | null;
  pipeSize: MdpePipeSize | null;
  rodLengthMetres: string;
  rods: HddRod[];
  params: HddShotParams;
  laying: HddShotLaying;
  entryLat?: string | null;
  entryLng?: string | null;
  /** Station marks on the shot's AS GRAPH (markers, chambers, valves with their size). */
  marks?: { mark: string; size: string }[];
};

export const MARKER_KEYS = ["routeMarker", "poleMarker", "chamber1000", "chamber600", "valve32", "valve63", "valve90", "valve125"] as const;
export type MarkerKey = (typeof MARKER_KEYS)[number];
export const MARKER_LABELS: Record<MarkerKey, string> = {
  routeMarker: "Route marker",
  poleMarker: "Pole marker",
  chamber1000: "Valve chamber 1000×1000",
  chamber600: "Valve chamber 600×600",
  valve32: "PE valve 32 mm",
  valve63: "PE valve 63 mm",
  valve90: "PE valve 90 mm",
  valve125: "PE valve 125 mm",
};

/** What a mark on the Network Map is ("marker" = an older counts-only entry). */
export type MarkKind = "valve" | "note" | "chamber600" | "chamber1000" | "routeMarker" | "poleMarker" | "marker";

export type ProjectMarker = {
  id: string;
  projectId: string;
  date: string | null;
  location: string;
  kind: MarkKind;
  size: string | null;
  lineId: string | null;
  latitude: string | null;
  longitude: string | null;
  counts: Partial<Record<MarkerKey, number>>;
  pcc: string | null;
  remarks: string | null;
};
export type MarkerInput = {
  date?: string;
  location: string;
  kind?: MarkKind;
  size?: string | null;
  lineId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  counts?: Partial<Record<MarkerKey, number>>;
  pcc?: number | null;
  remarks?: string;
};

/** Material keys of the SIV SUMMARY sheet, in its column order. */
export const SIV_MATERIALS = [
  { key: "mdpe20", label: "MDPE pipe 20 mm", short: "20MM", group: "MDPE PIPE", unit: "Mtr" },
  { key: "mdpe32", label: "MDPE pipe 32 mm", short: "32MM", group: "MDPE PIPE", unit: "Mtr" },
  { key: "mdpe63", label: "MDPE pipe 63 mm", short: "63MM", group: "MDPE PIPE", unit: "Mtr" },
  { key: "mdpe90", label: "MDPE pipe 90 mm", short: "90MM", group: "MDPE PIPE", unit: "Mtr" },
  { key: "mdpe125", label: "MDPE pipe 125 mm", short: "125MM", group: "MDPE PIPE", unit: "Mtr" },
  { key: "giHalf", label: 'GI pipe 1/2"', short: '1/2"', group: "GI PIPE", unit: "Mtr" },
  { key: "giThreeQuarter", label: 'GI pipe 3/4"', short: '3/4"', group: "GI PIPE", unit: "Mtr" },
  { key: "giOne", label: 'GI pipe 1"', short: '1"', group: "GI PIPE", unit: "Mtr" },
  { key: "reg6to100", label: "Regulator 6 bar-100 mbar", short: "6BAR-100MBAR", group: "REGULATOR", unit: "Nos" },
  { key: "reg6to21", label: "Regulator 6 bar-21 mbar", short: "6BAR-21MBAR", group: "REGULATOR", unit: "Nos" },
  { key: "reg100to21", label: "Regulator 100-21 mbar", short: "100MBAR-21MBAR", group: "REGULATOR", unit: "Nos" },
  { key: "meterRH", label: "Meter R/H", short: "R/H", group: "METER", unit: "Nos" },
  { key: "meterLH", label: "Meter L/H", short: "L/H", group: "METER", unit: "Nos" },
  { key: "meterClamps", label: "Meter clamps", short: "METER CLAMPS", group: "METER", unit: "Nos" },
] as const;
export type SivMaterial = (typeof SIV_MATERIALS)[number]["key"];

export type ProjectSiv = {
  id: string;
  projectId: string;
  date: string | null;
  sivNo: string;
  quantities: Partial<Record<SivMaterial, number>>;
  remarks: string | null;
  /** "inventory": made from Inventory's "Received from PBG" entries of the project (read-only here). */
  source?: "typed" | "inventory";
  /** Inventory materials of this SIV that have no SIV column. */
  unmapped?: string[];
};
export type SivInput = { date?: string; sivNo: string; quantities?: Partial<Record<SivMaterial, number>>; remarks?: string };

/** One payment stage of an SOR item. */
export type SorBreakup = { id: string; label: string; percent: number; measure?: string; openingQty?: number };
export type SorItem = {
  id?: string;
  code: string;
  title: string;
  description?: string | null;
  unit?: string | null;
  sorQty?: string | number | null;
  roQty?: string | number | null;
  rate?: string | number | null;
  breakups: SorBreakup[];
};

export type RaBillOverrides = {
  currentQty?: Record<string, number>;
  retention?: number;
  retentionRelease?: number;
  extraWork?: number;
  remarks?: string;
  /** The HDD shots billed on this bill, as ticked. Not set: the period's shots not billed yet. */
  shotIds?: string[];
};

export type RaBill = {
  id: string;
  projectId: string;
  sequence: number;
  raNo: string;
  periodFrom: string;
  periodTo: string;
  invoiceNo: string | null;
  invoiceDate: string | null;
  status: "draft" | "submitted";
  overrides: RaBillOverrides;
  snapshot: BillSnapshot | null;
  totalExclGst: string | null;
  gst: string | null;
  totalInclGst: string | null;
  netPayable: string | null;
  ledgerBillId: string | null;
  submittedAt: string | null;
  createdAt: string;
  /** Payments against it (its row in the bills ledger): received, still to receive, status. */
  payment?: { received: number; netReceivable: number; pending: number; status: string; locked: boolean; lockedByName?: string } | null;
};

/** MOP figures carried bill to bill (cumulative up to and including a bill). */
export type MopFigures = {
  workDone: number;
  extraWork: number;
  incomeTaxTds: number;
  gstTds: number;
  retention: number;
  retentionRelease: number;
};

/** What a submitted bill freezes; the next bill's "previous" comes from it. */
export type BillSnapshot = {
  version: 1;
  /** Made from the last Excel bill (opening balances), not worked out in the app. */
  imported?: boolean;
  /** Break-up id -> cumulative quantity up to this bill. */
  cumulative: Record<string, number>;
  /** Imported bill: its own previous / current quantities per break-up id (AOP columns I / J), so its sheets can be shown. */
  previousQty?: Record<string, number>;
  currentQty?: Record<string, number>;
  mop: MopFigures;
  /** Imported bill: the MOP figures up to the bill before it ("Upto Previous Bill" column). */
  mopPrevious?: MopFigures;
  /** Material consumed per bill (FIM columns), oldest first. */
  fim: { raNo: string; qty: Partial<Record<SivMaterial, number>> }[];
  /** Material returned to the client, cumulative. */
  fimReturned?: Partial<Record<SivMaterial, number>>;
  /** Imported bill: the rows of its own 20..125MM LAYING / COMMISNING sheets. */
  sheetRows?: { laying: Partial<Record<MdpePipeSize, SheetLayingRow[]>>; commissioning: Partial<Record<MdpePipeSize, SheetLayingRow[]>> };
  view?: unknown;
};

/** One row of a laying / commissioning sheet as the client's workbook has it. */
export type SheetLayingRow = { date: string; location: string; reportNo: string; openCut: number; hdd: number; coupler: number; tee: number; saddle: number; endcap: number; pcc: number };

export type BillData = {
  bill: RaBill;
  project: BillProject;
  company: CompanyDetails;
  previous: RaBill | null;
  sor: (SorItem & { id: string })[];
  shots: BillShot[];
  /** Shots on another submitted bill: shot id -> that bill's no. */
  billed?: Record<string, string>;
  markers: ProjectMarker[];
  sivs: ProjectSiv[];
  /** Locked through its Payments row. */
  lock?: { isLocked: boolean; lockedByName: string };
};
