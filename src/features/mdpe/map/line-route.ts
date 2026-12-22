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

/** A mark from a shot's AS GRAPH, placed on the map along the shot. */
export type ShotMapMark = { id: string; lineId: string; shotId?: string; shotNo: string; kind: "valve" | "routeMarker" | "poleMarker" | "chamber600" | "chamber1000"; size: string | null; atMetres: number; point: LatLng };

const SHOT_MARK_KIND: Record<string, ShotMapMark["kind"]> = { valve: "valve", stoneMarker: "routeMarker", poleMarker: "poleMarker", chamber600: "chamber600", chamber1000: "chamber1000" };

/**
 * The marks of a line's shots on the map: each at its distance from the entry pit, along the straight
 * entry → exit pit of its shot (the shot's length from its rods, else the pits' distance). A valve
 * without a size takes the shot's (or the line's) size.
 */
export function shotMapMarks(line: Pick<MdpeLine, "id" | "pits" | "pipeSize">): ShotMapMark[] {
  const out: ShotMapMark[] = [];
  for (const pit of line.pits ?? []) {
    if (!pit.entry || !pit.exit || !pit.marks?.length) continue;
    const length = pit.lengthMetres && pit.lengthMetres > 0 ? pit.lengthMetres : distanceMetres(pit.entry, pit.exit);
    pit.marks.forEach((mark, index) => {
      const kind = SHOT_MARK_KIND[mark.mark];
      if (!kind) return;
      const t = length > 0 ? Math.min(1, Math.max(0, mark.atMetres / length)) : 0;
      const point: LatLng = [pit.entry![0] + (pit.exit![0] - pit.entry![0]) * t, pit.entry![1] + (pit.exit![1] - pit.entry![1]) * t];
      const size = kind === "valve" ? (mark.size.match(/\d+/)?.[0] ?? pit.pipeSize ?? line.pipeSize ?? null) : null;
      out.push({ id: `${pit.shotId ?? pit.shotNo}-${index}`, lineId: line.id, shotId: pit.shotId, shotNo: pit.shotNo, kind, size, atMetres: mark.atMetres, point });
    });
  }
  return out;
}
