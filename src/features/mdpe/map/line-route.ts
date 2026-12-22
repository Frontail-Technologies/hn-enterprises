import { distanceMetres, type LatLng } from "../geo";
import type { MdpeLine } from "../types";

/**
 * A line's path from its HDD shots: entry → exit pit of each shot, in shot order (a pit shared with
 * the next shot, or within 1 m of it, goes in once).
 */
export function shotsRoute(pits: MdpeLine["pits"]): LatLng[] {
  const ordered = [...(pits ?? [])].sort((a, b) => {
    const [na, nb] = [Number(a.shotNo), Number(b.shotNo)];
    return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : a.shotNo.localeCompare(b.shotNo, undefined, { numeric: true });
  });
  const points: LatLng[] = [];
  for (const pit of ordered) {
    for (const point of [pit.entry, pit.exit]) {
      if (!point) continue;
      const last = points.at(-1);
      if (!last || distanceMetres(last, point) > 1) points.push(point);
    }
  }
  return points;
}

/** The path the map draws for a line: its route (drawn / imported), else the one from its shots. */
export function lineRoute(line: Pick<MdpeLine, "graph" | "pits">): LatLng[] {
  const route = line.graph?.route?.points ?? [];
  return route.length > 1 ? route : shotsRoute(line.pits);
}

/** The line has no route of its own; the map shows it from its shots' pits. */
export const routeFromPits = (line: Pick<MdpeLine, "graph" | "pits">) => (line.graph?.route?.points.length ?? 0) < 2 && shotsRoute(line.pits).length > 1;
