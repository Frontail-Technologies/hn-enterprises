/**
 * Isometric drawing of the customer's GI line: the admin enters the route as
 * steps (pipe runs and items), and this file turns them into points on an
 * isometric sheet. Lengths are written as entered; the drawing is not to scale.
 */

export type IsometricDirection = "up" | "down" | "left" | "right" | "front" | "back";
export type IsometricPipeSize = "1/2" | "3/4" | "1";
export type IsometricItem = "valve" | "regulator" | "meter" | "appliance" | "socket" | "union" | "plug" | "clamp" | "nipple";

export type IsometricPipeStep = { id: string; kind: "pipe"; dir: IsometricDirection; length: number; size: IsometricPipeSize };
/** `variant`: the regulator's type, the nipple's length, the clamp's kind (see ITEM_VARIANTS). */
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
  { value: "socket", label: "Socket" },
  { value: "union", label: "Union" },
  { value: "plug", label: "Plug" },
  { value: "clamp", label: "Clamp" },
  { value: "nipple", label: "Pipe nipple" },
];

/**
 * Item colours on the drawing (outline / light fill). Kept off the pipe colours (blue, black,
 * green) so an item never reads as a pipe size.
 */
export const ITEM_COLORS: Record<IsometricItem, { stroke: string; fill: string }> = {
  meter: { stroke: "#b45309", fill: "#fef3c7" },
  regulator: { stroke: "#7c3aed", fill: "#ede9fe" },
  valve: { stroke: "#dc2626", fill: "#fee2e2" },
  appliance: { stroke: "#ea580c", fill: "#ffedd5" },
  socket: { stroke: "#be185d", fill: "#fce7f3" },
  union: { stroke: "#be185d", fill: "#fce7f3" },
  plug: { stroke: "#be185d", fill: "#fce7f3" },
  clamp: { stroke: "#475569", fill: "#e2e8f0" },
  nipple: { stroke: "#be185d", fill: "#fce7f3" },
};

/** Small fittings: drawn as a lettered tag on the pipe; their size is the pipe's. */
export const FITTING_ITEMS: IsometricItem[] = ["socket", "union", "plug", "clamp", "nipple"];
export const FITTING_LETTER: Partial<Record<IsometricItem, string>> = { socket: "S", union: "U", plug: "P", clamp: "C", nipple: "N" };

/** Choices an item has (first one is the default for a new one). */
export const ITEM_VARIANTS: Partial<Record<IsometricItem, { value: string; label: string }[]>> = {
  regulator: [
    { value: "100to21", label: "100 → 21 mbar" },
    { value: "6to21", label: "6 bar → 21 mbar" },
    { value: "6to100", label: "6 bar → 100 mbar" },
  ],
  clamp: [
    { value: "normal", label: "Clamp" },
    { value: "h3", label: 'Height 1/2"x3"' },
    { value: "h4", label: 'Height 1/2"x4"' },
    { value: "h6", label: 'Height 1/2"x6"' },
  ],
  nipple: [
    { value: "2", label: '2" long' },
    { value: "3", label: '3" long' },
    { value: "4", label: '4" long' },
  ],
};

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
    } else if (FITTING_ITEMS.includes(step.kind)) {
      // Small fittings sharing a point step back along the pipe, so they don't sit on each other.
      const key = `${at[0].toFixed(2)},${at[1].toFixed(2)}`;
      const shared = crowd.get(key) ?? 0;
      crowd.set(key, shared + 1);
      const [dx, dy] = AXIS[along ?? "left"];
      const back = shared ? 0.45 * shared : 0;
      items.push({ step, at: [at[0] - dx * back, at[1] - dy * back], along });
    } else {
      const key = `${at[0].toFixed(2)},${at[1].toFixed(2)}`;
      crowd.set(key, (crowd.get(key) ?? 0) + 1);
      items.push({ step, at, along });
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
  let part: keyof typeof stretch = "tf";
  const partAfter = new Map<string, keyof typeof stretch>();
  const add = (node: string, end: JointEnd) => ends.set(node, [...(ends.get(node) ?? []), end]);
  let node = "start";
  /** The point the line is at after each step. */
  const nodeAfter = new Map<string, string>();
  for (const step of steps) {
    if (step.kind === "branch") {
      node = (step.from && nodeAfter.get(step.from)) || "start";
      part = (step.from && partAfter.get(step.from)) || "tf";
    } else if (step.kind === "pipe") {
      // The job card's TF / inlet / outlet rows are the 1/2" line (its 3/4" and 1" are counted on their own).
      if (step.size === "1/2") stretch[part] += Number(step.length) || 0;
      add(node, { size: step.size, dir: step.dir, pipeId: step.id });
      node = `p:${step.id}`;
      add(node, { size: step.size, dir: OPPOSITE[step.dir], pipeId: step.id });
    } else {
      itemsAt.push({ kind: step.kind, node, variant: step.variant });
      if (step.kind === "regulator" && part === "tf") part = "inlet";
      if (step.kind === "meter") part = "outlet";
      // The meter's outlet is a new point: the pipes in and out of it don't join each other.
      if (step.kind === "meter") node = `m:${step.id}`;
    }
    nodeAfter.set(step.id, node);
    partAfter.set(step.id, part);
  }
  return { ends, itemsAt, nodeAfter, stretch };
}

const straight = (a: JointEnd, b: JointEnd) => a.dir === OPPOSITE[b.dir];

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

/** One line describing a step ("3. Pipe 1.5 m up 3/4"", "4. Valve"), for lists of points. */
export function stepTitle(step: IsometricStep, index: number) {
  if (step.kind === "pipe") return `${index + 1}. Pipe ${formatMetres(Number(step.length) || 0)} m ${directionLabel(step.dir).toLowerCase()} ${PIPE_SIZES.find((size) => size.value === step.size)?.label ?? ""}`;
  if (step.kind === "branch") return `${index + 1}. Branch`;
  return `${index + 1}. ${itemLabel(step.kind)}`;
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

/** Where a material goes in the customer's record (`section.field`), if it has a field. */
export type DrawingMaterial = { label: string; qty: number; unit: "MTR" | "NOS"; field?: string };

/** Reducer fields the job card has (bigger size to smaller). */
const REDUCER_ELBOW: Record<string, string> = {
  "1>1/2": "fittingsAccessories.reducerElbowOneToHalfInch",
  "3/4>1/2": "fittingsAccessories.reducerElbowThreeQuarterToHalfInch",
};
const REDUCER_SOCKET: Record<string, string> = {
  "1>3/4": "fittingsAccessories.reducerSocketOneToThreeQuarterInch",
  "1>1/2": "fittingsAccessories.reducerSocketOneToHalfInch",
};
/** Run size > branch size. */
const REDUCER_TEE: Record<string, string> = {
  "3/4>1": "fittingsAccessories.reducerTeeThreeQuarterToOneInch",
  "3/4>1/2": "fittingsAccessories.reducerTeeThreeQuarterToHalfInch",
};

/**
 * The material the drawing needs, counted from its joints: pipe per size, a bend where two pipes
 * meet at an angle (reducer elbow if the sizes differ), a reducer socket where a straight run
 * changes size, a tee where three pipes meet (reducer tee if the branch is another size), and an
 * isolation valve per valve (by the pipe it sits on) and an appliance valve per stove.
 */
export function drawingMaterials(steps: IsometricStep[]): DrawingMaterial[] {
  const counts = new Map<string, DrawingMaterial>();
  const add = (label: string, unit: DrawingMaterial["unit"], qty: number, field?: string) => {
    const current = counts.get(label);
    counts.set(label, { label, unit, field, qty: (current?.qty ?? 0) + qty });
  };
  const bigFirst = (a: JointEnd, b: JointEnd) => (SIZE_RANK[a.size] >= SIZE_RANK[b.size] ? [a, b] : [b, a]);

  for (const total of totalsBySize(steps)) {
    add(`GI pipe ${total.label}`, "MTR", total.metres, { "1/2": "giMeasurements.totalGiPipeHalfInch", "3/4": "giMeasurements.giPipeThreeQuarterInch", "1": "giMeasurements.giPipeOneInch" }[total.value]);
  }

  const { ends, itemsAt, stretch } = joints(steps);
  if (stretch.tf) add('TF to regulator GI 1/2"', "MTR", round(stretch.tf), "giMeasurements.tfToRegulator");
  if (stretch.inlet) add('Inlet GI 1/2"', "MTR", round(stretch.inlet), "giMeasurements.inlet");
  if (stretch.outlet) add('Outlet GI 1/2"', "MTR", round(stretch.outlet), "giMeasurements.outlet");
  for (const meeting of ends.values()) {
    if (meeting.length === 2) {
      const [big, small] = bigFirst(meeting[0], meeting[1]);
      const reducer = `${big.size}>${small.size}`;
      if (straight(big, small)) {
        if (big.size !== small.size) add(`Reducer socket ${SIZE_LABEL[big.size]} x ${SIZE_LABEL[small.size]}`, "NOS", 1, REDUCER_SOCKET[reducer]);
      } else if (big.size === small.size) {
        add(`Elbow ${SIZE_LABEL[big.size]}`, "NOS", 1, `fittingsAccessories.elbow${SIZE_KEY[big.size]}`);
      } else {
        add(`Reducer elbow ${SIZE_LABEL[big.size]} x ${SIZE_LABEL[small.size]}`, "NOS", 1, REDUCER_ELBOW[reducer]);
      }
    } else if (meeting.length === 3) {
      // Equal tee when all three are one size; else "main x other": the size two ends share is
      // the main one (3/4" x 1/2" = a 3/4" tee with a 1/2" outlet), as on the job card.
      const sizes = meeting.map((end) => end.size);
      if (sizes.every((size) => size === sizes[0])) {
        add(`Equal tee ${SIZE_LABEL[sizes[0]]}`, "NOS", 1, `fittingsAccessories.tee${SIZE_KEY[sizes[0]]}`);
      } else {
        const sorted = [...sizes].sort((x, y) => SIZE_RANK[y] - SIZE_RANK[x]);
        const main = sizes.find((size, index) => sizes.indexOf(size) !== index) ?? sorted[1];
        const other = sizes.find((size) => size !== main) ?? sorted[2];
        add(`Reducer tee ${SIZE_LABEL[main]} x ${SIZE_LABEL[other]}`, "NOS", 1, REDUCER_TEE[`${main}>${other}`]);
      }
    } else if (meeting.length >= 4) {
      add("Cross", "NOS", 1);
    }
  }

  const F = "fittingsAccessories";
  const NIPPLE: Record<IsometricPipeSize, string> = { "1/2": "nipple", "3/4": "nippleThreeQuarterBy", "1": "nippleOneBy" };
  const CLAMP: Record<string, [string, string]> = {
    h3: ['Height clamp 1/2"x3"', `${F}.clamp3InchToHalfInch`],
    h4: ['Height clamp 1/2"x4"', `${F}.heightClampHalfBy4Inch`],
    h6: ['Height clamp 1/2"x6"', `${F}.heightClampHalfBy6Inch`],
  };
  const REGULATOR: Record<string, [string, string]> = {
    "6to100": ["Regulator 6BAR-100MBAR", "valvesRegulators.regulator6BarTo100Mbar"],
    "6to21": ["Regulator 6BAR-21MBAR", "valvesRegulators.regulator6BarTo21Mbar"],
    "100to21": ["Regulator 100MBAR-21MBAR", "valvesRegulators.regulator100MbarTo21Mbar"],
  };
  for (const item of itemsAt) {
    // By the pipe it sits on (the one arriving, else the one leaving).
    const size = ends.get(item.node)?.[0]?.size ?? "1/2";
    const sized = SIZE_LABEL[size];
    switch (item.kind) {
      case "valve":
        add(`Isolation valve ${sized}`, "NOS", 1, `valvesRegulators.isolationValve${SIZE_KEY[size]}`);
        break;
      case "appliance":
        add('Appliance valve 1/2"', "NOS", 1, "valvesRegulators.applianceValveHalfInch");
        break;
      case "regulator": {
        const [label, field] = REGULATOR[item.variant ?? ""] ?? ["Regulator (type not chosen)", undefined];
        add(label, "NOS", 1, field);
        break;
      }
      case "meter":
        // Every meter goes in with an adapter set and a meter clamp, and the house gets a warning plate.
        add('Meter adapter set 3/4"x1/2"', "NOS", 1, `${F}.meterAdapterSet`);
        add("Meter clamp", "NOS", 1, `${F}.meterClamp`);
        add("Warning plate 3MM", "NOS", 1, "valvesRegulators.warningPlate");
        break;
      case "socket":
        add(`Socket ${sized}`, "NOS", 1, `${F}.socket${SIZE_KEY[size]}`);
        break;
      case "union":
        add(`Union ${sized}`, "NOS", 1, `${F}.union${SIZE_KEY[size]}`);
        break;
      case "plug":
        add(`Plug ${sized}`, "NOS", 1, `${F}.plug${SIZE_KEY[size]}`);
        break;
      case "clamp": {
        const [label, field] = CLAMP[item.variant ?? ""] ?? [`Clamp ${sized}`, `${F}.clamp${SIZE_KEY[size]}`];
        add(label, "NOS", 1, field);
        break;
      }
      case "nipple": {
        const length = ["2", "3", "4"].includes(item.variant ?? "") ? item.variant : "2";
        add(`Pipe nipple ${sized} x ${length}"`, "NOS", 1, `${F}.${NIPPLE[size]}${length}Inch`);
        break;
      }
    }
  }
  return [...counts.values()];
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

/** Unit normal of a pipe for its length label: up for a sloping pipe, left for an upright one. */
export function labelNormal(dx: number, dy: number): Point {
  if (Math.abs(dx) < 1e-6) return [-1, 0];
  const [nx, ny] = [-dy, dx];
  return ny > 0 ? [-nx, -ny] : [nx, ny];
}

export const formatMetres = (value: number) => `${Number(value.toFixed(2))}`;

export const newStepId = () => Math.random().toString(36).slice(2, 10);

export const emptyDrawing = (): IsometricDrawing => ({ steps: [] });
