/** Distances on the map ([lat, lng] points), in metres. */
export type LatLng = [number, number];

const R = 6371008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function distanceMetres(a: LatLng, b: LatLng) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A path's length (sum of its legs). */
export function pathMetres(points: LatLng[]) {
  let total = 0;
  for (let index = 1; index < points.length; index++) total += distanceMetres(points[index - 1], points[index]);
  return total;
}

/** How far a point is from a path (nearest leg; flat-earth inside a leg, fine at street scale). */
export function distanceToPath(point: LatLng, path: LatLng[]) {
  if (!path.length) return Infinity;
  if (path.length === 1) return distanceMetres(point, path[0]);
  const k = Math.cos(rad(point[0]));
  const xy = (p: LatLng) => [rad(p[1]) * k * R, rad(p[0]) * R] as const;
  const [px, py] = xy(point);
  let best = Infinity;
  for (let index = 1; index < path.length; index++) {
    const [ax, ay] = xy(path[index - 1]);
    const [bx, by] = xy(path[index]);
    const dx = bx - ax;
    const dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

/** South-west / north-east corners of every point given. */
export function boundsOf(points: LatLng[]): [LatLng, LatLng] | null {
  if (!points.length) return null;
  let [s, w, n, e] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lat, lng] of points) {
    s = Math.min(s, lat);
    n = Math.max(n, lat);
    w = Math.min(w, lng);
    e = Math.max(e, lng);
  }
  return [[s, w], [n, e]];
}
