import { uploadedSymbol } from "@/features/customers/isometric/drawing-registry";
import { PIPE_COLOURS } from "@/features/mdpe/pipe-colours";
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
  /** auto = drawn by the system; edited = the user's objects (the sketch editor); upload = the photo / scan in `inputs.sketch`; none = taken off: the box prints empty. */
  mode?: "auto" | "edited" | "upload" | "none";
  /** The edited sketch's objects (mode "edited"; kept while "none", to bring back), in SKETCH_BOX units. */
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
  houses: { customerId: string; side: LaneSide; label: string; service: number; tf: number; branches: { size: string; metres: number }[] }[];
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
/**
 * The customer's service on the sketch: 20 mm (4 m under + above GC), TF count, and the GC Pipeline
 * laid for it (32 / 63 / 90 / 125 mm from the main towards the house).
 */
const service = (customer: Customer) => {
  const lmc = customer.lmcPipelineWork;
  const branches = (lmc?.pipeRecords ?? [])
    .map((record) => ({ size: String(record.pipeSize ?? "").replace(/\D/g, ""), metres: Math.round(amount(record.lengthMetres) * 100) / 100 }))
    .filter((branch) => ["32", "63", "90", "125"].includes(branch.size) && branch.metres > 0);
  return { service: Math.round((amount(lmc?.fourMetresUnderGc) + amount(lmc?.fourMetresAboveGc)) * 100) / 100, tf: amount(lmc?.tfHalfInch) + amount(lmc?.tfOneInch), branches };
};

/** Sides when nothing is saved: all above, or alternating when there are many houses. */
const defaultSide = (index: number, count: number): LaneSide => (count > ONE_SIDE_MAX && index % 2 ? "below" : "above");
/** The side typed in the customer's GC Work (HOUSE SIDE), if any. */
const customerSide = (customer: Customer): LaneSide | undefined => {
  const side = String((customer.lmcPipelineWork as { gcHouseSide?: string } | undefined)?.gcHouseSide ?? "").toLowerCase();
  return side.startsWith("below") ? "below" : side.startsWith("above") ? "above" : undefined;
};

/** The saved sketch with today's customers: removed ones dropped, new ones added in GPS order. */
export function laneSketchView(saved: LaneSketch | undefined, customers: Customer[], defaults: { laneName: string; pipeSize: string }): LaneSketchView {
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const kept = (saved?.houses ?? []).filter((house) => byId.has(house.customerId));
  const keptIds = new Set(kept.map((house) => house.customerId));
  const added = orderByGps(customers.filter((customer) => !keptIds.has(customer.id)));
  const count = kept.length + added.length;
  const houses = [
    ...kept.map((house, index) => ({ customerId: house.customerId, side: house.side ?? defaultSide(index, count), label: house.label ?? customerLabel(byId.get(house.customerId)!), ...service(byId.get(house.customerId)!) })),
    ...added.map((customer, index) => ({ customerId: customer.id, side: customerSide(customer) ?? defaultSide(kept.length + index, count), label: customerLabel(customer), ...service(customer) })),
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
  return sketch?.mode ? sketch.mode !== "upload" && sketch.mode !== "none" : !inputs?.sketch;
};

// ---------------------------------------------------------------- objects

/** The sketch's drawing box (the GC sheet's sketch area at A4 landscape); objects are in these units. */
export const SKETCH_BOX = { width: 796, height: 281 } as const;

export type Point = [number, number];
export type PipeSizeKey = "20" | "32" | "63" | "90" | "125";
/** A text's value from a customer of the report: its name, its 20 mm ("20 MM-36 MTR") or its TF ("1 TF"). */
export type SketchBind = { customerId: string; field: "name" | "service" | "tf" | "branch" };

/**
 * What the sketch is made of, as the editor keeps it. The automatic sketch is these objects too
 * (`autoObjects`), so editing starts from it and the print is the same either way.
 */
export type SketchObject =
  /** `h`: stretched to this height (else the picture's own shape). */
  | { id: string; kind: "house"; x: number; y: number; w: number; h?: number; customerId?: string }
  | { id: string; kind: "pipe"; points: Point[]; size: PipeSizeKey | ""; /** A service pipe drawn solid (mains are dashed, as the client's sheet). */ solid?: boolean }
  | { id: string; kind: "line"; points: Point[]; colour?: string; width?: number; dashed?: boolean }
  | { id: string; kind: "arrow"; from: Point; to: Point; /** Bigger arrow: head and line this many times the normal (e.g. 2 for the road's flow arrows). */ size?: number }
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
  /** `stretch`: fills w x h (else keeps its shape inside). */
  | { type: "image"; x: number; y: number; w: number; h: number; href: string; stretch?: boolean };

const INK = "#111111";
const ARROW = "#4472c4";
/** Pipe colours of the client's GC sheets by size (legend: 20 mm orange, 32 mm purple, 63 mm green, 90 mm dark blue). */
/** The app's one colour per pipe size (features/mdpe/pipe-colours.ts). */
export const SIZE_COLOUR: Record<string, string> = PIPE_COLOURS;
/** Height of a house as a part of its width. */
export const HOUSE_RATIO = 0.8;

/** The client's house picture (public/report-logos/gc-house.png, 473 x 374, transparent). */
export const HOUSE_IMAGE = "/report-logos/gc-house.png";
const HOUSE_IMAGE_RATIO = 374 / 473;

/** The house as on the client's GC sheets: their picture, standing on the box's bottom (`w` wide, `0.8 w` high), or stretched to `stretchH`. */
function house(x: number, y: number, w: number, stretchH?: number): LaneShape[] {
  if (stretchH) return [{ type: "image", x, y, w, h: stretchH, href: HOUSE_IMAGE, stretch: true }];
  const h = w * HOUSE_IMAGE_RATIO;
  return [{ type: "image", x, y: y + w * HOUSE_RATIO - h, w, h, href: HOUSE_IMAGE }];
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
  // One customer (the GC sheet): a narrower road, as the client draws it.
  const laneH = view.houses.length === 1 ? Math.min(40, height * 0.14) : Math.min(62, height * 0.2);
  const labelSize = LABEL_SIZE;
  const note = labelSize * 0.95;
  const size = view.pipeSize.replace(/\D/g, "") as PipeSizeKey | "";
  const left = width * 0.07;
  const right = width * 0.95;

  objects.push({ id: id("legend"), kind: "legend", x: margin + 4 + width * 0.03, y: margin + 4 });

  // Houses below only: the road high up, but under the legend (top-left).
  const laneTop = both ? (height - laneH) / 2 : below.length ? Math.max(margin + labelSize * 7, margin + 4 + LEGEND_BOX.h + 10) : height - margin - laneH;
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
    objects.push({ id: id("lane"), kind: "text", x: view.houses.length === 1 ? width * 0.46 : width / 2, y: textY + laneSize * (twoLines ? -0.75 : 0.45), text: laneText, size: laneSize, anchor: "middle", maxWidth: room });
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
    // One customer: the main's size where the client's GC sheet has it (right of centre).
    const px = view.houses.length === 1 ? width * 0.78 : right - width * 0.07;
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
    if (single) {
      singleHouse(row[0], side);
      return;
    }
    row.forEach((item, index) => {
      const cx = from + slot * (index + 0.5);
      const x = cx - houseW / 2;
      // One customer: the house high up with a long drop to the road, as the client's GC sheets.
      const gap = Math.max(26, (band - labelSize * 2.3 - houseH) * (single ? 0.95 : 0.55));
      const y = side === "above" ? laneTop - gap - houseH : laneBottom + gap;
      const key = item.customerId;
      objects.push({ id: id(`house-${key}`), kind: "house", x, y, w: houseW, customerId: key });
      if (!single) {
        const labelY = side === "above" ? y - 4 : y + houseH + labelSize + 2;
        objects.push({ id: id(`name-${key}`), kind: "text", x: cx, y: labelY, size: labelSize, anchor: "middle", bind: { customerId: key, field: "name" }, maxWidth: slot - 6, grow: side === "above" ? "up" : "down" });
      }
      const houseEdge = side === "above" ? y + houseH : y;
      const sx = x + houseW * 0.12;
      // The run along the house grows with the metres laid (20 mm service, plus the GC Pipeline when
      // there is one), so a longer connection draws longer; kept inside the house's slot.
      const laid = item.service + item.branches.reduce((sum, branch) => sum + branch.metres, 0);
      const maxRun = single ? Math.min(right - 30 - sx, houseW * 2.4) : slot * 0.85;
      const run = laid > 0 ? Math.max(houseW * 0.5, Math.min(maxRun, houseW * 0.8 * Math.sqrt(laid / 12))) : houseW * 0.8;
      const ex = sx + run;
      const knee = (houseEdge + (side === "above" ? laneTop : laneBottom)) / 2;
      const branch = item.branches[0];
      if (branch && !item.service) {
        // No 20 mm: the connection is the GC Pipeline itself, drawn like the service in its size colour
        // (the client's GC sheet: "32 MM-17 MTR" from the main into the house).
        objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee], [ex, knee], [ex, pipeY]], size: branch.size as PipeSizeKey, solid: true });
        const tx = ex + slot * 0.06;
        const ty = knee + (pipeY - knee) * 0.45;
        objects.push({ id: id(`branch-arrow-${key}`), kind: "arrow", from: [ex, ty - (side === "above" ? 1 : -1) * note * 0.4], to: [tx - 2, ty] });
        objects.push({ id: id(`branch-text-${key}`), kind: "text", x: tx, y: ty + note * 0.35, size: note, anchor: "start", bind: { customerId: key, field: "branch" } });
      } else if (branch) {
        // GC Pipeline: from the main up to the knee and along towards the house; the 20 mm service
        // is then the short drop from it into the house.
        objects.push({ id: id(`branch-${key}`), kind: "pipe", points: [[ex, pipeY], [ex, knee], [sx, knee]], size: branch.size as PipeSizeKey, solid: true });
        objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee]], size: "20" });
        // Its label on the road side of the run (the 20 mm label stays on the house side).
        const toRoad = side === "above" ? 1 : -1;
        const bx = sx + run * 0.55;
        const by = knee + toRoad * Math.max(note * 1.3, Math.abs(pipeY - knee) * 0.45);
        objects.push({ id: id(`branch-arrow-${key}`), kind: "arrow", from: [sx + run * 0.4, knee], to: [bx - 2, by - note * 0.3] });
        objects.push({ id: id(`branch-text-${key}`), kind: "text", x: bx, y: by + note * 0.35, size: note, anchor: "start", bind: { customerId: key, field: "branch" } });
      } else {
        objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee], [ex, knee], [ex, pipeY]], size: "20" });
      }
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
        // With a GC Pipeline the 20 mm is the short drop into the house: the note points at it.
        const ax = branch ? sx : (sx + ex) / 2;
        const ay = branch ? (houseEdge + knee) / 2 : knee;
        if (room > text.length * note * 0.62 + slot * 0.25 || single) {
          const tx = ex + slot * 0.06;
          // Between the knee and the house, on either side of the road (clear of the road edge).
          const ty = knee + (houseEdge - knee) * 0.6;
          objects.push({ id: id(`svc-arrow-${key}`), kind: "arrow", from: [ax, ay], to: [tx - 2, ty] });
          objects.push({ id: id(`svc-${key}`), kind: "text", x: tx, y: ty + note * 0.35, size: note, anchor: "start", bind: { customerId: key, field: "service" } });
        } else {
          const ty = knee + dir * Math.min(note * 2.2, Math.abs(pipeY - knee) * 0.6);
          objects.push({ id: id(`svc-arrow-${key}`), kind: "arrow", from: [ax, ty - dir * note * 0.9], to: [ax, knee + dir] });
          objects.push({ id: id(`svc-${key}`), kind: "text", x: ex - 4, y: ty + (dir > 0 ? note * 0.2 : note * 0.9), size: note * 0.9, anchor: "end", bind: { customerId: key, field: "service" } });
        }
      }
    });
  };
  /**
   * One customer, laid out as the client's GC sheets (JYADUL GC, GC-DJB-HN-1 / 2 / 3 / 7): the house
   * left of centre and high up, the connection down from its left side, across, and down to the main;
   * "1 TF" left of the house, "20 MM-36 MTR" up-right of the corner, the run longer for more metres.
   */
  function singleHouse(item: LaneSketchView["houses"][number], side: LaneSide) {
    const dir = side === "above" ? 1 : -1;
    const roadEdge = side === "above" ? laneTop : laneBottom;
    const band = side === "above" ? laneTop - margin : height - margin - laneBottom;
    const houseH = Math.max(20, band * 0.44);
    const houseW = houseH / HOUSE_RATIO;
    // An apartment (2+ TFs) sits further left with its name over it, as GC-DJB-HN-2.
    const x = width * (item.tf >= 2 ? 0.27 : 0.4) - houseW / 2;
    const y = side === "above" ? roadEdge - band * 0.86 : roadEdge + band * 0.86 - houseH;
    const key = item.customerId;
    objects.push({ id: id(`house-${key}`), kind: "house", x, y, w: houseW, customerId: key });
    const houseEdge = side === "above" ? y + houseH : y;
    const sx = x + houseW * 0.12;
    const knee = houseEdge + (roadEdge - houseEdge) * 0.4;
    const laid = item.service + item.branches.reduce((sum, branch) => sum + branch.metres, 0);
    const run = Math.min(width * 0.3, Math.max(width * 0.09, width * 0.165 * Math.sqrt((laid || 36) / 36)));
    const ex = sx + run;
    const branch = item.branches[0];
    const label = (field: SketchBind["field"], fx: number, fy: number) => {
      const lx = fx + width * 0.06;
      const ly = fy - dir * height * 0.075;
      objects.push({ id: id(`${field}-arrow-${key}`), kind: "arrow", from: [fx, fy], to: [lx - 3, ly + dir * note * 0.2] });
      objects.push({ id: id(`${field}-text-${key}`), kind: "text", x: lx, y: ly + note * 0.35, size: note, anchor: "start", bind: { customerId: key, field } });
    };
    if (item.tf >= 2) {
      // Two (or more) TFs - an apartment (GC-DJB-HN-2): the pipe comes up beside the house and goes
      // in at its right side once per TF (TF-01 low, TF-02 higher), each marked.
      const size = (branch && !item.service ? branch.size : "20") as PipeSizeKey;
      objects.push({ id: id(`name-${key}`), kind: "text", x: x + houseW * 0.95, y: side === "above" ? y - 4 : y + houseH + note * 1.4, size: note, anchor: "start", bind: { customerId: key, field: "name" }, maxWidth: width * 0.4 });
      const houseRight = x + houseW * 0.97;
      const entries = Math.min(3, Math.round(item.tf));
      const entryY = (n: number) => houseEdge - dir * houseH * (0.05 + n * 0.45 / Math.max(1, entries - 1));
      const up = houseRight + Math.max(width * 0.17, run);
      const jx = houseRight + width * 0.045;
      objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[up, pipeY], [up, entryY(0)], [houseRight, entryY(0)]], size, solid: true });
      for (let n = 1; n < entries; n++) {
        objects.push({ id: id(`entry-${n}-${key}`), kind: "pipe", points: [[jx, entryY(0)], [jx, entryY(n)], [houseRight, entryY(n)]], size, solid: true });
      }
      for (let n = 0; n < entries; n++) {
        const fx = n === 0 ? houseRight : jx;
        const fy = entryY(n);
        const lx = fx + width * 0.03;
        const ly = n === 0 ? fy + dir * height * 0.08 : fy - dir * height * 0.06;
        objects.push({ id: id(`tf-arrow-${n}-${key}`), kind: "arrow", from: [fx, fy], to: [lx - 2, ly - dir * note * (n === 0 ? 0.3 : -0.1)] });
        objects.push({ id: id(`tf-${n}-${key}`), kind: "text", x: lx, y: ly + note * 0.35, size: note, anchor: "start", text: `TF-${String(n + 1).padStart(2, "0")}` });
      }
      label(branch && !item.service ? "branch" : "service", up, entryY(0) + (pipeY - entryY(0)) * 0.55);
      return;
    }
    if (branch && !item.service) {
      // No 20 mm: the 32 / 63 mm itself into the house (GC-DJB-HN-2).
      objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee], [ex, knee], [ex, pipeY]], size: branch.size as PipeSizeKey, solid: true });
      label("branch", ex, knee + (pipeY - knee) * 0.5);
    } else if (branch) {
      // 32 / 63 mm from the main to the corner, the 20 mm the drop into the house.
      objects.push({ id: id(`branch-${key}`), kind: "pipe", points: [[ex, pipeY], [ex, knee], [sx, knee]], size: branch.size as PipeSizeKey, solid: true });
      objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee]], size: "20" });
      label("branch", ex, knee + (pipeY - knee) * 0.5);
      label("service", sx, (houseEdge + knee) / 2);
    } else {
      objects.push({ id: id(`service-${key}`), kind: "pipe", points: [[sx, houseEdge], [sx, knee], [ex, knee], [ex, pipeY]], size: "20" });
      if (item.service) label("service", ex, knee);
    }
    if (item.tf) {
      const tx = sx - width * 0.05;
      const ty = houseEdge + dir * height * 0.07;
      objects.push({ id: id(`tf-arrow-${key}`), kind: "arrow", from: [sx, houseEdge], to: [tx + 3, ty - dir * note * 0.2] });
      objects.push({ id: id(`tf-${key}`), kind: "text", x: tx, y: ty + note * 0.35, size: note, anchor: "end", bind: { customerId: key, field: "tf" } });
    }
  }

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
  if (bind.field === "branch") return house.branches.map((branch) => `${branch.size} MM-${fmt(branch.metres)} MTR`).join(", ");
  return house.service ? `20 MM-${fmt(house.service)} MTR` : "";
}

/** A text object's words: typed, else from its customer. */
export const textOf = (object: Extract<SketchObject, { kind: "text" }>, view: LaneSketchView) => (object.text != null ? object.text : object.bind ? boundText(object.bind, view) : "");

export type SketchArea = { x: number; y: number; w: number; h: number };

/**
 * What the print has to hold: the sketch box, grown to every object drawn outside it (like the
 * isometric drawing, a bigger drawing is scaled down to fit the report's box).
 */
export function sketchArea(objects: SketchObject[], view: LaneSketchView): SketchArea {
  let [x1, y1, x2, y2]: number[] = [0, 0, SKETCH_BOX.width, SKETCH_BOX.height];
  for (const object of objects) {
    const box = objectBounds(object, view);
    x1 = Math.min(x1, box.x);
    y1 = Math.min(y1, box.y);
    x2 = Math.max(x2, box.x + box.w);
    y2 = Math.max(y2, box.y + box.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** The objects as shapes, the `area` (sketch units; default the sketch box) scaled into a `width` x `height` box. */
export function objectsToShapes(objects: SketchObject[], view: LaneSketchView, width: number, height: number, area: SketchArea = { x: 0, y: 0, w: SKETCH_BOX.width, h: SKETCH_BOX.height }): LaneShape[] {
  const s = Math.min(width / area.w, height / area.h);
  const ox = (width - area.w * s) / 2 - area.x * s;
  const oy = (height - area.h * s) / 2 - area.y * s;
  const X = (value: number) => ox + value * s;
  const Y = (value: number) => oy + value * s;
  const shapes: LaneShape[] = [];
  for (const object of objects) {
    switch (object.kind) {
      case "house":
        shapes.push(...house(X(object.x), Y(object.y), object.w * s, object.h ? object.h * s : undefined));
        break;
      case "pipe": {
        const colour = SIZE_COLOUR[object.size] ?? INK;
        for (let index = 1; index < object.points.length; index++) {
          const [a, b] = [object.points[index - 1], object.points[index]];
          shapes.push({ type: "line", x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: colour, width: 1.6 * s, dash: object.size !== "20" && !object.solid ? `${6 * s} ${4 * s}` : undefined });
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
        shapes.push(...arrowShapes(X(object.from[0]), Y(object.from[1]), X(object.to[0]), Y(object.to[1]), ARROW, (object.size ?? 1) * s, 5 * (object.size ?? 1) * s));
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
        if (symbol) shapes.push({ type: "image", x: X(object.x), y: Y(object.y), w: object.w * s, h: object.h * s, href: symbol.fileUrl, stretch: true });
        break;
      }
    }
  }
  return shapes;
}

/** The sketch's shapes in a `width` x `height` box: the edited objects, else the automatic layout. */
export function layoutLaneSketch(view: LaneSketchView, width: number, height: number): LaneShape[] {
  const objects = view.objects ?? autoObjects(view);
  return objectsToShapes(objects, view, width, height, sketchArea(objects, view));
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
      return { x: object.x, y: object.y, w: object.w, h: object.h ?? object.w * HOUSE_RATIO };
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
