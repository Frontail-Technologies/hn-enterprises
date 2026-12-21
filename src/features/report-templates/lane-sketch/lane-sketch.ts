import type { Customer } from "@/features/customers/types/customer.types";

/**
 * The GCD PE report's lane sketch, drawn by the system: the lane's two edges, the green PE pipe,
 * one house per customer with an arrow from the pipe (its service), the gas flow and the lane name.
 * Saved in the report's inputs as `laneSketch`; the shapes come from `layoutLaneSketch`, so the
 * screen (SVG) and the PDF (react-pdf) draw the same thing.
 */

export type LaneSide = "above" | "below";
/** "both": the client's GC sheets - left arrow to the right, right arrow to the left. */
export type LaneFlow = "right" | "left" | "both" | "none";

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
  /** `service`: the customer's 20 mm (4 m under + above GC, as the client's GC sheet); `tf`: TF count. */
  houses: { customerId: string; side: LaneSide; label: string; service: number; tf: number }[];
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

const amount = (value: unknown) => Number(String(value ?? "").replace(/,/g, "")) || 0;
/** The customer's service on the sketch: 20 mm (4 m under + above GC) and TF count. */
const service = (customer: Customer) => {
  const lmc = customer.lmcPipelineWork;
  return { service: Math.round((amount(lmc?.fourMetresUnderGc) + amount(lmc?.fourMetresAboveGc)) * 100) / 100, tf: amount(lmc?.tfHalfInch) + amount(lmc?.tfOneInch) };
};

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
    ...kept.map((house, index) => ({ customerId: house.customerId, side: house.side ?? defaultSide(index, count), label: house.label ?? customerLabel(byId.get(house.customerId)!), ...service(byId.get(house.customerId)!) })),
    ...added.map((customer, index) => ({ customerId: customer.id, side: defaultSide(kept.length + index, count), label: customerLabel(customer), ...service(customer) })),
  ];
  return {
    houses,
    flow: saved?.flow ?? "both",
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
const ARROW = "#4472c4";
/** Pipe colours of the client's sheets by size (20 mm cyan, 32 mm purple...). */
const SIZE_COLOUR: Record<string, string> = { "20": "#00b0f0", "32": "#7030a0", "63": "#00b050", "90": "#0070c0", "125": "#ffc000" };
const ROOF = "#2f5f8f";
const ROOF_DARK = "#1f3f60";
const WALL = "#f4ecd2";
const WALL_LINE = "#8a7a55";
const DOOR = "#c0272d";
const GLASS = "#dde8f2";
const FRAME = "#1f2b3a";

/** Our house (two storeys, blue roofs, cream walls), in a box `w` wide and `0.8 w` high. */
function house(x: number, y: number, w: number): LaneShape[] {
  const s = w / 100;
  const X = (value: number) => x + value * s;
  const Y = (value: number) => y + value * s;
  const line = { stroke: WALL_LINE, width: Math.max(0.4, 0.7 * s) };
  const windowAt = (wx: number, wy: number, ww: number, wh: number): LaneShape[] => [
    { type: "rect", x: X(wx), y: Y(wy), w: ww * s, h: wh * s, fill: GLASS, stroke: FRAME, width: line.width },
    { type: "line", x1: X(wx + ww / 2), y1: Y(wy), x2: X(wx + ww / 2), y2: Y(wy + wh), stroke: FRAME, width: line.width },
  ];
  return [
    // Upper storey and its roof.
    { type: "rect", x: X(14), y: Y(20), w: 72 * s, h: 22 * s, fill: WALL, ...line },
    { type: "polygon", points: [[X(8), Y(22)], [X(34), Y(4)], [X(66), Y(4)], [X(92), Y(22)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    ...windowAt(22, 26, 12, 12),
    ...windowAt(44, 26, 12, 12),
    ...windowAt(66, 26, 12, 12),
    // Ground floor, porch roof, door and windows.
    { type: "rect", x: X(10), y: Y(48), w: 80 * s, h: 32 * s, fill: WALL, ...line },
    { type: "polygon", points: [[X(4), Y(50)], [X(12), Y(42)], [X(88), Y(42)], [X(96), Y(50)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    { type: "rect", x: X(45), y: Y(58), w: 10 * s, h: 22 * s, fill: DOOR, stroke: FRAME, width: line.width },
    ...windowAt(18, 56, 16, 14),
    ...windowAt(66, 56, 16, 14),
    { type: "line", x1: X(6), y1: Y(80), x2: X(94), y2: Y(80), stroke: WALL_LINE, width: line.width * 1.5 },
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

const fmt = (value: number) => String(Math.round(value * 100) / 100);

/**
 * The sketch's shapes in a `width` x `height` box, as the client's GC sheets draw it: the pipe-size
 * legend, the road (two edges) with the main pipe dashed in its size colour along the houses' edge
 * and the lane name in it, each house with its 20 mm service from the pipe (an elbowed line) and
 * the notes "1 TF" and "20 MM-36 MTR" with arrows, the main pipe's size, the flow.
 */
export function layoutLaneSketch(view: LaneSketchView, width: number, height: number): LaneShape[] {
  const shapes: LaneShape[] = [];
  const margin = Math.max(8, height * 0.03);
  const above = view.houses.filter((item) => item.side === "above");
  const below = view.houses.filter((item) => item.side === "below");
  const both = above.length > 0 && below.length > 0;
  const laneH = Math.min(62, height * 0.2);
  const labelSize = Math.max(6, Math.min(10, height * 0.032));
  const note = labelSize * 0.95;
  const size = view.pipeSize.replace(/\D/g, "");
  // The main pipe in its size's legend colour; size not known: plain black (no colour that would
  // say a size it isn't).
  const pipeColour = SIZE_COLOUR[size] ?? INK;
  /** The service lines are 20 mm: drawn in the 20 mm legend colour. */
  const SERVICE = SIZE_COLOUR["20"];
  const left = width * 0.07;
  const right = width * 0.95;

  // Pipe-size legend (top left).
  const legendX = margin + 4;
  ["20", "32", "63", "90"].forEach((key, index) => {
    const big = labelSize * 1.25;
    const y = margin + big * 1.4 + index * big * 1.6;
    shapes.push({ type: "text", x: legendX + width * 0.03, y, text: `${key} MM`, size: big, fill: INK, anchor: "start", bold: true });
    shapes.push({ type: "line", x1: legendX + width * 0.03 + big * 4, y1: y - big * 0.35, x2: legendX + width * 0.03 + big * 7, y2: y - big * 0.35, stroke: SIZE_COLOUR[key], width: 2 });
  });

  // The road: low on the sheet (houses above), in the middle with houses on both sides.
  const laneTop = both ? (height - laneH) / 2 : below.length ? margin + labelSize * 7 : height - margin - laneH;
  const laneBottom = laneTop + laneH;
  shapes.push({ type: "line", x1: left, y1: laneTop, x2: right, y2: laneTop, stroke: INK, width: 1.3 });
  shapes.push({ type: "line", x1: left, y1: laneBottom, x2: right, y2: laneBottom, stroke: INK, width: 1.3 });
  // The main pipe just inside the edge on the houses' side, dashed in its size colour.
  const pipeY = below.length && !both ? laneBottom - laneH * 0.22 : laneTop + laneH * 0.22;
  shapes.push({ type: "line", x1: left, y1: pipeY, x2: right - 8, y2: pipeY, stroke: pipeColour, width: 1.4, dash: "6 4" });
  const textY = below.length && !both ? laneTop + laneH * 0.4 : laneTop + laneH * 0.72;
  if (view.laneName) shapes.push({ type: "text", x: width / 2, y: textY + labelSize * 0.45, text: fit(view.laneName.toUpperCase(), width * 0.4, labelSize * 1.6), size: labelSize * 1.6, fill: INK, anchor: "middle", bold: true });
  if (view.flow !== "none") {
    const length = Math.min(90, width * 0.11);
    for (const at of [0.17, 0.72]) {
      const start = width * at;
      const rightward = view.flow === "right" || (view.flow === "both" && at < 0.5);
      const [from, to] = rightward ? [start, start + length] : [start + length, start];
      shapes.push(...arrow(from, textY, to, textY, ARROW, 1, 6));
    }
  }
  // The main pipe's size with an arrow to it: inside the road, away from the houses (right).
  if (size) {
    const px = right - width * 0.07;
    const housesAbove = !(below.length && !both);
    const ty = housesAbove ? pipeY + labelSize * 2.2 : pipeY - labelSize * 1.6;
    shapes.push({ type: "text", x: px + width * 0.012, y: ty, text: `${size} MM`, size: note, fill: INK, anchor: "start", bold: true });
    shapes.push(...arrow(px + width * 0.01, ty + (housesAbove ? -note : note * 0.3), px - 4, pipeY + (housesAbove ? 1.5 : -1.5), ARROW, 1, 5));
  }

  // Houses: spread along the road, each with its service from the pipe and its notes.
  const band = both ? laneTop - margin : below.length ? height - margin - laneBottom : laneTop - margin;
  const place = (row: typeof view.houses, side: LaneSide) => {
    if (!row.length) return;
    const single = view.houses.length === 1;
    const from = side === "above" ? left + width * 0.12 : left;
    const slot = single ? (right - from) * 0.55 : (right - from) / row.length;
    const houseW = Math.min(slot * (single ? 0.4 : 0.62), single ? 190 : 150, (band - labelSize * 2.3 - 40) / 0.8);
    const houseH = houseW * 0.8;
    // No room for a house (a very small box): the road and the lane name are all that fits.
    if (houseW < 12) return;
    row.forEach((item, index) => {
      const cx = from + slot * (index + 0.5);
      const x = cx - houseW / 2;
      const gap = Math.max(26, (band - labelSize * 2.3 - houseH) * 0.55);
      const y = side === "above" ? laneTop - gap - houseH : laneBottom + gap;
      shapes.push(...house(x, y, houseW));
      // One customer: its name is in the header, as on the client's sheet.
      const lines = item.label && !single ? wrap(item.label, slot - 6, labelSize) : [];
      const lineH = labelSize * 1.15;
      lines.forEach((text, line) => {
        const labelY = side === "above" ? y - 4 - (lines.length - 1 - line) * lineH : y + houseH + labelSize + 2 + line * lineH;
        shapes.push({ type: "text", x: cx, y: labelY, text, size: labelSize, fill: INK, anchor: "middle", bold: true });
      });
      // Service: down from the house, across, then to the pipe (as drawn on the client's sheets).
      const houseEdge = side === "above" ? y + houseH : y;
      const sx = x + houseW * 0.12;
      const ex = x + houseW * 0.92;
      const knee = (houseEdge + (side === "above" ? laneTop : laneBottom)) / 2;
      shapes.push({ type: "line", x1: sx, y1: houseEdge, x2: sx, y2: knee, stroke: SERVICE, width: 1.6 });
      shapes.push({ type: "line", x1: sx, y1: knee, x2: ex, y2: knee, stroke: SERVICE, width: 1.6 });
      shapes.push({ type: "line", x1: ex, y1: knee, x2: ex, y2: pipeY, stroke: SERVICE, width: 1.6 });
      // "1 TF" by the house, "20 MM-36 MTR" by the service, each with an arrow.
      const dir = side === "above" ? 1 : -1;
      if (item.tf) {
        const tx = sx - (single ? slot * 0.18 : Math.min(slot * 0.1, 24));
        const ty = houseEdge + dir * (knee - houseEdge) * 0.75 * Math.abs(dir);
        shapes.push(...arrow(sx, houseEdge, tx + note * 0.6, ty - note * 0.2, ARROW, 0.9, 5));
        shapes.push({ type: "text", x: tx, y: ty + note * 0.35, text: `${fmt(item.tf)} TF`, size: note, fill: INK, anchor: "end", bold: true });
      }
      if (item.service) {
        // Beside the service when there is room (as the client's sheet), else under its run.
        const text = `20 MM-${fmt(item.service)} MTR`;
        const room = slot - (ex - x) - houseW * 0.12;
        const ax = (sx + ex) / 2;
        if (room > text.length * note * 0.62 + slot * 0.25 || single) {
          const tx = ex + slot * 0.06;
          const ty = knee - dir * (knee - houseEdge) * 0.6;
          shapes.push(...arrow(ax, knee, tx - 2, ty, ARROW, 0.9, 5));
          shapes.push({ type: "text", x: tx, y: ty + note * 0.35, text, size: note, fill: INK, anchor: "start", bold: true });
        } else {
          const ty = knee + dir * Math.min(note * 2.2, Math.abs(pipeY - knee) * 0.6);
          shapes.push(...arrow(ax, ty - dir * note * 0.9, ax, knee + dir * 1, ARROW, 0.8, 4));
          // Ends short of the drop to the pipe, so the line doesn't run through the text.
          shapes.push({ type: "text", x: ex - 4, y: ty + (dir > 0 ? note * 0.2 : note * 0.9), text: fit(text, slot - 8, note), size: note * 0.9, fill: INK, anchor: "end", bold: true });
        }
      }
    });
  };
  place(above, "above");
  place(below, "below");
  return shapes;
}
