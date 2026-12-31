/**
 * Isometric drawing of the customer's GI line: the admin enters the route as
 * steps (pipe runs and items), and this file turns them into points on an
 * isometric sheet. Lengths are written as entered; the drawing is not to scale.
 */

import { isFittingMaterial } from "../fittings/fittings";
import { CATALOGUE, KIND_LETTER, stepCatalogueItem, type CatalogueItem, type IsometricPipeSize } from "./catalogue";
import { autoMaterialName } from "./drawing-registry";

export type { IsometricPipeSize } from "./catalogue";
export type IsometricDirection = "up" | "down" | "left" | "right" | "front" | "back";
export type IsometricItem = "valve" | "regulator" | "meter" | "appliance" | "socket" | "union" | "plug" | "clamp" | "nipple" | "fitting" | "gutka" | "rccGuard" | "accessory";

/**
 * A pipe run. `length`: the real length in metres, as written on the drawing. `drawn`: how long it
 * is drawn, in grid units, where the user ended it (not to scale; older drawings: from the metres).
 * `nipple`: the run is a GI nipple of that length in inches (2" 0.05 m, 3" 0.08 m, 4" 0.10 m): it
 * counts in the pipe metres and as a nipple.
 */
export type IsometricPipeStep = { id: string; kind: "pipe"; dir: IsometricDirection; length: number; size: IsometricPipeSize; drawn?: number; nipple?: NippleLength };
export type NippleLength = "2" | "3" | "4";
/** A nipple's length in metres by its inches. */
export const NIPPLE_METRES: Record<NippleLength, number> = { "2": 0.05, "3": 0.08, "4": 0.1 };
/** Drawn length of a new pipe added from the buttons / keys (grid units). */
export const DEFAULT_DRAWN = 2;
/** Longest pipe the mouse can draw (grid units). */
export const MAX_DRAWN = 12;
/** `variant`: the material's code in the catalogue (catalogue.ts); older drawings: the regulator's type, nipple length, clamp kind. */
export type IsometricItemStep = { id: string; kind: IsometricItem; label?: string; variant?: string };
/**
 * A branch (tee): the steps after it start again from the point after step `from` (null: the
 * start point) instead of where the line has got to.
 */
export type IsometricBranchStep = { id: string; kind: "branch"; from: string | null };
export type IsometricStep = IsometricPipeStep | IsometricItemStep | IsometricBranchStep;

export type IsometricDrawing = {
  steps: IsometricStep[];
  plumber?: string;
  supervisor?: string;
  elbow?: string;
  clamp?: string;
  nipple?: string;
  notes?: string;
  /** What the drawing counts, kept with it for the stock entries. */
  materials?: { name: string; qty: number; unit: string }[];
  /** Taken off the reports (kept, to bring back); saving the drawing shows it again. */
  hidden?: boolean;
  updatedAt?: string;
  updatedByName?: string | null;
};

export const DIRECTIONS: { value: IsometricDirection; label: string; arrow: string }[] = [
  { value: "up", label: "Up", arrow: "↑" },
  { value: "down", label: "Down", arrow: "↓" },
  { value: "right", label: "Right", arrow: "↗" },
  { value: "left", label: "Left", arrow: "↙" },
  { value: "back", label: "Back", arrow: "↖" },
  { value: "front", label: "Front", arrow: "↘" },
];

/** Pipe colours as on the client's job card: blue 1/2", black 3/4", green 1". */
export const PIPE_SIZES: { value: IsometricPipeSize; label: string; color: string; colorName: string }[] = [
  { value: "1/2", label: '1/2"', color: "#1d4ed8", colorName: "BLUE" },
  { value: "3/4", label: '3/4"', color: "#111827", colorName: "BLACK" },
  { value: "1", label: '1"', color: "#15803d", colorName: "GREEN" },
];

export const ITEMS: { value: IsometricItem; label: string }[] = [
  { value: "valve", label: "Ball valve" },
  { value: "regulator", label: "Regulator" },
  { value: "meter", label: "Meter" },
  { value: "appliance", label: "Appliance valve" },
  { value: "socket", label: "Coupling" },
  { value: "union", label: "Union" },
  { value: "plug", label: "Plug" },
  { value: "clamp", label: "Clamp" },
  { value: "nipple", label: "Pipe nipple" },
  { value: "fitting", label: "Joint fitting" },
  { value: "gutka", label: "Gutka" },
  { value: "rccGuard", label: "RCC guard" },
  { value: "accessory", label: "Accessory" },
];

/**
 * Item colours on the drawing (outline / light fill). Kept off the pipe colours (blue, black,
 * green) so an item never reads as a pipe size.
 */
export const ITEM_COLORS: Record<IsometricItem, { stroke: string; fill: string }> = {
  meter: { stroke: "#b45309", fill: "#fef3c7" },
  regulator: { stroke: "#7c3aed", fill: "#ede9fe" },
  valve: { stroke: "#dc2626", fill: "#fee2e2" },
  // Blue as the client's appliance arrow.
  appliance: { stroke: "#2563eb", fill: "#93bbfa" },
  socket: { stroke: "#be185d", fill: "#fce7f3" },
  union: { stroke: "#be185d", fill: "#fce7f3" },
  plug: { stroke: "#be185d", fill: "#fce7f3" },
  clamp: { stroke: "#475569", fill: "#e2e8f0" },
  nipple: { stroke: "#be185d", fill: "#fce7f3" },
  fitting: { stroke: "#0f766e", fill: "#ccfbf1" },
  gutka: { stroke: "#78350f", fill: "#fde68a" },
  rccGuard: { stroke: "#57534e", fill: "#e7e5e4" },
  accessory: { stroke: "#7c3aed", fill: "#ede9fe" },
};

/** Small fittings: drawn on the pipe; several on one point step back along it. */
export const FITTING_ITEMS: IsometricItem[] = ["socket", "union", "plug", "clamp", "nipple", "fitting", "gutka", "accessory"];
export const FITTING_LETTER: Partial<Record<IsometricItem, string>> = KIND_LETTER as Partial<Record<IsometricItem, string>>;

export const pipeColor = (size: IsometricPipeSize) => PIPE_SIZES.find((item) => item.value === size)?.color ?? "#111827";
export const directionLabel = (dir: IsometricDirection) => DIRECTIONS.find((item) => item.value === dir)?.label ?? dir;
export const itemLabel = (kind: IsometricItem) => ITEMS.find((item) => item.value === kind)?.label ?? kind;

/** The slip name of an item step ("3/4" BALL VALVE"), from its code or (older drawings) its kind at the pipe's size. */
export function itemName(step: IsometricItemStep, size: IsometricPipeSize = "1/2") {
  return stepCatalogueItem(step.kind, step.variant, size)?.name ?? itemLabel(step.kind);
}

export { CATALOGUE };

const C = Math.cos(Math.PI / 6);

/** Screen direction (y down) of each axis on the sheet. */
export const AXIS: Record<IsometricDirection, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  right: [C, -0.5],
  left: [-C, 0.5],
  back: [-C, -0.5],
  front: [C, 0.5],
};

export type Point = [number, number];
export type LaidPipe = { step: IsometricPipeStep; from: Point; to: Point };
/** `box`: a meter's four corners (top-left, top-right, bottom-right, bottom-left), in grid units. */
export type LaidItem = { step: IsometricItemStep; at: Point; along: IsometricDirection | null; box?: Point[] };

/**
 * A meter is drawn as on the client's paper job card: a box on the grid, METER_WIDTH units (six
 * grid columns) along the line and METER_HEIGHT units tall, hanging below it (above it when the
 * pipe comes up). The box starts one column (METER_OVERHANG) before the point where the pipe
 * meets it, and the pipe leaves from its top edge one column before the far corner.
 */
export const METER_OVERHANG = 0.5;
export const METER_WIDTH = 3;
export const METER_HEIGHT = 2;

/**
 * Drawn length in grid units: short runs still show, long ones don't swamp the
 * sheet, and ends land on the half-unit grid. The written length is always the real one.
 */
export const drawnLength = (metres: number) => Math.min(Math.max(Math.round(metres * 2) / 2, 1), 6);

/** A branch point on the drawing (drawn as a tee dot). */
export type LaidBranch = { step: IsometricBranchStep; at: Point };

export function layoutSteps(steps: IsometricStep[]) {
  let at: Point = [0, 0];
  let along: IsometricDirection | null = null;
  const pipes: LaidPipe[] = [];
  const items: LaidItem[] = [];
  const branches: LaidBranch[] = [];
  /** `after[i]`: where the line is after step i (the start is [0, 0]). */
  const after: Point[] = [];
  /** Where the line was after each step (and which way it ran), for branches. */
  const reached = new Map<string, { at: Point; along: IsometricDirection | null }>();
  /** How many items sit on each point already. */
  const crowd = new Map<string, number>();
  for (const step of steps) {
    if (step.kind === "branch") {
      const from = step.from ? reached.get(step.from) : undefined;
      at = from?.at ?? [0, 0];
      along = from?.along ?? null;
      branches.push({ step, at });
    } else if (step.kind === "pipe") {
      const [dx, dy] = AXIS[step.dir];
      const length = step.drawn != null && step.drawn > 0 ? step.drawn : drawnLength(Number(step.length) || 0);
      const to: Point = [at[0] + dx * length, at[1] + dy * length];
      pipes.push({ step, from: at, to });
      at = to;
      along = step.dir;
    } else if (step.kind === "meter") {
      // Along the line when it runs flat; after an upright pipe, to the right.
      const axis: IsometricDirection = along && along !== "up" && along !== "down" ? along : "right";
      const [dx, dy] = AXIS[axis];
      // Coming up from below, the box sits above the line (so the pipe doesn't run through it).
      const lift = along === "up" ? -METER_HEIGHT : METER_HEIGHT;
      const from: Point = [at[0] - dx * METER_OVERHANG, at[1] - dy * METER_OVERHANG];
      const to: Point = [from[0] + dx * METER_WIDTH, from[1] + dy * METER_WIDTH];
      const box: Point[] = [from, to, [to[0], to[1] + lift], [from[0], from[1] + lift]];
      const center: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + lift / 2];
      items.push({ step, at: center, along: axis, box });
      // The pipe leaves from the top edge, one column before the far corner.
      const out = METER_WIDTH - 2 * METER_OVERHANG;
      at = [at[0] + dx * out, at[1] + dy * out + (lift < 0 ? lift : 0)];
      along = axis;
    } else {
      // Items sharing a point step back along the pipe (half a unit each), so they don't sit on each other.
      const key = `${at[0].toFixed(2)},${at[1].toFixed(2)}`;
      const shared = crowd.get(key) ?? 0;
      crowd.set(key, shared + 1);
      const [dx, dy] = AXIS[along ?? "left"];
      const back = shared ? 0.5 * shared : 0;
      items.push({ step, at: [at[0] - dx * back, at[1] - dy * back], along });
    }
    after.push(at);
    reached.set(step.id, { at, along });
  }
  return { pipes, items, branches, after, end: at };
}

export const OPPOSITE: Record<IsometricDirection, IsometricDirection> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
  front: "back",
  back: "front",
};

/** A pipe end at a joint: its size and the way it leaves the joint. */
type JointEnd = { size: IsometricPipeSize; dir: IsometricDirection; pipeId: string };

/**
 * The joints of the line: which pipe ends meet at each point. Points are logical (the start, a
 * pipe's end, a meter's outlet), not places on the sheet, so pipes that only look as if they
 * touch don't count. Items sit on the point the line has reached.
 */
function joints(steps: IsometricStep[]) {
  const ends = new Map<string, JointEnd[]>();
  const itemsAt: { kind: IsometricItem; node: string; variant?: string }[] = [];
  /** Pipe metres by stretch: service point to regulator, regulator to meter, after the meter. */
  const stretch = { tf: 0, inlet: 0, outlet: 0 };
  /** As drawn: up to the regulator, up to the meter, after it, and past a regulator drawn after the meter. */
  const drawn = { tf: 0, inlet: 0, outlet: 0, beyond: 0 };
  type Part = keyof typeof drawn;
  let part: Part = "tf";
  let meters = 0;
  /** Which side of the meter the regulator and the appliance valve (gas tap) are drawn on. */
  const regulator = { before: false, after: false };
  const appliance = { before: false, after: false };
  const partAfter = new Map<string, Part>();
  const add = (node: string, end: JointEnd) => ends.set(node, [...(ends.get(node) ?? []), end]);
  let node = "start";
  /** The point the line is at after each step. */
  const nodeAfter = new Map<string, string>();
  for (const step of steps) {
    if (step.kind === "branch") {
      node = (step.from && nodeAfter.get(step.from)) || "start";
      part = (step.from && partAfter.get(step.from)) || "tf";
    } else if (step.kind === "pipe") {
      // Every size counts: the inlet is often 3/4" (the size totals are rows of their own).
      drawn[part] += Number(step.length) || 0;
      add(node, { size: step.size, dir: step.dir, pipeId: step.id });
      node = `p:${step.id}`;
      add(node, { size: step.size, dir: OPPOSITE[step.dir], pipeId: step.id });
    } else {
      itemsAt.push({ kind: step.kind, node, variant: step.variant });
      const side = part === "tf" || part === "inlet" ? "before" : "after";
      if (step.kind === "appliance") appliance[side] = true;
      if (step.kind === "regulator") {
        regulator[side] = true;
        if (part === "tf") part = "inlet";
        else if (part === "outlet") part = "beyond";
      }
      if (step.kind === "meter") {
        meters += 1;
        part = "outlet";
      }
      // The meter's outlet is a new point: the pipes in and out of it don't join each other.
      if (step.kind === "meter") node = `m:${step.id}`;
    }
    nodeAfter.set(step.id, node);
    partAfter.set(step.id, part);
  }
  // Drawn from the kitchen back to the service point: the gas tap is before the meter, or the
  // regulator after it. What was drawn first is then the outlet.
  const backwards = meters === 1 && !regulator.before && !appliance.after && (appliance.before || regulator.after);
  if (backwards) {
    stretch.outlet = drawn.tf;
    stretch.inlet = drawn.outlet;
    stretch.tf = drawn.beyond;
  } else {
    stretch.outlet = drawn.outlet + drawn.beyond;
    // No regulator drawn: the pipe up to the meter is its inlet, not "TF to regulator".
    stretch.inlet = regulator.before ? drawn.inlet : drawn.inlet + drawn.tf;
    stretch.tf = regulator.before ? drawn.tf : 0;
  }
  return { ends, itemsAt, nodeAfter, stretch };
}

const straight = (a: JointEnd, b: JointEnd) => a.dir === OPPOSITE[b.dir];

/** The drawing's inlet and outlet metres (to compare with what is typed). */
export function drawnStretches(steps: IsometricStep[]) {
  const { inlet, outlet } = joints(steps).stretch;
  return { inlet: Math.round(inlet * 100) / 100, outlet: Math.round(outlet * 100) / 100 };
}

/** A bend wherever two pipes meet at an angle (where three meet it is a tee, not a bend). */
export function countElbows(steps: IsometricStep[]) {
  let elbows = 0;
  for (const meeting of joints(steps).ends.values()) if (meeting.length === 2 && !straight(meeting[0], meeting[1])) elbows += 1;
  return elbows;
}

/** The step whose end point the line is at before steps[index] (null: the start point). */
function pointBefore(steps: IsometricStep[], index: number) {
  return index > 0 ? steps[index - 1].id : null;
}

/**
 * Directions a new pipe can't take from the point it is added at (inserted before steps[index]):
 * along a pipe that already leaves or arrives there, or one the next pipe would then run back over.
 */
export function blockedDirections(steps: IsometricStep[], index: number) {
  const blocked = new Set<IsometricDirection>();
  const { ends, nodeAfter } = joints(steps.slice(0, index));
  const before = pointBefore(steps, index);
  const node = (before && nodeAfter.get(before)) || "start";
  for (const end of ends.get(node) ?? []) blocked.add(end.dir);
  // The pipes after the new one go on from its end: the next one can't come straight back.
  const after = steps.slice(index).find((step) => step.kind === "pipe" || step.kind === "meter" || step.kind === "branch");
  if (after?.kind === "pipe") blocked.add(OPPOSITE[after.dir]);
  return blocked;
}

/**
 * Whether a new pipe from where the line is after `steps[0..index)`, running `dir` for `units`
 * grid units, would lie over a pipe already drawn (along the same line, more than touching).
 */
export function overlapsDrawnPipe(steps: IsometricStep[], index: number, dir: IsometricDirection, units: number) {
  const { pipes, end } = layoutSteps(steps.slice(0, index));
  const [dx, dy] = AXIS[dir];
  const unit = Math.hypot(dx, dy);
  const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;
  return pipes.some(({ from, to }) => {
    const [vx, vy] = [to[0] - from[0], to[1] - from[1]];
    // Parallel, and on the same line.
    if (Math.abs(cross(dx, dy, vx, vy)) > 1e-6 || Math.abs(cross(dx, dy, from[0] - end[0], from[1] - end[1])) > 1e-6) return false;
    const along = (point: Point) => ((point[0] - end[0]) * dx + (point[1] - end[1]) * dy) / (unit * unit);
    const [a, b] = [along(from), along(to)].sort((p, q) => p - q);
    return Math.min(units, b) - Math.max(0, a) > 0.01;
  });
}

/** Pipes that run back over another pipe at the point they leave from. */
export function reversedPipes(steps: IsometricStep[]) {
  const ids = new Set<string>();
  for (const meeting of joints(steps).ends.values()) {
    for (const [index, end] of meeting.entries()) {
      // The later of two ends leaving the same way is the one drawn over the other.
      if (meeting.slice(0, index).some((other) => other.dir === end.dir)) ids.add(end.pipeId);
    }
  }
  return ids;
}

/** The size of the pipe the line is on just before steps[index] (the last pipe before it). */
export function sizeBefore(steps: IsometricStep[], index: number): IsometricPipeSize | undefined {
  for (let at = Math.min(index, steps.length) - 1; at >= 0; at--) {
    const step = steps[at];
    if (step.kind === "pipe") return step.size;
  }
  return undefined;
}

/** One line describing a step ("3. Pipe 1.5 m up 3/4"", "4. Valve"), for lists of points. */
export function stepTitle(step: IsometricStep, index: number) {
  if (step.kind === "pipe") return `${index + 1}. Pipe ${formatMetres(Number(step.length) || 0)} m ${directionLabel(step.dir).toLowerCase()} ${PIPE_SIZES.find((size) => size.value === step.size)?.label ?? ""}`;
  if (step.kind === "branch") return `${index + 1}. Branch`;
  return `${index + 1}. ${itemName(step)}`;
}

/** Points a branch at steps[index] can start from: the start, or the end of an earlier step. */
export function branchPointOptions(steps: IsometricStep[], index: number) {
  return [
    { value: "start", label: "Start (service point)" },
    ...steps
      .slice(0, index)
      .map((step, at) => ({ step, at }))
      .filter(({ step }) => step.kind !== "branch")
      .map(({ step, at }) => ({ value: step.id, label: `After ${stepTitle(step, at)}` })),
  ];
}

const round = (value: number) => Math.round(value * 100) / 100;
const SIZE_RANK: Record<IsometricPipeSize, number> = { "1/2": 0, "3/4": 1, "1": 2 };
const SIZE_LABEL: Record<IsometricPipeSize, string> = { "1/2": '1/2"', "3/4": '3/4"', "1": '1"' };
const SIZE_KEY: Record<IsometricPipeSize, string> = { "1/2": "HalfInch", "3/4": "ThreeQuarterInch", "1": "OneInch" };

/**
 * A material of the drawing: the issue slip's name, how many, and the customer's field it counts
 * into. `stock: false`: a break-down of another row (TF / inlet / outlet are part of the 1/2" pipe),
 * not issued on its own.
 */
export type DrawingMaterial = { label: string; qty: number; unit: "MTR" | "NOS"; field?: string; stock?: boolean };

const F = "fittingsAccessories";
/** Straight size change (bigger > smaller). */
const REDUCER_STRAIGHT: Record<string, [string, string?]> = {
  "3/4>1/2": ['3/4" - 1/2" REDUCER COUPLER', `${F}.reducerCouplerThreeQuarterToHalfInch`],
  "1>3/4": ['1" - 3/4" REDUCER SOCKET', `${F}.reducerSocketOneToThreeQuarterInch`],
  "1>1/2": ['1" - 1/2" REDUCER SOCKET', `${F}.reducerSocketOneToHalfInch`],
};
const REDUCER_ELBOW: Record<string, [string, string?]> = {
  "3/4>1/2": ['3/4" - 1/2" REDUCER ELBOW', `${F}.reducerElbowThreeQuarterToHalfInch`],
  "1>1/2": ['1" - 1/2" REDUCER ELBOW', `${F}.reducerElbowOneToHalfInch`],
  "1>3/4": ['1" - 3/4" REDUCER ELBOW'],
};
/** Main size > outlet size. */
const REDUCER_TEE: Record<string, [string, string?]> = {
  "3/4>1/2": ['3/4" - 1/2" REDUCER TEE', `${F}.reducerTeeThreeQuarterToHalfInch`],
  "1>1/2": ['1X1/2" GI RED TEE', `${F}.redTeeOneByHalfInch`],
  "1>3/4": ['1X3/4" GI RED TEE', `${F}.redTeeOneByThreeQuarterInch`],
  "3/4>1": ['3/4" X 1" REDUCER TEE', `${F}.reducerTeeThreeQuarterToOneInch`],
};

/**
 * The material the drawing needs, in the issue slip's names: GI pipe per size; at each joint the
 * fitting it needs (GI elbow / tee, reducer elbow / tee / coupler by the sizes), unless a joint
 * fitting from the catalogue (M/F elbow, red tee...) was put there instead; and every placed item.
 * A meter brings its adapter set, meter clamp and the warning plate.
 */
export function drawingMaterials(steps: IsometricStep[]): DrawingMaterial[] {
  const counts = new Map<string, DrawingMaterial>();
  const add = (label: string, unit: DrawingMaterial["unit"], qty: number, fixedField?: string, stock = true) => {
    const current = counts.get(label);
    // GI and valves have fixed fields; every other material is a fitting, kept by its name.
    const field = fixedField?.startsWith("giMeasurements.") || fixedField?.startsWith("valvesRegulators.") ? fixedField : stock && isFittingMaterial(label) ? `${F}.${label}` : undefined;
    counts.set(label, { label, unit, field, stock, qty: round((current?.qty ?? 0) + qty) });
  };
  const bigFirst = (a: JointEnd, b: JointEnd) => (SIZE_RANK[a.size] >= SIZE_RANK[b.size] ? [a, b] : [b, a]);

  for (const total of totalsBySize(steps)) {
    add(autoMaterialName("giPipe", total.value) ?? `${total.label} GI PIPE`, "MTR", total.metres, { "1/2": "giMeasurements.totalGiPipeHalfInch", "3/4": "giMeasurements.giPipeThreeQuarterInch", "1": "giMeasurements.giPipeOneInch" }[total.value]);
  }  // A pipe marked as a nipple counts in the pipe metres above and as a nipple too.
  for (const step of steps) {
    if (step.kind !== "pipe" || !step.nipple) continue;
    const item = CATALOGUE.find((entry) => entry.code === `nipple-${step.size}x${step.nipple}`);
    add(item?.name ?? `GI NIPPLE ${SIZE_LABEL[step.size]}x${step.nipple}"`, "NOS", 1, item?.field);
  }


  const { ends, itemsAt, stretch } = joints(steps);
  if (stretch.tf) add("TF to regulator GI", "MTR", round(stretch.tf), "giMeasurements.tfToRegulator", false);
  if (stretch.inlet) add("Inlet GI (up to meter)", "MTR", round(stretch.inlet), "giMeasurements.inlet", false);
  if (stretch.outlet) add("Outlet GI (after meter)", "MTR", round(stretch.outlet), "giMeasurements.outlet", false);

  // Joint fittings placed by hand, by the point they sit on.
  const placed = new Map<string, Set<CatalogueItem["replaces"]>>();
  for (const item of itemsAt) {
    const size = ends.get(item.node)?.[0]?.size ?? "1/2";
    const replaces = stepCatalogueItem(item.kind, item.variant, size)?.replaces;
    if (replaces) placed.set(item.node, new Set([...(placed.get(item.node) ?? []), replaces]));
  }

  for (const [node, meeting] of ends) {
    const own = placed.get(node);
    if (meeting.length === 2) {
      const [big, small] = bigFirst(meeting[0], meeting[1]);
      const reducer = `${big.size}>${small.size}`;
      if (straight(big, small)) {
        if (big.size !== small.size && !own?.has("straight")) {
          const [label, field] = REDUCER_STRAIGHT[reducer] ?? [`${SIZE_LABEL[big.size]} - ${SIZE_LABEL[small.size]} REDUCER SOCKET`];
          add(autoMaterialName("reducerSocket", big.size, small.size) ?? label, "NOS", 1, field);
        }
      } else if (own?.has("elbow")) {
        // An M/F or reducer elbow was put here instead.
      } else if (big.size === small.size) {
        add(autoMaterialName("giElbow", big.size) ?? `${SIZE_LABEL[big.size]} GI ELBOW`, "NOS", 1, `${F}.elbow${SIZE_KEY[big.size]}`);
      } else {
        const [label, field] = REDUCER_ELBOW[reducer] ?? [`${SIZE_LABEL[big.size]} - ${SIZE_LABEL[small.size]} REDUCER ELBOW`];
        add(autoMaterialName("reducerElbow", big.size, small.size) ?? label, "NOS", 1, field);
      }
    } else if (meeting.length === 3) {
      if (own?.has("tee")) continue;
      // Equal tee when all three are one size; else "main x outlet": the size two ends share is the main one.
      const sizes = meeting.map((end) => end.size);
      if (sizes.every((size) => size === sizes[0])) {
        add(autoMaterialName("giTee", sizes[0]) ?? `${SIZE_LABEL[sizes[0]]} GI TEE`, "NOS", 1, `${F}.tee${SIZE_KEY[sizes[0]]}`);
      } else {
        const sorted = [...sizes].sort((x, y) => SIZE_RANK[y] - SIZE_RANK[x]);
        const main = sizes.find((size, index) => sizes.indexOf(size) !== index) ?? sorted[1];
        const other = sizes.find((size) => size !== main) ?? sorted[2];
        const [label, field] = REDUCER_TEE[`${main}>${other}`] ?? [`${SIZE_LABEL[main]} X ${SIZE_LABEL[other]} REDUCER TEE`];
        add(autoMaterialName("reducerTee", main, other) ?? label, "NOS", 1, field);
      }
    } else if (meeting.length >= 4) {
      add("CROSS", "NOS", 1);
    }
  }

  for (const item of itemsAt) {
    // By the pipe it sits on (the one arriving, else the one leaving).
    const size = ends.get(item.node)?.[0]?.size ?? "1/2";
    const entry = stepCatalogueItem(item.kind, item.variant, size);
    if (item.kind === "meter") {
      // Every meter goes in with an adapter set and a meter clamp, and the house gets a warning plate.
      add(autoMaterialName("meterAdapter") ?? "METER ADAPTER G 1.6 (SET)", "NOS", 1, `${F}.meterAdapterSet`);
      add(autoMaterialName("meterClamp") ?? "METER CLAMP", "NOS", 1, `${F}.meterClamp`);
      add(autoMaterialName("warningPlate") ?? "WARNING PLATE 3MM", "NOS", 1, "valvesRegulators.warningPlate");
      continue;
    }
    if (entry) add(entry.name, "NOS", 1, entry.field);
    else if (item.kind === "regulator") add("REGULATOR (type not chosen)", "NOS", 1);
  }
  return [...counts.values()];
}

/** The drawing's materials that go in the stock (not the break-down rows). */
export const stockMaterials = (steps: IsometricStep[]) =>
  drawingMaterials(steps)
    .filter((material) => material.stock !== false && material.qty > 0)
    .map((material) => ({ name: material.label, qty: material.qty, unit: material.unit }));

export function totalsBySize(steps: IsometricStep[]) {
  const totals = new Map<IsometricPipeSize, number>();
  for (const step of steps) {
    if (step.kind === "pipe") totals.set(step.size, (totals.get(step.size) ?? 0) + (Number(step.length) || 0));
  }
  return PIPE_SIZES.filter((size) => totals.has(size.value)).map((size) => ({
    ...size,
    metres: Math.round((totals.get(size.value) ?? 0) * 100) / 100,
  }));
}

/** Unit normal of a pipe for its length label: up for a sloping pipe, left for an upright one. */
export function labelNormal(dx: number, dy: number): Point {
  if (Math.abs(dx) < 1e-6) return [-1, 0];
  const [nx, ny] = [-dy, dx];
  return ny > 0 ? [-nx, -ny] : [nx, ny];
}

/** Lengths always with two decimals ("1.50"). */
export const formatMetres = (value: number) => (Number.isFinite(value) ? value : 0).toFixed(2);

export const newStepId = () => Math.random().toString(36).slice(2, 10);

export const emptyDrawing = (): IsometricDrawing => ({ steps: [] });
