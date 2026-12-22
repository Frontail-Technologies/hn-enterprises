import { MARKER_KEYS, type MarkerKey } from "./types";

/** A mark on a shot's AS GRAPH station, with its size ("63", "90x63"). */
export type ShotMark = { mark: string; size: string };

/**
 * What a shot's station marks put in, as the client's marker sheet counts it: stone marker = route
 * marker, pole marker, the two valve chambers, and valves by size (the mark's size, else the shot's).
 */
export function markerCounts(marks: ShotMark[], shotSize: string): Record<MarkerKey, number> {
  const counts = Object.fromEntries(MARKER_KEYS.map((key) => [key, 0])) as Record<MarkerKey, number>;
  for (const { mark, size } of marks) {
    if (mark === "stoneMarker") counts.routeMarker += 1;
    else if (mark === "poleMarker") counts.poleMarker += 1;
    else if (mark === "chamber600") counts.chamber600 += 1;
    else if (mark === "chamber1000") counts.chamber1000 += 1;
    else if (mark === "valve") {
      const valveSize = (size.split(/x|×/i)[0] || shotSize).trim();
      const key = `valve${valveSize}` as MarkerKey;
      if (key in counts) counts[key] += 1;
    }
  }
  return counts;
}

export const hasMarkers = (counts: Record<MarkerKey, number>) => MARKER_KEYS.some((key) => counts[key] > 0);
