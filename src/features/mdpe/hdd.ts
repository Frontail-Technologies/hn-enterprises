import type { HddLandmark, HddRod, HddShot, MdpeLine } from "./types";

/**
 * HDD bore plan sheet: numbers worked out from a shot's rods, a paste parser for rod tables, and
 * where things go on the A3 sheet (shared by the editor's live sheet and the downloads).
 */

export const SHEET = { width: 1587, height: 1123 } as const;

/** The drawing columns: the plan view and the profile share one distance scale. */
export const AXIS_X = { left: 236, right: 1128 } as const;

export type ProfileRow = { no: number; step: number; cumulative: number; depth: number; angle: string };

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
  drillingLength: number;
  horizontalLength: number;
  maxDepth: number;
  entryAngle: string;
  exitAngle: string;
};

/** Angle (degrees, one place) of a bore leg that drops `rise` metres over `length` metres of rod. */
const legAngle = (rise: number, length: number) => (length > 0 ? round((Math.asin(Math.min(1, Math.abs(rise) / length)) * 180) / Math.PI, 1) : 0);

/** What the sheet prints when the shot doesn't give it: worked out from the rods (the bore leaves the ground at 0). */
export function shotFigures(rows: ProfileRow[]): ShotFigures {
  let horizontal = 0;
  let depth = 0;
  for (const row of rows) {
    const rise = row.depth - depth;
    horizontal += Math.sqrt(Math.max(0, row.step ** 2 - rise ** 2));
    depth = row.depth;
  }
  const first = rows[0];
  const last = rows.at(-1);
  const beforeLast = rows.at(-2);
  return {
    drillingLength: last?.cumulative ?? 0,
    horizontalLength: round(horizontal),
    maxDepth: rows.length ? Math.max(...rows.map((row) => row.depth)) : 0,
    entryAngle: first ? `${legAngle(first.depth, first.step)}°` : "",
    exitAngle: last && beforeLast ? `${legAngle(last.depth - beforeLast.depth, last.step)}°` : "",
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

/** Distance along the bore (m) to x on the sheet. */
export function distanceScale(length: number) {
  const span = AXIS_X.right - AXIS_X.left;
  return (metres: number) => AXIS_X.left + (length > 0 ? (Math.min(Math.max(metres, 0), length) / length) * span : 0);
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

/** Number as the sheet prints it ("231.12"). */
export const metres = (value: number, places = 2) => (Number.isFinite(value) ? value.toFixed(places) : "");

/** The sheet's title lines: typed, or made from the line and shot. */
export function sheetTitle(shot: Pick<HddShot, "sheet" | "pipeSize" | "chainageFrom" | "chainageTo">, line: Pick<MdpeLine, "name" | "location" | "pipeSize"> | undefined) {
  const typed = shot.sheet.title?.trim();
  if (typed) return typed.split(/\r?\n/).filter(Boolean);
  const size = shot.pipeSize || line?.pipeSize;
  const where = line?.location || line?.name;
  return [
    "BORE PLAN OF ROAD CROSSING",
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
