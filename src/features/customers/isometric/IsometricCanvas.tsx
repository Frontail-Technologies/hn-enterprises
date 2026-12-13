"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { CheckIcon, CornersOutIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import {
  AXIS,
  DIRECTIONS,
  MAX_DRAWN,
  NIPPLE_METRES,
  PIPE_SIZES,
  itemName,
  overlapsDrawnPipe,
  sizeBefore,
  formatMetres,
  layoutSteps,
  type IsometricDirection,
  type IsometricItem,
  type IsometricPipeStep,
  type IsometricStep,
  type NippleLength,
  type Point,
} from "./isometric";
import { Compass, DrawingLayer } from "./IsometricSheet";
import { ItemPicker } from "./ItemPicker";

/** Pixels per grid unit while drawing (fixed, so the grid never jumps under the mouse). */
const U = 56;
/** Room around the drawing to keep drawing into. */
const PAD = 520;
const C = Math.cos(Math.PI / 6);
const ACTIVE = "#f97316";
const ZOOM_MIN = 0.35;
const ZOOM_MAX = 2.5;
const clampZoom = (value: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));

/** "select": the plain cursor - click a pipe or item to select it, empty grid to let go; nothing is added. */
export type CanvasTool = "select" | "pipe" | "item";

type Ghost = { dir: IsometricDirection; units: number; over: boolean };

/**
 * The grid editor: the line grows from the orange point. Move the mouse and the
 * next pipe snaps to the nearest of the six directions; click to add it.
 */
export function IsometricCanvas({
  steps,
  selectedId,
  hoveredId,
  activeIndex,
  tool,
  lengthEditId,
  onPick,
  onClearSelection,
  onPlacePipe,
  onPlaceItem,
  onLengthDone,
  onStepChange,
  onStepRemove,
  onLengthEdit,
  onBranch,
  stopped = false,
  onResume,
  blocked,
}: {
  steps: IsometricStep[];
  selectedId: string | null;
  /** Lit up because the mouse is over its row in the list. */
  hoveredId?: string | null;
  /** The new step goes in after this many steps (the active point is where the line is then). */
  activeIndex: number;
  tool: CanvasTool;
  lengthEditId: string | null;
  onPick: (stepId: string) => void;
  onClearSelection: () => void;
  onPlacePipe: (dir: IsometricDirection, units: number) => void;
  /** `afterIndex`: insert after this step (-1 = at the start). */
  onPlaceItem: (kind: IsometricItem, afterIndex: number, code: string) => void;
  onLengthDone: (stepId: string, metres: number | null, nipple?: NippleLength) => void;
  /** Right-click menu actions. */
  onStepChange: (stepId: string, patch: Partial<IsometricPipeStep>) => void;
  onStepRemove: (stepId: string) => void;
  onLengthEdit: (stepId: string) => void;
  /** Start a second line (tee) from the end of this step (null: the start point). */
  onBranch: (fromStepId: string | null) => void;
  /** The line is stopped: a click doesn't carry on from the orange point, it picks where the next line starts. */
  stopped?: boolean;
  /** Carry on from the orange point again. */
  onResume?: () => void;
  /** Directions the next pipe can't take from the orange point (back over a pipe). */
  blocked: Set<IsometricDirection>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [hoverNode, setHoverNode] = useState<number | null>(null);
  /** Pipe tool over a joint behind the orange point: a click starts a branch there (index into `nodes`). */
  const [branchNode, setBranchNode] = useState<number | null>(null);
  /** The grid triangle under the mouse (lit up, like the tile cursor of isometric editors). */
  const [hoverCell, setHoverCell] = useState<Point[] | null>(null);
  /** Right-click menu: the step and where it opens (in the canvas box). */
  /** The material list, open for a new item after steps[afterIndex] (at a spot in the canvas box). */
  const [picker, setPicker] = useState<{ afterIndex: number; x: number; y: number; boxWidth: number; boxHeight: number } | null>(null);
  const [menu, setMenu] = useState<{ stepId: string; x: number; y: number; boxWidth: number; boxHeight: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  const openMenu = (stepId: string, clientX: number, clientY: number) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!rect) return;
    onPick(stepId);
    setMenu({ stepId, x: clientX - rect.left, y: clientY - rect.top, boxWidth: rect.width, boxHeight: rect.height });
  };

  // The menu closes on Esc or a click elsewhere (not on scroll: picking the pipe can scroll the canvas to it).
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onDown = (event: globalThis.PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest("[data-iso-menu]")) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [menu]);
  /** Screen pixels per drawing pixel. Geometry stays in drawing pixels; only the SVG is scaled. */
  const [zoom, setZoom] = useState(1);
  /** Set while zooming: the drawing point (relative to the start) that must stay under this screen spot. */
  const anchor = useRef<{ x: number; y: number; screenX: number; screenY: number } | null>(null);

  const { pipes, items, branches, after } = layoutSteps(steps);
  const nodes: Point[] = [[0, 0], ...after, ...items.flatMap((item) => item.box ?? [])];
  const xs = nodes.map((point) => point[0]);
  const ys = nodes.map((point) => point[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const width = Math.max(box.w / zoom, (maxX - minX) * U + 2 * PAD);
  const height = Math.max(box.h / zoom, (maxY - minY) * U + 2 * PAD);
  const originX = Math.round((width - (maxX - minX) * U) / 2 - minX * U);
  const originY = Math.round((height - (maxY - minY) * U) / 2 - minY * U);
  const place = ([x, y]: Point): Point => [originX + x * U, originY + y * U];
  const active = place(activeIndex > 0 ? after[activeIndex - 1] : [0, 0]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setBox({ w: element.clientWidth, h: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // When the canvas grows on the left or top, scroll by the same amount so the drawing stays put.
  const lastOrigin = useRef<Point | null>(null);
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const previous = lastOrigin.current;
    const pinned = anchor.current;
    if (pinned) {
      element.scrollLeft = (originX + pinned.x) * zoom - pinned.screenX;
      element.scrollTop = (originY + pinned.y) * zoom - pinned.screenY;
      anchor.current = null;
    } else if (previous) {
      element.scrollLeft += (originX - previous[0]) * zoom;
      element.scrollTop += (originY - previous[1]) * zoom;
    } else {
      element.scrollLeft = active[0] * zoom - element.clientWidth / 2;
      element.scrollTop = active[1] * zoom - element.clientHeight / 2;
    }
    lastOrigin.current = [originX, originY];
    // The origin and the zoom move the view; `active` is read once for the first scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originX, originY, zoom]);

  /** Zoom keeping the drawing point under (screenX, screenY) of the view in place (default: the middle). */
  const zoomTo = (next: number, screenX?: number, screenY?: number) => {
    const element = scroller.current;
    const value = clampZoom(next);
    if (!element || value === zoom) return;
    const sx = screenX ?? element.clientWidth / 2;
    const sy = screenY ?? element.clientHeight / 2;
    anchor.current = {
      x: (element.scrollLeft + sx) / zoom - originX,
      y: (element.scrollTop + sy) / zoom - originY,
      screenX: sx,
      screenY: sy,
    };
    setZoom(value);
  };

  /** Whole drawing in view. */
  const fit = () => {
    const element = scroller.current;
    if (!element) return;
    const drawingW = Math.max((maxX - minX) * U, U) + 2 * U;
    const drawingH = Math.max((maxY - minY) * U, U) + 2 * U;
    const value = clampZoom(Math.min(element.clientWidth / drawingW, element.clientHeight / drawingH, 1.5));
    anchor.current = {
      x: ((minX + maxX) / 2) * U,
      y: ((minY + maxY) / 2) * U,
      screenX: element.clientWidth / 2,
      screenY: element.clientHeight / 2,
    };
    if (value === zoom) {
      element.scrollLeft = (originX + anchor.current.x) * zoom - anchor.current.screenX;
      element.scrollTop = (originY + anchor.current.y) * zoom - anchor.current.screenY;
      anchor.current = null;
    } else {
      setZoom(value);
    }
  };

  // Ctrl + wheel (and the touchpad pinch, which arrives as one) zooms at the mouse.
  const wheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const element = scroller.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      zoomTo(zoom * Math.exp(-event.deltaY * 0.0025), event.clientX - rect.left, event.clientY - rect.top);
    };
  });
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const listener = (event: WheelEvent) => wheel.current(event);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, []);

  // Keep the orange point in view while the line grows.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const [x, y] = [active[0] * zoom, active[1] * zoom];
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = element;
    // Room for a long pipe in any direction: the point stays in the middle part.
    const margin = Math.min(260, Math.min(clientWidth, clientHeight) / 2.6);
    if (x < scrollLeft + margin || x > scrollLeft + clientWidth - margin || y < scrollTop + margin || y > scrollTop + clientHeight - margin) {
      element.scrollTo({ left: x - clientWidth / 2, top: y - clientHeight / 2, behavior: "auto" });
    }
  }, [active[0], active[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const local = (event: PointerEvent<SVGSVGElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - rect.left) / zoom, (event.clientY - rect.top) / zoom];
  };

  const nearestNode = (point: Point, limit = nodes.length) => {
    let best: number | null = null;
    let bestDistance = 18 / zoom;
    nodes.slice(0, limit).forEach((node, index) => {
      const [x, y] = place(node);
      const distance = Math.hypot(point[0] - x, point[1] - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best as number | null;
  };

  /**
   * The grid's corners sit at i·a + j·b (a: a quarter unit along Right, b: a quarter unit down);
   * each a-b cell is cut along a + b into two triangles, as the grid lines are drawn.
   */
  const cellAt = ([x, y]: Point): Point[] => {
    const half = U / 4;
    const i = (x - originX) / (C * half);
    const j = (y - originY + (i * half) / 2) / half;
    const [i0, j0] = [Math.floor(i), Math.floor(j)];
    const corner = (ci: number, cj: number): Point => [originX + ci * C * half, originY - (ci * half) / 2 + cj * half];
    return i - i0 >= j - j0
      ? [corner(i0, j0), corner(i0 + 1, j0), corner(i0 + 1, j0 + 1)]
      : [corner(i0, j0), corner(i0, j0 + 1), corner(i0 + 1, j0 + 1)];
  };

  const handleMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = local(event);
    setHoverCell(cellAt(point));
    if (tool === "select") {
      setGhost(null);
      setHoverNode(null);
      setBranchNode(null);
      return;
    }
    if (tool === "pipe" && stopped) {
      // Stopped: nothing follows the mouse; a joint under it is where the next line starts.
      setGhost(null);
      setBranchNode(nearestNode(point, steps.length + 1));
      return;
    }
    if (tool === "pipe") {
      // A joint on the line (not the orange point): a click starts a branch from it.
      const node = nearestNode(point, steps.length + 1);
      const at = node === null ? null : place(nodes[node]);
      if (node !== null && at && Math.hypot(at[0] - active[0], at[1] - active[1]) > 1) {
        setBranchNode(node);
        setGhost(null);
        return;
      }
      setBranchNode(null);
    }
    if (tool !== "pipe") {
      setGhost(null);
      setHoverNode(nearestNode(point));
      return;
    }
    const vector: Point = [point[0] - active[0], point[1] - active[1]];
    let best: { dir: IsometricDirection; along: number } | null = null;
    for (const { value } of DIRECTIONS) {
      if (blocked.has(value)) continue;
      const along = vector[0] * AXIS[value][0] + vector[1] * AXIS[value][1];
      if (!best || along > best.along) best = { dir: value, along };
    }
    if (!best || best.along < U * 0.35) {
      setGhost(null);
      return;
    }
    // Drawn where the mouse is (not to scale: the metres are typed after); a run over another pipe shows red.
    const units = Math.min(Math.max(Math.round((best.along / U) * 4) / 4, 0.25), MAX_DRAWN);
    setGhost({ dir: best.dir, units, over: overlapsDrawnPipe(steps, activeIndex, best.dir, units) });
  };

  /** A joint is at the orange point when it is where the line is now. */
  const isActive = (node: number) => {
    const at = place(nodes[node]);
    return Math.hypot(at[0] - active[0], at[1] - active[1]) <= 1;
  };

  /** Click on a joint with the pipe tool: carry on from it if it is the orange point, else a new line (tee) from it. */
  const clickJoint = (node: number) => {
    if (isActive(node)) onResume?.();
    else onBranch(node === 0 ? null : steps[node - 1].id);
    setBranchNode(null);
  };

  const handleDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    if (tool === "select") {
      // Let the length box lose focus (it keeps what was typed), and let go of the selection.
      onClearSelection();
      return;
    }
    // Keep focus where it is, so the length box that opens next keeps it.
    event.preventDefault();
    if (tool === "pipe") {
      if (branchNode !== null) clickJoint(branchNode);
      else if (stopped) return;
      else if (ghost) onPlacePipe(ghost.dir, ghost.units);
      else onClearSelection();
      return;
    }
    // Item tool: pick what to put there from the material list, at the click.
    const node = nearestNode(local(event));
    const afterIndex = node === null ? activeIndex - 1 : node - 1;
    const rect = frame.current?.getBoundingClientRect();
    if (rect) setPicker({ afterIndex, x: event.clientX - rect.left, y: event.clientY - rect.top, boxWidth: rect.width, boxHeight: rect.height });
  };

  /** Opens the material list for a new item after steps[afterIndex], at a spot in the canvas box. */
  const openPicker = (afterIndex: number, x: number, y: number) => {
    const rect = frame.current?.getBoundingClientRect();
    if (rect) setPicker({ afterIndex, x, y, boxWidth: rect.width, boxHeight: rect.height });
  };

  const editing = lengthEditId ? pipes.find((pipe) => pipe.step.id === lengthEditId) : undefined;
  const editAt = editing ? place([(editing.from[0] + editing.to[0]) / 2, (editing.from[1] + editing.to[1]) / 2]) : null;

  // Grid of quarter-unit triangles (smaller boxes), lined up with the drawing's start point.
  const g = U / 4;

  return (
    <div ref={frame} className="relative h-full min-h-0 w-full min-w-0 overflow-hidden">
      <div ref={scroller} className="absolute inset-0 overflow-auto bg-white">
        <div className="relative" style={{ width: width * zoom, height: height * zoom }}>
          <svg
            width={width * zoom}
            height={height * zoom}
            viewBox={`0 0 ${width} ${height}`}
            className="cursor-default"
            onPointerMove={handleMove}
            onPointerLeave={() => {
              setGhost(null);
              setHoverNode(null);
              setBranchNode(null);
              setHoverCell(null);
            }}
            onPointerDown={handleDown}
            onContextMenu={(event) => {
              // A right-click on empty grid: no browser menu, nothing selected.
              event.preventDefault();
              setMenu(null);
              onClearSelection();
            }}
          >
            <defs>
              <pattern
                id="iso-edit-grid"
                width={2 * C * g}
                height={g}
                patternUnits="userSpaceOnUse"
                patternTransform={`translate(${originX} ${originY})`}
              >
                <path d={`M0 0L${2 * C * g} ${g}M0 ${g}L${2 * C * g} 0M0 0V${g}M${C * g} 0V${g}`} stroke="#d6dee8" strokeWidth={0.8} fill="none" />
              </pattern>
            </defs>
            <rect width={width} height={height} fill="url(#iso-edit-grid)" />

            {/* With an item tool, a click on the line places the item instead of picking the pipe. */}
            <DrawingLayer
              pipes={pipes}
              items={items}
              branches={branches}
              place={place}
              selectedId={selectedId}
              hoveredId={hoveredId}
              // Over a joint, the pipe tool's click starts a line there (the pipe under it isn't picked).
              onPick={
                tool === "select"
                  ? onPick
                  : tool === "pipe"
                    ? (id) => (branchNode !== null ? clickJoint(branchNode) : stopped ? undefined : onPick(id))
                    : undefined
              }
              onMenu={openMenu}
            />

            {pipes.length === 0 ? (
              <circle cx={place([0, 0])[0]} cy={place([0, 0])[1]} r={4.5} fill="#111827" />
            ) : null}

            {/* The lit triangle shows the spot under the mouse; while a pipe is being placed, its end ring shows that instead. */}
            {hoverCell && !ghost ? (
              <polygon
                points={hoverCell.map((corner) => corner.join(",")).join(" ")}
                fill={ACTIVE}
                fillOpacity={0.12}
                stroke={ACTIVE}
                strokeOpacity={0.45}
                strokeWidth={1}
                pointerEvents="none"
              />
            ) : null}

            {ghost ? (
              <g pointerEvents="none">
                <line
                  x1={active[0]}
                  y1={active[1]}
                  x2={active[0] + AXIS[ghost.dir][0] * ghost.units * U}
                  y2={active[1] + AXIS[ghost.dir][1] * ghost.units * U}
                  stroke={ghost.over ? "#dc2626" : ACTIVE}
                  strokeWidth={3}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
                <text
                  x={active[0] + AXIS[ghost.dir][0] * ghost.units * U + 10}
                  y={active[1] + AXIS[ghost.dir][1] * ghost.units * U - 8}
                  fontSize={11}
                  fontWeight={700}
                  fill={ghost.over ? "#dc2626" : ACTIVE}
                >
                  {ghost.over ? "Over another pipe" : DIRECTIONS.find((dir) => dir.value === ghost.dir)?.label}
                </text>
                {/* Where the click puts the end of the pipe: a corner of the grid. */}
                <circle
                  cx={active[0] + AXIS[ghost.dir][0] * ghost.units * U}
                  cy={active[1] + AXIS[ghost.dir][1] * ghost.units * U}
                  r={12}
                  fill={ghost.over ? "#dc2626" : ACTIVE}
                  fillOpacity={0.15}
                />
                <circle
                  cx={active[0] + AXIS[ghost.dir][0] * ghost.units * U}
                  cy={active[1] + AXIS[ghost.dir][1] * ghost.units * U}
                  r={5}
                  fill="#fff"
                  stroke={ghost.over ? "#dc2626" : ACTIVE}
                  strokeWidth={2.5}
                />
              </g>
            ) : null}

            {branchNode !== null ? (
              <g pointerEvents="none">
                <circle cx={place(nodes[branchNode])[0]} cy={place(nodes[branchNode])[1]} r={11} fill={ACTIVE} fillOpacity={0.2} stroke={ACTIVE} strokeWidth={2} />
                <text x={place(nodes[branchNode])[0] + 14} y={place(nodes[branchNode])[1] - 10} fontSize={11} fontWeight={700} fill={ACTIVE}>
                  {stopped && isActive(branchNode) ? "Click: carry on from here" : stopped ? "Click: new line from here" : "Click: branch (tee) from here"}
                </text>
              </g>
            ) : null}

            {tool !== "pipe" && tool !== "select" && hoverNode !== null ? (
              <circle cx={place(nodes[hoverNode])[0]} cy={place(nodes[hoverNode])[1]} r={10} fill={ACTIVE} fillOpacity={0.25} stroke={ACTIVE} pointerEvents="none" />
            ) : null}

            {stopped ? (
              // Stopped: the end of the line is marked, but nothing grows from it.
              <circle cx={active[0]} cy={active[1]} r={6} fill="#fff" stroke="#94a3b8" strokeWidth={2} pointerEvents="none" />
            ) : (
              <circle cx={active[0]} cy={active[1]} r={7} fill="none" stroke={ACTIVE} strokeWidth={2.5} pointerEvents="none">
                <animate attributeName="r" values="6;10;6" dur="1.6s" repeatCount="indefinite" />
              </circle>
            )}
          </svg>

          {editing && editAt ? (
            <LengthBox
              key={editing.step.id}
              at={[editAt[0] * zoom, editAt[1] * zoom]}
              initial={Number(editing.step.length) || 0}
              onDone={(metres, nipple) => onLengthDone(editing.step.id, metres, nipple)}
            />
          ) : null}
        </div>
      </div>

      {menu ? (
        <StepMenu
          step={steps.find((step) => step.id === menu.stepId)}
          index={steps.findIndex((step) => step.id === menu.stepId)}
          at={[menu.x, menu.y]}
          box={[menu.boxWidth, menu.boxHeight]}
          onClose={() => setMenu(null)}
          onLength={(id) => onLengthEdit(id)}
          onChange={onStepChange}
          onRemove={onStepRemove}
          onAddItem={(afterIndex) => openPicker(afterIndex, menu.x, menu.y)}
          onBranch={onBranch}
        />
      ) : null}

      {picker ? (
        <ItemPicker
          className="absolute"
          style={{ left: Math.max(8, Math.min(picker.x, picker.boxWidth - 338)), top: Math.max(8, Math.min(picker.y, picker.boxHeight - 428)) }}
          size={sizeBefore(steps, picker.afterIndex + 1)}
          onClose={() => setPicker(null)}
          onPick={(item) => {
            onPlaceItem(item.kind, picker.afterIndex, item.code);
            setPicker(null);
          }}
        />
      ) : null}

      <div className="absolute right-4 bottom-4 flex items-center gap-0.5 rounded-lg border border-border bg-white/95 p-1 shadow-card">
        <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl + scroll)" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={() => zoomTo(zoom / 1.25)}>
          <MagnifyingGlassMinusIcon size={16} />
        </button>
        <button type="button" title="Back to 100%" className="min-w-12 rounded-md px-1 text-xs font-semibold tabular-nums hover:bg-muted" onClick={() => zoomTo(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl + scroll)" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={() => zoomTo(zoom * 1.25)}>
          <MagnifyingGlassPlusIcon size={16} />
        </button>
        <button type="button" aria-label="Fit the drawing" title="Fit the drawing" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={fit}>
          <CornersOutIcon size={16} />
        </button>
      </div>

      <div className="pointer-events-none absolute top-2 right-4 rounded-lg border border-border bg-white/90 shadow-card">
        <svg width={118} height={112} viewBox="0 0 118 112">
          <Compass cx={59} cy={56} />
        </svg>
      </div>
    </div>
  );
}

/** Small box on the new pipe: type the real length, Enter to keep it. */
function LengthBox({ at, initial, onDone }: { at: Point; initial: number; onDone: (metres: number | null, nipple?: NippleLength) => void }) {
  const [value, setValue] = useState(String(initial));
  const done = useRef(false);
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    const metres = Number(value);
    onDone(keep && Number.isFinite(metres) && metres > 0 ? metres : null);
  };
  return (
    <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: at[0], top: at[1] }}>
      <div className="flex items-center gap-1 rounded-lg border border-primary bg-white p-1 shadow-floating">
        <input
          autoFocus
          aria-label="Pipe length in metres"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          className="h-7 w-20 rounded-md border border-input px-2 text-sm tabular-nums outline-none focus-visible:border-ring"
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter") finish(true);
            if (event.key === "Escape") finish(false);
          }}
          onBlur={() => finish(true)}
        />
        <span className="pr-1 text-xs text-muted-foreground">m</span>
        {/* Or a GI nipple: its length, counted in the pipe and as a nipple. */}
        {(["2", "3", "4"] as NippleLength[]).map((inches) => (
          <button
            key={inches}
            type="button"
            title={`GI nipple ${inches}" (${NIPPLE_METRES[inches].toFixed(2)} m)`}
            className="h-7 rounded-md border border-input px-1.5 text-[11px] font-medium hover:bg-muted"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              if (done.current) return;
              done.current = true;
              onDone(NIPPLE_METRES[inches], inches);
            }}
          >
            N {inches}&quot;
          </button>
        ))}
        <button
          type="button"
          aria-label="Done"
          title="Done (Enter)"
          className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          // Don't take the focus first: the input's blur would finish it before the click.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => finish(true)}
        >
          <CheckIcon size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}

const MENU_WIDTH = 236;

/** Right-click menu of a pipe or an item on the grid. */
function StepMenu(props: Omit<Parameters<typeof StepMenuBody>[0], "step" | "height" | "onMeasure"> & { step: IsometricStep | undefined }) {
  const [height, setHeight] = useState(0);
  const { step, ...rest } = props;
  if (!step) return null;
  return <StepMenuBody {...rest} step={step} height={height} onMeasure={setHeight} />;
}

function StepMenuBody({
  step,
  index,
  at,
  box,
  onClose,
  onLength,
  onChange,
  onRemove,
  onAddItem,
  onBranch,
  height,
  onMeasure,
}: {
  step: IsometricStep;
  height: number;
  onMeasure: (height: number) => void;
  index: number;
  at: Point;
  box: Point;
  onClose: () => void;
  onLength: (stepId: string) => void;
  onChange: (stepId: string, patch: Partial<IsometricPipeStep>) => void;
  onRemove: (stepId: string) => void;
  onAddItem: (afterIndex: number) => void;
  onBranch: (fromStepId: string | null) => void;
}) {
  const isPipe = step.kind === "pipe";
  const name = step.kind === "pipe" ? "pipe" : step.kind === "branch" ? "branch" : itemName(step);
  // Kept inside the canvas box (its real height is measured once it is drawn).
  const left = Math.max(8, Math.min(at[0], box[0] - MENU_WIDTH - 8));
  const top = Math.max(8, Math.min(at[1], box[1] - height - 8));
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  const chip = "rounded-md border border-border px-1.5 py-1 text-xs hover:border-primary/50 hover:bg-primary-soft";
  const active = "border-primary bg-primary-soft font-semibold text-primary";

  return (
    <div
      ref={(element) => {
        if (element && element.offsetHeight !== height) onMeasure(element.offsetHeight);
      }}
      data-iso-menu
      role="menu"
      aria-label={`Step ${index + 1}`}
      className="absolute z-30 space-y-2 rounded-lg border border-border bg-popover p-2 text-sm shadow-floating"
      style={{ left, top, width: MENU_WIDTH }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <p className="px-1 text-xs font-semibold text-muted-foreground">
        Step {index + 1} · {step.kind === "pipe" ? `${formatMetres(Number(step.length) || 0)} m pipe` : step.kind === "branch" ? "Branch (tee)" : itemName(step)}
      </p>
      {isPipe ? (
        <>
          <button type="button" role="menuitem" className="w-full rounded-md px-2 py-1.5 text-left hover:bg-muted" onClick={run(() => onLength(step.id))}>
            Change length…
          </button>
          <div className="space-y-1 px-1">
            <p className="text-[11px] text-muted-foreground">Direction</p>
            <div className="grid grid-cols-3 gap-1">
              {DIRECTIONS.map((dir) => (
                <button
                  key={dir.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={step.dir === dir.value}
                  className={`${chip} ${step.dir === dir.value ? active : ""}`}
                  onClick={run(() => onChange(step.id, { dir: dir.value }))}
                >
                  {dir.arrow} {dir.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1 px-1">
            <p className="text-[11px] text-muted-foreground">Size</p>
            <div className="grid grid-cols-3 gap-1">
              {PIPE_SIZES.map((size) => (
                <button
                  key={size.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={step.size === size.value}
                  className={`${chip} ${step.size === size.value ? active : ""}`}
                  onClick={run(() => onChange(step.id, { size: size.value }))}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" role="menuitem" className="w-full rounded-md px-2 py-1.5 text-left hover:bg-muted" onClick={run(() => onAddItem(index))}>
            Add material after this pipe…
          </button>
        </>
      ) : null}
      {step.kind !== "branch" ? (
        <button type="button" role="menuitem" className="w-full rounded-md px-2 py-1.5 text-left hover:bg-muted" onClick={run(() => onBranch(step.id))}>
          Start a branch (tee) from its end
        </button>
      ) : null}
      <div className="border-t border-border pt-1">
        <button
          type="button"
          role="menuitem"
          className="w-full rounded-md px-2 py-1.5 text-left text-destructive hover:bg-destructive/10"
          onClick={run(() => onRemove(step.id))}
        >
          Delete {name}
        </button>
      </div>
    </div>
  );
}
