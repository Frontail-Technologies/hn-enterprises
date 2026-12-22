import L from "leaflet";
import type { MarkKind, MarkerKey } from "@/features/client-billing/types";

/** The marks that can be put on the Network Map, as the client's My Maps has them (and our sheets count them). */
export const MARK_TOOLS: { kind: Exclude<MarkKind, "marker">; label: string; sized?: boolean }[] = [
  { kind: "valve", label: "Ball valve", sized: true },
  { kind: "note", label: "Note pin" },
  { kind: "chamber600", label: "Chamber 600×600" },
  { kind: "chamber1000", label: "Chamber 1000×1000" },
  { kind: "routeMarker", label: "Route marker" },
  { kind: "poleMarker", label: "Pole marker" },
];
export const VALVE_SIZES = ["32", "63", "90", "125"];

export const markLabel = (kind: MarkKind, size?: string | null) =>
  kind === "valve" ? (size ? `${size}mm ball valve` : "Ball valve") : (MARK_TOOLS.find((tool) => tool.kind === kind)?.label ?? "Marker");

/** What the mark adds to the client's marker sheet (ball valve 90 -> 90 VALVE...). */
export function markCounts(kind: MarkKind, size?: string | null): Partial<Record<MarkerKey, number>> {
  if (kind === "valve") return VALVE_SIZES.includes(size ?? "") ? { [`valve${size}`]: 1 } : {};
  if (kind === "chamber600" || kind === "chamber1000" || kind === "routeMarker" || kind === "poleMarker") return { [kind]: 1 };
  return {};
}

/** Drawn on a 26-unit grid, shown at 32 px on the map. */
const ICON = 32;
const SCALE = ICON / 26;
function svgIcon(svg: string, anchor: [number, number] = [13, 13]) {
  return L.divIcon({ className: "", html: svg.replace('width="26" height="26"', `width="${ICON}" height="${ICON}"`), iconSize: [ICON, ICON], iconAnchor: [anchor[0] * SCALE, anchor[1] * SCALE] });
}

/** Icons: red ✕ circle for a ball valve (as the client's My Maps), red pin for a note, and the site look of a valve chamber cover, a route marker post and a pole marker plate. */
export function markIcon(kind: MarkKind, size?: string | null, selected = false) {
  const ring = selected ? '<circle cx="13" cy="13" r="12.5" fill="none" stroke="#111827" stroke-width="2"/>' : "";
  if (kind === "valve") {
    // Red like the client's My Maps cross; the size is in its name and the panel.
    const colour = "#dc2626";
    return svgIcon(
      `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<circle cx="13" cy="13" r="10" fill="${colour}" stroke="#fff" stroke-width="2"/><path d="M9 9 L17 17 M17 9 L9 17" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`,
    );
  }
  if (kind === "note" || kind === "marker") {
    return svgIcon(
      `<svg width="26" height="26" viewBox="0 0 26 26"><path d="M13 25 C13 25 4 15.5 4 10 a9 9 0 0 1 18 0 c0 5.5 -9 15 -9 15z" fill="${selected ? "#991b1b" : "#dc2626"}" stroke="#fff" stroke-width="1.5"/><circle cx="13" cy="10" r="3.4" fill="#fff"/></svg>`,
      [13, 25],
    );
  }
  if (kind === "chamber600" || kind === "chamber1000") {
    // A valve chamber as on site: a square cast cover with its grid (1000×1000 drawn bigger).
    const big = kind === "chamber1000";
    const [o, w] = big ? [2.5, 21] : [5.5, 15];
    const step = w / 3;
    const grid = [1, 2].map((i) => `<path d="M${o + step * i} ${o + 2} V${o + w - 2} M${o + 2} ${o + step * i} H${o + w - 2}" stroke="#9ca3af" stroke-width="1.1"/>`).join("");
    return svgIcon(
      `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<rect x="${o}" y="${o}" width="${w}" height="${w}" rx="2" fill="#4b5563" stroke="#fff" stroke-width="2"/>${grid}<rect x="${o + 1.6}" y="${o + 1.6}" width="${w - 3.2}" height="${w - 3.2}" rx="1" fill="none" stroke="#facc15" stroke-width="1.3"/></svg>`,
    );
  }
  if (kind === "routeMarker") {
    // A route marker as on site: a concrete post in the ground with its yellow "GAS" cap.
    return svgIcon(
      `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<path d="M8.5 9 H17.5 L18.5 23 H7.5 Z" fill="#9ca3af" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 3.5 H18 L17.5 10 H8.5 Z" fill="#facc15" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 6.8 H16" stroke="#dc2626" stroke-width="2"/></svg>`,
      [13, 23],
    );
  }
  // Pole marker as on site: a yellow plate with a red band ("GAS PIPELINE") on a pole.
  return svgIcon(
    `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<rect x="11.8" y="9" width="2.4" height="15" fill="#1f2937"/><rect x="4" y="2.5" width="18" height="10" rx="1.5" fill="#facc15" stroke="#fff" stroke-width="1.5"/><rect x="5.2" y="6.2" width="15.6" height="2.8" fill="#dc2626"/></svg>`,
    [13, 24],
  );
}
