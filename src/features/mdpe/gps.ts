/**
 * GPS typed or pasted the ways site people send it: decimal ("26.143580"), degrees-minutes-seconds
 * ("26°08'36.9\"N", "26 08 36.9 N", "N 26° 8.615'"), or both at once ("26.1435, 91.8098" /
 * "26°08'36.9\"N 91°48'35.3\"E") pasted into either box.
 */

export type Axis = "lat" | "lng";

/**
 * One coordinate: its decimal value, or what is wrong with it ("" = blank). `raw` is the number read
 * before the range check (to spot lat and long typed the wrong way round).
 */
export function parseCoordinate(text: string | null | undefined, axis: Axis): { value: number | null; raw?: number; error?: string } {
  const raw = String(text ?? "").trim();
  if (!raw) return { value: null };
  const hemisphere = raw.match(/[NSEW]/i)?.[0]?.toUpperCase();
  if (hemisphere && (axis === "lat" ? "EW" : "NS").includes(hemisphere)) {
    return { value: null, error: axis === "lat" ? "This is a longitude (E/W); lat needs N or S" : "This is a latitude (N/S); long needs E or W" };
  }
  const numbers = raw.replace(/,/g, ".").match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (!numbers.length || numbers.length > 3 || /[^\d\s.,°º'’′"”″NSEWnsew+-]/.test(raw)) return { value: null, error: "Not a GPS number (e.g. 26.143580 or 26°08'36.9\"N)" };
  const [degrees, minutes = 0, seconds = 0] = numbers;
  if (minutes < 0 || minutes >= 60 || seconds < 0 || seconds >= 60) return { value: null, error: "Minutes and seconds must be under 60" };
  const sign = degrees < 0 || hemisphere === "S" || hemisphere === "W" ? -1 : 1;
  const value = sign * (Math.abs(degrees) + minutes / 60 + seconds / 3600);
  const limit = axis === "lat" ? 90 : 180;
  if (Math.abs(value) > limit) return { value: null, raw: value, error: axis === "lat" ? "Lat must be between -90 and 90" : "Long must be between -180 and 180" };
  return { value: Math.round(value * 1e6) / 1e6, raw: value };
}

/** Both coordinates pasted together, or null when the text is a single value. */
export function parsePair(text: string): { lat: number; lng: number } | null {
  const raw = text.trim();
  // DMS pair: split after the N/S letter; decimal pair: split on a comma, semicolon or space between two numbers.
  const dms = raw.match(/^(.+?[NS])\s*[,;]?\s*(.+?[EW])$/i);
  const parts = dms ? [dms[1], dms[2]] : raw.split(/\s*[,;]\s*|\s+/).filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = parseCoordinate(parts[0], "lat");
  const lng = parseCoordinate(parts[1], "lng");
  if (lat.value == null || lng.value == null) return null;
  return { lat: lat.value, lng: lng.value };
}

/** "lat, long" both fine: the point; else null. In India lat and long swapped is a common slip. */
export function pointOf(lat: string | null | undefined, lng: string | null | undefined): { lat: number; lng: number } | null {
  const a = parseCoordinate(lat, "lat").value;
  const b = parseCoordinate(lng, "lng").value;
  return a == null || b == null ? null : { lat: a, lng: b };
}

/** The pair looks swapped (lat in the 68-98 band and long in the 6-38 band, as typed in India). */
export const looksSwapped = (lat: number | null, lng: number | null) => lat != null && lng != null && lat >= 68 && lat <= 98 && lng >= 6 && lng <= 38;

export const gpsText = (value: number) => value.toFixed(6);
