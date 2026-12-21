import { uploadedSymbol } from "@/features/customers/isometric/drawing-registry";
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
  /** auto = drawn by the system; edited = the user's objects (the sketch editor); upload = the photo / scan in `inputs.sketch`. */
  mode?: "auto" | "edited" | "upload";
  /** The edited sketch's objects (mode "edited"), in SKETCH_BOX units. */
  objects?: SketchObject[];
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
  /** The edited sketch (mode "edited"): drawn instead of the automatic layout. */
  objects?: SketchObject[];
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
    objects: saved?.mode === "edited" && Array.isArray(saved.objects) ? saved.objects : undefined,
  };
}

/** Whether a report prints the drawn sketch (else its uploaded picture). Old reports with a picture keep it. */
export const drawsLaneSketch = (inputs: Record<string, unknown> | undefined) => {
  const sketch = inputs?.laneSketch as LaneSketch | undefined;
  return sketch?.mode ? sketch.mode !== "upload" : !inputs?.sketch;
};

// ---------------------------------------------------------------- objects

/** The sketch's drawing box (the GC sheet's sketch area at A4 landscape); objects are in these units. */
export const SKETCH_BOX = { width: 796, height: 281 } as const;

export type Point = [number, number];
export type PipeSizeKey = "20" | "32" | "63" | "90" | "125";
/** A text's value from a customer of the report: its name, its 20 mm ("20 MM-36 MTR") or its TF ("1 TF"). */
export type SketchBind = { customerId: string; field: "name" | "service" | "tf" };

/**
 * What the sketch is made of, as the editor keeps it. The automatic sketch is these objects too
 * (`autoObjects`), so editing starts from it and the print is the same either way.
 */
export type SketchObject =
  | { id: string; kind: "house"; x: number; y: number; w: number; customerId?: string }
  | { id: string; kind: "pipe"; points: Point[]; size: PipeSizeKey | "" }
  | { id: string; kind: "line"; points: Point[]; colour?: string; width?: number; dashed?: boolean }
  | { id: string; kind: "arrow"; from: Point; to: Point }
  /** `maxWidth`: wrapped into up to two lines, stacked upwards (`grow: "up"`, a label over a house) or downwards. */
  | { id: string; kind: "text"; x: number; y: number; text?: string; size?: number; anchor?: "start" | "middle" | "end"; rotate?: number; bind?: SketchBind; maxWidth?: number; grow?: "up" | "down" }
  | { id: string; kind: "legend"; x: number; y: number }
  | { id: string; kind: "image"; x: number; y: number; w: number; h: number; symbolId: string };

export const newObjectId = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- shapes

export type LaneShape =
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; dash?: string }
  | { type: "rect"; x: number; y: number; w: number; h: number; fill: string; stroke?: string; width?: number }
  | { type: "polygon"; points: [number, number][]; fill: string; stroke?: string; width?: number }
  | { type: "circle"; cx: number; cy: number; r: number; fill: string }
  | { type: "text"; x: number; y: number; text: string; size: number; fill: string; anchor: "start" | "middle" | "end"; bold?: boolean; rotate?: number }
  | { type: "image"; x: number; y: number; w: number; h: number; href: string };

const INK = "#111111";
const ARROW = "#4472c4";
/** Pipe colours of the client's GC sheets by size (legend: 20 mm orange, 32 mm purple, 63 mm green, 90 mm dark blue). */
export const SIZE_COLOUR: Record<string, string> = { "20": "#f79646", "32": "#7030a0", "63": "#00b050", "90": "#1f4e79", "125": "#ffc000" };
const ROOF = "#2f5f8f";
const ROOF_DARK = "#1f3f60";
const WALL = "#f4ecd2";
const WALL_LINE = "#8a7a55";
const DOOR = "#c0272d";
const TRIM = "#ffffff";
const BUSH = "#4f7f3a";
const CHIMNEY = "#e8dcc0";
const GLASS = "#dde8f2";
const FRAME = "#1f2b3a";
/** Height of a house as a part of its width. */
export const HOUSE_RATIO = 0.8;

/**
 * Our house, drawn like the client's GC sheet picture: two storeys, blue hipped roof with a gable and
 * its window on the right, chimney, porch roof on white columns, red door, shrubs; in a box `w` wide
 * and `0.8 w` high.
 */
function house(x: number, y: number, w: number): LaneShape[] {
  const s = w / 100;
  const X = (value: number) => x + value * s;
  const Y = (value: number) => y + value * s;
  const line = { stroke: WALL_LINE, width: Math.max(0.4, 0.6 * s) };
  const windowAt = (wx: number, wy: number, ww: number, wh: number): LaneShape[] => [
    { type: "rect", x: X(wx - 1), y: Y(wy - 1), w: (ww + 2) * s, h: (wh + 2) * s, fill: TRIM, stroke: WALL_LINE, width: line.width },
    { type: "rect", x: X(wx), y: Y(wy), w: ww * s, h: wh * s, fill: FRAME },
    { type: "line", x1: X(wx + ww / 2), y1: Y(wy), x2: X(wx + ww / 2), y2: Y(wy + wh), stroke: TRIM, width: line.width },
    { type: "line", x1: X(wx), y1: Y(wy + wh / 2), x2: X(wx + ww), y2: Y(wy + wh / 2), stroke: TRIM, width: line.width },
  ];
  return [
    // Chimney behind the roof.
    { type: "rect", x: X(19), y: Y(2), w: 7 * s, h: 20 * s, fill: CHIMNEY, ...line },
    { type: "rect", x: X(18), y: Y(1), w: 9 * s, h: 2.5 * s, fill: CHIMNEY, ...line },
    // Upper storey and its hipped roof; the gable on the right.
    { type: "rect", x: X(14), y: Y(22), w: 72 * s, h: 24 * s, fill: WALL, ...line },
    { type: "polygon", points: [[X(8), Y(24)], [X(30), Y(7)], [X(60), Y(7)], [X(66), Y(16)], [X(62), Y(24)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    { type: "polygon", points: [[X(58), Y(26)], [X(75), Y(4)], [X(94), Y(26)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    { type: "polygon", points: [[X(62), Y(26)], [X(75), Y(10)], [X(88), Y(26)]], fill: WALL, ...line },
    ...windowAt(70, 15, 10, 8),
    ...windowAt(20, 29, 9, 12),
    ...windowAt(37, 29, 9, 12),
    ...windowAt(68, 30, 14, 11),
    // Ground floor under the porch roof.
    { type: "rect", x: X(10), y: Y(51), w: 80 * s, h: 29 * s, fill: WALL, ...line },
    { type: "polygon", points: [[X(4), Y(52)], [X(12), Y(45)], [X(88), Y(45)], [X(96), Y(52)]], fill: ROOF, stroke: ROOF_DARK, width: line.width },
    ...windowAt(17, 57, 15, 15),
    ...windowAt(68, 57, 15, 15),
    { type: "rect", x: X(45), y: Y(58), w: 10 * s, h: 22 * s, fill: DOOR, stroke: FRAME, width: line.width },
    { type: "rect", x: X(47), y: Y(60), w: 6 * s, h: 5 * s, fill: GLASS },
    ...[12, 38, 60, 86].map((cx): LaneShape => ({ type: "rect", x: X(cx), y: Y(52), w: 2 * s, h: 28 * s, fill: TRIM, stroke: WALL_LINE, width: line.width * 0.6 })),
    { type: "circle", cx: X(40), cy: Y(77), r: 3.2 * s, fill: BUSH },
    { type: "circle", cx: X(60), cy: Y(77), r: 3.2 * s, fill: BUSH },
    { type: "line", x1: X(6), y1: Y(80), x2: X(94), y2: Y(80), stroke: WALL_LINE, width: line.width * 1.6 },
  ];
}

/** An arrow from (x1, y1) with its head at (x2, y2). */
function arrowShapes(x1: number, y1: number, x2: number, y2: number, colour: string, width: number, head: number): LaneShape[] {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const side = (turn: number): [number, number] => [x2 - head * Math.cos(angle + turn), y2 - head * Math.sin(angle + turn)];
  return [
    { type: "line", x1, y1, x2: x2 - head * 0.6 * Math.cos(angle), y2: y2 - head * 0.6 * Math.sin(angle), stroke: colour, width },
    { type: "polygon", points: [[x2, y2], side(0.42), side(-0.42)], fill: colour },
  ];
}

/** Characters of bold capitals that fit in `width` at `size`. */
const fitChars = (width: number, size: number) => Math.max(3, Math.floor(width / (size * 0.68)));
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

/** The legend's rows. */
const LEGEND_SIZES: PipeSizeKey[] = ["20", "32", "63", "90"];
export const LEGEND_BOX = { w: 92, h: 66 };
export const LABEL_SIZE = 9;

/**
 * The automatic sketch as objects, laid out as the client's GC sheets: the pipe-size legend, the
 * road (two edges) with the main pipe dashed in its size colour along the houses' edge and the lane
 * name in it, each house with its 20 mm service from the pipe (an elbowed line) and the notes
 * "1 TF" and "20 MM-36 MTR" with arrows, the main pipe's size, the flow.
 */
export function autoObjects(view: LaneSketchView): SketchObject[] {
  const { width, height } = SKETCH_BOX;
  const objects: SketchObject[] = [];
  const id = (key: string) => `auto-${key}`;
  const margin = Math.max(8, height * 0.03);
  const above = view.houses.filter((item) => item.side === "above");
  const below = view.houses.filter((item) => item.side === "below");
  const both = above.length > 0 && below.length > 0;
  const laneH = Math.min(62, height * 0.2);
  const labelSize = LABEL_SIZE;
  const note = labelSize * 0.95;
  const size = view.pipeSize.replace(/\D/g, "") as PipeSizeKey | "";
  const left = width * 0.07;
  const right = width * 0.95;

  objects.push({ id: id("legend"), kind: "legend", x: margin + 4 + width * 0.03, y: margin + 4 });

  const laneTop = both ? (height - laneH) / 2 : below.length ? margin + labelSize * 7 : height - margin - laneH;
  const laneBottom = laneTop + laneH;
  objects.push({ id: id("edge-top"), kind: "line", points: [[left, laneTop], [right, laneTop]], width: 1.3 });
  objects.push({ id: id("edge-bottom"), kind: "line", points: [[left, laneBottom], [right, laneBottom]], width: 1.3 });
  const pipeY = below.length && !both ? laneBottom - laneH * 0.22 : laneTop + laneH * 0.22;
  objects.push({ id: id("main"), kind: "pipe", points: [[left, pipeY], [right - 8, pipeY]], size });
  const textY = below.length && !both ? laneTop + laneH * 0.4 : laneTop + laneH * 0.72;
  if (view.laneName) {
    // Between the flow arrows: big when it fits, else smaller and in up to two lines (a long address).
    const laneText = view.laneName.toUpperCase();
    const room = width * 0.5;
    const big = labelSize * 1.6;
    const fits = laneText.length * big * 0.64 <= room;
    const laneSize = fits ? big : labelSize * 1.15;
    const twoLines = !fits && laneText.length * laneSize * 0.68 > room;
    objects.push({ id: id("lane"), kind: "text", x: width / 2, y: textY + laneSize * (twoLines ? -0.75 : 0.45), text: laneText, size: laneSize, anchor: "middle", maxWidth: room });
  }
  if (view.flow !== "none") {
    const length = Math.min(90, width * 0.11);
    [0.17, 0.72].forEach((at, index) => {
      const start = width * at;
      const rightward = view.flow === "right" || (view.flow === "both" && at < 0.5);
      objects.push({ id: id(`flow-${index}`), kind: "arrow", from: [rightward ? start : start + length, textY], to: [rightward ? start + length : start, textY] });
    });
  }
  if (size) {
    const px = right - width * 0.07;
    const housesAbove = !(below.length && !both);
    // As the client's sheet: the size over the road edge, an arrow from the pipe up to it.
    const ty = housesAbove ? laneTop - labelSize * 2.6 : laneBottom + labelSize * 3.2;
    objects.push({ id: id("main-size"), kind: "text", x: px + width * 0.012, y: ty, text: `${size} MM`, size: note, anchor: "middle" });
    objects.push({ id: id("main-size-arrow"), kind: "arrow", from: [px - width * 0.012, pipeY], to: [px + width * 0.01, ty + (housesAbove ? note * 0.4 : -note * 1.1)] });
  }

  const band = both ? laneTop - margin : below.length ? height - margin - laneBottom : laneTop - margin;
  const place = (row: typeof view.houses, side: LaneSide) => {
    if (!row.length) return;
    const single = view.houses.length === 1;
    const from = side === "above" ? left + width * 0.12 : left;
    const slot = single ? (right - from) * 0.55 : (right - from) / row.length;
    const houseW = Math.min(slot * (single ? 0.4 : 0.62), single ? 190 : 150, (band - labelSize * 2.3 - 40) / HOUSE_RATIO);
    const houseH = houseW * HOUSE_RATIO;
    if (houseW < 12) return;
    row.forEach((item, index) => {
      const cx = from + slot * (index + 0.5);
      const x = cx - houseW / 2;
      const gap = Math.max(26, (band - labelSize * 2.3 - houseH) * 0.55);
      const y = side === "above" ? laneTop - gap - houseH : laneBottom + gap;
      const key = item.customerId;
      objects.push({ id: id(`house-${key}`), kind: "house", x, y, w: houseW, customerId: key });
      if (!single) {
        const labelY = side === "above" ? y - 4 : y + houseH + labelSize + 2;
        objects.push({ id: id(`name-${key}`), kind: "text", x: cx, y: labelY, size: labelSize, anchor: "middle", bind: { customerId: key, field: "name" }, maxWidth: slot - 6, grow: side === "above" ? "up" : "down" });
      }
      const houseEdge = side === "above" ? y + houseH : y;
      const sx = x + houseW * 0.12;
      const ex = x + houseW * 0.92;
      const knee = (houseEdge + (side === "above" ? laneTop : laneBottom)) / 2;
      objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee], [ex, knee], [ex, pipeY]], size: "20" });
      const dir = side === "above" ? 1 : -1;
      if (item.tf) {
        const tx = sx - (single ? slot * 0.18 : Math.min(slot * 0.1, 24));
        const ty = houseEdge + dir * (knee - houseEdge) * 0.75;
        objects.push({ id: id(`tf-arrow-${key}`), kind: "arrow", from: [sx, houseEdge], to: [tx + note * 0.6, ty - note * 0.2] });
        objects.push({ id: id(`tf-${key}`), kind: "text", x: tx, y: ty + note * 0.35, size: note, anchor: "end", bind: { customerId: key, field: "tf" } });
      }
      if (item.service) {
        const text = `20 MM-${fmt(item.service)} MTR`;
        const room = slot - (ex - x) - houseW * 0.12;
        const ax = (sx + ex) / 2;
        if (room > text.length * note * 0.62 + slot * 0.25 || single) {
          const tx = ex + slot * 0.06;
          const ty = knee - dir * (knee - houseEdge) * 0.6;
          objects.push({ id: id(`svc-arrow-${key}`), kind: "arrow", from: [ax, knee], to: [tx - 2, ty] });
          objects.push({ id: id(`svc-${key}`), kind: "text", x: tx, y: ty + note * 0.35, size: note, anchor: "start", bind: { customerId: key, field: "service" } });
        } else {
          const ty = knee + dir * Math.min(note * 2.2, Math.abs(pipeY - knee) * 0.6);
          objects.push({ id: id(`svc-arrow-${key}`), kind: "arrow", from: [ax, ty - dir * note * 0.9], to: [ax, knee + dir] });
          objects.push({ id: id(`svc-${key}`), kind: "text", x: ex - 4, y: ty + (dir > 0 ? note * 0.2 : note * 0.9), size: note * 0.9, anchor: "end", bind: { customerId: key, field: "service" } });
        }
      }
    });
  };
  place(above, "above");
  place(below, "below");
  return objects;
}

/** What a bound text says now, from the report's customers ("" when the customer left the report). */
export function boundText(bind: SketchBind, view: LaneSketchView) {
  const house = view.houses.find((item) => item.customerId === bind.customerId);
  if (!house) return "";
  if (bind.field === "name") return house.label;
  if (bind.field === "tf") return house.tf ? `${fmt(house.tf)} TF` : "";
  return house.service ? `20 MM-${fmt(house.service)} MTR` : "";
}

/** A text object's words: typed, else from its customer. */
export const textOf = (object: Extract<SketchObject, { kind: "text" }>, view: LaneSketchView) => (object.text != null ? object.text : object.bind ? boundText(object.bind, view) : "");

/** The objects as shapes, scaled from SKETCH_BOX into a `width` x `height` box. */
export function objectsToShapes(objects: SketchObject[], view: LaneSketchView, width: number, height: number): LaneShape[] {
  const s = Math.min(width / SKETCH_BOX.width, height / SKETCH_BOX.height);
  const ox = (width - SKETCH_BOX.width * s) / 2;
  const oy = (height - SKETCH_BOX.height * s) / 2;
  const X = (value: number) => ox + value * s;
  const Y = (value: number) => oy + value * s;
  const shapes: LaneShape[] = [];
  for (const object of objects) {
    switch (object.kind) {
      case "house":
        shapes.push(...house(X(object.x), Y(object.y), object.w * s));
        break;
      case "pipe": {
        const colour = SIZE_COLOUR[object.size] ?? INK;
        for (let index = 1; index < object.points.length; index++) {
          const [a, b] = [object.points[index - 1], object.points[index]];
          shapes.push({ type: "line", x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: colour, width: 1.6 * s, dash: object.size !== "20" ? `${6 * s} ${4 * s}` : undefined });
        }
        break;
      }
      case "line":
        for (let index = 1; index < object.points.length; index++) {
          const [a, b] = [object.points[index - 1], object.points[index]];
          shapes.push({ type: "line", x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: object.colour ?? INK, width: (object.width ?? 1) * s, dash: object.dashed ? `${6 * s} ${4 * s}` : undefined });
        }
        break;
      case "arrow":
        shapes.push(...arrowShapes(X(object.from[0]), Y(object.from[1]), X(object.to[0]), Y(object.to[1]), ARROW, 1 * s, 5 * s));
        break;
      case "text": {
        const text = textOf(object, view);
        if (!text) break;
        const size = object.size ?? LABEL_SIZE;
        const lines = object.maxWidth ? wrap(text, object.maxWidth, size) : [text];
        const lineH = size * 1.15;
        lines.forEach((line, index) => {
          const y = object.grow === "up" ? object.y - (lines.length - 1 - index) * lineH : object.y + index * lineH;
          shapes.push({ type: "text", x: X(object.x), y: Y(y), text: line, size: size * s, fill: INK, anchor: object.anchor ?? "middle", bold: true, rotate: object.rotate });
        });
        break;
      }
      case "legend": {
        const big = LABEL_SIZE * 1.25 * s;
        LEGEND_SIZES.forEach((key, index) => {
          const y = Y(object.y) + big * 1.4 + index * big * 1.6;
          shapes.push({ type: "rect", x: X(object.x), y: y - big * 1.05, w: big * 2, h: big * 1.35, fill: SIZE_COLOUR[key] });
          shapes.push({ type: "text", x: X(object.x) + big * 2.4, y, text: `${key} MM`, size: big, fill: INK, anchor: "start", bold: true });
        });
        break;
      }
      case "image": {
        const symbol = uploadedSymbol(object.symbolId);
        if (symbol) shapes.push({ type: "image", x: X(object.x), y: Y(object.y), w: object.w * s, h: object.h * s, href: symbol.fileUrl });
        break;
      }
    }
  }
  return shapes;
}

/** The sketch's shapes in a `width` x `height` box: the edited objects, else the automatic layout. */
export function layoutLaneSketch(view: LaneSketchView, width: number, height: number): LaneShape[] {
  return objectsToShapes(view.objects ?? autoObjects(view), view, width, height);
}

// ---------------------------------------------------------------- editing helpers

/** An object's box in SKETCH_BOX units (for picking and handles). */
export function objectBounds(object: SketchObject, view: LaneSketchView): { x: number; y: number; w: number; h: number } {
  const ofPoints = (points: Point[], pad: number) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  };
  switch (object.kind) {
    case "house":
      return { x: object.x, y: object.y, w: object.w, h: object.w * HOUSE_RATIO };
    case "pipe":
    case "line":
      return ofPoints(object.points, 4);
    case "arrow":
      return ofPoints([object.from, object.to], 4);
    case "text": {
      const text = textOf(object, view) || "TEXT";
      const size = object.size ?? LABEL_SIZE;
      const w = text.length * size * 0.62;
      const anchor = object.anchor ?? "middle";
      const x = anchor === "start" ? object.x : anchor === "end" ? object.x - w : object.x - w / 2;
      return { x, y: object.y - size, w, h: size * 1.2 };
    }
    case "legend":
      return { x: object.x - 4, y: object.y, w: LEGEND_BOX.w, h: LEGEND_BOX.h };
    case "image":
      return { x: object.x, y: object.y, w: object.w, h: object.h };
  }
}

/** The object moved by (dx, dy). */
export function moveObject<T extends SketchObject>(object: T, dx: number, dy: number): T {
  const shift = (p: Point): Point => [p[0] + dx, p[1] + dy];
  switch (object.kind) {
    case "pipe":
    case "line":
      return { ...object, points: object.points.map(shift) };
    case "arrow":
      return { ...object, from: shift(object.from), to: shift(object.to) };
    default:
      return { ...object, x: object.x + dx, y: object.y + dy };
  }
}
