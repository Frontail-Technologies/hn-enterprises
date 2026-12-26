/** MDPE lines (roads / sections of the network) and their HDD shots, as the API returns them. */

export type MdpePipeSize = "20" | "32" | "63" | "90" | "125";

export const MDPE_PIPE_SIZES: MdpePipeSize[] = ["20", "32", "63", "90", "125"];

/** One drill rod: where the bore is after it (cumulative metres), its angle as read on site ("-2", "+00") and depth. */
/** `depth` null: not read / not typed yet (blank in the table, never 0). */
export type HddRod = { no: number; distance: number; angle: string; depth: number | null };

export type HddShotParams = {
  /** HDD length as written on the drill sheet (blank: where the last rod ends). */
  drillingLength?: string;
  /** Maximum depth / cover as written (blank: the deepest reading). */
  maxDepth?: string;
  /** Entry / exit leg lengths outside the horizontal crossing (the drawing's "10.80"). */
  entryLeg?: string;
  exitLeg?: string;
  /** Lengths along the bore: entry bend, straight middle, exit bend (the drawing's 31.26 / 148.80 / 30.57). */
  entryCurveLength?: string;
  middleLength?: string;
  exitCurveLength?: string;
  entryAngle?: string;
  exitAngle?: string;
  entryPitDepth?: string;
  exitPitDepth?: string;
  radiusOfCurvature?: string;
  horizontalLength?: string;
  curvedLength?: string;
  rigCapacity?: string;
  testPressure?: string;
  reamingHole?: string;
  carrierPipe?: string;
  /** The drilling machine (PBG sheet's MACHINE NAME, e.g. DRILLTO). */
  machineName?: string;
  /** How the pipe was laid: drilled (HDD, the default) or open cut (a trench: no bore drawn on the depth graph, billed as open cut). */
  method?: "hdd" | "open_cut";
};

export type HddLandmarkKind = "house" | "shop" | "wall" | "pole" | "drain" | "tree" | "culvert" | "gate" | "plot" | "worship" | "petrol" | "hospital" | "road" | "other";

export const LANDMARK_KINDS: { value: HddLandmarkKind; label: string }[] = [
  { value: "house", label: "House / building" },
  { value: "shop", label: "Shop" },
  { value: "wall", label: "Boundary wall" },
  { value: "gate", label: "Gate" },
  { value: "pole", label: "Electric pole" },
  { value: "drain", label: "Drain" },
  { value: "culvert", label: "Culvert" },
  { value: "tree", label: "Tree" },
  { value: "plot", label: "Open plot / land" },
  { value: "worship", label: "Temple / place of worship" },
  { value: "petrol", label: "Petrol pump" },
  { value: "hospital", label: "Hospital" },
  { value: "road", label: "Side road / junction" },
  { value: "other", label: "Other" },
];

/**
 * Something beside the road on the plan view, placed by its distance from the entry pit.
 * `offsetMetres`: how far it is from the pipe (the PBG sheet prints "WALL 1.1"); `depth`: the pipe's
 * depth noted there, printed on the pipe line as typed.
 */
export type HddLandmark = { id: string; label: string; kind: HddLandmarkKind; side: "above" | "below"; atMetres: number; offsetMetres?: number; depth?: string };

export type HddRoadKind = "rcc" | "paver" | "bitumen" | "earth" | "highway";

export const ROAD_KINDS: { value: HddRoadKind; label: string }[] = [
  { value: "bitumen", label: "Bitumen road" },
  { value: "rcc", label: "RCC road" },
  { value: "paver", label: "Paver block road" },
  { value: "highway", label: "National highway" },
  { value: "earth", label: "Kutcha / earth road" },
];

/** A bend of the road: at `atMetres` from the entry pit the road is `offsetMetres` to the side (+ = up on the sheet). */
export type HddRoadBend = { id: string; atMetres: number; offsetMetres: number };

export type HddStationMark =
  | "coupler"
  | "reducer"
  | "tee"
  | "saddle"
  | "elbow"
  | "endcap"
  | "valve"
  | "transition"
  | "ep"
  | "transformer"
  | "hardRock"
  | "roadCrossing"
  | "drain"
  | "stoneMarker"
  | "plateMarker"
  | "poleMarker"
  | "chamber600"
  | "chamber1000";

export const STATION_MARKS: { value: HddStationMark; label: string; fitting?: boolean }[] = [
  { value: "coupler", label: "Coupler (C)", fitting: true },
  { value: "reducer", label: "Reducer (R)", fitting: true },
  { value: "tee", label: "Tee (T)", fitting: true },
  { value: "saddle", label: "Saddle (S)", fitting: true },
  { value: "elbow", label: "Elbow (EL)", fitting: true },
  { value: "endcap", label: "End cap (EC)", fitting: true },
  { value: "valve", label: "Valve (VLV)", fitting: true },
  { value: "transition", label: "Transition fitting (TF)", fitting: true },
  { value: "ep", label: "Electric pole (EP)" },
  { value: "transformer", label: "Transformer" },
  { value: "hardRock", label: "Hard rock" },
  { value: "roadCrossing", label: "Road crossing (R.C)" },
  { value: "drain", label: "Drain" },
  { value: "stoneMarker", label: "Stone marker" },
  { value: "plateMarker", label: "Plate marker" },
  { value: "poleMarker", label: "Pole marker" },
  { value: "chamber600", label: "Valve chamber 600×600" },
  { value: "chamber1000", label: "Valve chamber 1000×1000" },
];

/** An as-built measurement along the shot (about every 10 m), printed as written. */
export type HddStation = {
  id: string;
  atMetres: number;
  /** Pipe from the road's centre line (m). */
  centreOffset?: string;
  depth?: string;
  /** Pipe to the property line (m). */
  propertyOffset?: string;
  /** What is there (shop, house no...). */
  label?: string;
  mark?: HddStationMark;
  /** A fitting's size ("125", "125x32"). */
  markSize?: string;
  /** The stock material the fitting is (inventory id); its size comes from the material's name. */
  materialId?: string;
};

export type HddRoadRoute = {
  points: { lat: number; lng: number }[];
  junctions: { lat: number; lng: number; bearing: number; side: "left" | "right" }[];
  length: number;
  bends: { no: number; chainage: number; angle: number; side: "left" | "right" }[];
  /** map: fetched for the shot; line: a piece of its line's road; manual: drawn. */
  source: "map" | "manual" | "line";
  entry: { lat: number; lng: number };
  exit: { lat: number; lng: number };
  /** The line road's via points (the road goes through them). */
  via?: { lat: number; lng: number }[];
};

/** A line's own GPS and the road between start and end (separate from the network map's `route`). */
export type LineGps = { start?: { lat: number; lng: number }; end?: { lat: number; lng: number }; via?: { lat: number; lng: number }[]; road?: HddRoadRoute };

export type HddShotPlan = {
  roadName?: string;
  roadKind?: HddRoadKind;
  landmarks: HddLandmark[];
  bends?: HddRoadBend[];
  stations?: HddStation[];
  /** PBG sheet: the pipe runs along the upper edge from the entry pit and moves to the lower edge here (m). */
  crossAtMetres?: number;
  /** PBG sheet: which edge of the road the pipe runs along (left = above on the sheet); blank = by the offsets. */
  pipeSide?: "left" | "right";
  /** "shorter": the pipe on the side with the shorter offsets (shots made since this rule); unset: the old rule. */
  pipeSideRule?: "shorter";
  /** Pit GPS filled in from the line's road (shown "From line, check on site") until someone types their own. */
  gpsFromLine?: { entry?: boolean; exit?: boolean };
  /** The road between the pits from the map (sheet's "Road Layout (Map)" page); never used for lengths or billing. */
  route?: HddRoadRoute;
  /** The "Road Layout (Map)" page on the sheet (default on). */
  showRoadPage?: boolean;
};

/** What the line's AS GRAPH prints besides its shots. */
export type MdpeLineGraph = {
  title?: string;
  drawingNo?: string;
  rev?: string;
  sheetNo?: string;
  scale?: string;
  linePressure?: string;
  warningMat250?: string;
  warningMat1000?: string;
  hdpe125?: string;
  hdpe50?: string;
  /** S.R. (service regulators) count, as typed. */
  sr?: string;
  /** Paper the sheet is printed on (the drawing is the same, scaled). */
  paperSize?: "A0" | "A1";
  agAb?: string;
  contractNo?: string;
  subArea?: string;
  societyMain?: string;
  /** The title block's revision rows (up to 3). */
  revisions?: GraphRevision[];
  notes?: string[];
  /** Network map: where the line runs ([lat, lng] points, as drawn / imported from Google My Maps / from the shots' GPS). */
  route?: MdpeRoute;
  /** Network map: pins on the line (valves, chambers, markers...). */
  pins?: MdpePin[];
  /** The line's own GPS: start / end / via points and the road between them (for laying shots along it). */
  gps?: LineGps;
};

export type MdpeRoute = { points: [number, number][]; source?: "kml" | "drawn" | "shots"; layer?: string };
export type MdpePinKind = "valve" | "chamber" | "marker" | "pit" | "other";
export type MdpePin = { id: string; lat: number; lng: number; name?: string; kind?: MdpePinKind };

export type GraphRevision = {
  rev?: string;
  date?: string;
  drawnIni?: string;
  drawnSign?: string;
  checkedIni?: string;
  checkedSign?: string;
  approvedIni?: string;
  approvedSign?: string;
  status?: string;
  subject?: string;
};

/** Which sheet a shot prints: PBG's A4 depth-graph sheet (default) or the A3 bore plan. */
export type HddSheetFormat = "pbg" | "bore_plan";

export type HddShotSheet = {
  format?: HddSheetFormat;
  /** The AS GRAPH's length line for this job: "O/T- 99.0M" (default) or "JOB LENGTH-96.0". */
  graphLabel?: "ot" | "job";
  /** PBG sheet's REPORT NO (e.g. HDD/PKG/HN/09). */
  reportNo?: string;
  title?: string;
  drawingNo?: string;
  rev?: string;
  sheetNo?: string;
  scale?: string;
  notes?: string[];
  /** "PROPOSED DRAWING" (default) or "AS-BUILT DRAWING". */
  stage?: "proposed" | "as_built";
  /** Bore along the road (default) or across it. */
  crossing?: "parallel" | "across";
  /** Profile depth exaggeration: "2" = vertical 2 : horizontal 1 (default, as the drawing), "fit" = fill the space (not to scale). */
  profileScale?: "1" | "2" | "5" | "10" | "fit";
};

export type MdpeLine = {
  id: string;
  projectId: string;
  name: string;
  location: string | null;
  area: string | null;
  pipeSize: MdpePipeSize | null;
  totalLengthMetres: string | null;
  hddLengthMetres: string | null;
  poNumber: string | null;
  poDate: string | null;
  status: "in_progress" | "completed" | "on_hold";
  notes: string | null;
  graph?: MdpeLineGraph;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  /** In the list: how many shots and metres drilled. */
  shotCount?: number;
  drilledMetres?: number;
  /** In the list: each shot's entry / exit pit GPS (for the network map). */
  pits?: { shotNo: string; entry: [number, number] | null; exit: [number, number] | null }[];
};

/** The shot's row on the client's LAYING / COMMISSIONING sheets (Client Billing). */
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

export type HddShot = {
  id: string;
  lineId: string;
  projectId: string;
  shotNo: string;
  date: string | null;
  pipeSize: MdpePipeSize | null;
  chainageFrom: string | null;
  chainageTo: string | null;
  entryLat: string | null;
  entryLng: string | null;
  exitLat: string | null;
  exitLng: string | null;
  rodLengthMetres: string;
  rods: HddRod[];
  params: HddShotParams;
  plan: HddShotPlan;
  sheet: HddShotSheet;
  laying?: HddShotLaying;
  createdByName: string | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MdpeLineWithShots = MdpeLine & { shots: HddShot[] };
export type HddShotWithLine = HddShot & { line: MdpeLine };

/** What the editor saves (numbers as numbers, blanks as ""). */
export type HddShotInput = {
  shotNo: string;
  date?: string;
  pipeSize?: MdpePipeSize | "";
  chainageFrom?: string;
  chainageTo?: string;
  entryLat?: number | null;
  entryLng?: number | null;
  exitLat?: number | null;
  exitLng?: number | null;
  rodLengthMetres?: number;
  rods?: HddRod[];
  params?: HddShotParams;
  plan?: HddShotPlan;
  sheet?: HddShotSheet;
  laying?: HddShotLaying;
};

export type MdpeLineInput = {
  name: string;
  location?: string;
  area?: string;
  pipeSize?: MdpePipeSize | "";
  totalLengthMetres?: number | null;
  hddLengthMetres?: number | null;
  poNumber?: string;
  poDate?: string;
  status?: MdpeLine["status"];
  notes?: string;
  graph?: MdpeLineGraph;
};

/** A shot read from the client's "HDD DRILL PATH" workbook (not saved yet). */
export type ParsedHddShot = {
  sheetNames: string[];
  shotNo: string;
  date: string;
  pipeSize: MdpePipeSize | "";
  location: string;
  area: string;
  totalLengthMetres: string;
  hddLengthMetres: string;
  poNumber: string;
  poDate: string;
  client: string;
  tpia: string;
  contractor: string;
  rods: HddRod[];
  /** PBG-format sheets: the plan and header fields the other layout doesn't have. */
  roadName: string;
  machineName: string;
  reportNo: string;
  entryLat: number | null;
  entryLng: number | null;
  exitLat: number | null;
  exitLng: number | null;
  landmarks: HddLandmark[];
  crossAtMetres: number | null;
  /** Revision copies, copied rods and such; the import list shows them and unticks the sheet. */
  warnings: string[];
  /** Shown with the shot but not a problem (the sheet's prefilled rows that were left out). */
  notes?: string[];
};
