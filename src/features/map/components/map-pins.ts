import L from "leaflet";
import { PIN_STYLE, type PinKind } from "../customer-map.types";

/** Darker / lighter shade of a #rrggbb colour (amount -1..1). */
function shade(hex: string, amount: number) {
  const value = parseInt(hex.slice(1), 16);
  const mix = (channel: number) => {
    const target = amount < 0 ? 0 : 255;
    return Math.round(channel + (target - channel) * Math.abs(amount));
  };
  const r = mix((value >> 16) & 255);
  const g = mix((value >> 8) & 255);
  const b = mix(value & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Icon inside the pin's white badge (24x24 box, stroke in the pin colour). */
const GLYPHS: Record<PinKind, string> = {
  // A customer's house.
  customer: `<path d="M5.5 11.5L12 6l6.5 5.5" fill="none"/><path d="M7.5 10v8h9v-8" fill="none"/><path d="M10.5 18v-4h3v4" fill="none"/>`,
  // Stage done: a tick.
  done: `<path d="M6.5 12.5l3.6 3.6 7.4-8" fill="none"/>`,
  // Stage pending: a clock.
  pending: `<circle cx="12" cy="12" r="6" fill="none"/><path d="M12 8.6V12l2.4 1.6" fill="none"/>`,
};

/**
 * A glossy teardrop pin: gradient body lit from the top left, a white badge
 * with an icon (house / tick / clock), a thin rim, and a soft ground shadow. The tip
 * sits on the customer's location.
 */
function pinSvg(kind: PinKind) {
  const base = PIN_STYLE[kind].color;
  const light = shade(base, 0.35);
  const dark = shade(base, -0.38);
  const id = `hnpin-${kind}`;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="34" height="46" viewBox="0 0 34 46" aria-hidden="true">
  <defs>
    <linearGradient id="${id}-body" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="55%" stop-color="${base}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <radialGradient id="${id}-shadow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <ellipse cx="17" cy="43.2" rx="7.5" ry="2.4" fill="url(#${id}-shadow)"/>
  <path d="M17 42.5C17 42.5 3.5 27.6 3.5 17A13.5 13.5 0 0 1 30.5 17C30.5 27.6 17 42.5 17 42.5Z" fill="url(#${id}-body)" stroke="${dark}" stroke-width="1"/>
  <path d="M7.2 12.8A11 11 0 0 1 26.8 12.8C24 9.4 20.7 8 17 8S10 9.4 7.2 12.8Z" fill="url(#${id}-gloss)"/>
  <circle cx="17" cy="17" r="9.6" fill="#ffffff"/>
  <circle cx="17" cy="17" r="9.6" fill="none" stroke="${dark}" stroke-opacity="0.18" stroke-width="1"/>
  <g transform="translate(5 5)" stroke="${dark}" fill="${dark}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    ${GLYPHS[kind]}
  </g>
</svg>`;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);

const svgCache = new Map<PinKind, string>();
// Same kind + name = same icon object, so re-renders don't rebuild every marker.
const iconCache = new Map<string, L.DivIcon>();

/**
 * Leaflet icon for one customer: the pin with the customer's name in a
 * small tag beside it (the tag shows once the map is zoomed in, see
 * .hn-show-labels in globals.css, so a zoomed-out map doesn't turn into text).
 */
export function customerPin(kind: PinKind, name?: string) {
  let svg = svgCache.get(kind);
  if (!svg) {
    svg = pinSvg(kind);
    svgCache.set(kind, svg);
  }
  const key = `${kind}|${name ?? ""}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const label = name?.trim()
    ? `<span class="hn-pin-label" style="border-color:${PIN_STYLE[kind].color}">${escapeHtml(name.trim())}</span>`
    : "";
  const icon = L.divIcon({
    className: "hn-map-pin",
    html: `${svg}${label}`,
    iconSize: [34, 46],
    iconAnchor: [17, 43],
    popupAnchor: [0, -38],
  });
  iconCache.set(key, icon);
  return icon;
}

/** The same pin as markup, for the legend / filters. */
export function pinMarkup(kind: PinKind) {
  return pinSvg(kind);
}

/** A bunch of pins too close to tell apart at this zoom: a round badge with how many (click to zoom in). */
export function clusterPin(count: number) {
  const size = count < 10 ? 34 : count < 100 ? 40 : 46;
  return L.divIcon({
    className: "hn-map-cluster",
    html: `<div style="width:${size}px;height:${size}px">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
