/**
 * Isometric drawing of the customer's GI line: the admin enters the route as
 * steps (pipe runs and items), and this file turns them into points on an
 * isometric sheet. Lengths are written as entered; the drawing is not to scale.
 */

export type IsometricDirection = "up" | "down" | "left" | "right" | "front" | "back";
export type IsometricPipeSize = "1/2" | "3/4" | "1";
export type IsometricItem = "valve" | "regulator" | "meter" | "appliance";

export type IsometricPipeStep = { id: string; kind: "pipe"; dir: IsometricDirection; length: number; size: IsometricPipeSize };
export type IsometricItemStep = { id: string; kind: IsometricItem; label?: string };
export type IsometricStep = IsometricPipeStep | IsometricItemStep;

export type IsometricDrawing = {
  steps: IsometricStep[];
  plumber?: string;
  supervisor?: string;
  elbow?: string;
  clamp?: string;
  nipple?: string;
  notes?: string;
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
  { value: "valve", label: "Valve" },
  { value: "regulator", label: "Regulator" },
  { value: "meter", label: "Meter" },
  { value: "appliance", label: "Stove / Appliance" },
];

export const pipeColor = (size: IsometricPipeSize) => PIPE_SIZES.find((item) => item.value === size)?.color ?? "#111827";
export const directionLabel = (dir: IsometricDirection) => DIRECTIONS.find((item) => item.value === dir)?.label ?? dir;
export const itemLabel = (kind: IsometricItem) => ITEMS.find((item) => item.value === kind)?.label ?? kind;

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
export const drawnLength = (metres: number) => Math.min(Math.max(Math.round(metres * 2) / 2, 1), 4);

export function layoutSteps(steps: IsometricStep[]) {
  let at: Point = [0, 0];
  let along: IsometricDirection | null = null;
  const pipes: LaidPipe[] = [];
  const items: LaidItem[] = [];
  /** `after[i]`: where the line is after step i (the start is [0, 0]). */
  const after: Point[] = [];
  for (const step of steps) {
    if (step.kind === "pipe") {
      const [dx, dy] = AXIS[step.dir];
      const length = drawnLength(Number(step.length) || 0);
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
      items.push({ step, at, along });
    }
    after.push(at);
  }
  return { pipes, items, after, end: at };
}

/** A bend wherever one pipe run turns into another (items in between don't count; a meter breaks the run). */
export function countElbows(steps: IsometricStep[]) {
  let last: IsometricDirection | null = null;
  let elbows = 0;
  for (const step of steps) {
    if (step.kind === "meter") last = null;
    if (step.kind !== "pipe") continue;
    if (last && last !== step.dir) elbows += 1;
    last = step.dir;
  }
  return elbows;
}

export const OPPOSITE: Record<IsometricDirection, IsometricDirection> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
  front: "back",
  back: "front",
};

/**
 * Directions a new pipe can't take at this point (inserted before steps[index]): straight back
 * over the pipe that arrives here, or one the next pipe would then run back over.
 */
export function blockedDirections(steps: IsometricStep[], index: number) {
  const blocked = new Set<IsometricDirection>();
  // A meter moves the line on, so a pipe past it can't run back over one before it.
  const before = steps.slice(0, index).reverse().find((step) => step.kind === "pipe" || step.kind === "meter");
  const after = steps.slice(index).find((step) => step.kind === "pipe" || step.kind === "meter");
  if (before?.kind === "pipe") blocked.add(OPPOSITE[before.dir]);
  if (after?.kind === "pipe") blocked.add(OPPOSITE[after.dir]);
  return blocked;
}

/** Pipes that run straight back over the pipe before them (items in between don't count; a meter breaks the run). */
export function reversedPipes(steps: IsometricStep[]) {
  const ids = new Set<string>();
  let last: IsometricDirection | null = null;
  for (const step of steps) {
    if (step.kind === "meter") last = null;
    if (step.kind !== "pipe") continue;
    if (last && step.dir === OPPOSITE[last]) ids.add(step.id);
    last = step.dir;
  }
  return ids;
}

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

export const formatMetres = (value: number) => `${Number(value.toFixed(2))}`;

export const newStepId = () => Math.random().toString(36).slice(2, 10);

export const emptyDrawing = (): IsometricDrawing => ({ steps: [] });
