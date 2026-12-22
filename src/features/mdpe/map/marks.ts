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

/** My Maps style icons: red ✕ circle for a ball valve, red pin for a note, squares for chambers... */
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
    const big = kind === "chamber1000";
    return svgIcon(
      `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<rect x="${big ? 3 : 5}" y="${big ? 3 : 5}" width="${big ? 20 : 16}" height="${big ? 20 : 16}" rx="3" fill="#a16207" stroke="#fff" stroke-width="2"/><text x="13" y="17" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="Arial">${big ? "I" : "II"}</text></svg>`,
    );
  }
  if (kind === "routeMarker") {
    return svgIcon(`<svg width="26" height="26" viewBox="0 0 26 26">${ring}<path d="M13 3 L22 21 L4 21 Z" fill="#dc2626" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`);
  }
  // pole marker: a pole with a plate
  return svgIcon(
    `<svg width="26" height="26" viewBox="0 0 26 26">${ring}<rect x="11.5" y="6" width="3" height="18" fill="#374151"/><rect x="5" y="3" width="16" height="9" rx="1.5" fill="#f59e0b" stroke="#fff" stroke-width="1.5"/></svg>`,
  );
}
