import { useId, type Ref } from "react";
import {
  AXIS,
  DIRECTIONS,
  PIPE_SIZES,
  countElbows,
  formatMetres,
  layoutSteps,
  pipeColor,
  totalsBySize,
  type IsometricDirection,
  type IsometricDrawing,
  FITTING_LETTER,
  type LaidBranch,
  type LaidItem,
  type LaidPipe,
  type Point,
} from "./isometric";

export type IsometricSheetInfo = {
  customerName: string;
  bpNo: string;
  mobile: string;
  address: string;
  projectName: string;
  plumberName: string;
  meterNo: string;
  regulatorNo: string;
  installationDate: string;
  commissioningDate: string;
  conversionDate: string;
  /** From the customer's record (who completed GI / fittings, and the Fittings & Accessories counts); "" when not known. */
  supervisorName: string;
  clampCount: string;
  nippleCount: string;
  elbowCount: string;
};

/** A4 at 96 dpi: the sheet prints and downloads at this size. */
export const SHEET_WIDTH = 794;
export const SHEET_HEIGHT = 1123;

const FONT = "Arial, Helvetica, sans-serif";
const INK = "#111827";
const MUTED = "#6b7280";
const GRID = "#d6dee8";
const ACCENT = "#c2410c";
const SELECT = "#f97316";

const M = 24;
const HEADER = { top: M, height: 150 };
const AREA = { x: M, y: HEADER.top + HEADER.height + 8, w: SHEET_WIDTH - 2 * M, h: 735 };
const FOOTER = { top: AREA.y + AREA.h + 8 };
/** The drawing keeps clear of the compass and legend column on the right. */
const DRAW = { x: AREA.x, y: AREA.y, w: AREA.w - 170, h: AREA.h };

const formatDate = (value: string) => {
  const [year, month, day] = (value || "").slice(0, 10).split("-");
  return year && month && day ? `${day}-${month}-${year}` : "-";
};

/** Half-unit triangles through the drawing's start, so pipe ends and the meter sit on grid corners. */
function IsoGrid({ clipId, cell, origin }: { clipId: string; cell: number; origin: Point }) {
  const slope = Math.tan(Math.PI / 6);
  const { x, y, w, h } = AREA;
  const [ox, oy] = origin;
  const step = cell * Math.cos(Math.PI / 6);
  const lines: string[] = [];
  for (let gx = ox - Math.ceil((ox - x) / step) * step; gx <= x + w; gx += step) lines.push(`M${gx} ${y}V${y + h}`);
  const span = w * slope;
  for (const sign of [1, -1]) {
    // y = oy + j·cell + sign·slope·(gx - ox), drawn from the area's left edge.
    const atLeft = oy + sign * slope * (x - ox);
    const first = Math.floor((y - span - atLeft) / cell);
    const last = Math.ceil((y + h + span - atLeft) / cell);
    for (let j = first; j <= last; j += 1) {
      const b = atLeft + j * cell;
      lines.push(`M${x} ${b}L${x + w} ${b + sign * span}`);
    }
  }
  return (
    <g clipPath={`url(#${clipId})`}>
      <path d={lines.join("")} stroke={GRID} strokeWidth={0.6} fill="none" />
    </g>
  );
}

export function Compass({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g fontFamily={FONT} fontSize={9} fontWeight={700} fill={ACCENT}>
      {DIRECTIONS.map(({ value, label }) => {
        const [dx, dy] = AXIS[value];
        return (
          <g key={value}>
            <line x1={cx} y1={cy} x2={cx + dx * 30} y2={cy + dy * 30} stroke={ACCENT} strokeWidth={1.4} />
            <text x={cx + dx * 44} y={cy + dy * 44 + 3} textAnchor="middle">
              {label.toUpperCase()}
            </text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={2.5} fill={ACCENT} />
    </g>
  );
}

/** Text along the pipe, turned so it never reads upside down. */
function angleOf(dir: IsometricDirection) {
  const [dx, dy] = AXIS[dir];
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;
  return angle;
}

function ItemLabel({ at, along, distance, text }: { at: Point; along: IsometricDirection | null; distance: number; text: string }) {
  const spot = labelSpot(at, along, distance);
  return (
    <text x={spot.x} y={spot.y} textAnchor={spot.anchor} fontSize={9} fontWeight={600} fill={MUTED} fontFamily={FONT} {...HALO}>
      {text}
    </text>
  );
}

/** A white outline behind text, so a label stays readable where it crosses a pipe. */
const HALO = { stroke: "#fff", strokeWidth: 3, strokeLinejoin: "round" as const, paintOrder: "stroke" as const };

/** Where an item's label goes: beside the item, across the pipe from it (above it, or right of an upright pipe). */
function labelSpot([x, y]: Point, along: IsometricDirection | null, distance: number): { x: number; y: number; anchor: "start" | "middle" | "end" } {
  if (!along) return { x, y: y - distance, anchor: "middle" };
  const [dx, dy] = AXIS[along];
  if (dx === 0) return { x: x + distance, y: y + 3, anchor: "start" };
  // The side of the pipe that is above it.
  const [nx, ny] = dx * -1 > 0 ? [dy, -dx] : [-dy, dx];
  const [sx, sy] = ny > 0 ? [-nx, -ny] : [nx, ny];
  return { x: x + sx * distance, y: y + sy * distance + 3, anchor: sx < -0.1 ? "end" : sx > 0.1 ? "start" : "middle" };
}

function Item({ item, at, box }: { item: LaidItem; at: Point; box?: Point[] }) {
  const [x, y] = at;
  const label = item.step.label?.trim();
  switch (item.step.kind) {
    case "valve": {
      const [dx, dy] = AXIS[item.along ?? "right"];
      const [nx, ny] = [-dy, dx];
      const tip = (side: number) =>
        `${x},${y} ${x + dx * 9 * side + nx * 6},${y + dy * 9 * side + ny * 6} ${x + dx * 9 * side - nx * 6},${y + dy * 9 * side - ny * 6}`;
      return (
        <g>
          <polygon points={tip(1)} fill="#fff" stroke={INK} strokeWidth={1.4} />
          <polygon points={tip(-1)} fill="#fff" stroke={INK} strokeWidth={1.4} />
          {label ? <ItemLabel at={at} along={item.along} distance={16} text={label} /> : null}
        </g>
      );
    }
    case "regulator":
      return (
        <g fontFamily={FONT}>
          <circle cx={x} cy={y} r={10} fill="#fff" stroke={INK} strokeWidth={1.4} />
          <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK}>R</text>
          {label ? <ItemLabel at={at} along={item.along} distance={20} text={label} /> : null}
        </g>
      );
    case "meter": {
      // A box on the grid (see METER_WIDTH); the number is written along it.
      const corners = box ?? [];
      const [ax, ay] = AXIS[item.along ?? "right"];
      let angle = (Math.atan2(ay, ax) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle <= -90) angle += 180;
      const text = label || "METER";
      return (
        <g fontFamily={FONT}>
          <polygon points={corners.map((point) => point.join(",")).join(" ")} fill="#fff" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
          <text
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={text.length > 10 ? 10 : 12}
            fontWeight={700}
            fill={INK}
            transform={`rotate(${angle} ${x} ${y})`}
          >
            {text}
          </text>
        </g>
      );
    }
    case "socket":
    case "union":
    case "plug":
    case "clamp":
    case "nipple":
      // A small lettered tag on the pipe (S socket, U union, P plug, C clamp, N nipple).
      return (
        <g fontFamily={FONT}>
          <rect x={x - 6.5} y={y - 6.5} width={13} height={13} rx={2} fill="#fff" stroke={INK} strokeWidth={1.2} />
          <text x={x} y={y + 3.5} textAnchor="middle" fontSize={9} fontWeight={700} fill={INK}>{FITTING_LETTER[item.step.kind]}</text>
          {label ? <ItemLabel at={at} along={item.along} distance={14} text={label} /> : null}
        </g>
      );
    case "appliance":
      return (
        <g fontFamily={FONT}>
          <rect x={x - 17} y={y} width={34} height={20} rx={2} fill="#fff" stroke={INK} strokeWidth={1.4} />
          <circle cx={x - 8} cy={y + 10} r={4} fill="none" stroke={INK} strokeWidth={1.2} />
          <circle cx={x + 8} cy={y + 10} r={4} fill="none" stroke={INK} strokeWidth={1.2} />
          <text x={x} y={y + 32} textAnchor="middle" fontSize={8} fontWeight={700} fill={INK}>
            {(label || "STOVE").toUpperCase()}
          </text>
        </g>
      );
  }
}

function Field({ x, y, label, value, width }: { x: number; y: number; label: string; value: string; width: number }) {
  return (
    <g fontFamily={FONT}>
      <text x={x} y={y} fontSize={8} fill={MUTED}>{label.toUpperCase()}</text>
      <text x={x} y={y + 14} fontSize={11} fontWeight={600} fill={INK}>
        {value.length * 6 > width ? `${value.slice(0, Math.max(4, Math.floor(width / 6) - 1))}…` : value || "-"}
      </text>
    </g>
  );
}

/** The line itself: pipes with their lengths, the start point and the items. Shared by the sheet and the grid editor. */
export function DrawingLayer({
  pipes,
  items,
  branches = [],
  place,
  selectedId,
  hoveredId,
  onPick,
  onMenu,
}: {
  pipes: LaidPipe[];
  items: LaidItem[];
  /** Tee points (where a second line starts). */
  branches?: LaidBranch[];
  place: (point: Point) => Point;
  selectedId?: string | null;
  hoveredId?: string | null;
  onPick?: (stepId: string) => void;
  /** Right-click on a pipe or an item (screen position of the click). */
  onMenu?: (stepId: string, clientX: number, clientY: number) => void;
}) {
  const pick = (stepId: string) => ({
    ...(onPick
      ? {
          onPointerDown: (event: { button: number; stopPropagation: () => void }) => {
            event.stopPropagation();
            // A right press picks it when its menu opens, not now: re-drawing between the press and
            // the browser's contextmenu event would send that event to whatever is under it then.
            if (event.button === 0) onPick(stepId);
          },
          style: { cursor: "pointer" },
        }
      : {}),
    ...(onMenu
      ? {
          onContextMenu: (event: { clientX: number; clientY: number; preventDefault: () => void; stopPropagation: () => void }) => {
            event.preventDefault();
            event.stopPropagation();
            onMenu(stepId, event.clientX, event.clientY);
          },
        }
      : {}),
  });
  return (
    <g fontFamily={FONT}>
      {pipes.map((pipe) => {
        const selected = pipe.step.id === selectedId;
        const hovered = !selected && pipe.step.id === hoveredId;
        const from = place(pipe.from);
        const to = place(pipe.to);
        const color = pipeColor(pipe.step.size);
        return (
          <g key={pipe.step.id}>
            {/* Keyed, so the hit line stays the same element when the highlight comes and goes. */}
            {selected || hovered ? (
              <line key="highlight" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={SELECT} strokeOpacity={selected ? 0.35 : 0.2} strokeWidth={12} strokeLinecap="round" />
            ) : null}
            <line key="pipe" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={3} strokeLinecap="round" />
            {onPick || onMenu ? (
              <line
                key="hit"
                x1={from[0]}
                y1={from[1]}
                x2={to[0]}
                y2={to[1]}
                stroke="transparent"
                strokeWidth={16}
                strokeLinecap="round"
                className="hover:stroke-primary/20"
                {...pick(pipe.step.id)}
              />
            ) : null}
          </g>
        );
      })}

      {/* Lengths after all the pipes, so a later pipe never covers an earlier label. */}
      {pipes.map((pipe) => {
        const from = place(pipe.from);
        const to = place(pipe.to);
        const [dx, dy] = AXIS[pipe.step.dir];
        const side = pipe.step.dir === "up" || pipe.step.dir === "down" ? -1 : 1;
        const mid: Point = [(from[0] + to[0]) / 2 + -dy * 11 * side, (from[1] + to[1]) / 2 + dx * 11 * side * -1];
        return (
          <text
            key={`length-${pipe.step.id}`}
            x={mid[0]}
            y={mid[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={11}
            fontWeight={700}
            fill={pipeColor(pipe.step.size)}
            transform={`rotate(${angleOf(pipe.step.dir)} ${mid[0]} ${mid[1]})`}
            pointerEvents="none"
            {...HALO}
          >
            {formatMetres(Number(pipe.step.length) || 0)}
          </text>
        );
      })}

      {pipes.length > 0 ? (
        <g>
          <circle cx={place([0, 0])[0]} cy={place([0, 0])[1]} r={4.5} fill={INK} />
          <text x={place([0, 0])[0] - 8} y={place([0, 0])[1] + 16} textAnchor="end" fontSize={9} fontWeight={700} fill={INK} {...HALO}>START</text>
        </g>
      ) : null}

      {/* A tee: a dot where the second line leaves the first. */}
      {branches.map((branch) => {
        const [x, y] = place(branch.at);
        const lit = branch.step.id === selectedId || branch.step.id === hoveredId;
        return (
          <g key={branch.step.id} {...pick(branch.step.id)}>
            {lit ? <circle key="highlight" cx={x} cy={y} r={14} fill={SELECT} fillOpacity={branch.step.id === selectedId ? 0.25 : 0.15} /> : null}
            <circle key="tee" cx={x} cy={y} r={4.5} fill={INK} stroke="#ffffff" strokeWidth={1.2} />
          </g>
        );
      })}

      {items.map((item) => (
        <g key={item.step.id} {...pick(item.step.id)}>
          {item.step.id === selectedId || item.step.id === hoveredId ? (
            <circle key="highlight" cx={place(item.at)[0]} cy={place(item.at)[1]} r={22} fill={SELECT} fillOpacity={item.step.id === selectedId ? 0.2 : 0.12} />
          ) : null}
          <Item key="item" item={item} at={place(item.at)} box={item.box?.map(place)} />
        </g>
      ))}
    </g>
  );
}

/** The A4 isometric sheet: header, isometric grid with the drawing, compass, legend and counts. */
export function IsometricSheet({
  drawing,
  info,
  svgRef,
  className,
}: {
  drawing: IsometricDrawing;
  info: IsometricSheetInfo;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const clipId = `iso-area-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { pipes, items, branches } = layoutSteps(drawing.steps);
  const autoElbows = countElbows(drawing.steps);
  const totals = totalsBySize(drawing.steps);

  // Fit the drawing (in axis units) into the drawing area.
  const points: Point[] = [[0, 0], ...pipes.flatMap((pipe) => [pipe.from, pipe.to]), ...items.flatMap((item) => item.box ?? [])];
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 90;
  const scale = Math.min(
    (DRAW.w - 2 * pad) / Math.max(maxX - minX, 0.01),
    (DRAW.h - 2 * pad) / Math.max(maxY - minY, 0.01),
    64,
  );
  const offsetX = DRAW.x + DRAW.w / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = DRAW.y + DRAW.h / 2 - ((minY + maxY) / 2) * scale;
  const place = ([px, py]: Point): Point => [offsetX + px * scale, offsetY + py * scale];

  const headerCol = (AREA.w - 24) / 4;
  const row1 = HEADER.top + 50;
  const row2 = row1 + 34;
  const row3 = row2 + 34;
  const elbows = drawing.elbow?.trim() || info.elbowCount || String(autoElbows);

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${SHEET_WIDTH} ${SHEET_HEIGHT}`}
      width={SHEET_WIDTH}
      height={SHEET_HEIGHT}
      className={className}
      fontFamily={FONT}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={AREA.x} y={AREA.y} width={AREA.w} height={AREA.h} />
        </clipPath>
      </defs>
      <rect width={SHEET_WIDTH} height={SHEET_HEIGHT} fill="#fff" />

      {/* Header */}
      <rect x={M} y={HEADER.top} width={AREA.w} height={HEADER.height} fill="none" stroke={INK} strokeWidth={1} />
      <text x={M + 12} y={HEADER.top + 24} fontSize={15} fontWeight={800} fill={INK}>HN ENTERPRISES</text>
      <text x={SHEET_WIDTH - M - 12} y={HEADER.top + 24} textAnchor="end" fontSize={15} fontWeight={800} fill={ACCENT}>
        ISOMETRIC DRAWING
      </text>
      <line x1={M} y1={HEADER.top + 34} x2={SHEET_WIDTH - M} y2={HEADER.top + 34} stroke={INK} strokeWidth={0.6} />
      <Field x={M + 12} y={row1} width={headerCol * 2} label="Customer" value={info.customerName} />
      <Field x={M + 12 + headerCol * 2} y={row1} width={headerCol} label="BP / TR No." value={info.bpNo} />
      <Field x={M + 12 + headerCol * 3} y={row1} width={headerCol} label="Mobile" value={info.mobile} />
      <Field x={M + 12} y={row2} width={headerCol * 2} label="Address" value={info.address} />
      <Field x={M + 12 + headerCol * 2} y={row2} width={headerCol} label="Project" value={info.projectName} />
      <Field x={M + 12 + headerCol * 3} y={row2} width={headerCol} label="Contractor" value="HN Enterprises" />
      <Field x={M + 12} y={row3} width={headerCol} label="Installation date" value={formatDate(info.installationDate)} />
      <Field x={M + 12 + headerCol} y={row3} width={headerCol} label="Commissioning date" value={formatDate(info.commissioningDate)} />
      <Field x={M + 12 + headerCol * 2} y={row3} width={headerCol} label="Conversion date" value={formatDate(info.conversionDate)} />
      <Field x={M + 12 + headerCol * 3} y={row3} width={headerCol} label="Meter No." value={info.meterNo} />

      {/* Drawing area */}
      <IsoGrid clipId={clipId} cell={scale / 2} origin={place([0, 0])} />
      <rect x={AREA.x} y={AREA.y} width={AREA.w} height={AREA.h} fill="none" stroke={INK} strokeWidth={1} />

      {pipes.length === 0 ? (
        <text x={DRAW.x + DRAW.w / 2} y={DRAW.y + DRAW.h / 2} textAnchor="middle" fontSize={13} fill={MUTED}>
          Add pipe runs to draw the line
        </text>
      ) : null}

      <DrawingLayer pipes={pipes} items={items} branches={branches} place={place} />

      {/* Compass and legend */}
      <Compass cx={AREA.x + AREA.w - 85} cy={AREA.y + 75} />
      <g>
        {PIPE_SIZES.map((size, index) => {
          const y = AREA.y + 160 + index * 18;
          return (
            <g key={size.value}>
              <line x1={AREA.x + AREA.w - 140} y1={y} x2={AREA.x + AREA.w - 112} y2={y} stroke={size.color} strokeWidth={3} />
              <text x={AREA.x + AREA.w - 104} y={y + 4} fontSize={10} fontWeight={700} fill={size.color}>
                {size.label} pipe
              </text>
            </g>
          );
        })}
      </g>
      <text x={AREA.x + AREA.w - 12} y={AREA.y + AREA.h - 12} textAnchor="end" fontSize={9} fill={MUTED}>
        Not to scale · lengths in metres
      </text>

      {/* Footer */}
      <rect x={M} y={FOOTER.top} width={AREA.w} height={SHEET_HEIGHT - FOOTER.top - M} fill="none" stroke={INK} strokeWidth={1} />
      <Field x={M + 12} y={FOOTER.top + 20} width={headerCol} label="Plumber" value={drawing.plumber?.trim() || info.plumberName} />
      <Field x={M + 12 + headerCol} y={FOOTER.top + 20} width={headerCol} label="Supervisor" value={drawing.supervisor?.trim() || info.supervisorName || "-"} />
      <Field x={M + 12 + headerCol * 2} y={FOOTER.top + 20} width={headerCol * 2} label="R. No. (regulator)" value={info.regulatorNo} />
      <Field x={M + 12} y={FOOTER.top + 56} width={headerCol} label="Elbow" value={elbows} />
      <Field x={M + 12 + headerCol} y={FOOTER.top + 56} width={headerCol} label="Clamp" value={drawing.clamp?.trim() || info.clampCount || "-"} />
      <Field x={M + 12 + headerCol * 2} y={FOOTER.top + 56} width={headerCol} label="Nipple" value={drawing.nipple?.trim() || info.nippleCount || "-"} />
      <Field
        x={M + 12 + headerCol * 3}
        y={FOOTER.top + 56}
        width={headerCol}
        label="Total pipe"
        value={totals.length ? totals.map((total) => `${total.label} ${formatMetres(total.metres)} m`).join(" · ") : "-"}
      />
      {drawing.notes?.trim() ? (
        <Field x={M + 12} y={FOOTER.top + 92} width={AREA.w - 24} label="Notes" value={drawing.notes.trim()} />
      ) : null}
      <text x={SHEET_WIDTH - M - 12} y={SHEET_HEIGHT - M - 10} textAnchor="end" fontSize={8} fill={MUTED}>
        {drawing.updatedAt
          ? `Drawn by ${drawing.updatedByName || "admin"} · ${formatDate(drawing.updatedAt)}`
          : ""}
      </text>
    </svg>
  );
}
