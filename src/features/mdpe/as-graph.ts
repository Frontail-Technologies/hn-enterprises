import { metres, profileRows, shotFigures } from "./hdd";
import type { HddShot, HddStation, MdpeLine, MdpePipeSize } from "./types";

/**
 * The line's AS GRAPH (as-built network drawing): every shot of the line on one A1 sheet, in
 * chainage order, with the bill of materials worked out from the shots.
 */

/** A1 landscape at 96 dpi. */
export const GRAPH_SHEET = { width: 3179, height: 2245 } as const;

/** Pipe colours by size, as the AS GRAPH legend. */
export const PIPE_COLOURS: Record<MdpePipeSize, string> = { "20": "#06b6d4", "32": "#1d4ed8", "63": "#16a34a", "90": "#d946ef", "125": "#dc2626" };

/** "12+671" -> 12671; anything else NaN. */
const chainage = (value: string | null) => {
  const match = String(value ?? "").match(/^\s*(\d+)\s*\+\s*(\d+(?:\.\d+)?)\s*$/);
  return match ? Number(match[1]) * 1000 + Number(match[2]) : NaN;
};

/** Shots in the order they run along the road: by chainage, else shot no., else when they were added. */
export function orderShots(shots: HddShot[]) {
  return [...shots].sort((a, b) => {
    const [ca, cb] = [chainage(a.chainageFrom), chainage(b.chainageFrom)];
    if (Number.isFinite(ca) && Number.isFinite(cb) && ca !== cb) return ca - cb;
    const [na, nb] = [Number(a.shotNo), Number(b.shotNo)];
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/** The shot's length as the drill sheet gives it (typed HDD length, else where the last rod ends). */
export function shotLength(shot: HddShot) {
  const typed = Number(shot.params?.drillingLength);
  if (typed > 0) return typed;
  return shotFigures(profileRows(shot.rods, Number(shot.rodLengthMetres) || 3)).drillingLength;
}

export const shotSize = (shot: HddShot, line: Pick<MdpeLine, "pipeSize">) => (shot.pipeSize || line.pipeSize || "") as MdpePipeSize | "";

/** "Ø125 x 32 mm" -> "125x32". */
export const normaliseSize = (value: string | undefined) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/mm|ø|Ø|\s/g, "")
    .replace(/\*/g, "x");

export type BomRow = { group: string; size: string; value: string };

const SIZES: MdpePipeSize[] = ["125", "90", "63", "32", "20"];

/** The bill's group for each fitting mark (valves split by size: I.V. / BALL VALVE). */
const FITTING_GROUPS: Record<string, string> = {
  coupler: "COUPLER",
  saddle: "SADDLE",
  reducer: "REDUCER",
  tee: "EQUAL TEE",
  elbow: "ELBOW",
  endcap: "ENDCAP",
  transition: "TRANSITION FITTING",
  valve: "BALL VALVE",
};

/** "63x32" -> "Ø63xØ32". */
const sizeLabel = (size: string) => size.split("x").map((part) => `Ø${part}`).join("x");

/**
 * The AS GRAPH bill of materials: pipe metres per size from the shots, fittings counted from the
 * stations' marks (a fitting without a size counts at its shot's size), the rest as typed.
 */
export function billOfMaterials(line: MdpeLine, shots: HddShot[]) {
  const pipe = new Map<string, number>();
  const fittings = new Map<string, number>();
  for (const shot of shots) {
    const size = shotSize(shot, line);
    if (size) pipe.set(size, (pipe.get(size) ?? 0) + shotLength(shot));
    for (const station of shot.plan?.stations ?? []) {
      if (!station.mark) continue;
      // Sizes big first ("32x63" is the 63x32 reducer).
      const markSize = normaliseSize(station.markSize).split("x").filter(Boolean).sort((a, b) => Number(b) - Number(a)).join("x");
      const key = `${station.mark}:${markSize || size}`;
      fittings.set(key, (fittings.get(key) ?? 0) + 1);
    }
  }
  const count = (mark: string, size: string) => {
    const total = fittings.get(`${mark}:${size}`) ?? 0;
    return total ? String(total) : "-";
  };
  const markTotal = (mark: string) => {
    let total = 0;
    for (const [key, value] of fittings) if (key.startsWith(`${mark}:`)) total += value;
    return total ? String(total) : "-";
  };
  const graph = line.graph ?? {};
  const pipes: BomRow[] = SIZES.map((size) => ({ group: "PIPE", size: `Ø${size}`, value: pipe.get(size) ? metres(pipe.get(size) ?? 0) : "-" }));
  // The standard rows the sheet always prints (a dash when none), as "mark:size".
  const standard: { group: string; mark: string; size: string; label: string }[] = [
    ...SIZES.map((size) => ({ group: "COUPLER", mark: "coupler", size, label: `Ø${size}` })),
    ...["125x32", "63x32", "63x20", "32x20"].map((size) => ({ group: "SADDLE", mark: "saddle", size, label: sizeLabel(size) })),
    ...["125x90", "90x63", "63x32", "32x20"].map((size) => ({ group: "REDUCER", mark: "reducer", size, label: sizeLabel(size) })),
    ...SIZES.map((size) => ({ group: "EQUAL TEE", mark: "tee", size, label: `Ø${size}` })),
    ...["90", "63", "32"].map((size) => ({ group: "ELBOW", mark: "elbow", size, label: `Ø${size}x90°` })),
    ...SIZES.map((size) => ({ group: "ENDCAP", mark: "endcap", size, label: `Ø${size}` })),
    { group: "TRANSITION FITTING", mark: "transition", size: "20", label: '1/2"xØ20' },
    { group: "TRANSITION FITTING", mark: "transition", size: "32", label: '1"xØ32' },
    // Isolation valves on the service lines (a valve mark at 20 / 32 mm).
    { group: "I.V.", mark: "valve", size: "20", label: '1/2"xØ20' },
    { group: "I.V.", mark: "valve", size: "32", label: '1"xØ32' },
    { group: "BALL VALVE", mark: "valve", size: "125", label: "Ø125" },
    { group: "BALL VALVE", mark: "valve", size: "90", label: "Ø90" },
  ];
  const fittingRows: BomRow[] = standard.map((row) => ({ group: row.group, size: row.label, value: count(row.mark, row.size) }));
  // Any other fitting marked on the drawing (a size the standard rows don't have) is added after its
  // group, so nothing marked is left out of the bill.
  const printed = new Set(standard.map((row) => `${row.mark}:${row.size}`));
  const extras = [...fittings.entries()]
    .filter(([key]) => !printed.has(key) && FITTING_GROUPS[key.split(":")[0]])
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  for (const [key, total] of extras) {
    const [mark, size = ""] = key.split(":");
    const group = mark === "valve" ? (Number(size.split("x")[0]) <= 32 ? "I.V." : "BALL VALVE") : FITTING_GROUPS[mark];
    const label = size ? (mark === "elbow" ? `${sizeLabel(size)}x90°` : sizeLabel(size)) : "";
    const after = fittingRows.findLastIndex((row) => row.group === group);
    fittingRows.splice(after < 0 ? fittingRows.length : after + 1, 0, { group, size: label, value: String(total) });
  }
  return {
    pipes,
    others: [
      { group: "WARNING MAT", size: "300x0.25", value: graph.warningMat250 || "-" },
      { group: "WARNING MAT", size: "300x1.00", value: graph.warningMat1000 || "-" },
      { group: "HDPE PIPE", size: "Ø125", value: graph.hdpe125 || "-" },
      { group: "HDPE PIPE", size: "Ø50", value: graph.hdpe50 || "-" },
    ] as BomRow[],
    fittings: fittingRows,
    markers: [
      { group: "PLATE MARKER", size: "", value: markTotal("plateMarker") },
      { group: "STONE MARKER", size: "", value: markTotal("stoneMarker") },
      { group: "POLE MARKER", size: "", value: markTotal("poleMarker") },
      { group: "S.R.", size: "", value: graph.sr || "-" },
      { group: "LINE PRESSURE", size: "", value: graph.linePressure || "-" },
    ] as BomRow[],
  };
}

/** 26.142778 -> 26°8'34"N (as the drawing writes GPS). */
export function dms(value: string | null, positive: string, negative: string) {
  const number = Number(value);
  if (!value || !Number.isFinite(number)) return "";
  const absolute = Math.abs(number);
  const degrees = Math.floor(absolute);
  const minutesFull = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesFull);
  const seconds = Math.round((minutesFull - minutes) * 60);
  return `${degrees}°${minutes}'${seconds}"${number >= 0 ? positive : negative}`;
}

/** Stations by distance, where one has a distance. */
export const sortedStations = (stations: HddStation[] | undefined) => [...(stations ?? [])].sort((a, b) => a.atMetres - b.atMetres);

/**
 * Stations typed or pasted from Excel: one per line, columns At (m), Centre offset, Depth,
 * Property offset, Name (the name may have spaces; it is the rest of the line).
 */
export function parseStations(text: string, newId: () => string): HddStation[] {
  const stations: HddStation[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.includes("\t") ? line.split("\t").map((cell) => cell.trim()) : line.trim().split(/\s+/);
    if (!cells.length || !/\d/.test(cells[0] ?? "")) continue;
    const at = Number(String(cells[0]).replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(at)) continue;
    const plain = (cell: string | undefined) => String(cell ?? "").replace(/^D-/i, "").trim();
    stations.push({
      id: newId(),
      atMetres: at,
      centreOffset: plain(cells[1]) || undefined,
      depth: plain(cells[2]) || undefined,
      propertyOffset: plain(cells[3]) || undefined,
      label: cells.slice(4).join(" ").trim() || undefined,
    });
  }
  return stations;
}
