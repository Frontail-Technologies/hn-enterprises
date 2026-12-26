import { linePlace } from "./line-place";
import type { HddLandmark, HddRoadBend, HddRod, HddShot, MdpeLine } from "./types";

/**
 * HDD bore plan sheet: numbers worked out from a shot's rods, a paste parser for rod tables, and
 * where things go on the A3 sheet (shared by the editor's live sheet and the downloads).
 */

export const SHEET = { width: 1587, height: 1123 } as const;

/** The drawing columns: the plan view and the profile share one distance scale. */
export const AXIS_X = { left: 236, right: 1012 } as const;

/** `depth` null: no reading typed for the rod (left blank, e.g. rods made from the map road). */
export type ProfileRow = { no: number; step: number; cumulative: number; depth: number | null; angle: string };

/** A depth was read for the rod (a blank depth is no reading, never 0). */
export const hasDepth = (value: number | null | undefined): value is number => value != null && Number.isFinite(value);

/** How many rods have no depth typed. */
export const missingDepths = (rods: { depth: number | null }[]) => rods.filter((rod) => !hasDepth(rod.depth)).length;

const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;

/** Rods in order with each rod's length and the running distance (from the rods' own distances when they rise). */
export function profileRows(rods: HddRod[], rodLength: number): ProfileRow[] {
  const sorted = [...rods].sort((a, b) => a.no - b.no);
  let previous = 0;
  return sorted.map((rod, index) => {
    const fallback = (index + 1) * rodLength;
    const cumulative = rod.distance > previous ? rod.distance : Math.max(fallback, previous + rodLength);
    const row = { no: rod.no, step: round(cumulative - previous), cumulative: round(cumulative), depth: rod.depth, angle: rod.angle };
    previous = cumulative;
    return row;
  });
}

export type ShotFigures = {
  /** Where the last rod ends (Excel: Distance = previous + rod length). */
  drillingLength: number;
  /** The deepest reading; null when no rod has a depth. */
  maxDepth: number | null;
};

/**
 * Only what the client's drill path sheet itself works out: the running distance and the
 * readings. Angles and lengths that the sheet doesn't calculate are printed as typed.
 */
export function shotFigures(rows: ProfileRow[]): ShotFigures {
  return {
    drillingLength: rows.at(-1)?.cumulative ?? 0,
    maxDepth: rows.some((row) => hasDepth(row.depth)) ? Math.max(...rows.filter((row) => hasDepth(row.depth)).map((row) => row.depth as number)) : null,
  };
}

/**
 * Rods typed or pasted from Excel: one rod per line, columns split by tabs, commas or spaces.
 * 4 columns = Sl.No, Distance, Angle, Depth (the client's sheet); 3 = Distance, Angle, Depth;
 * 2 = Distance, Depth; 1 = Depth. Header and blank lines are skipped.
 */
export function parseRodTable(text: string, rodLength: number): HddRod[] {
  const rods: HddRod[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line
      .split(/\t|,|\s{1,}/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (!cells.length || !/\d/.test(cells[0])) continue;
    const value = (cell: string | undefined) => {
      const parsed = Number(String(cell ?? "").replace(/[^0-9.+-]/g, ""));
      return Number.isFinite(parsed) ? parsed : NaN;
    };
    const index = rods.length + 1;
    let rod: HddRod | null = null;
    if (cells.length >= 4) rod = { no: value(cells[0]), distance: value(cells[1]), angle: cells[2], depth: value(cells[3]) };
    else if (cells.length === 3) rod = { no: index, distance: value(cells[0]), angle: cells[1], depth: value(cells[2]) };
    else if (cells.length === 2) rod = { no: index, distance: value(cells[0]), angle: "", depth: value(cells[1]) };
    else rod = { no: index, distance: index * rodLength, angle: "", depth: value(cells[0]) };
    if (!Number.isFinite(rod.depth)) continue;
    if (!Number.isFinite(rod.no) || rod.no <= 0) rod.no = index;
    if (!Number.isFinite(rod.distance)) rod.distance = rod.no * rodLength;
    rods.push(rod);
  }
  return rods;
}

export const newLandmarkId = () => Math.random().toString(36).slice(2, 10);

/** What a landmark is, from its name (WALL, GATE, ELECTRIC POLL, SHOP, H.NO..., NALA, OPEN AREA, ...PATH). */
export function guessLandmarkKind(label: string): HddLandmark["kind"] {
  const upper = label.toUpperCase();
  if (/MANDIR|TEMPLE|MASJID|CHURCH|NAMGHAR/.test(upper)) return "worship";
  if (/\b(PATH|ROAD|NAGAR|LANE|BYLANE|MARG|STREET)\b/.test(upper) && !/WALL|GATE|SHOP|H\.?\s*NO/.test(upper)) return "road";
  if (/\bWALL\b|B WALL/.test(upper)) return "wall";
  if (/\bGATE\b/.test(upper)) return "gate";
  if (/POLL|POLE|\bEP\b/.test(upper)) return "pole";
  if (/NALA|DRAIN/.test(upper)) return "drain";
  if (/OPEN\s*AREA|OPEN PLOT|PLOT/.test(upper)) return "plot";
  if (/HOSPITAL|CLINIC/.test(upper)) return "hospital";
  if (/PETROL/.test(upper)) return "petrol";
  if (/SHOP|STORE|SALOON|SALON|HOTEL|OFFICE/.test(upper)) return "shop";
  if (/H\.?\s*NO|HOME|HOUSE|RESIDEN|MENSION|MANSION|GMC\b|QUARTER/.test(upper)) return "house";
  if (/\bTREE\b/.test(upper)) return "tree";
  if (/CULVERT/.test(upper)) return "culvert";
  return "other";
}

/** The landmark on `side` at a rod (within half a rod of its distance), as the rod table shows it. */
export function landmarkAtRod(landmarks: HddLandmark[], side: HddLandmark["side"], distance: number, rodLength: number) {
  return landmarks.find((item) => item.side === side && Math.abs(item.atMetres - distance) <= rodLength / 2 + 1e-6);
}

/** The rod reading at (or nearest to, within half a rod of) a distance along the bore. */
export function rodDepthAt(rows: ProfileRow[], metres: number, rodLength: number) {
  const nearest = rows.filter((row) => hasDepth(row.depth) && Math.abs(row.cumulative - metres) <= rodLength / 2 + 1e-6).sort((a, b) => Math.abs(a.cumulative - metres) - Math.abs(b.cumulative - metres))[0];
  return nearest?.depth ?? undefined;
}

/** Distance along the bore (m) to x on the sheet. */
export function distanceScale(length: number) {
  const span = AXIS_X.right - AXIS_X.left;
  return (metres: number) => AXIS_X.left + (length > 0 ? (Math.min(Math.max(metres, 0), length) / length) * span : 0);
}

/** Paper size of a drawing px on A3 (420 mm over the sheet's width). */
export const MM_PER_PX = 420 / SHEET.width;

/** Sheet px per metre along the bore. */
export const pxPerMetre = (length: number) => (length > 0 ? (AXIS_X.right - AXIS_X.left) / length : 1);

/** "1 : 1100" for a drawing at `pxPerM` on A3 (rounded to a tidy number). */
export function paperScale(pxPerM: number) {
  const ratio = 1000 / (pxPerM * MM_PER_PX);
  const step = ratio > 2000 ? 500 : ratio > 500 ? 100 : ratio > 100 ? 50 : 10;
  return `1 : ${Math.max(step, Math.round(ratio / step) * step)}`;
}

/**
 * The road's centre line on the plan as a sideways shift (px, + = down) at any x: a smooth curve
 * through the typed bends (to the same scale as along the road), level beyond the first and last.
 */
export function roadShape(bends: HddRoadBend[] | undefined, length: number) {
  const toX = distanceScale(length);
  const perM = pxPerMetre(length);
  const knots = [...(bends ?? [])]
    .filter((bend) => Number.isFinite(bend.atMetres) && Number.isFinite(bend.offsetMetres))
    .sort((a, b) => a.atMetres - b.atMetres)
    .map((bend) => ({ x: toX(bend.atMetres), y: Math.max(-90, Math.min(90, -bend.offsetMetres * perM)) }));
  const at = (x: number): number => {
    if (!knots.length) return 0;
    if (x <= knots[0].x) return knots[0].y;
    const lastKnot = knots[knots.length - 1];
    if (x >= lastKnot.x) return lastKnot.y;
    const i = knots.findIndex((knot, index) => x >= knot.x && x <= (knots[index + 1]?.x ?? Infinity));
    const [p0, p1, p2, p3] = [knots[i - 1] ?? knots[i], knots[i], knots[i + 1], knots[i + 2] ?? knots[i + 1]];
    const span = p2.x - p1.x || 1;
    const t = (x - p1.x) / span;
    // Catmull-Rom slopes, as a cubic Hermite in x.
    const m1 = ((p2.y - p0.y) / (p2.x - p0.x || 1)) * span;
    const m2 = ((p3.y - p1.y) / (p3.x - p1.x || 1)) * span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1.y + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2.y + (t3 - t2) * m2;
  };
  /** The road's direction at x, in degrees (for turning things beside it). */
  const angle = (x: number) => (Math.atan2(at(x + 2) - at(x - 2), 4) * 180) / Math.PI;
  return { at, angle, bent: knots.length > 0 };
}

export type PlacedLandmark = HddLandmark & { x: number; row: number };

/** Landmarks on the plan: by distance, and stepped into a second row where they would sit on each other. */
export function placeLandmarks(landmarks: HddLandmark[], length: number, minGap = 92): PlacedLandmark[] {
  const toX = distanceScale(length);
  const placed: PlacedLandmark[] = [];
  for (const side of ["above", "below"] as const) {
    const lastX = [-Infinity, -Infinity];
    for (const landmark of landmarks.filter((item) => item.side === side).sort((a, b) => a.atMetres - b.atMetres)) {
      const x = toX(landmark.atMetres);
      const row = x - lastX[0] >= minGap ? 0 : x - lastX[1] >= minGap ? 1 : 0;
      lastX[row] = x;
      placed.push({ ...landmark, x, row });
    }
  }
  return placed;
}

/**
 * A smooth curve through every point (Catmull-Rom as cubic Béziers): the bore is drawn round,
 * like the drawing, and still passes exactly through each rod's reading.
 */
export function smoothPath(points: (readonly [number, number])[]) {
  if (points.length < 2) return "";
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** The PBG sheet's pages: `rodsPerPage` rods (150 m at 3 m rods) each, as the Excel workbook. */
export const PBG_RODS_PER_PAGE = 50;

export type PbgPage = { index: number; rows: ProfileRow[]; firstNo: number; lastNo: number; fromMetres: number; toMetres: number };

/** Rods split into the sheet's pages; a shot with no rods still has one (empty) page. */
export function pbgPages(rows: ProfileRow[], rodLength: number, rodsPerPage = PBG_RODS_PER_PAGE): PbgPage[] {
  const count = Math.max(1, Math.ceil(rows.length / rodsPerPage));
  return Array.from({ length: count }, (_, index) => {
    const pageRows = rows.slice(index * rodsPerPage, (index + 1) * rodsPerPage);
    const firstNo = index * rodsPerPage + 1;
    return {
      index,
      rows: pageRows,
      firstNo,
      lastNo: firstNo + rodsPerPage - 1,
      fromMetres: index * rodsPerPage * rodLength,
      toMetres: (index + 1) * rodsPerPage * rodLength,
    };
  });
}

/** Number as the sheet prints it ("231.12"). */
export const metres = (value: number, places = 2) => (Number.isFinite(value) ? value.toFixed(places) : "");

/** The sheet's title lines: typed, or made from the line and shot. */
export function sheetTitle(shot: Pick<HddShot, "sheet" | "pipeSize" | "chainageFrom" | "chainageTo">, line: Pick<MdpeLine, "name" | "area" | "pipeSize"> | undefined) {
  const typed = shot.sheet.title?.trim();
  if (typed) return typed.split(/\r?\n/).filter(Boolean);
  const size = shot.pipeSize || line?.pipeSize;
  const where = linePlace(line);
  const crossing = shot.sheet.crossing === "across" ? "ROAD CROSSING" : "ROAD PARALLEL CROSSING";
  return [
    `${shot.sheet.stage === "as_built" ? "AS-BUILT " : "PROPOSED "}BORE PLAN OF ${crossing}`,
    "BY HDD METHOD",
    `DRAWING FOR ${size ? `Ø${size}MM ` : ""}MDPE GAS PIPELINE`,
    ...(shot.chainageFrom || shot.chainageTo ? [`(AT CH:-${shot.chainageFrom || "?"} TO ${shot.chainageTo || "?"})`] : where ? [`(${where.toUpperCase()})`] : []),
  ];
}

export function defaultNotes(size: string | null | undefined) {
  return [
    "ALL DIMENSIONS ARE IN METRES.",
    "ENTRY/EXIT SIDE SHALL DEPEND ON SITE CONDITIONS.",
    `PIPE: ${size ? `Ø${size}MM ` : ""}MDPE GAS PIPELINE.`,
    "BORE PATH MAY CHANGE AT THE TIME OF CONSTRUCTION DUE TO UNDERGROUND UTILITIES / OBSTRUCTIONS.",
    "METHOD FOR PIPELINE LAYING: HDD.",
  ];
}
