import type { LatLng } from "../geo";
import { NETWORK_COLOURS } from "../colours";
import type { MdpeLine, MdpePinKind, MdpePipeSize } from "../types";

/**
 * Google My Maps / Google Earth files: read a KML / KMZ into layers of lines and pins, and write
 * the project's lines back as KML (folders = layers, lines in their size colour, pins).
 */
export type KmlLine = { layer: string; name: string; rawName: string; size: MdpePipeSize | ""; points: LatLng[]; colour?: string };
export type KmlPin = { layer: string; name: string; lat: number; lng: number; kind: MdpePinKind };
export type KmlDocument = { name: string; lines: KmlLine[]; pins: KmlPin[] };

const SIZES: MdpePipeSize[] = ["20", "32", "63", "90", "125"];

/** A KML or KMZ file's KML text. */
export async function readKmlText(file: File) {
  if (/\.kmz$/i.test(file.name) || (await file.slice(0, 2).text()) === "PK") {
    const mod = await import("jszip");
    const JSZip = (mod.default ?? mod) as typeof import("jszip");
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entry = zip.file("doc.kml") ?? zip.file(/\.kml$/i)[0];
    if (!entry) throw new Error("No KML inside this KMZ file");
    return entry.async("text");
  }
  return file.text();
}

/** "32MM ADRANI PATH" -> 32 / "ADRANI PATH"; "125 ZOO LAW COLLAGE" -> 125; "63 mm 3rd" -> 63. */
export function sizeFromName(name: string): { size: MdpePipeSize | ""; rest: string } {
  const withMm = name.match(/(^|[^\d])(20|32|63|90|125)\s*mm\b/i);
  const leading = name.match(/^\s*(20|32|63|90|125)\b/);
  const size = ((withMm?.[2] ?? leading?.[1]) as MdpePipeSize | undefined) ?? "";
  const rest = size
    ? name
        .replace(withMm ? withMm[0].slice(withMm[1].length) : (leading?.[0] ?? ""), " ")
        .replace(/\s+/g, " ")
        .trim()
    : name.trim();
  return { size, rest };
}

/** The size a line's colour stands for on the client's map (purple 32, green 63, blue 90, red 125). */
export function sizeFromColour(hex: string | undefined): MdpePipeSize | "" {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return "";
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.12) return "";
  let hue = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue >= 255 && hue < 330) return "32";
  if (hue >= 70 && hue < 175) return "63";
  if (hue >= 175 && hue < 255) return "90";
  if (hue >= 330 || hue < 20) return "125";
  if (hue >= 20 && hue < 70) return "20";
  return "";
}

const text = (node: Element | null | undefined, tag: string) => node?.getElementsByTagName(tag)[0]?.textContent?.trim() ?? "";

function coordinates(raw: string): LatLng[] {
  return raw
    .trim()
    .split(/\s+/)
    .map((tuple) => tuple.split(",").map(Number))
    .filter((parts) => parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]))
    .map(([lng, lat]) => [lat, lng] as LatLng);
}

/** The RGB a placemark is drawn in: My Maps puts it in the style id ("#line-7B1FA2-1200..."), else the LineStyle colour (aabbggrr). */
function colourOf(placemark: Element, styles: Map<string, string>) {
  const url = text(placemark, "styleUrl").replace(/^#/, "");
  const fromId = url.match(/line-([0-9A-F]{6})/i)?.[1];
  if (fromId) return fromId.toUpperCase();
  const inline = text(placemark.getElementsByTagName("LineStyle")[0], "color");
  const abgr = inline || styles.get(url) || "";
  return /^[0-9a-f]{8}$/i.test(abgr) ? `${abgr.slice(6, 8)}${abgr.slice(4, 6)}${abgr.slice(2, 4)}`.toUpperCase() : undefined;
}

function pinKind(name: string): MdpePinKind {
  if (/valve|vlv/i.test(name)) return "valve";
  if (/chamber|pit/i.test(name)) return "chamber";
  if (/marker/i.test(name)) return "marker";
  return "other";
}

/** Every line and pin of a KML, with the folder (My Maps layer) it is in. */
export function parseKml(kml: string): KmlDocument {
  const doc = new DOMParser().parseFromString(kml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("This file is not a valid KML");
  // Shared styles: id -> LineStyle colour; StyleMap ids point at their normal style.
  const styles = new Map<string, string>();
  for (const style of Array.from(doc.getElementsByTagName("Style"))) {
    const colour = text(style.getElementsByTagName("LineStyle")[0], "color");
    if (style.getAttribute("id") && colour) styles.set(style.getAttribute("id")!, colour);
  }
  for (const map of Array.from(doc.getElementsByTagName("StyleMap"))) {
    const normal = Array.from(map.getElementsByTagName("Pair")).find((pair) => text(pair, "key") === "normal");
    const target = text(normal, "styleUrl").replace(/^#/, "");
    if (map.getAttribute("id") && styles.has(target)) styles.set(map.getAttribute("id")!, styles.get(target)!);
  }
  const documentName = text(doc.getElementsByTagName("Document")[0], "name");
  const lines: KmlLine[] = [];
  const pins: KmlPin[] = [];
  for (const placemark of Array.from(doc.getElementsByTagName("Placemark"))) {
    const folder = placemark.parentElement?.tagName === "Folder" ? placemark.parentElement : null;
    const layer = folder ? Array.from(folder.children).find((child) => child.tagName === "name")?.textContent?.trim() ?? "" : "";
    const rawName = Array.from(placemark.children).find((child) => child.tagName === "name")?.textContent?.trim() ?? "";
    const strings = Array.from(placemark.getElementsByTagName("LineString"));
    if (strings.length) {
      const points = strings.flatMap((line) => coordinates(text(line, "coordinates")));
      if (points.length < 2) continue;
      const colour = colourOf(placemark, styles);
      const named = sizeFromName(rawName);
      const size = named.size || sizeFromColour(colour);
      lines.push({ layer, rawName, name: named.rest || [layer, size && `${size} MM`].filter(Boolean).join(" ") || "Line", size, points, colour });
      continue;
    }
    const point = placemark.getElementsByTagName("Point")[0];
    if (point) {
      const [first] = coordinates(text(point, "coordinates"));
      if (first) pins.push({ layer, name: rawName, lat: first[0], lng: first[1], kind: pinKind(rawName) });
    }
  }
  return { name: documentName, lines, pins };
}

const escape = (value: string) => value.replace(/[<>&'"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]!);
/** #RRGGBB -> KML's aabbggrr (opaque). */
const kmlColour = (hex: string) => `ff${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`;

/** The lines (with a route) and their pins as a KML: one folder a layer (the line's area). */
export function linesToKml(title: string, lines: MdpeLine[]) {
  const routed = lines.filter((line) => (line.graph?.route?.points?.length ?? 0) > 1);
  const layers = new Map<string, MdpeLine[]>();
  for (const line of routed) {
    const layer = line.area?.trim() || line.graph?.route?.layer || "Lines";
    layers.set(layer, [...(layers.get(layer) ?? []), line]);
  }
  const styles = ([...SIZES, ""] as (MdpePipeSize | "")[]).map((size) => {
    const colour = size ? NETWORK_COLOURS[size] : "#64748b";
    return `<Style id="size-${size || "x"}"><LineStyle><color>${kmlColour(colour)}</color><width>4</width></LineStyle></Style>`;
  });
  const folders = [...layers.entries()].map(([layer, items]) => {
    const placemarks = items.flatMap((line) => {
      const coords = line.graph!.route!.points.map(([lat, lng]) => `${lng},${lat},0`).join(" ");
      const name = [line.pipeSize ? `${line.pipeSize}MM` : "", line.name].filter(Boolean).join(" ");
      const pins = (line.graph?.pins ?? []).map((pin) => `<Placemark><name>${escape(pin.name || pin.kind || "Pin")}</name><Point><coordinates>${pin.lng},${pin.lat},0</coordinates></Point></Placemark>`);
      return [`<Placemark><name>${escape(name)}</name><styleUrl>#size-${line.pipeSize || "x"}</styleUrl><LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString></Placemark>`, ...pins];
    });
    return `<Folder><name>${escape(layer)}</name>${placemarks.join("")}</Folder>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escape(title)}</name>${styles.join("")}${folders.join("")}</Document></kml>`;
}
