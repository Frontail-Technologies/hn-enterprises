import type { Customer } from "@/features/customers/types/customer.types";

/**
 * The GCD PE report's lane sketch, drawn by the system: the lane's two edges, the green PE pipe,
 * one house per customer with an arrow from the pipe (its service), the gas flow and the lane name.
 * Saved in the report's inputs as `laneSketch`; the shapes come from `layoutLaneSketch`, so the
 * screen (SVG) and the PDF (react-pdf) draw the same thing.
 */

export type LaneSide = "above" | "below";
export type LaneFlow = "right" | "left" | "none";

export type LaneSketch = {
  /** auto = drawn by the system; upload = the photo / scan in `inputs.sketch`. */
  mode?: "auto" | "upload";
  /** Left to right. */
  houses?: { customerId: string; side?: LaneSide; label?: string }[];
  flow?: LaneFlow;
  laneName?: string;
  pipeSize?: string;
};

/** What is drawn: the sketch with every customer placed and labelled. */
export type LaneSketchView = {
  houses: { customerId: string; side: LaneSide; label: string }[];
  flow: LaneFlow;
  laneName: string;
  pipeSize: string;
};

/** More houses than this go on both sides of the lane by default. */
const ONE_SIDE_MAX = 8;

/** The survey's GPS: latitude / longitude, or "lat, lng" typed by the app's Capture GPS. */
export function customerGps(customer: Customer): { lat: number; lng: number } | null {
  const survey = customer.survey as (Customer["survey"] & { gpsLocation?: string }) | undefined;
  let lat = Number(survey?.latitude);
  let lng = Number(survey?.longitude);
  if ((!lat || !lng) && survey?.gpsLocation) [lat, lng] = survey.gpsLocation.split(",").map((part) => Number(part.trim()));
  return Number.isFinite(lat) && Number.isFinite(lng) && lat && lng ? { lat, lng } : null;
}

/** The name printed under a house: customer name, else BP no. */
export const customerLabel = (customer: Customer) =>
  (customer.customerConnection?.customerName || customer.customerConnection?.trBpNo || "").trim().toUpperCase();

/**
 * Customers in the order they sit along the lane: their GPS projected on the line through the two
 * farthest customers (west to east, or south to north for a lane running north-south). Customers
 * without GPS keep their order, after the others.
 */
export function orderByGps(customers: Customer[]) {
  const placed = customers.map((customer) => ({ customer, gps: customerGps(customer) }));
  const withGps = placed.filter((item): item is { customer: Customer; gps: { lat: number; lng: number } } => !!item.gps);
  const without = placed.filter((item) => !item.gps).map((item) => item.customer);
  if (withGps.length < 2) return [...withGps.map((item) => item.customer), ...without];
  const scale = Math.cos((withGps[0].gps.lat * Math.PI) / 180);
  const point = (gps: { lat: number; lng: number }) => ({ x: gps.lng * scale, y: gps.lat });
  let [a, b] = [point(withGps[0].gps), point(withGps[1].gps)];
  let best = -1;
  for (let i = 0; i < withGps.length; i++) {
    for (let j = i + 1; j < withGps.length; j++) {
      const [p, q] = [point(withGps[i].gps), point(withGps[j].gps)];
      const distance = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (distance > best) [best, a, b] = [distance, p, q];
    }
  }
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy) ? dx < 0 : dy < 0) [dx, dy] = [-dx, -dy];
  const along = (gps: { lat: number; lng: number }) => {
    const p = point(gps);
    return (p.x - a.x) * dx + (p.y - a.y) * dy;
  };
  return [...[...withGps].sort((p, q) => along(p.gps) - along(q.gps)).map((item) => item.customer), ...without];
}

/** Sides when nothing is saved: all above, or alternating when there are many houses. */
const defaultSide = (index: number, count: number): LaneSide => (count > ONE_SIDE_MAX && index % 2 ? "below" : "above");

/** The saved sketch with today's customers: removed ones dropped, new ones added in GPS order. */
export function laneSketchView(saved: LaneSketch | undefined, customers: Customer[], defaults: { laneName: string; pipeSize: string }): LaneSketchView {
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const kept = (saved?.houses ?? []).filter((house) => byId.has(house.customerId));
  const keptIds = new Set(kept.map((house) => house.customerId));
  const added = orderByGps(customers.filter((customer) => !keptIds.has(customer.id)));
  const count = kept.length + added.length;
  const houses = [
    ...kept.map((house, index) => ({ customerId: house.customerId, side: house.side ?? defaultSide(index, count), label: house.label ?? customerLabel(byId.get(house.customerId)!) })),
    ...added.map((customer, index) => ({ customerId: customer.id, side: defaultSide(kept.length + index, count), label: customerLabel(customer) })),
  ];
  return {
    houses,
    flow: saved?.flow ?? "right",
    laneName: (saved?.laneName?.trim() || defaults.laneName).trim(),
    pipeSize: (saved?.pipeSize?.trim() || defaults.pipeSize).trim(),
  };
}

/** Whether a report prints the drawn sketch (else its uploaded picture). Old reports with a picture keep it. */
export const drawsLaneSketch = (inputs: Record<string, unknown> | undefined) => {
  const sketch = inputs?.laneSketch as LaneSketch | undefined;
  return sketch?.mode ? sketch.mode === "auto" : !inputs?.sketch;
};

// ---------------------------------------------------------------- shapes

export type LaneShape =
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; dash?: string }
  | { type: "rect"; x: number; y: number; w: number; h: number; fill: string; stroke?: string; width?: number }
  | { type: "polygon"; points: [number, number][]; fill: string; stroke?: string; width?: number }
  | { type: "circle"; cx: number; cy: number; r: number; fill: string }
  | { type: "text"; x: number; y: number; text: string; size: number; fill: string; anchor: "start" | "middle" | "end"; bold?: boolean };

const INK = "#111111";
const PIPE = "#16a34a";
const ARROW = "#2563eb";
const ROOF = "#e07b39";
const ROOF_DARK = "#b85c22";
const WALL = "#f6ead0";
const WALL_LINE = "#8a6a45";
const DOOR = "#9a5b2e";
const GLASS = "#cfe3f5";

/** Our house (two storeys, hip roofs), in a box `w` wide and `0.8 w` high. */
function house(x: number, y: number, w: number): LaneShape[] {
  const s = w / 100;
  const X = (value: number) => x + value * s;
  const Y = (value: number) => y + value * s;
  const line = { stroke: WALL_LINE, width: Math.max(0.4, 0.8 * s) };
  return [
    { type: "rect", x: X(30), y: Y(14), w: 40 * s, h: 16 * s, fill: WALL, ...line },
    { type: "rect", x: X(44), y: Y(18), w: 12 * s, h: 8 * s, fill: GLASS, ...line },
    { type: "polygon", points: [[X(25), Y(15)], [X(36), Y(4)], [X(64), Y(4)], [X(75), Y(15)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    { type: "rect", x: X(10), y: Y(42), w: 80 * s, h: 38 * s, fill: WALL, ...line },
    { type: "polygon", points: [[X(2), Y(44)], [X(18), Y(28)], [X(82), Y(28)], [X(98), Y(44)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    { type: "rect", x: X(44), y: Y(56), w: 12 * s, h: 24 * s, fill: DOOR, ...line },
    { type: "rect", x: X(18), y: Y(52), w: 15 * s, h: 12 * s, fill: GLASS, ...line },
    { type: "rect", x: X(67), y: Y(52), w: 15 * s, h: 12 * s, fill: GLASS, ...line },
  ];
}

/** An arrow from (x1, y1) with its head at (x2, y2). */
function arrow(x1: number, y1: number, x2: number, y2: number, colour: string, width: number, head: number): LaneShape[] {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const side = (turn: number): [number, number] => [x2 - head * Math.cos(angle + turn), y2 - head * Math.sin(angle + turn)];
  return [
    { type: "line", x1, y1, x2: x2 - (head * 0.6) * Math.cos(angle), y2: y2 - (head * 0.6) * Math.sin(angle), stroke: colour, width },
    { type: "polygon", points: [[x2, y2], side(0.42), side(-0.42)], fill: colour },
  ];
}

/** Characters of bold capitals that fit in `width` at `size`. */
const fitChars = (width: number, size: number) => Math.max(3, Math.floor(width / (size * 0.68)));

/** Cut a label to what fits in `width` at `size`. */
function fit(text: string, width: number, size: number) {
  const max = fitChars(width, size);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** A label in one or two lines (split at a space), each cut to fit. */
function wrap(text: string, width: number, size: number): string[] {
  const max = fitChars(width, size);
  if (text.length <= max) return [text];
  const words = text.split(/\s+/);
  let first = "";
  while (words.length && `${first} ${words[0]}`.trim().length <= max) first = `${first} ${words.shift()}`.trim();
  if (!first) return [fit(text, width, size)];
  return [first, fit(words.join(" "), width, size)].filter(Boolean);
}

/** The sketch's shapes in a `width` x `height` box. */
export function layoutLaneSketch(view: LaneSketchView, width: number, height: number): LaneShape[] {
  const shapes: LaneShape[] = [];
  const margin = Math.max(8, height * 0.03);
  const above = view.houses.filter((item) => item.side === "above");
  const below = view.houses.filter((item) => item.side === "below");
  const both = above.length > 0 && below.length > 0;
  const laneH = Math.min(70, height * 0.2);
  const labelSize = Math.max(6, Math.min(10, height * 0.032));

  // The lane: in the middle with houses on both sides, else along the edge away from the houses.
  const laneTop = both ? (height - laneH) / 2 : below.length ? margin : height - margin - laneH;
  const laneBottom = laneTop + laneH;
  const left = margin;
  const right = width - margin;
  const pipeY = both ? laneTop + laneH * 0.3 : below.length ? laneBottom - laneH * 0.3 : laneTop + laneH * 0.3;
  shapes.push({ type: "line", x1: left, y1: laneTop, x2: right, y2: laneTop, stroke: INK, width: 1 });
  shapes.push({ type: "line", x1: left, y1: laneBottom, x2: right, y2: laneBottom, stroke: INK, width: 1 });
  shapes.push({ type: "line", x1: left + 12, y1: pipeY, x2: right - 30, y2: pipeY, stroke: PIPE, width: 2 });
  if (view.pipeSize) {
    shapes.push({ type: "text", x: left + 14, y: pipeY - 3, text: `Ø${view.pipeSize.replace(/\s*mm$/i, "")} MM MDPE`, size: labelSize * 0.85, fill: PIPE, anchor: "start", bold: true });
  }

  // Lane name and flow arrows in the lane, on the side away from the pipe.
  const textY = both || !below.length ? laneTop + laneH * 0.78 : laneTop + laneH * 0.38;
  if (view.laneName) shapes.push({ type: "text", x: width / 2, y: textY + labelSize * 0.35, text: fit(view.laneName.toUpperCase(), width * 0.4, labelSize * 1.1), size: labelSize * 1.1, fill: INK, anchor: "middle", bold: true });
  if (view.flow !== "none") {
    const length = Math.min(70, width * 0.08);
    for (const at of [0.2, 0.75]) {
      const start = width * at;
      const [from, to] = view.flow === "right" ? [start, start + length] : [start + length, start];
      shapes.push(...arrow(from, textY, to, textY, ARROW, 1, 6));
    }
  }

  // Houses on one side: spread along the lane, an arrow from the pipe to each.
  const band = both ? laneTop - margin : height - 2 * margin - laneH;
  const place = (row: typeof view.houses, side: LaneSide) => {
    if (!row.length) return;
    const slot = (right - left - 20) / row.length;
    const houseW = Math.min(slot * 0.78, 120, (band - labelSize * 2.3 - 26) / 0.8);
    const houseH = houseW * 0.8;
    row.forEach((item, index) => {
      const cx = left + 10 + slot * (index + 0.5);
      const x = cx - houseW / 2;
      // Above: label on top, house, then the arrow down to the lane; below: the mirror.
      const gap = Math.max(14, (band - labelSize * 2.3 - houseH) * 0.45);
      const y = side === "above" ? laneTop - gap - houseH : laneBottom + gap;
      shapes.push(...house(x, y, houseW));
      // Above: the label's last line just over the roof; below: its first line under the house.
      const lines = item.label ? wrap(item.label, slot - 6, labelSize) : [];
      const lineH = labelSize * 1.15;
      lines.forEach((text, line) => {
        const labelY = side === "above" ? y - 4 - (lines.length - 1 - line) * lineH : y + houseH + labelSize + 2 + line * lineH;
        shapes.push({ type: "text", x: cx, y: labelY, text, size: labelSize, fill: INK, anchor: "middle", bold: true });
      });
      shapes.push({ type: "circle", cx, cy: pipeY, r: 1.8, fill: PIPE });
      shapes.push(...arrow(cx, pipeY, cx, side === "above" ? y + houseH + 1 : y - 1, ARROW, 0.9, 5));
    });
  };
  place(above, "above");
  place(below, "below");
  return shapes;
}
