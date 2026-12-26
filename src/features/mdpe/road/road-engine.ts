import { apiRequest } from "@/lib/api-client";
import type { HddRoadRoute } from "../types";
import { HddRoad } from "./hdd-road-engine";

/** Typed face of the vendored HDD road engine (hdd-road-engine.ts). */
export type LatLng = { lat: number; lng: number };
export type RoadPlan = {
  entry: LatLng;
  exit: LatLng;
  points: LatLng[];
  length: number;
  straight: number;
  bends: HddRoadRoute["bends"];
  junctions: (HddRoadRoute["junctions"][number] & { chainage: number })[];
  warnings: string[];
  stations: { no: number; chainage: number; lat: number; lng: number }[];
};
export type RoadLandmark = { chainage: number; left?: string; leftOffset?: number | ""; right?: string; rightOffset?: number | "" };

export const roadEngine = HddRoad as unknown as {
  processRoute(data: unknown, entry: LatLng, exit: LatLng): { source: "map"; points: LatLng[]; junctions: HddRoadRoute["junctions"] };
  buildPlan(points: LatLng[], options: { entry: LatLng; exit: LatLng; rodLength: number; junctions?: HddRoadRoute["junctions"] }): RoadPlan;
  renderSvg(
    plan: RoadPlan,
    options: { width?: number; height?: number; roadName?: string; roadWidth?: number; pipeSide?: "left" | "right"; pipeColour?: string; pipeSides?: { from: number; side: "left" | "right" }[]; landmarks?: RoadLandmark[]; offsetFrom?: "pipe" | "edge"; showStraight?: boolean; source?: string },
  ): string;
  parsePoint(lat: unknown, lng: unknown, name: string): LatLng;
  distance(a: LatLng, b: LatLng): number;
};

/** Entry / exit pits from the shot's GPS fields, or null while any is blank or wrong. */
export function pitsOf(shot: { entryLat?: string | null; entryLng?: string | null; exitLat?: string | null; exitLng?: string | null }): { entry: LatLng; exit: LatLng } | null {
  try {
    return { entry: roadEngine.parsePoint(shot.entryLat, shot.entryLng, "Entry"), exit: roadEngine.parsePoint(shot.exitLat, shot.exitLng, "Exit") };
  } catch {
    return null;
  }
}

/** The road between the pits, through the app's API (which calls the router, one request a second). */
export async function fetchRoadRoute(entry: LatLng, exit: LatLng, rodLength: number, via: LatLng[] = []): Promise<HddRoadRoute> {
  const query = new URLSearchParams({ entryLat: String(entry.lat), entryLng: String(entry.lng), exitLat: String(exit.lat), exitLng: String(exit.lng) });
  if (via.length) query.set("via", via.map((point) => `${point.lat},${point.lng}`).join(";"));
  // The server gives up on the router after 10 s; the screen doesn't wait more than 15 s either way.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const data = await Promise.race([
    apiRequest<unknown>(`/hdd-road-route?${query}`),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The road service did not answer in time")), 15_000);
    }),
  ]).finally(() => clearTimeout(timer));
  const road = roadEngine.processRoute(data, entry, exit);
  const plan = roadEngine.buildPlan(road.points, { entry, exit, rodLength, junctions: road.junctions });
  return {
    points: road.points.map((point) => ({ lat: round6(point.lat), lng: round6(point.lng) })),
    junctions: road.junctions,
    length: Math.round(plan.length * 100) / 100,
    bends: plan.bends.map((bend) => ({ ...bend, chainage: Math.round(bend.chainage * 100) / 100, angle: Math.round(bend.angle * 10) / 10 })),
    source: "map",
    entry,
    exit,
  };
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** The saved route worked out again for drawing (lengths, stations, junctions on the road). */
export function planOfRoute(route: HddRoadRoute, rodLength: number): RoadPlan {
  return roadEngine.buildPlan(route.points, { entry: route.entry, exit: route.exit, rodLength, junctions: route.junctions });
}

/** Same pits as the saved route (to the 6th decimal): no new fetch. */
export const samePits = (route: HddRoadRoute | undefined, pits: { entry: LatLng; exit: LatLng } | null) =>
  Boolean(route && pits && [route.entry.lat - pits.entry.lat, route.entry.lng - pits.entry.lng, route.exit.lat - pits.exit.lat, route.exit.lng - pits.exit.lng].every((d) => Math.abs(d) < 1e-6));
