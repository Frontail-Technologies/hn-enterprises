import type { HddRoadRoute, HddShot, MdpeLine } from "./types";
import { fetchRoadRoute, roadEngine, type LatLng } from "./road/road-engine";

/**
 * A line's road (graph.gps.road, from its start / end GPS and via points) and the HDD shots laid
 * along it: where a pit is on the road (its chainage), the point a length further on, and a shot's
 * own piece of the road. The network map's `graph.route` is a separate thing and is never touched.
 */

/** How far a pit may be off the line's road and still be "on" it (m). */
export const ON_ROAD_METRES = 20;

type XY = { x: number; y: number };

/** Flat metres around the road's start: plenty for a few km. */
function projector(origin: LatLng) {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const kx = R * rad * Math.cos(origin.lat * rad);
  const ky = R * rad;
  return {
    toXY: (point: LatLng): XY => ({ x: (point.lng - origin.lng) * kx, y: (point.lat - origin.lat) * ky }),
    toLatLng: (point: XY): LatLng => ({ lat: Math.round((origin.lat + point.y / ky) * 1e6) / 1e6, lng: Math.round((origin.lng + point.x / kx) * 1e6) / 1e6 }),
  };
}

function measure(points: LatLng[]) {
  const pr = projector(points[0]);
  const xy = points.map(pr.toXY);
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i].x - xy[i - 1].x, xy[i].y - xy[i - 1].y));
  return { pr, xy, cum, length: cum.at(-1) ?? 0 };
}

/** Where `point` falls on the road: chainage from the road's start and how far off the road it is (m). */
export function placeOnRoad(points: LatLng[], point: LatLng): { chainage: number; offRoad: number } {
  if (points.length < 2) return { chainage: 0, offRoad: Infinity };
  const { pr, xy, cum } = measure(points);
  const q = pr.toXY(point);
  let best = { chainage: 0, offRoad: Infinity };
  for (let i = 1; i < xy.length; i++) {
    const a = xy[i - 1];
    const b = xy[i];
    const length = cum[i] - cum[i - 1] || 1;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (length * length)));
    const offRoad = Math.hypot(a.x + t * (b.x - a.x) - q.x, a.y + t * (b.y - a.y) - q.y);
    if (offRoad < best.offRoad) best = { chainage: cum[i - 1] + t * length, offRoad };
  }
  return best;
}

/** The point on the road at a chainage (clamped to the road's ends). */
export function pointAtChainage(points: LatLng[], chainage: number): LatLng {
  const { pr, xy, cum, length } = measure(points);
  const at = Math.max(0, Math.min(length, chainage));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < at) i++;
  const a = xy[i - 1];
  const b = xy[i];
  const t = (at - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return pr.toLatLng({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
}

/** The road between two chainages, in the order asked (a shot may run against the line's direction). */
function piece(points: LatLng[], from: number, to: number): LatLng[] {
  const { cum } = measure(points);
  const [low, high] = from <= to ? [from, to] : [to, from];
  const inside = points.filter((_, index) => cum[index] > low + 0.05 && cum[index] < high - 0.05);
  const out = [pointAtChainage(points, low), ...inside, pointAtChainage(points, high)];
  return from <= to ? out : out.reverse();
}

/** The line's road, if it has one. */
export const lineRoadOf = (line: Pick<MdpeLine, "graph"> | null | undefined) => {
  const road = line?.graph?.gps?.road;
  return road && road.points.length > 1 ? road : undefined;
};

/**
 * A shot's road as a piece of its line's road (no fetch), or null when a pit is more than 20 m off
 * the line's road (then the shot gets its own road from the map, as before).
 */
export function shotRoadFromLine(lineRoad: HddRoadRoute, pits: { entry: LatLng; exit: LatLng }, rodLength: number): HddRoadRoute | null {
  const entry = placeOnRoad(lineRoad.points, pits.entry);
  const exit = placeOnRoad(lineRoad.points, pits.exit);
  if (entry.offRoad > ON_ROAD_METRES || exit.offRoad > ON_ROAD_METRES || Math.abs(exit.chainage - entry.chainage) < 1) return null;
  const points = piece(lineRoad.points, entry.chainage, exit.chainage);
  const [low, high] = [Math.min(entry.chainage, exit.chainage), Math.max(entry.chainage, exit.chainage)];
  // Side lanes of the line's road that meet this piece.
  const junctions = lineRoad.junctions.filter((junction) => {
    const at = placeOnRoad(lineRoad.points, junction);
    return at.offRoad < 3 && at.chainage > low + 1 && at.chainage < high - 1;
  });
  const plan = roadEngine.buildPlan(points, { entry: pits.entry, exit: pits.exit, rodLength, junctions });
  return {
    points,
    junctions,
    length: Math.round(plan.length * 100) / 100,
    bends: plan.bends.map((bend) => ({ ...bend, chainage: Math.round(bend.chainage * 100) / 100, angle: Math.round(bend.angle * 10) / 10 })),
    source: "line",
    entry: pits.entry,
    exit: pits.exit,
  };
}

/** The line's road from its start to its end through the via points (one request through the app's API). */
export async function fetchLineRoad(start: LatLng, end: LatLng, via: LatLng[]): Promise<HddRoadRoute> {
  const road = await fetchRoadRoute(start, end, 3, via);
  return { ...road, ...(via.length ? { via } : {}) };
}

/** Each shot's piece of the line's road (chainage from / to), for shots whose pits are on it. */
export function shotsOnRoad(lineRoad: HddRoadRoute, shots: Pick<HddShot, "id" | "shotNo" | "entryLat" | "entryLng" | "exitLat" | "exitLng">[]) {
  const out: { id: string; shotNo: string; from: number; to: number }[] = [];
  for (const shot of shots) {
    const entry = toPoint(shot.entryLat, shot.entryLng);
    const exit = toPoint(shot.exitLat, shot.exitLng);
    if (!entry || !exit) continue;
    const a = placeOnRoad(lineRoad.points, entry);
    const b = placeOnRoad(lineRoad.points, exit);
    if (a.offRoad > ON_ROAD_METRES || b.offRoad > ON_ROAD_METRES) continue;
    out.push({ id: shot.id, shotNo: shot.shotNo, from: Math.min(a.chainage, b.chainage), to: Math.max(a.chainage, b.chainage) });
  }
  return out;
}

function toPoint(lat: string | null | undefined, lng: string | null | undefined): LatLng | null {
  const a = Number(lat);
  const b = Number(lng);
  return String(lat ?? "").trim() && String(lng ?? "").trim() && Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null;
}

export { measure as roadMeasure };

/** A following shot's pits moved along the line's road (only the ones filled in from the line). */
export type ChainUpdate = { id: string; shotNo: string; entry: LatLng | null; exit: LatLng | null; entryMoved: boolean; exitMoved: boolean; metres: number };

const pointOfShot = (lat: string | null | undefined, lng: string | null | undefined): LatLng | null => toPoint(lat, lng);
const shotNumber = (shotNo: string) => (Number.isFinite(Number(shotNo)) ? Number(shotNo) : Infinity);

/**
 * After a shot's exit pit moves: the shots after it, in order, with their "From line" pits carried
 * along (entry = the shot before's exit; exit = the entry carried by the shot's drilled length).
 * A pit someone typed is never moved; the chain carries on from it as it is. Only shots that change.
 */
export function nextShotsUpdates(
  lineRoad: HddRoadRoute,
  others: Pick<HddShot, "id" | "shotNo" | "entryLat" | "entryLng" | "exitLat" | "exitLng" | "rods" | "rodLengthMetres" | "params" | "plan">[],
  current: { shotNo: string; exit: LatLng | null },
  drilledOf: (shot: Pick<HddShot, "rods" | "rodLengthMetres" | "params">) => number,
): ChainUpdate[] {
  const after = others.filter((shot) => shotNumber(shot.shotNo) > shotNumber(current.shotNo)).sort((a, b) => shotNumber(a.shotNo) - shotNumber(b.shotNo));
  const updates: ChainUpdate[] = [];
  let previousExit = current.exit;
  for (const shot of after) {
    const fromLine = shot.plan?.gpsFromLine ?? {};
    const oldEntry = pointOfShot(shot.entryLat, shot.entryLng);
    const oldExit = pointOfShot(shot.exitLat, shot.exitLng);
    const entry = fromLine.entry && previousExit ? previousExit : oldEntry;
    let exit = oldExit;
    const drilled = drilledOf(shot);
    if (fromLine.exit && entry && drilled > 0) {
      const at = placeOnRoad(lineRoad.points, entry);
      if (at.offRoad <= ON_ROAD_METRES) exit = pointAtChainage(lineRoad.points, at.chainage + drilled);
    }
    const same = (a: LatLng | null, b: LatLng | null) => (!a && !b) || Boolean(a && b && Math.abs(a.lat - b.lat) < 5e-7 && Math.abs(a.lng - b.lng) < 5e-7);
    const entryMoved = !same(entry, oldEntry);
    const exitMoved = !same(exit, oldExit);
    if (entryMoved || exitMoved) {
      const moved = entryMoved && entry && oldEntry ? Math.abs(placeOnRoad(lineRoad.points, entry).chainage - placeOnRoad(lineRoad.points, oldEntry).chainage) : exit && oldExit ? Math.abs(placeOnRoad(lineRoad.points, exit).chainage - placeOnRoad(lineRoad.points, oldExit).chainage) : 0;
      updates.push({ id: shot.id, shotNo: shot.shotNo, entry, exit, entryMoved, exitMoved, metres: moved });
    }
    previousExit = exit;
  }
  return updates;
}
